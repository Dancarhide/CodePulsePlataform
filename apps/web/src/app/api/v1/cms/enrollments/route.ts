import { NextResponse } from 'next/server';
import { neonQuery, getAuthUser, isStaffUser } from '../../auth/_db';

let enrollmentSchemaReady = false;

async function ensureEnrollmentSchema() {
  if (enrollmentSchemaReady) return;
  try {
    await neonQuery(`
      CREATE TABLE IF NOT EXISTS inscripciones_curso_cms (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        curso_slug VARCHAR(150) NOT NULL,
        curso_id UUID,
        usuario_correo VARCHAR(255) NOT NULL,
        usuario_nombre VARCHAR(150),
        progreso_porcentaje FLOAT DEFAULT 0,
        completado BOOLEAN DEFAULT FALSE,
        ultima_unidad_clave VARCHAR(120),
        bloques_resueltos JSONB DEFAULT '{}'::jsonb,
        tiempos_video JSONB DEFAULT '{}'::jsonb,
        marcadores_unidades JSONB DEFAULT '[]'::jsonb,
        fecha_inicio TIMESTAMPTZ DEFAULT NOW(),
        fecha_completado TIMESTAMPTZ,
        actualizado_en TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(curso_slug, usuario_correo)
      );
    `);
    await neonQuery(
      `ALTER TABLE inscripciones_curso_cms ADD COLUMN IF NOT EXISTS tiempos_video JSONB DEFAULT '{}'::jsonb;`
    ).catch(() => {});
    await neonQuery(
      `ALTER TABLE inscripciones_curso_cms ADD COLUMN IF NOT EXISTS marcadores_unidades JSONB DEFAULT '[]'::jsonb;`
    ).catch(() => {});
    enrollmentSchemaReady = true;
  } catch (err) {
    console.warn('Enrollment schema init warning:', err);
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

function parseArr(val: any): string[] {
  if (Array.isArray(val)) return val.map(String);
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export async function GET(request: Request) {
  try {
    await ensureEnrollmentSchema();
    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json({ detail: 'Debes iniciar sesión.' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const cursoSlug = searchParams.get('cursoSlug');

    if (cursoSlug) {
      const { rows } = await neonQuery(
        `SELECT * FROM inscripciones_curso_cms
          WHERE curso_slug = $1 AND LOWER(usuario_correo) = LOWER($2)
          LIMIT 1;`,
        [cursoSlug, authUser.email]
      );
      if (rows.length === 0) {
        return NextResponse.json({ enrolled: false, enrollment: null });
      }
      const row = rows[0];
      return NextResponse.json({
        enrolled: true,
        enrollment: {
          ...row,
          bloques_resueltos: parseObj(row.bloques_resueltos),
          tiempos_video: parseObj(row.tiempos_video),
          marcadores_unidades: parseArr(row.marcadores_unidades),
        },
      });
    }

    const { rows } = await neonQuery(
      `SELECT i.*,
              (SELECT folio FROM certificados_cms cert
                WHERE cert.curso_slug = i.curso_slug AND LOWER(cert.usuario_correo) = LOWER(i.usuario_correo)
                LIMIT 1) AS certificado_folio
         FROM inscripciones_curso_cms i
        WHERE LOWER(i.usuario_correo) = LOWER($1)
        ORDER BY i.actualizado_en DESC;`,
      [authUser.email]
    ).catch(async () => {
      // Si la tabla certificados_cms todavía no existe
      return neonQuery(
        `SELECT * FROM inscripciones_curso_cms
          WHERE LOWER(usuario_correo) = LOWER($1)
          ORDER BY actualizado_en DESC;`,
        [authUser.email]
      );
    });

    return NextResponse.json({
      enrollments: rows.map((r) => ({
        ...r,
        bloques_resueltos: parseObj(r.bloques_resueltos),
      })),
    });
  } catch (error: any) {
    console.error('Enrollments GET error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al consultar inscripciones.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    await ensureEnrollmentSchema();
    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json(
        { detail: 'Debes iniciar sesión para inscribirte en un curso.' },
        { status: 401 }
      );
    }

    const staff = isStaffUser(authUser);
    const body = await request.json();
    const cursoSlug = String(body.curso_slug || '').trim();
    const usuarioNombre = String(body.usuario_nombre || authUser.username || 'Estudiante');

    if (!cursoSlug) {
      return NextResponse.json({ detail: 'curso_slug es obligatorio.' }, { status: 400 });
    }

    const { rows: courseRows } = await neonQuery(
      `SELECT id, titulo, publicado, configuracion_curso
         FROM cursos
        WHERE slug = $1 AND eliminado_en IS NULL
        LIMIT 1;`,
      [cursoSlug]
    );

    if (courseRows.length === 0) {
      return NextResponse.json({ detail: 'Curso no encontrado.' }, { status: 404 });
    }

    const course = courseRows[0];
    const cfg = parseObj(course.configuracion_curso);
    const estadoCurso = cfg.estado_curso || (course.publicado ? 'publicado' : 'borrador');
    const inscripcionesAbiertas = cfg.inscripciones_abiertas !== false;

    // Verificar si ya está inscrito (permitir acceso si ya tenía inscripción previa)
    const { rows: existing } = await neonQuery(
      `SELECT * FROM inscripciones_curso_cms
        WHERE curso_slug = $1 AND LOWER(usuario_correo) = LOWER($2)
        LIMIT 1;`,
      [cursoSlug, authUser.email]
    );

    if (existing.length > 0) {
      return NextResponse.json({
        success: true,
        alreadyEnrolled: true,
        enrollment: {
          ...existing[0],
          bloques_resueltos: parseObj(existing[0].bloques_resueltos),
        },
      });
    }

    if (!staff) {
      if (estadoCurso !== 'publicado') {
        return NextResponse.json(
          { detail: 'Este curso no está disponible para inscripción en este momento.' },
          { status: 403 }
        );
      }
      if (!inscripcionesAbiertas) {
        return NextResponse.json(
          { detail: 'Las inscripciones para este curso se encuentran cerradas (cupo lleno).' },
          { status: 403 }
        );
      }
    }

    const { rows: created } = await neonQuery(
      `INSERT INTO inscripciones_curso_cms (curso_slug, curso_id, usuario_correo, usuario_nombre, progreso_porcentaje, completado)
       VALUES ($1, $2::uuid, LOWER($3), $4, 0, FALSE)
       ON CONFLICT (curso_slug, usuario_correo)
       DO UPDATE SET actualizado_en = NOW()
       RETURNING *;`,
      [cursoSlug, course.id, authUser.email, usuarioNombre]
    );

    // Sincronizar con tabla Prisma inscripciones si el usuario existe en usuarios
    const { rows: uRows } = await neonQuery(
      `SELECT id FROM usuarios WHERE LOWER(correo) = LOWER($1) LIMIT 1;`,
      [authUser.email]
    );
    if (uRows.length > 0) {
      await neonQuery(
        `INSERT INTO inscripciones (id_usuario, id_curso, progreso_porcentaje, completado)
         VALUES ($1::uuid, $2::uuid, 0, FALSE)
         ON CONFLICT (id_usuario, id_curso) DO NOTHING;`,
        [uRows[0].id, course.id]
      ).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      enrollment: {
        ...created[0],
        bloques_resueltos: parseObj(created[0].bloques_resueltos),
      },
    });
  } catch (error: any) {
    console.error('Enrollments POST error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al registrar inscripción.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    await ensureEnrollmentSchema();
    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json({ detail: 'Debes iniciar sesión.' }, { status: 401 });
    }

    const body = await request.json();
    const cursoSlug = String(body.curso_slug || '').trim();
    if (!cursoSlug) {
      return NextResponse.json({ detail: 'curso_slug es obligatorio.' }, { status: 400 });
    }

    const { rows: existing } = await neonQuery(
      `SELECT * FROM inscripciones_curso_cms
        WHERE curso_slug = $1 AND LOWER(usuario_correo) = LOWER($2)
        LIMIT 1;`,
      [cursoSlug, authUser.email]
    );

    const prevBloques = existing.length > 0 ? parseObj(existing[0].bloques_resueltos) : {};
    const mergedBloques =
      body.bloques_resueltos && typeof body.bloques_resueltos === 'object'
        ? { ...prevBloques, ...body.bloques_resueltos }
        : prevBloques;

    const prevTiempos = existing.length > 0 ? parseObj(existing[0].tiempos_video) : {};
    const mergedTiempos =
      body.tiempos_video && typeof body.tiempos_video === 'object'
        ? { ...prevTiempos, ...body.tiempos_video }
        : prevTiempos;

    const prevMarcadores = existing.length > 0 ? parseArr(existing[0].marcadores_unidades) : [];
    const nextMarcadores = Array.isArray(body.marcadores_unidades)
      ? Array.from(new Set(body.marcadores_unidades.map(String))).slice(0, 200)
      : prevMarcadores;

    const nextUnit =
      typeof body.ultima_unidad_clave === 'string' && body.ultima_unidad_clave.trim()
        ? body.ultima_unidad_clave.trim()
        : existing[0]?.ultima_unidad_clave || null;

    if (existing.length === 0) {
      const { rows: inserted } = await neonQuery(
        `INSERT INTO inscripciones_curso_cms (curso_slug, usuario_correo, usuario_nombre, ultima_unidad_clave, bloques_resueltos, tiempos_video, marcadores_unidades)
         VALUES ($1, LOWER($2), $3, $4, $5::jsonb, $6::jsonb, $7::jsonb)
         RETURNING *;`,
        [
          cursoSlug,
          authUser.email,
          authUser.username || 'Estudiante',
          nextUnit,
          JSON.stringify(mergedBloques),
          JSON.stringify(mergedTiempos),
          JSON.stringify(nextMarcadores),
        ]
      );
      return NextResponse.json({
        success: true,
        enrollment: {
          ...inserted[0],
          bloques_resueltos: parseObj(inserted[0].bloques_resueltos),
          tiempos_video: parseObj(inserted[0].tiempos_video),
          marcadores_unidades: parseArr(inserted[0].marcadores_unidades),
        },
      });
    }

    const { rows: updated } = await neonQuery(
      `UPDATE inscripciones_curso_cms
          SET ultima_unidad_clave = $1,
              bloques_resueltos = $2::jsonb,
              tiempos_video = $3::jsonb,
              marcadores_unidades = $4::jsonb,
              actualizado_en = NOW()
        WHERE curso_slug = $5 AND LOWER(usuario_correo) = LOWER($6)
        RETURNING *;`,
      [
        nextUnit,
        JSON.stringify(mergedBloques),
        JSON.stringify(mergedTiempos),
        JSON.stringify(nextMarcadores),
        cursoSlug,
        authUser.email,
      ]
    );

    return NextResponse.json({
      success: true,
      enrollment: {
        ...updated[0],
        bloques_resueltos: parseObj(updated[0].bloques_resueltos),
        tiempos_video: parseObj(updated[0].tiempos_video),
        marcadores_unidades: parseArr(updated[0].marcadores_unidades),
      },
    });
  } catch (error: any) {
    console.error('Enrollments PATCH error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al actualizar estado del curso.' },
      { status: 500 }
    );
  }
}
