import { NextResponse } from 'next/server';
import { neonQuery, getAuthUser, isStaffUser } from '../../auth/_db';
import { notifyUser } from '../../_notify';

let communitySchemaReady = false;

async function ensureCommunitySchema() {
  if (communitySchemaReady) return;
  try {
    await neonQuery(`
      CREATE TABLE IF NOT EXISTS comentarios_leccion_cms (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        curso_slug VARCHAR(150) NOT NULL,
        unidad_clave VARCHAR(120) NOT NULL,
        usuario_correo VARCHAR(255) NOT NULL,
        usuario_nombre VARCHAR(150) NOT NULL,
        usuario_rol VARCHAR(30) DEFAULT 'estudiante',
        contenido TEXT NOT NULL,
        creado_en TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    await neonQuery(`
      CREATE TABLE IF NOT EXISTS notas_estudiante_cms (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        curso_slug VARCHAR(150) NOT NULL,
        unidad_clave VARCHAR(120) NOT NULL,
        usuario_correo VARCHAR(255) NOT NULL,
        contenido TEXT DEFAULT '',
        actualizado_en TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(curso_slug, unidad_clave, usuario_correo)
      );
    `);
    await neonQuery(`
      CREATE TABLE IF NOT EXISTS resenas_curso_cms (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        curso_slug VARCHAR(150) NOT NULL,
        usuario_correo VARCHAR(255) NOT NULL,
        usuario_nombre VARCHAR(150),
        calificacion INT NOT NULL CHECK (calificacion >= 1 AND calificacion <= 5),
        comentario TEXT DEFAULT '',
        creado_en TIMESTAMPTZ DEFAULT NOW(),
        actualizado_en TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(curso_slug, usuario_correo)
      );
    `);
    communitySchemaReady = true;
  } catch (err) {
    console.warn('Community schema warning:', err);
  }
}

export async function GET(request: Request) {
  try {
    await ensureCommunitySchema();
    const authUser = getAuthUser(request);
    const { searchParams } = new URL(request.url);
    const cursoSlug = searchParams.get('cursoSlug');
    const unidadClave = searchParams.get('unidadClave');
    const allNotes = searchParams.get('allNotes') === 'true';

    if (!cursoSlug) {
      return NextResponse.json({ detail: 'cursoSlug es requerido.' }, { status: 400 });
    }

    if (allNotes) {
      if (!authUser) {
        return NextResponse.json({ notes: [] }, { status: 200 });
      }
      const { rows: allNoteRows } = await neonQuery(
        `SELECT unidad_clave, contenido, actualizado_en
           FROM notas_estudiante_cms
          WHERE curso_slug = $1
            AND LOWER(usuario_correo) = LOWER($2)
            AND TRIM(COALESCE(contenido, '')) <> ''
          ORDER BY actualizado_en ASC;`,
        [cursoSlug, authUser.email]
      );
      return NextResponse.json({ notes: allNoteRows });
    }

    const { rows: reviews } = await neonQuery(
      `SELECT id, usuario_nombre, usuario_correo, calificacion, comentario, creado_en, actualizado_en
         FROM resenas_curso_cms
        WHERE curso_slug = $1
        ORDER BY actualizado_en DESC
        LIMIT 50;`,
      [cursoSlug]
    );

    const avgRating =
      reviews.length > 0
        ? Number(
            (
              reviews.reduce((sum, r) => sum + Number(r.calificacion || 0), 0) / reviews.length
            ).toFixed(1)
          )
        : 0;

    let comments: any[] = [];
    let note = '';

    if (unidadClave) {
      const { rows: commentRows } = await neonQuery(
        `SELECT * FROM comentarios_leccion_cms
          WHERE curso_slug = $1 AND unidad_clave = $2
          ORDER BY creado_en ASC
          LIMIT 100;`,
        [cursoSlug, unidadClave]
      );
      comments = commentRows;

      if (authUser) {
        const { rows: noteRows } = await neonQuery(
          `SELECT contenido FROM notas_estudiante_cms
            WHERE curso_slug = $1 AND unidad_clave = $2 AND LOWER(usuario_correo) = LOWER($3)
            LIMIT 1;`,
          [cursoSlug, unidadClave, authUser.email]
        );
        note = noteRows[0]?.contenido || '';
      }
    }

    const myReview = authUser
      ? reviews.find((r) => String(r.usuario_correo).toLowerCase() === authUser.email.toLowerCase()) ||
        null
      : null;

    return NextResponse.json({
      comments,
      note,
      reviews,
      avgRating,
      totalReviews: reviews.length,
      myReview,
    });
  } catch (error: any) {
    console.error('Community GET error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al cargar datos de comunidad.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    await ensureCommunitySchema();
    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json({ detail: 'Debes iniciar sesión.' }, { status: 401 });
    }

    const body = await request.json();
    const { type, curso_slug, unidad_clave, contenido, calificacion, usuario_nombre } = body;

    if (!curso_slug) {
      return NextResponse.json({ detail: 'curso_slug es obligatorio.' }, { status: 400 });
    }

    const displayName = String(usuario_nombre || authUser.username || 'Estudiante').slice(0, 140);

    if (type === 'comment') {
      const text = String(contenido || '').trim();
      if (!unidad_clave || text.length < 2) {
        return NextResponse.json(
          { detail: 'Escribe un comentario o duda de al menos 2 caracteres.' },
          { status: 400 }
        );
      }
      const { rows } = await neonQuery(
        `INSERT INTO comentarios_leccion_cms (curso_slug, unidad_clave, usuario_correo, usuario_nombre, usuario_rol, contenido)
         VALUES ($1, $2, LOWER($3), $4, $5, $6)
         RETURNING *;`,
        [curso_slug, unidad_clave, authUser.email, displayName, authUser.role, text.slice(0, 2000)]
      );

      // Si un instructor o admin responde desde el aula, notificar a los estudiantes de esa clase
      if (isStaffUser(authUser)) {
        try {
          const { rows: studentRows } = await neonQuery(
            `SELECT DISTINCT LOWER(usuario_correo) AS correo
               FROM comentarios_leccion_cms
              WHERE curso_slug = $1
                AND unidad_clave = $2
                AND LOWER(usuario_correo) <> LOWER($3)
                AND COALESCE(usuario_rol, 'estudiante') NOT IN ('admin', 'instructor')
              LIMIT 20;`,
            [curso_slug, unidad_clave, authUser.email]
          );
          await Promise.all(
            studentRows.map((s) =>
              notifyUser({
                toEmail: s.correo,
                tipo: 'qa_reply',
                titulo: `${displayName} respondió en tu clase`,
                mensaje: text.slice(0, 240),
                enlace: `/cursos/${curso_slug}`,
                sendEmail: true,
              })
            )
          );
        } catch {
          // silencioso
        }
      }

      return NextResponse.json({ success: true, comment: rows[0] });
    }

    if (type === 'note') {
      if (!unidad_clave) {
        return NextResponse.json({ detail: 'unidad_clave requerida.' }, { status: 400 });
      }
      const text = String(contenido || '').slice(0, 10000);
      const { rows } = await neonQuery(
        `INSERT INTO notas_estudiante_cms (curso_slug, unidad_clave, usuario_correo, contenido, actualizado_en)
         VALUES ($1, $2, LOWER($3), $4, NOW())
         ON CONFLICT (curso_slug, unidad_clave, usuario_correo)
         DO UPDATE SET contenido = EXCLUDED.contenido, actualizado_en = NOW()
         RETURNING *;`,
        [curso_slug, unidad_clave, authUser.email, text]
      );
      return NextResponse.json({ success: true, note: rows[0] });
    }

    if (type === 'review') {
      const rating = Math.max(1, Math.min(5, Math.round(Number(calificacion) || 5)));
      const text = String(contenido || '').trim().slice(0, 1500);
      const { rows } = await neonQuery(
        `INSERT INTO resenas_curso_cms (curso_slug, usuario_correo, usuario_nombre, calificacion, comentario, actualizado_en)
         VALUES ($1, LOWER($2), $3, $4, $5, NOW())
         ON CONFLICT (curso_slug, usuario_correo)
         DO UPDATE SET
           usuario_nombre = EXCLUDED.usuario_nombre,
           calificacion = EXCLUDED.calificacion,
           comentario = EXCLUDED.comentario,
           actualizado_en = NOW()
         RETURNING *;`,
        [curso_slug, authUser.email, displayName, rating, text]
      );
      return NextResponse.json({ success: true, review: rows[0] });
    }

    return NextResponse.json({ detail: 'Tipo de acción no soportado.' }, { status: 400 });
  } catch (error: any) {
    console.error('Community POST error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al guardar publicación.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    await ensureCommunitySchema();
    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json({ detail: 'Debes iniciar sesión.' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ detail: 'ID requerido.' }, { status: 400 });
    }

    const staff = isStaffUser(authUser);
    if (staff) {
      await neonQuery(`DELETE FROM comentarios_leccion_cms WHERE id = $1::uuid;`, [id]);
    } else {
      await neonQuery(
        `DELETE FROM comentarios_leccion_cms WHERE id = $1::uuid AND LOWER(usuario_correo) = LOWER($2);`,
        [id, authUser.email]
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Community DELETE error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al eliminar comentario.' },
      { status: 500 }
    );
  }
}
