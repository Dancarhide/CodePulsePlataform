import { NextResponse } from 'next/server';
import { neonQuery, getAuthUser, isStaffUser } from '../../auth/_db';
import { notifyUser } from '../../_notify';

export async function GET(request: Request) {
  try {
    const authUser = getAuthUser(request);
    if (!isStaffUser(authUser)) {
      return NextResponse.json(
        { detail: 'Requiere permisos de administrador o instructor.' },
        { status: authUser ? 403 : 401 }
      );
    }

    // 1. Estudiantes inscritos con progreso, título de curso y estado de certificado
    const { rows: enrollments } = await neonQuery(
      `SELECT i.id, i.curso_slug, i.usuario_correo, i.usuario_nombre, i.progreso_porcentaje,
              i.completado, i.ultima_unidad_clave, i.fecha_inicio, i.fecha_completado, i.actualizado_en,
              COALESCE(c.titulo, i.curso_slug) AS curso_titulo,
              (SELECT cert.folio FROM certificados_cms cert
                WHERE cert.curso_slug = i.curso_slug AND LOWER(cert.usuario_correo) = LOWER(i.usuario_correo)
                LIMIT 1) AS certificado_folio
         FROM inscripciones_curso_cms i
         LEFT JOIN cursos c ON c.slug = i.curso_slug AND c.eliminado_en IS NULL
        ORDER BY i.actualizado_en DESC
        LIMIT 300;`
    ).catch(() => ({ rows: [] }));

    // 2. Bandeja unificada de dudas / comentarios de todas las clases
    const { rows: questions } = await neonQuery(
      `SELECT q.id, q.curso_slug, q.unidad_clave, q.usuario_correo, q.usuario_nombre,
              q.usuario_rol, q.contenido, q.creado_en,
              COALESCE(c.titulo, q.curso_slug) AS curso_titulo,
              COALESCE(
                (SELECT l.titulo FROM lecciones l
                  INNER JOIN modulos m ON m.id = l.id_modulo
                  INNER JOIN cursos c2 ON c2.id = m.id_curso
                 WHERE c2.slug = q.curso_slug AND (l.clave_estable = q.unidad_clave OR l.id::text = q.unidad_clave)
                 LIMIT 1),
                q.unidad_clave
              ) AS unidad_titulo
         FROM comentarios_leccion_cms q
         LEFT JOIN cursos c ON c.slug = q.curso_slug AND c.eliminado_en IS NULL
        ORDER BY q.creado_en DESC
        LIMIT 200;`
    ).catch(() => ({ rows: [] }));

    // 3. Resumen rápido
    const totalStudents = new Set(
      enrollments.map((e: any) => String(e.usuario_correo || '').toLowerCase())
    ).size;
    const totalCertificates = enrollments.filter((e: any) => Boolean(e.certificado_folio)).length;
    const studentQuestions = questions.filter(
      (q: any) => q.usuario_rol !== 'admin' && q.usuario_rol !== 'instructor'
    ).length;

    return NextResponse.json({
      enrollments,
      questions,
      summary: {
        totalEnrollments: enrollments.length,
        uniqueStudents: totalStudents,
        totalCertificates,
        studentQuestions,
      },
    });
  } catch (error: any) {
    console.error('Admin insights GET error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al cargar analíticas de alumnos.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const authUser = getAuthUser(request);
    if (!isStaffUser(authUser)) {
      return NextResponse.json(
        { detail: 'Requiere permisos de administrador o instructor.' },
        { status: authUser ? 403 : 401 }
      );
    }

    const body = await request.json();
    const cursoSlug = String(body.curso_slug || '').trim();
    const unidadClave = String(body.unidad_clave || '').trim();
    const contenido = String(body.contenido || '').trim();
    const staffName = String(body.usuario_nombre || authUser?.username || 'Instructor').slice(0, 140);

    if (!cursoSlug || !unidadClave || contenido.length < 2) {
      return NextResponse.json(
        { detail: 'Escribe una respuesta válida para publicar en la clase.' },
        { status: 400 }
      );
    }

    const { rows } = await neonQuery(
      `INSERT INTO comentarios_leccion_cms (curso_slug, unidad_clave, usuario_correo, usuario_nombre, usuario_rol, contenido)
       VALUES ($1, $2, LOWER($3), $4, $5, $6)
       RETURNING *;`,
      [cursoSlug, unidadClave, authUser!.email, staffName, authUser!.role || 'instructor', contenido.slice(0, 2000)]
    );

    // Notificar a los estudiantes que preguntaron en esa clase
    try {
      const { rows: studentRows } = await neonQuery(
        `SELECT DISTINCT LOWER(usuario_correo) AS correo
           FROM comentarios_leccion_cms
          WHERE curso_slug = $1
            AND unidad_clave = $2
            AND LOWER(usuario_correo) <> LOWER($3)
            AND COALESCE(usuario_rol, 'estudiante') NOT IN ('admin', 'instructor')
          LIMIT 20;`,
        [cursoSlug, unidadClave, authUser!.email]
      );
      await Promise.all(
        studentRows.map((s) =>
          notifyUser({
            toEmail: s.correo,
            tipo: 'qa_reply',
            titulo: `${staffName} respondió en tu clase`,
            mensaje: contenido.slice(0, 240),
            enlace: `/cursos/${cursoSlug}`,
            sendEmail: true,
          })
        )
      );
    } catch {
      // silencioso
    }

    return NextResponse.json({ success: true, reply: rows[0] });
  } catch (error: any) {
    console.error('Admin reply POST error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al publicar respuesta.' },
      { status: 500 }
    );
  }
}
