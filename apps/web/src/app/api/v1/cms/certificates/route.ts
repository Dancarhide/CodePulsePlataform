import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { neonQuery, getAuthUser, isStaffUser } from '../../auth/_db';
import { notifyUser } from '../../_notify';

let certSchemaReady = false;

async function ensureCertSchema() {
  if (certSchemaReady) return;
  try {
    await neonQuery(`
      CREATE TABLE IF NOT EXISTS certificados_cms (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        folio VARCHAR(100) UNIQUE NOT NULL,
        curso_slug VARCHAR(150) NOT NULL,
        curso_titulo VARCHAR(200) NOT NULL,
        categoria VARCHAR(100) DEFAULT 'Desarrollo de Software',
        nivel VARCHAR(40) DEFAULT 'intermedio',
        usuario_correo VARCHAR(255) NOT NULL,
        usuario_nombre VARCHAR(180) NOT NULL,
        instructor_nombre VARCHAR(160) DEFAULT 'Equipo Ingeniería CodePulse',
        instructor_rol VARCHAR(160) DEFAULT 'Arquitectura & Desarrollo',
        horas_curriculares INT DEFAULT 0,
        porcentaje_obtenido FLOAT DEFAULT 100,
        fecha_emision TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(curso_slug, usuario_correo)
      );
    `);
    certSchemaReady = true;
  } catch (err) {
    console.warn('Cert schema warning:', err);
  }
}

