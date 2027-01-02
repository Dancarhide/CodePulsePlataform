import { NextResponse } from 'next/server';
import { getAuthUser, isStaffUser } from '../../auth/_db';

const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];

function getGeminiEndpoints(model: string, apiKey: string): string[] {
  const glEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const vertexEndpoint = `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent`;
  // Probar primero generativelanguage (acepta tanto claves AIza como AQ de AI Studio) y respaldar con Vertex Express
  return apiKey.startsWith('AQ.') ? [glEndpoint, vertexEndpoint] : [glEndpoint];
}

function extractJsonFromText(raw: string): any {
  const trimmed = raw.trim();
  // Strip optional markdown code fences
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    // Try extracting the outermost JSON object or array
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('La respuesta de Gemini no devolvió un JSON válido.');
  }
}

async function callGeminiJson(systemPrompt: string, userPrompt: string): Promise<any> {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY no está configurada en el servidor.');
  }

  let lastError = 'No se pudo conectar con Gemini.';

  for (const model of GEMINI_MODELS) {
    const endpoints = getGeminiEndpoints(model, apiKey);
    const body = {
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `${systemPrompt}\n\nSOLICITUD DEL INSTRUCTOR:\n${userPrompt}\n\nIMPORTANTE: Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional fuera del JSON.`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.65,
        responseMimeType: 'application/json',
      },
    };

    for (const endpoint of endpoints) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(body),
          cache: 'no-store',
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          lastError = `Gemini (${model}) devolvió HTTP ${res.status}: ${errText.slice(0, 260)}`;
          continue;
        }

        const data = await res.json();
        const text =
          data?.candidates?.[0]?.content?.parts
            ?.map((p: any) => p?.text || '')
            .join('') || '';

        if (!text.trim()) {
          lastError = `Gemini (${model}) devolvió una respuesta vacía.`;
          continue;
        }

        return extractJsonFromText(text);
      } catch (err: any) {
        lastError = err?.message || String(err);
      }
    }
  }

  throw new Error(lastError);
}

function uid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function slugify(str: string): string {
  return String(str || 'curso-codepulse')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 120);
}

function sanitizeBlocks(rawBlocks: any[]): any[] {
  const allowed = new Set([
    'banner',
    'heading1',
    'heading2',
    'heading3',
    'paragraph',
    'callout',
    'code',
    'list',
    'video',
    'quiz',
    'steps',
    'tabs',
    'accordion',
    'code_challenge',
    'fill_blank',
    'terminal',
    'quote',
    'divider',
  ]);

  if (!Array.isArray(rawBlocks)) return [];

  return rawBlocks
    .filter((b) => b && typeof b === 'object' && allowed.has(String(b.type)))
    .map((b) => {
      const base: any = {
        ...b,
        id: uid('blk'),
      };
      if (base.type === 'banner') {
        base.bannerGradient =
          base.bannerGradient || 'linear-gradient(135deg, #4c1d95 0%, #3b1b8c 100%)';
        base.align = base.align || 'left';
      }
      if (base.type === 'quiz') {
        base.options = Array.isArray(base.options) && base.options.length >= 2
          ? base.options.map(String)
          : ['Opción A', 'Opción B', 'Opción C', 'Opción D'];
        base.correctIndex = Math.max(
          0,
          Math.min(base.options.length - 1, Number(base.correctIndex) || 0)
        );
      }
      if (base.type === 'list') {
        base.listStyle = ['bullet', 'number', 'check'].includes(base.listStyle)
          ? base.listStyle
          : 'check';
        base.items = Array.isArray(base.items) ? base.items.map(String) : [];
      }
      if (base.type === 'video') {
        base.mediaUrl = typeof base.mediaUrl === 'string' ? base.mediaUrl : '';
        base.caption = base.caption || 'Video de la lección (pega tu enlace de YouTube, Vimeo, Loom o MP4)';
      }
      if (base.type === 'code') {
        base.language = base.language || 'typescript';
        base.filename = base.filename || 'ejemplo.ts';
        base.code = String(base.code || '');
      }
      if (base.type === 'code_challenge') {
        base.challengeExpectedTokens = Array.isArray(base.challengeExpectedTokens)
          ? base.challengeExpectedTokens.map(String)
          : [];
      }
      return base;
    });
}

