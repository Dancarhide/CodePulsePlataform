import { NextResponse } from 'next/server';
import { neonQuery, getAuthUser, isStaffUser } from '../../auth/_db';
import { notifyUser } from '../../_notify';

let evalTableReady = false;

async function ensureEvalSchema() {
  if (evalTableReady) return;
  try {
    await neonQuery(`
      CREATE TABLE IF NOT EXISTS entregas_evaluaciones_cms (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        curso_slug VARCHAR(150) NOT NULL,
        curso_titulo VARCHAR(200),
        unidad_clave VARCHAR(120) NOT NULL,
        unidad_titulo VARCHAR(200) NOT NULL,
        tipo_unidad VARCHAR(30) NOT NULL DEFAULT 'leccion',
        usuario_correo VARCHAR(255) NOT NULL,
        usuario_nombre VARCHAR(150),
        estado VARCHAR(35) NOT NULL DEFAULT 'completado',
        calificacion FLOAT DEFAULT 100,
        puntos_peso INT DEFAULT 10,
        puntos_obtenidos FLOAT DEFAULT 10,
        intentos INT DEFAULT 1,
        payload_entrega JSONB DEFAULT '{}'::jsonb,
        retroalimentacion TEXT,
        creado_en TIMESTAMPTZ DEFAULT NOW(),
        actualizado_en TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(curso_slug, unidad_clave, usuario_correo)
      );
    `);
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
        fecha_inicio TIMESTAMPTZ DEFAULT NOW(),
        fecha_completado TIMESTAMPTZ,
        actualizado_en TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(curso_slug, usuario_correo)
      );
    `);
    evalTableReady = true;
  } catch (err) {
    console.warn('Eval schema init warning:', err);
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

function evaluateExamQuestionServer(q: any, ans: any): boolean {
  if (q.kind === 'single' || q.kind === 'boolean') {
    return ans !== undefined && ans !== null && Number(ans) === Number(q.correctIndex ?? 0);
  }
  if (q.kind === 'multiple') {
    const expected = [...(q.correctIndices || [])].map(Number).sort((a, b) => a - b).join(',');
    const given = Array.isArray(ans)
      ? [...ans].map(Number).sort((a, b) => a - b).join(',')
      : '';
    return expected.length > 0 && expected === given;
  }
  if (q.kind === 'command') {
    return (
      String(ans || '').trim().toLowerCase() ===
      String(q.expectedCommand || '').trim().toLowerCase()
    );
  }
  return false;
}

async function syncEnrollmentProgress(cursoSlug: string, usuarioCorreo: string, usuarioNombre: string) {
  try {
    const { rows: courseRows } = await neonQuery(
      `SELECT c.id,
              (SELECT COALESCE(SUM(COALESCE(l.peso_puntos, 10)), 0)::int
                 FROM lecciones l
                 INNER JOIN modulos m ON m.id = l.id_modulo
                WHERE m.id_curso = c.id) AS total_puntos
         FROM cursos c
        WHERE c.slug = $1 AND c.eliminado_en IS NULL
        LIMIT 1;`,
      [cursoSlug]
    );
    if (courseRows.length === 0) return;

    const courseId = String(courseRows[0].id);
    const totalPoints = Math.max(1, Number(courseRows[0].total_puntos) || 0);

    const { rows: earnedRows } = await neonQuery(
      `SELECT COALESCE(SUM(puntos_obtenidos), 0)::float AS earned
         FROM entregas_evaluaciones_cms
        WHERE curso_slug = $1
          AND LOWER(usuario_correo) = LOWER($2)
          AND estado IN ('completado', 'aprobado');`,
      [cursoSlug, usuarioCorreo]
    );
    const earned = Number(earnedRows[0]?.earned || 0);
    const pct = Math.min(100, Math.round((earned / totalPoints) * 100));
    const completed = pct >= 100;

    await neonQuery(
      `INSERT INTO inscripciones_curso_cms (curso_slug, curso_id, usuario_correo, usuario_nombre, progreso_porcentaje, completado, fecha_completado, actualizado_en)
       VALUES ($1, $2::uuid, LOWER($3), $4, $5, $6, CASE WHEN $6 THEN NOW() ELSE NULL END, NOW())
       ON CONFLICT (curso_slug, usuario_correo)
       DO UPDATE SET
         progreso_porcentaje = $5,
         completado = $6,
         fecha_completado = COALESCE(inscripciones_curso_cms.fecha_completado, CASE WHEN $6 THEN NOW() ELSE NULL END),
         actualizado_en = NOW();`,
      [cursoSlug, courseId, usuarioCorreo, usuarioNombre, pct, completed]
    );

    // Sincronizar también tabla Prisma inscripciones si el usuario tiene UUID registrado
    const { rows: uRows } = await neonQuery(
      `SELECT id FROM usuarios WHERE LOWER(correo) = LOWER($1) LIMIT 1;`,
      [usuarioCorreo]
    );
    if (uRows.length > 0) {
      await neonQuery(
        `INSERT INTO inscripciones (id_usuario, id_curso, progreso_porcentaje, completado, fecha_completado)
         VALUES ($1::uuid, $2::uuid, $3, $4, CASE WHEN $4 THEN NOW() ELSE NULL END)
         ON CONFLICT (id_usuario, id_curso)
         DO UPDATE SET
           progreso_porcentaje = $3,
           completado = $4,
           fecha_completado = COALESCE(inscripciones.fecha_completado, CASE WHEN $4 THEN NOW() ELSE NULL END);`,
        [uRows[0].id, courseId, pct, completed]
      ).catch(() => {});
    }
  } catch (err) {
    console.warn('Sync enrollment progress warning:', err);
  }
}

export async function GET(request: Request) {
  try {
    await ensureEvalSchema();
    const authUser = getAuthUser(request);
    const staff = isStaffUser(authUser);

    const { searchParams } = new URL(request.url);
    const isAdmin = searchParams.get('admin') === 'true';
    const isSummary = searchParams.get('summary') === 'true';
    const cursoSlug = searchParams.get('cursoSlug');
    const correoParam = searchParams.get('correo');

    if (isAdmin) {
      if (!staff) {
        return NextResponse.json(
          { detail: 'Requiere permisos de administrador o instructor.' },
          { status: authUser ? 403 : 401 }
        );
      }
      const { rows } = await neonQuery(
        `SELECT *
           FROM entregas_evaluaciones_cms
          WHERE tipo_unidad IN ('laboratorio', 'examen')
          ORDER BY
            CASE WHEN estado = 'pendiente_revision' THEN 0 ELSE 1 END ASC,
            actualizado_en DESC
          LIMIT 200;`
      );
      return NextResponse.json({ submissions: rows });
    }

    if (!authUser) {
      return NextResponse.json({ detail: 'Debes iniciar sesión.' }, { status: 401 });
    }

    const effectiveEmail = staff && correoParam ? correoParam : authUser.email;

    if (isSummary) {
      const { rows } = await neonQuery(
        `SELECT curso_slug,
                COALESCE(SUM(CASE WHEN estado IN ('completado', 'aprobado') THEN puntos_obtenidos ELSE 0 END), 0)::float AS puntos_obtenidos,
                COUNT(*) FILTER (WHERE estado IN ('completado', 'aprobado'))::int AS unidades_completadas,
                MAX(actualizado_en) AS ultima_actividad
           FROM entregas_evaluaciones_cms
          WHERE LOWER(usuario_correo) = LOWER($1)
          GROUP BY curso_slug;`,
        [effectiveEmail]
      );
      return NextResponse.json({ summary: rows });
    }

    if (!cursoSlug) {
      return NextResponse.json({ records: [] });
    }

    const { rows } = await neonQuery(
      `SELECT *
         FROM entregas_evaluaciones_cms
        WHERE curso_slug = $1 AND LOWER(usuario_correo) = LOWER($2);`,
      [cursoSlug, effectiveEmail]
    );

    return NextResponse.json({ records: rows });
  } catch (error: any) {
    console.error('Evaluations GET error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al consultar progreso.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    await ensureEvalSchema();
    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json(
        { detail: 'Debes iniciar sesión para registrar entregas y progreso.' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const {
      curso_slug,
      curso_titulo = '',
      unidad_clave,
      unidad_titulo = 'Unidad',
      tipo_unidad = 'leccion',
      usuario_nombre = '',
      estado = 'completado',
      calificacion = 100,
      puntos_peso = 10,
      payload_entrega = {},
    } = body;

    const effectiveEmail = authUser.email;
    const effectiveName = usuario_nombre || authUser.username || 'Estudiante';

    if (!curso_slug || !unidad_clave) {
      return NextResponse.json(
        { detail: 'Faltan identificadores de curso o unidad.' },
        { status: 400 }
      );
    }

    // Obtener definición autoritativa de la lección/unidad desde Neon
    const { rows: unitRows } = await neonQuery(
      `SELECT l.id, l.titulo, l.formato_unidad, l.tipo, l.peso_puntos, l.configuracion_actividad, c.titulo AS c_titulo
         FROM lecciones l
         INNER JOIN modulos m ON m.id = l.id_modulo
         INNER JOIN cursos c ON c.id = m.id_curso
        WHERE c.slug = $1
          AND (l.clave_estable = $2 OR l.id::text = $2)
          AND c.eliminado_en IS NULL
        LIMIT 1;`,
      [curso_slug, unidad_clave]
    );

    const dbUnit = unitRows[0] || null;
    const resolvedFormat = dbUnit
      ? dbUnit.formato_unidad || (dbUnit.tipo === 'examen' ? 'examen' : 'leccion')
      : tipo_unidad;
    const pesoNum = dbUnit
      ? Math.max(
          1,
          Number(dbUnit.peso_puntos) ||
            (resolvedFormat === 'examen' ? 50 : resolvedFormat === 'laboratorio' ? 30 : 10)
        )
      : Math.max(1, Number(puntos_peso) || 10);
    const resolvedCourseTitle = dbUnit?.c_titulo || curso_titulo || curso_slug;
    const resolvedUnitTitle = dbUnit?.titulo || unidad_titulo || 'Unidad';

    // Desmarcar lección normal
    if (estado === 'no_completado' && resolvedFormat === 'leccion') {
      await neonQuery(
        `DELETE FROM entregas_evaluaciones_cms
          WHERE curso_slug = $1 AND unidad_clave = $2 AND LOWER(usuario_correo) = LOWER($3);`,
        [curso_slug, unidad_clave, effectiveEmail]
      );
      await syncEnrollmentProgress(curso_slug, effectiveEmail, effectiveName);
      return NextResponse.json({ success: true, removed: true });
    }

    const { rows: existing } = await neonQuery(
      `SELECT id, intentos, puntos_obtenidos, estado, calificacion
         FROM entregas_evaluaciones_cms
        WHERE curso_slug = $1 AND unidad_clave = $2 AND LOWER(usuario_correo) = LOWER($3)
        LIMIT 1;`,
      [curso_slug, unidad_clave, effectiveEmail]
    );
    const prev = existing[0];
    const nextAttempts = prev ? Number(prev.intentos || 1) + 1 : 1;

    let computedEstado = estado;
    let computedCalif = Math.max(0, Math.min(100, Number(calificacion) || 0));
    let examReview: Array<{ id: string; ok: boolean; explanation?: string }> | undefined;

    // 1. CALIFICACIÓN AUTORITATIVA EN SERVIDOR PARA EXÁMENES
    if (resolvedFormat === 'examen') {
      const actCfg = parseObj(dbUnit?.configuracion_actividad);
      const examCfg = actCfg.exam;
      if (!examCfg || !Array.isArray(examCfg.preguntas)) {
        return NextResponse.json(
          { detail: 'Configuración de examen no encontrada en el servidor.' },
          { status: 400 }
        );
      }

      const maxAttempts = Number(examCfg.intentosMaximos || 0);
      if (
        maxAttempts > 0 &&
        prev &&
        Number(prev.intentos || 0) >= maxAttempts &&
        prev.estado !== 'aprobado'
      ) {
        return NextResponse.json(
          { detail: `Has alcanzado el límite de ${maxAttempts} intentos para este examen.` },
          { status: 403 }
        );
      }

      const answers = payload_entrega?.answers || {};
      let earnedQ = 0;
      let totalQ = 0;
      const reviewItems: Array<{ id: string; ok: boolean; explanation?: string }> = [];

      for (const q of examCfg.preguntas) {
        const pts = Number(q.puntos) || 10;
        totalQ += pts;
        const ok = evaluateExamQuestionServer(q, answers[q.id]);
        if (ok) earnedQ += pts;
        if (examCfg.mostrarRespuestasAlFinal !== false) {
          reviewItems.push({
            id: q.id,
            ok,
            explanation: q.explanation || '',
          });
        }
      }

      const notaMinima = Number(examCfg.notaMinima || 70);
      computedCalif = totalQ > 0 ? Math.round((earnedQ / totalQ) * 100) : 100;
      computedEstado = computedCalif >= notaMinima ? 'aprobado' : 'reprobado';
      examReview = reviewItems;
    }

    // 2. VALIDACIÓN EN SERVIDOR PARA LABORATORIOS
    if (resolvedFormat === 'laboratorio') {
      const actCfg = parseObj(dbUnit?.configuracion_actividad);
      const labCfg = actCfg.lab || {};
      if (estado === 'pendiente_revision' || labCfg.modoCalificacion === 'manual') {
        computedEstado = 'pendiente_revision';
        computedCalif = 0;
      } else {
        const code = String(payload_entrega?.code || '');
        const repoUrl = String(payload_entrega?.repoUrl || '');
        const minLen = Number(labCfg.longitudMinimaCodigo || 20);
        const tokens: string[] = Array.isArray(labCfg.tokensObligatorios)
          ? labCfg.tokensObligatorios
          : [];

        let ok = true;
        if (labCfg.pideCodigo !== false) {
          if (code.trim().length < minLen) ok = false;
          for (const tk of tokens) {
            if (!code.toLowerCase().includes(String(tk).toLowerCase())) {
              ok = false;
            }
          }
        }
        if (labCfg.pideRepoUrl && labCfg.pideCodigo === false && !repoUrl.trim().startsWith('http')) {
          ok = false;
        }
        computedEstado = ok ? 'aprobado' : 'reprobado';
        computedCalif = ok ? 100 : 0;
      }
    }

    const accredited = computedEstado === 'completado' || computedEstado === 'aprobado';
    const puntosObtenidos = accredited ? pesoNum : 0;

    // Conservar mejor calificación si ya había aprobado un examen
    const keepBestExam =
      prev &&
      resolvedFormat === 'examen' &&
      prev.estado === 'aprobado' &&
      Number(prev.calificacion || 0) >= computedCalif;

    const finalEstado = keepBestExam ? 'aprobado' : computedEstado;
    const finalCalif = keepBestExam ? Number(prev.calificacion) : computedCalif;
    const finalPuntos = keepBestExam ? pesoNum : puntosObtenidos;

    const { rows: saved } = await neonQuery(
      `INSERT INTO entregas_evaluaciones_cms (
         curso_slug, curso_titulo, unidad_clave, unidad_titulo, tipo_unidad,
         usuario_correo, usuario_nombre, estado, calificacion,
         puntos_peso, puntos_obtenidos, intentos, payload_entrega, actualizado_en
       )
       VALUES ($1, $2, $3, $4, $5, LOWER($6), $7, $8, $9, $10, $11, $12, $13::jsonb, NOW())
       ON CONFLICT (curso_slug, unidad_clave, usuario_correo)
       DO UPDATE SET
         curso_titulo = EXCLUDED.curso_titulo,
         unidad_titulo = EXCLUDED.unidad_titulo,
         tipo_unidad = EXCLUDED.tipo_unidad,
         usuario_nombre = EXCLUDED.usuario_nombre,
         estado = EXCLUDED.estado,
         calificacion = EXCLUDED.calificacion,
         puntos_peso = EXCLUDED.puntos_peso,
         puntos_obtenidos = EXCLUDED.puntos_obtenidos,
         intentos = $12,
         payload_entrega = EXCLUDED.payload_entrega,
         actualizado_en = NOW()
       RETURNING *;`,
      [
        curso_slug,
        resolvedCourseTitle,
        unidad_clave,
        resolvedUnitTitle,
        resolvedFormat,
        effectiveEmail,
        effectiveName,
        finalEstado,
        finalCalif,
        pesoNum,
        finalPuntos,
        nextAttempts,
        JSON.stringify(payload_entrega || {}),
      ]
    );

    if (accredited && (!prev || Number(prev.puntos_obtenidos || 0) === 0)) {
      await neonQuery(
        `UPDATE usuarios SET xp = COALESCE(xp, 0) + $1 WHERE LOWER(correo) = LOWER($2);`,
        [pesoNum, effectiveEmail]
      ).catch(() => {});
    }

    await syncEnrollmentProgress(curso_slug, effectiveEmail, effectiveName);

    return NextResponse.json({
      success: true,
      record: saved[0],
      score: computedCalif,
      passed: computedEstado === 'aprobado' || computedEstado === 'completado',
      review: examReview,
    });
  } catch (error: any) {
    console.error('Evaluations POST error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al guardar entrega/progreso.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const authUser = getAuthUser(request);
    if (!isStaffUser(authUser)) {
      return NextResponse.json(
        { detail: 'Solo instructores o administradores pueden calificar entregas.' },
        { status: authUser ? 403 : 401 }
      );
    }

    await ensureEvalSchema();
    const body = await request.json();
    const { id, estado, calificacion, retroalimentacion } = body;

    if (!id || !['aprobado', 'rechazado', 'pendiente_revision'].includes(estado)) {
      return NextResponse.json(
        { detail: 'ID y estado válido requeridos.' },
        { status: 400 }
      );
    }

    const { rows: found } = await neonQuery(
      `SELECT * FROM entregas_evaluaciones_cms WHERE id = $1::uuid LIMIT 1;`,
      [id]
    );
    if (found.length === 0) {
      return NextResponse.json({ detail: 'Entrega no encontrada.' }, { status: 404 });
    }

    const current = found[0];
    const peso = Number(current.puntos_peso) || 30;
    const califNum = Math.max(0, Math.min(100, Number(calificacion ?? current.calificacion ?? 100)));
    const puntosObtenidos = estado === 'aprobado' ? peso : 0;

    const { rows: updated } = await neonQuery(
      `UPDATE entregas_evaluaciones_cms
          SET estado = $1,
              calificacion = $2,
              puntos_obtenidos = $3,
              retroalimentacion = $4,
              actualizado_en = NOW()
        WHERE id = $5::uuid
        RETURNING *;`,
      [estado, califNum, puntosObtenidos, retroalimentacion || '', id]
    );

    if (estado === 'aprobado' && Number(current.puntos_obtenidos || 0) === 0) {
      await neonQuery(
        `UPDATE usuarios SET xp = COALESCE(xp, 0) + $1 WHERE LOWER(correo) = LOWER($2);`,
        [peso, current.usuario_correo]
      ).catch(() => {});
    }

    await syncEnrollmentProgress(
      current.curso_slug,
      current.usuario_correo,
      current.usuario_nombre || 'Estudiante'
    );

    await notifyUser({
      toEmail: current.usuario_correo,
      tipo: 'lab_graded',
      titulo:
        estado === 'aprobado'
          ? `Actividad aprobada: ${current.unidad_titulo} (${califNum}%)`
          : `Revisión con ajustes: ${current.unidad_titulo}`,
      mensaje: retroalimentacion
        ? `Retroalimentación del instructor: ${retroalimentacion}`
        : estado === 'aprobado'
          ? `Tu entrega fue aprobada con ${califNum}% (+${peso} XP).`
          : 'El instructor solicitó ajustes en tu entrega. Revisa el aula para volver a enviarla.',
      enlace: `/cursos/${current.curso_slug}`,
      sendEmail: true,
    });

    return NextResponse.json({ success: true, record: updated[0] });
  } catch (error: any) {
    console.error('Evaluations PATCH error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al calificar entrega.' },
      { status: 500 }
    );
  }
}