function parseObj(val: any): Record<string, any> {
  if (val && typeof val === 'object' && !Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

export async function GET(request: Request) {
  try {
    await ensureCertSchema();
    const { searchParams } = new URL(request.url);
    const folio = searchParams.get('folio');
    const cursoSlug = searchParams.get('cursoSlug');

    // Verificación pública por folio (sin requerir sesión)
    if (folio) {
      const { rows } = await neonQuery(
        `SELECT * FROM certificados_cms WHERE folio = $1 LIMIT 1;`,
        [folio.trim()]
      );
      if (rows.length === 0) {
        return NextResponse.json(
          { valid: false, detail: 'Folio de certificado no encontrado.' },
          { status: 404 }
        );
      }
      return NextResponse.json({ valid: true, certificate: rows[0] });
    }

    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json({ detail: 'Debes iniciar sesión.' }, { status: 401 });
    }

    if (cursoSlug) {
      const { rows } = await neonQuery(
        `SELECT * FROM certificados_cms
          WHERE curso_slug = $1 AND LOWER(usuario_correo) = LOWER($2)
          LIMIT 1;`,
        [cursoSlug, authUser.email]
      );
      return NextResponse.json({ certificate: rows[0] || null });
    }

    const { rows } = await neonQuery(
      `SELECT * FROM certificados_cms
        WHERE LOWER(usuario_correo) = LOWER($1)
        ORDER BY fecha_emision DESC;`,
      [authUser.email]
    );
    return NextResponse.json({ certificates: rows });
  } catch (error: any) {
    console.error('Certificates GET error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al consultar certificados.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    await ensureCertSchema();
    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json(
        { detail: 'Debes iniciar sesión para emitir un certificado.' },
        { status: 401 }
      );
    }

    const staff = isStaffUser(authUser);
    const body = await request.json();
    const cursoSlug = String(body.curso_slug || '').trim();
    const requestedName = String(body.usuario_nombre || '').trim();

    if (!cursoSlug) {
      return NextResponse.json({ detail: 'curso_slug es requerido.' }, { status: 400 });
    }

    // Buscar si ya existe un certificado emitido
    const { rows: existing } = await neonQuery(
      `SELECT * FROM certificados_cms
        WHERE curso_slug = $1 AND LOWER(usuario_correo) = LOWER($2)
        LIMIT 1;`,
      [cursoSlug, authUser.email]
    );
    if (existing.length > 0) {
      return NextResponse.json({ success: true, certificate: existing[0] });
    }

    // Obtener configuración y puntos totales del curso
    const { rows: courseRows } = await neonQuery(
      `SELECT c.id, c.titulo, c.categoria, c.nivel, c.configuracion_curso,
              (SELECT COALESCE(SUM(COALESCE(l.peso_puntos, 10)), 0)::int
                 FROM lecciones l
                 INNER JOIN modulos m ON m.id = l.id_modulo
                WHERE m.id_curso = c.id) AS total_puntos,
              (SELECT COALESCE(SUM(COALESCE(l.duracion_estimada_minutos, 10)), 0)::int
                 FROM lecciones l
                 INNER JOIN modulos m ON m.id = l.id_modulo
                WHERE m.id_curso = c.id) AS total_minutos
         FROM cursos c
        WHERE c.slug = $1 AND c.eliminado_en IS NULL
        LIMIT 1;`,
      [cursoSlug]
    );

    if (courseRows.length === 0) {
      return NextResponse.json({ detail: 'Curso no encontrado.' }, { status: 404 });
    }

    const course = courseRows[0];
    const cfg = parseObj(course.configuracion_curso);
    const otorgaCertificado = cfg.otorga_certificado !== false;
    const minPercent = Number(cfg.porcentaje_minimo_certificado) || 100;

    if (!otorgaCertificado) {
      return NextResponse.json(
        { detail: 'Este curso no emite certificado oficial.' },
        { status: 403 }
      );
    }

    const totalPoints = Math.max(1, Number(course.total_puntos) || 0);
    const { rows: earnedRows } = await neonQuery(
      `SELECT COALESCE(SUM(puntos_obtenidos), 0)::float AS earned
         FROM entregas_evaluaciones_cms
        WHERE curso_slug = $1
          AND LOWER(usuario_correo) = LOWER($2)
          AND estado IN ('completado', 'aprobado');`,
      [cursoSlug, authUser.email]
    );
    const earned = Number(earnedRows[0]?.earned || 0);
    const progressPct = Math.min(100, Math.round((earned / totalPoints) * 100));

    if (!staff && progressPct < minPercent) {
      return NextResponse.json(
        {
          detail: `Necesitas al menos ${minPercent}% de progreso ponderado para obtener el certificado (actual: ${progressPct}%).`,
        },
        { status: 403 }
      );
    }

    // Buscar nombre completo real del usuario si existe en la tabla usuarios
    let fullName = requestedName || authUser.username || 'Estudiante CodePulse';
    const { rows: uRows } = await neonQuery(
      `SELECT id, nombres, apellido1, apellido2 FROM usuarios WHERE LOWER(correo) = LOWER($1) LIMIT 1;`,
      [authUser.email]
    );
    if (uRows.length > 0) {
      const u = uRows[0];
      const composed = [u.nombres, u.apellido1, u.apellido2].filter(Boolean).join(' ').trim();
      if (composed) fullName = composed;
    }

    const year = new Date().getFullYear();
    const randomHex = crypto.randomBytes(4).toString('hex').toUpperCase();
    const folio = `CP-${year}-${randomHex}`;
    const horas =
      Number(cfg.horas_curriculares) > 0
        ? Number(cfg.horas_curriculares)
        : Math.max(1, Math.round((Number(course.total_minutos) || 60) / 60));

    const { rows: inserted } = await neonQuery(
      `INSERT INTO certificados_cms (
         folio, curso_slug, curso_titulo, categoria, nivel,
         usuario_correo, usuario_nombre, instructor_nombre, instructor_rol,
         horas_curriculares, porcentaje_obtenido
       )
       VALUES ($1, $2, $3, $4, $5, LOWER($6), $7, $8, $9, $10, $11)
       RETURNING *;`,
      [
        folio,
        cursoSlug,
        course.titulo,
        course.categoria || 'Desarrollo de Software',
        course.nivel || 'intermedio',
        authUser.email,
        fullName,
        cfg.instructor_nombre || 'Equipo Ingeniería CodePulse',
        cfg.instructor_rol || 'Arquitectura & Desarrollo',
        horas,
        progressPct,
      ]
    );

    // Sincronizar con tabla constancias de Prisma si existe inscripción
    if (uRows.length > 0) {
      const { rows: inscRows } = await neonQuery(
        `SELECT id FROM inscripciones WHERE id_usuario = $1::uuid AND id_curso = $2::uuid LIMIT 1;`,
        [uRows[0].id, course.id]
      ).catch(() => ({ rows: [] }));

      if (inscRows.length > 0) {
        await neonQuery(
          `INSERT INTO constancias (id_inscripcion, folio_constancia, codigo_qr_link)
           VALUES ($1::uuid, $2, $3)
           ON CONFLICT (id_inscripcion) DO NOTHING;`,
          [inscRows[0].id, folio, `/certificados/${folio}`]
        ).catch(() => {});
      }
    }

    await notifyUser({
      toEmail: authUser.email,
      tipo: 'certificate',
      titulo: `Certificado emitido: ${course.titulo}`,
      mensaje: `Felicidades ${fullName}, ya tienes tu diploma oficial con folio ${folio}. Puedes descargarlo o añadirlo a LinkedIn.`,
      enlace: `/certificados/${folio}`,
      sendEmail: true,
    });

    return NextResponse.json({ success: true, certificate: inserted[0] });
  } catch (error: any) {
    console.error('Certificates POST error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al emitir certificado.' },
      { status: 500 }
    );
  }
}
