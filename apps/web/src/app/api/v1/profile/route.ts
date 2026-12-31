import { NextResponse } from 'next/server';
import { neonQuery, getAuthUser } from '../auth/_db';

export async function GET(request: Request) {
  try {
    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json({ detail: 'Debes iniciar sesión.' }, { status: 401 });
    }

    // Perfil del usuario en tabla usuarios
    const { rows: userRows } = await neonQuery(
      `SELECT id, nombres, apellido1, apellido2, nombre_usuario, correo, xp, nivel, biografia, avatar_url, rol, fecha_registro
         FROM usuarios
        WHERE LOWER(correo) = LOWER($1)
        LIMIT 1;`,
      [authUser.email]
    ).catch(() => ({ rows: [] }));

    const user = userRows[0] || {
      id: authUser.sub,
      nombres: authUser.username || 'Estudiante',
      apellido1: '',
      apellido2: '',
      nombre_usuario: authUser.username || 'usuario',
      correo: authUser.email,
      xp: 0,
      nivel: 1,
      biografia: '',
      avatar_url: '',
      rol: authUser.role,
      fecha_registro: new Date().toISOString(),
    };

    // Cursos inscritos con título, portada y progreso
    const { rows: enrollments } = await neonQuery(
      `SELECT i.curso_slug, i.progreso_porcentaje, i.completado, i.ultima_unidad_clave, i.fecha_inicio, i.fecha_completado, i.actualizado_en,
              c.titulo AS curso_titulo, c.categoria, c.nivel, c.imagen_portada_url
         FROM inscripciones_curso_cms i
         LEFT JOIN cursos c ON c.slug = i.curso_slug AND c.eliminado_en IS NULL
        WHERE LOWER(i.usuario_correo) = LOWER($1)
        ORDER BY i.actualizado_en DESC;`,
      [authUser.email]
    ).catch(() => ({ rows: [] }));

    // Certificados obtenidos
    const { rows: certificates } = await neonQuery(
      `SELECT * FROM certificados_cms
        WHERE LOWER(usuario_correo) = LOWER($1)
        ORDER BY fecha_emision DESC;`,
      [authUser.email]
    ).catch(() => ({ rows: [] }));

    // Puntos totales acreditados en entregas CMS
    const { rows: evalStats } = await neonQuery(
      `SELECT COUNT(*) FILTER (WHERE estado IN ('completado', 'aprobado'))::int AS unidades_completadas,
              COALESCE(SUM(CASE WHEN estado IN ('completado', 'aprobado') THEN puntos_obtenidos ELSE 0 END), 0)::int AS puntos_totales
         FROM entregas_evaluaciones_cms
        WHERE LOWER(usuario_correo) = LOWER($1);`,
      [authUser.email]
    ).catch(() => ({ rows: [{ unidades_completadas: 0, puntos_totales: 0 }] }));

    return NextResponse.json({
      profile: user,
      enrollments,
      certificates,
      stats: {
        unidades_completadas: Number(evalStats[0]?.unidades_completadas || 0),
        puntos_totales: Math.max(Number(user.xp || 0), Number(evalStats[0]?.puntos_totales || 0)),
        cursos_inscritos: enrollments.length,
        cursos_completados: enrollments.filter((e: any) => e.completado || Number(e.progreso_porcentaje) >= 100).length,
        certificados_emitidos: certificates.length,
      },
    });
  } catch (error: any) {
    console.error('Profile GET error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al cargar el perfil.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json({ detail: 'Debes iniciar sesión.' }, { status: 401 });
    }

    const body = await request.json();
    const nombres = String(body.nombres || '').trim().slice(0, 50);
    const apellido1 = String(body.apellido1 || '').trim().slice(0, 50);
    const apellido2 = String(body.apellido2 || '').trim().slice(0, 50) || null;
    const biografia = String(body.biografia || '').trim().slice(0, 500);
    const avatarUrl = typeof body.avatar_url === 'string' ? body.avatar_url.trim() : undefined;

    if (!nombres) {
      return NextResponse.json({ detail: 'El nombre es obligatorio.' }, { status: 400 });
    }

    // Asegurar que avatar_url soporte DataURL si sube foto desde su equipo
    await neonQuery(`ALTER TABLE usuarios ALTER COLUMN avatar_url TYPE TEXT;`).catch(() => {});

    const { rows: updated } = await neonQuery(
      `UPDATE usuarios
          SET nombres = $1,
              apellido1 = COALESCE(NULLIF($2, ''), apellido1),
              apellido2 = $3,
              biografia = $4,
              avatar_url = COALESCE($5, avatar_url),
              actualizado_en = NOW()
        WHERE LOWER(correo) = LOWER($6)
        RETURNING id, nombres, apellido1, apellido2, nombre_usuario, correo, xp, nivel, biografia, avatar_url, rol;`,
      [nombres, apellido1, apellido2, biografia, avatarUrl ?? null, authUser.email]
    );

    const fullName = [nombres, apellido1, apellido2].filter(Boolean).join(' ').trim();

    // Actualizar también nombre visible en inscripciones y certificados del usuario
    if (fullName) {
      await neonQuery(
        `UPDATE inscripciones_curso_cms SET usuario_nombre = $1 WHERE LOWER(usuario_correo) = LOWER($2);`,
        [fullName, authUser.email]
      ).catch(() => {});
      await neonQuery(
        `UPDATE certificados_cms SET usuario_nombre = $1 WHERE LOWER(usuario_correo) = LOWER($2);`,
        [fullName, authUser.email]
      ).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      profile: updated[0] || {
        nombres,
        apellido1,
        apellido2,
        biografia,
        avatar_url: avatarUrl,
        correo: authUser.email,
        nombre_usuario: authUser.username,
        rol: authUser.role,
      },
    });
  } catch (error: any) {
    console.error('Profile PATCH error:', error);
    return NextResponse.json(
      { detail: error.message || 'No se pudo actualizar el perfil.' },
      { status: 500 }
    );
  }
}