export async function POST(request: Request) {
  try {
    const authUser = getAuthUser(request);
    if (!isStaffUser(authUser)) {
      return NextResponse.json(
        { detail: 'Solo administradores o instructores pueden usar el Asistente IA del CMS.' },
        { status: authUser ? 403 : 401 }
      );
    }

    const body = await request.json();
    const action = String(body.action || '');

    // 1. GENERAR CURSO COMPLETO (ESTRUCTURA + PRIMERA LECCIÓN + LAB/EXAMEN)
    if (action === 'generate_course') {
      const topic = String(body.topic || '').trim();
      const categoria = String(body.categoria || 'Desarrollo de Software');
      const nivel = ['principiante', 'intermedio', 'avanzado'].includes(body.nivel)
        ? body.nivel
        : 'intermedio';
      const modulosCount = Math.max(2, Math.min(6, Number(body.modulosCount) || 3));
      const incluirVideos = body.incluirVideos !== false;
      const incluirLabs = body.incluirLabs !== false;
      const incluirExamen = body.incluirExamen !== false;
      const instruccionesExtra = String(body.instruccionesExtra || '').trim();

      if (!topic) {
        return NextResponse.json({ detail: 'Describe el tema del curso.' }, { status: 400 });
      }

      const systemPrompt = `Eres un director académico y diseñador instruccional universitario de ingeniería de software en español para CodePulse Academy.
Tu estilo es FORMAL, SOBRIO, CLARO y EDITORIAL (como Coursera, MIT OpenCourseWare o documentación de Stripe): sin lenguaje promocional exagerado ni clichés de IA.
Debes diseñar un curso práctico y riguroso en JSON con EXACTAMENTE esta forma:
{
  "titulo": "Título formal y claro del curso",
  "descripcion": "Resumen académico preciso de 2-3 oraciones orientado a competencias técnicas medibles",
  "etiquetas": ["Tag1", "Tag2", "Tag3", "Tag4"],
  "requisitos_previos": "Conocimientos previos recomendados",
  "proyecto_final": "Descripción concreta del proyecto entregable que construirá el estudiante al finalizar",
  "horas_curriculares": 12,
  "modulos": [
    {
      "titulo": "Módulo 1: Nombre claro",
      "lecciones": [
        {
          "titulo": "Título de la unidad",
          "formato_unidad": "leccion" | "laboratorio" | "examen",
          "tipo": "video" | "lectura" | "examen",
          "duracion_estimada_minutos": 15,
          "peso_puntos": 10,
          "resumen_objetivo": "Objetivo de aprendizaje de la clase",
          "contenido_bloques": [
            { "type": "video", "mediaUrl": "", "caption": "Video de la clase: explica X (8-10 min)" },
            { "type": "heading2", "text": "Concepto fundamental" },
            { "type": "paragraph", "text": "Explicación editorial clara, directa y técnica con **conceptos clave** y \`código inline\`." },
            { "type": "list", "listStyle": "check", "items": ["Objetivo 1", "Objetivo 2", "Objetivo 3"] },
            { "type": "code", "language": "python", "filename": "app.py", "code": "..." },
            { "type": "callout", "calloutVariant": "info", "calloutTitle": "Nota técnica", "text": "..." },
            { "type": "quiz", "question": "Pregunta...", "options": ["A", "B", "C", "D"], "correctIndex": 1, "explanation": "..." }
          ]
        }
      ]
    }
  ]
}
Reglas:
- NO uses bloques tipo "banner" innecesarios que repitan el título de la lección; empieza directo con el video (si aplica) y prosa editorial bien estructurada.
- Crea exactamente ${modulosCount} módulos con 2 a 4 unidades por módulo.
- Para la PRIMERA lección del Módulo 1, genera un contenido_bloques completo (5 a 7 bloques incluyendo ${incluirVideos ? 'un bloque type:"video" con mediaUrl:"" y caption descriptivo,' : ''} teoría editorial, ejemplo práctico o tabla y quiz).
- Para las demás lecciones tipo "leccion", incluye 2-3 bloques iniciales (${incluirVideos ? 'un bloque video placeholder,' : ''} subtítulo + párrafo introductorio + lista de objetivos).
- ${incluirLabs ? 'Incluye al menos 1 unidad con formato_unidad:"laboratorio" (peso_puntos: 30) en los módulos intermedios.' : 'No incluyas laboratorios.'}
- ${incluirExamen ? 'Incluye 1 unidad final con formato_unidad:"examen" (tipo:"examen", peso_puntos: 50) en el último módulo.' : 'No incluyas examen.'}
- Todo el texto en español formal neutro.`;

      const userPrompt = `Tema del curso: ${topic}
Categoría: ${categoria}
Nivel: ${nivel}
Cantidad de módulos: ${modulosCount}
Incluir espacio de videos en lecciones: ${incluirVideos ? 'Sí' : 'No'}
Incluir laboratorios: ${incluirLabs ? 'Sí' : 'No'}
Incluir examen final: ${incluirExamen ? 'Sí' : 'No'}
Notas adicionales del instructor: ${instruccionesExtra || 'Ninguna'}`;

      const ai = await callGeminiJson(systemPrompt, userPrompt);

      const courseTitle = String(ai.titulo || `Curso de ${topic}`).slice(0, 145);
      const rawModules = Array.isArray(ai.modulos) ? ai.modulos : [];

      const modulos = rawModules.map((mod: any, mIdx: number) => ({
        id: uid(`mod_${mIdx + 1}`),
        titulo: String(mod.titulo || `Módulo ${mIdx + 1}`),
        orden: mIdx + 1,
        lecciones: (Array.isArray(mod.lecciones) ? mod.lecciones : []).map(
          (lec: any, lIdx: number) => {
            const fmt = ['leccion', 'examen', 'laboratorio'].includes(lec.formato_unidad)
              ? lec.formato_unidad
              : 'leccion';
            const unitId = uid(`lec_${mIdx + 1}_${lIdx + 1}`);
            return {
              id: unitId,
              clave_estable: unitId,
              titulo: String(lec.titulo || `Unidad ${lIdx + 1}`),
              orden: lIdx + 1,
              tipo: fmt === 'examen' ? 'examen' : incluirVideos && fmt === 'leccion' ? 'video' : 'lectura',
              formato_unidad: fmt,
              peso_puntos:
                Number(lec.peso_puntos) ||
                (fmt === 'examen' ? 50 : fmt === 'laboratorio' ? 30 : 10),
              duracion_estimada_minutos: Number(lec.duracion_estimada_minutos) || 15,
              contenido_bloques:
                fmt === 'leccion'
                  ? sanitizeBlocks(
                      Array.isArray(lec.contenido_bloques) && lec.contenido_bloques.length > 0
                        ? lec.contenido_bloques
                        : [
                            {
                              type: 'heading2',
                              text: String(lec.titulo || `Lección ${lIdx + 1}`),
                            },
                            ...(incluirVideos
                              ? [
                                  {
                                    type: 'video',
                                    mediaUrl: '',
                                    caption: `Video de la clase: ${lec.titulo || topic}`,
                                  },
                                ]
                              : []),
                            {
                              type: 'paragraph',
                              text: String(
                                lec.resumen_objetivo ||
                                  'Usa el botón "Generar Lección con IA" para expandir este contenido completo.'
                              ),
                            },
                          ]
                    )
                  : [],
              configuracion_pagina: {
                maxWidth: 'standard',
                sheetBg: '#0b0617',
                pattern: 'none',
                accentBorder: 'rgba(168, 85, 247, 0.22)',
              },
              configuracion_actividad: {},
            };
          }
        ),
      }));

      const course = {
        titulo: courseTitle,
        slug: slugify(courseTitle),
        descripcion: String(
          ai.descripcion || `Domina ${topic} de forma práctica con proyectos reales.`
        ),
        categoria,
        nivel,
        imagen_portada_url: '',
        publicado: false,
        configuracion_curso: {
          estado_curso: 'borrador',
          visibilidad: 'publico',
          inscripciones_abiertas: true,
          navegacion_secuencial: false,
          otorga_certificado: true,
          porcentaje_minimo_certificado: 80,
          horas_curriculares: Number(ai.horas_curriculares) || modulosCount * 3,
          instructor_nombre: authUser?.username || 'Equipo Ingeniería CodePulse',
          instructor_rol: 'Instructor Principal',
          etiquetas: Array.isArray(ai.etiquetas)
            ? ai.etiquetas.map(String).slice(0, 6)
            : [categoria, nivel],
          requisitos_previos: String(ai.requisitos_previos || ''),
          proyecto_final: String(ai.proyecto_final || ''),
          destacado: false,
        },
        modulos,
      };

      return NextResponse.json({ success: true, course });
    }

    // 2. GENERAR BLOQUES DE UNA LECCIÓN COMPLETA
    if (action === 'generate_lesson') {
      const courseTitle = String(body.courseTitle || 'Curso CodePulse');
      const moduleTitle = String(body.moduleTitle || 'Módulo');
      const lessonTitle = String(body.lessonTitle || 'Nueva Lección');
      const topic = String(body.topic || lessonTitle);
      const incluirVideo = body.incluirVideo !== false;
      const incluirQuiz = body.incluirQuiz !== false;
      const instruccionesExtra = String(body.instruccionesExtra || '').trim();

      const systemPrompt = `Eres un profesor universitario y autor técnico senior redactando una lectura formal en español para CodePulse Academy.
Tu estilo es SOBRIO, CLARO y EDITORIAL (sin banners promocionales repetitivos ni tono exagerado).
Devuelve JSON con EXACTAMENTE esta forma:
{
  "titulo_sugerido": "Título claro y formal de la lección",
  "duracion_estimada_minutos": 15,
  "blocks": [
    ${incluirVideo ? '{ "type": "video", "mediaUrl": "", "caption": "Video de la clase (pega tu enlace de YouTube, Vimeo, Loom o MP4)" },' : ''}
    { "type": "paragraph", "text": "Introducción clara de 2-3 oraciones explicando la relevancia práctica del tema." },
    { "type": "heading2", "text": "Fundamentos y conceptos clave" },
    { "type": "paragraph", "text": "Desarrollo técnico riguroso con **términos clave** y \`ejemplos inline\`." },
    { "type": "list", "listStyle": "check", "items": ["Punto clave 1", "Punto clave 2", "Punto clave 3"] },
    { "type": "code", "language": "typescript", "filename": "ejemplo.ts", "code": "// Código real, conciso y comentado" },
    { "type": "callout", "calloutVariant": "info", "calloutTitle": "Nota técnica", "text": "Aclaración o error común en producción." },
    ${incluirQuiz ? '{ "type": "quiz", "question": "Pregunta de verificación conceptual", "options": ["Opción A", "Opción B", "Opción C", "Opción D"], "correctIndex": 1, "explanation": "Explicación concisa y técnica." }' : ''}
  ]
}
Genera entre 5 y 8 bloques bien redactados, sin repetir el título de la lección en un banner gigante.`;

      const userPrompt = `Curso: ${courseTitle}
Módulo: ${moduleTitle}
Lección: ${lessonTitle}
Tema / enfoque específico: ${topic}
Incluir bloque de video listo para pegar URL: ${incluirVideo ? 'Sí' : 'No'}
Incluir quiz de comprobación al final: ${incluirQuiz ? 'Sí' : 'No'}
Indicaciones del instructor: ${instruccionesExtra || 'Ninguna'}`;

      const ai = await callGeminiJson(systemPrompt, userPrompt);
      const blocks = sanitizeBlocks(ai.blocks || []);

      return NextResponse.json({
        success: true,
        titulo_sugerido: ai.titulo_sugerido || lessonTitle,
        duracion_estimada_minutos: Number(ai.duracion_estimada_minutos) || 15,
        blocks,
      });
    }

    // 3. GENERAR GUION DE VIDEO PARA GRABAR + BLOQUES DE APOYO
    if (action === 'generate_video_script') {
      const courseTitle = String(body.courseTitle || 'Curso CodePulse');
      const lessonTitle = String(body.lessonTitle || 'Clase en Video');
      const durationMinutes = Math.max(2, Math.min(45, Number(body.durationMinutes) || 8));
      const instruccionesExtra = String(body.instruccionesExtra || '').trim();

      const systemPrompt = `Eres un productor de videos educativos de tecnología (estilo Platzi/Fireship/Midudev) en español.
Crea un guion profesional listo para grabar en cámara/pantalla en JSON con EXACTAMENTE esta forma:
{
  "titulo_video": "Título llamativo del video",
  "duracion_objetivo": "${durationMinutes} min",
  "hook": "Guion textual exacto de los primeros 30 segundos para enganchar al alumno",
  "secciones": [
    {
      "tiempo": "00:30 - 02:30",
      "titulo": "Nombre del segmento",
      "que_decir": "Guion hablado natural y claro para leer o improvisar",
      "que_mostrar_en_pantalla": "Indicación visual (ej. diapositiva, terminal, editor de código, diagrama)"
    }
  ],
  "demo_codigo": "Snippet de código breve y limpio para escribir en vivo durante la grabación (si aplica)",
  "cierre_cta": "Cierre invitando al alumno a resolver el reto/quiz debajo del video",
  "resumen_para_leccion": ["Punto clave 1 que vio en el video", "Punto clave 2", "Punto clave 3"]
}`;

      const userPrompt = `Curso: ${courseTitle}
Lección: ${lessonTitle}
Duración objetivo del video: ${durationMinutes} minutos
Notas o enfoque del instructor: ${instruccionesExtra || 'Explicación clara con ejemplo práctico en pantalla'}`;

      const script = await callGeminiJson(systemPrompt, userPrompt);
      return NextResponse.json({ success: true, script });
    }

    // 4. GENERAR EXAMEN EVALUABLE
    if (action === 'generate_exam') {
      const courseTitle = String(body.courseTitle || 'Curso CodePulse');
      const examTitle = String(body.examTitle || 'Examen de Evaluación');
      const nivel = String(body.nivel || 'intermedio');
      const preguntasCount = Math.max(3, Math.min(15, Number(body.preguntasCount) || 5));
      const instruccionesExtra = String(body.instruccionesExtra || '').trim();

      const systemPrompt = `Eres un evaluador técnico senior de ingeniería de software en español.
Genera un examen listo para calificación automática en JSON con EXACTAMENTE esta estructura:
{
  "instrucciones": "Instrucciones claras para el estudiante",
  "notaMinima": 70,
  "tiempoLimiteMinutos": 20,
  "intentosMaximos": 3,
  "mostrarRespuestasAlFinal": true,
  "preguntas": [
    {
      "kind": "single" | "boolean" | "multiple" | "command",
      "enunciado": "Enunciado técnico claro",
      "codeSnippet": "Opcional: código breve si ayuda a la pregunta, si no cadena vacía",
      "puntos": 20,
      "options": ["Opción 1", "Opción 2", "Opción 3", "Opción 4"],
      "correctIndex": 0,
      "correctIndices": [0, 2],
      "expectedCommand": "comando exacto si kind es command",
      "explanation": "Justificación técnica clara de la respuesta"
    }
  ]
}
Reglas:
- Genera exactamente ${preguntasCount} preguntas variadas (mezcla single, boolean, multiple y al menos 1 command).
- Para "boolean", options debe ser ["Verdadero", "Falso"] y correctIndex 0 o 1.
- Para "command", options debe ser [] y expectedCommand un comando o palabra clave concisa.`;

      const userPrompt = `Curso: ${courseTitle}
Examen: ${examTitle}
Nivel: ${nivel}
Cantidad de preguntas: ${preguntasCount}
Temas a evaluar: ${instruccionesExtra || examTitle}`;

      const ai = await callGeminiJson(systemPrompt, userPrompt);
      const preguntas = (Array.isArray(ai.preguntas) ? ai.preguntas : []).map((q: any, idx: number) => {
        const kind = ['single', 'multiple', 'boolean', 'command'].includes(q.kind) ? q.kind : 'single';
        return {
          id: uid(`q_${idx + 1}`),
          kind,
          enunciado: String(q.enunciado || `Pregunta ${idx + 1}`),
          codeSnippet: q.codeSnippet ? String(q.codeSnippet) : '',
          puntos: Math.max(1, Number(q.puntos) || Math.round(100 / preguntasCount)),
          options:
            kind === 'boolean'
              ? ['Verdadero', 'Falso']
              : kind === 'command'
                ? []
                : Array.isArray(q.options) && q.options.length >= 2
                  ? q.options.map(String)
                  : ['Opción A', 'Opción B', 'Opción C', 'Opción D'],
          correctIndex: Number(q.correctIndex) || 0,
          correctIndices: Array.isArray(q.correctIndices) ? q.correctIndices.map(Number) : [0],
          expectedCommand: String(q.expectedCommand || ''),
          explanation: String(q.explanation || ''),
        };
      });

      return NextResponse.json({
        success: true,
        exam: {
          instrucciones: String(
            ai.instrucciones || 'Responde todas las preguntas antes de que finalice el tiempo.'
          ),
          notaMinima: Number(ai.notaMinima) || 70,
          tiempoLimiteMinutos: Number(ai.tiempoLimiteMinutos) || 20,
          intentosMaximos: Number(ai.intentosMaximos) || 3,
          mostrarRespuestasAlFinal: ai.mostrarRespuestasAlFinal !== false,
          preguntas,
        },
      });
    }

    // 5. GENERAR LABORATORIO PRÁCTICO
    if (action === 'generate_lab') {
      const courseTitle = String(body.courseTitle || 'Curso CodePulse');
      const labTitle = String(body.labTitle || 'Laboratorio Práctico');
      const entorno = String(body.entorno || 'TypeScript');
      const nivel = ['principiante', 'intermedio', 'avanzado'].includes(body.nivel)
        ? body.nivel
        : 'intermedio';
      const instruccionesExtra = String(body.instruccionesExtra || '').trim();

      const systemPrompt = `Eres un arquitecto de software creando un laboratorio práctico evaluable en español.
Devuelve JSON con EXACTAMENTE esta estructura:
{
  "escenario": "Contexto realista del problema técnico",
  "instrucciones": "Instrucciones paso a paso claras (1., 2., 3.)",
  "entorno": "${entorno}",
  "dificultad": "${nivel}",
  "modoCalificacion": "ambos",
  "starterCode": "// Código inicial limpio con TODOs para que el estudiante complete",
  "pideCodigo": true,
  "pideRepoUrl": false,
  "pideReporte": true,
  "tokensObligatorios": ["token1", "token2", "token3"],
  "longitudMinimaCodigo": 40,
  "pista": "Pista técnica útil sin regalar toda la solución",
  "rubrica": [
    { "titulo": "Criterio 1", "puntos": 40 },
    { "titulo": "Criterio 2", "puntos": 30 },
    { "titulo": "Criterio 3", "puntos": 30 }
  ]
}`;

      const userPrompt = `Curso: ${courseTitle}
Laboratorio: ${labTitle}
Entorno/Lenguaje: ${entorno}
Nivel: ${nivel}
Requisitos adicionales: ${instruccionesExtra || labTitle}`;

      const ai = await callGeminiJson(systemPrompt, userPrompt);

      return NextResponse.json({
        success: true,
        lab: {
          escenario: String(ai.escenario || ''),
          instrucciones: String(ai.instrucciones || ''),
          entorno: String(ai.entorno || entorno),
          dificultad: ['principiante', 'intermedio', 'avanzado'].includes(ai.dificultad)
            ? ai.dificultad
            : nivel,
          modoCalificacion: 'ambos' as const,
          repoBaseUrl: '',
          starterCode: String(ai.starterCode || ''),
          pideCodigo: ai.pideCodigo !== false,
          pideRepoUrl: Boolean(ai.pideRepoUrl),
          pideReporte: ai.pideReporte !== false,
          tokensObligatorios: Array.isArray(ai.tokensObligatorios)
            ? ai.tokensObligatorios.map(String)
            : [],
          longitudMinimaCodigo: Number(ai.longitudMinimaCodigo) || 35,
          pista: String(ai.pista || ''),
          rubrica: (Array.isArray(ai.rubrica) ? ai.rubrica : []).map((r: any, i: number) => ({
            id: uid(`rub_${i + 1}`),
            titulo: String(r.titulo || `Criterio ${i + 1}`),
            puntos: Number(r.puntos) || 25,
          })),
        },
      });
    }

    // 6. CONVERTIR APUNTES O TRANSCRIPCIÓN DEL INSTRUCTOR EN LECCIÓN ESTRUCTURADA
    if (action === 'notes_to_lesson') {
      const courseTitle = String(body.courseTitle || 'Curso CodePulse');
      const lessonTitle = String(body.lessonTitle || 'Lección');
      const rawNotes = String(body.rawNotes || '').trim();
      const incluirVideo = body.incluirVideo === true;
      const incluirQuiz = body.incluirQuiz !== false;

      if (rawNotes.length < 20) {
        return NextResponse.json(
          { detail: 'Pega al menos un párrafo de apuntes, borrador o transcripción (mín. 20 caracteres).' },
          { status: 400 }
        );
      }

      const systemPrompt = `Eres un editor académico senior de ingeniería de software en español.
Tu tarea NO es inventar un tema genérico: debes transformar los APUNTES O TRANSCRIPCIÓN REALES del instructor en una lección formal, clara y bien estructurada en JSON, conservando sus ideas, argumentos, terminología y ejemplos.
Devuelve JSON con EXACTAMENTE esta forma:
{
  "titulo_sugerido": "Título claro basado en los apuntes",
  "duracion_estimada_minutos": 12,
  "blocks": [
    ${incluirVideo ? '{ "type": "video", "mediaUrl": "", "caption": "Video de la clase" },' : ''}
    { "type": "paragraph", "text": "Síntesis introductoria fiel a las notas del instructor." },
    { "type": "heading2", "text": "Sección principal extraída de los apuntes" },
    { "type": "paragraph", "text": "Desarrollo claro y formal usando **negritas** y \`código inline\` cuando corresponda." },
    { "type": "list", "listStyle": "check", "items": ["Idea clave 1 del instructor", "Idea clave 2", "Idea clave 3"] },
    { "type": "callout", "calloutVariant": "info", "calloutTitle": "Punto clave", "text": "Recomendación o advertencia mencionada por el instructor." },
    ${incluirQuiz ? '{ "type": "quiz", "question": "Pregunta basada estrictamente en los apuntes", "options": ["A", "B", "C", "D"], "correctIndex": 0, "explanation": "Explicación basada en el contenido." }' : ''}
  ]
}
Reglas:
- Si los apuntes incluyen código o comandos, crea bloques type:"code" o type:"terminal".
- Si comparan conceptos o pasos, puedes usar type:"table", type:"steps" o type:"timeline".
- NO inventes datos contradictorios ni uses relleno promocional.`;

      const userPrompt = `Curso: ${courseTitle}
Lección: ${lessonTitle}
APUNTES / TRANSCRIPCIÓN DEL INSTRUCTOR:
"""
${rawNotes.slice(0, 12000)}
"""`;

      const ai = await callGeminiJson(systemPrompt, userPrompt);
      const blocks = sanitizeBlocks(ai.blocks || []);

      return NextResponse.json({
        success: true,
        titulo_sugerido: ai.titulo_sugerido || lessonTitle,
        duracion_estimada_minutos: Number(ai.duracion_estimada_minutos) || 12,
        blocks,
      });
    }

    // 7. GENERAR QUIZZES CONTEXTUALES A PARTIR DEL CONTENIDO ACTUAL DE LA LECCIÓN
    if (action === 'quiz_from_lesson') {
      const lessonTitle = String(body.lessonTitle || 'Lección');
      const lessonContentText = String(body.lessonContentText || '').trim();
      const count = Math.max(1, Math.min(5, Number(body.count) || 2));

      if (lessonContentText.length < 30) {
        return NextResponse.json(
          { detail: 'Tu lección necesita al menos un párrafo de contenido antes de generar quizzes basados en ella.' },
          { status: 400 }
        );
      }

      const systemPrompt = `Eres un evaluador académico universitario en español.
Crea exactamente ${count} bloque(s) de autoevaluación tipo "quiz" que evalúen ÚNICAMENTE los conceptos presentes en el contenido actual de la lección del instructor.
Devuelve JSON con EXACTAMENTE esta forma:
{
  "blocks": [
    {
      "type": "quiz",
      "question": "Pregunta precisa y directa sobre lo explicado en la lección",
      "options": ["Opción A", "Opción B", "Opción C", "Opción D"],
      "correctIndex": 1,
      "explanation": "Explicación técnica concisa referenciando el concepto de la clase."
    }
  ]
}
Evita preguntas obvias o que no se puedan responder con el texto proporcionado.`;

      const userPrompt = `Título de la lección: ${lessonTitle}
Contenido actual de la lección:
"""
${lessonContentText.slice(0, 10000)}
"""`;

      const ai = await callGeminiJson(systemPrompt, userPrompt);
      const blocks = sanitizeBlocks(ai.blocks || []).filter((b) => b.type === 'quiz');

      return NextResponse.json({ success: true, blocks });
    }

    // 8. PULIR / MEJORAR UN BLOQUE ESPECÍFICO DEL INSPECTOR
    if (action === 'improve_block') {
      const blockType = String(body.blockType || 'paragraph');
      const text = String(body.text || '').trim();
      const subtitle = String(body.subtitle || '').trim();
      const mode = String(body.mode || 'clarify');

      if (!text) {
        return NextResponse.json({ detail: 'El bloque no tiene texto para mejorar.' }, { status: 400 });
      }

      const instructionMap: Record<string, string> = {
        clarify: 'Haz la explicación más clara, fluida y fácil de comprender para un estudiante, manteniendo el rigor técnico.',
        formalize: 'Reescribe con tono académico formal, sobrio y editorial (sin clichés de IA ni exageraciones).',
        concise: 'Resume y haz el texto más directo y conciso, eliminando relleno sin perder la idea clave.',
        add_example: 'Conserva la explicación y añade un ejemplo práctico concreto y breve aplicado a un proyecto real.',
      };

      const systemPrompt = `Eres un editor técnico en español de CodePulse Academy.
Mejora el texto de un bloque tipo "${blockType}" siguiendo la instrucción indicada.
Puedes usar sintaxis ligera (**negrita**, \`código inline\`) si ayuda a la lectura.
Devuelve JSON con EXACTAMENTE esta forma:
{
  "text": "Texto mejorado",
  "subtitle": "${subtitle ? 'Subtítulo mejorado (si aplica)' : ''}"
}`;

      const userPrompt = `Instrucción: ${instructionMap[mode] || instructionMap.clarify}
Texto actual:
"""
${text.slice(0, 5000)}
"""
${subtitle ? `Subtítulo actual: ${subtitle}` : ''}`;

      const ai = await callGeminiJson(systemPrompt, userPrompt);
      return NextResponse.json({
        success: true,
        text: String(ai.text || text),
        subtitle: subtitle ? String(ai.subtitle || subtitle) : undefined,
      });
    }

    return NextResponse.json({ detail: 'Acción de IA no reconocida.' }, { status: 400 });
  } catch (error: any) {
    console.error('CMS AI error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al comunicarse con Gemini IA.' },
      { status: 500 }
    );
  }
}
