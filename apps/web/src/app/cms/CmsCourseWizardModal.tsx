'use client';

import React, { useState } from 'react';
import {
  Sparkles,
  X,
  Video,
  FlaskConical,
  FileQuestion,
  BookOpen,
  Award,
  Loader2,
  ArrowRight,
  ArrowLeft,
  Plus,
  Trash2,
  CheckCircle2,
  Wand2,
  Layers,
} from 'lucide-react';
import { CmsCourse, CmsModule, createDefaultBlock, createDefaultExamConfig, createDefaultLabConfig } from './CmsBlockTypes';
import { getAuthHeaders } from '../lib/authHeaders';

const CATEGORIES = [
  'Desarrollo de Software',
  'Full-Stack Web',
  'Backend & APIs',
  'Ciberseguridad',
  'Cloud & DevOps',
  'Inteligencia Artificial',
  'Bases de Datos',
  'Algoritmos & Lógica',
];

function slugifyTitle(str: string): string {
  return String(str || 'nuevo-curso')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 120);
}

export default function CmsCourseWizardModal({
  onClose,
  onComplete,
}: {
  onClose: () => void;
  onComplete: (course: CmsCourse) => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [modalTheme, setModalTheme] = useState<'light' | 'dark'>('light');

  React.useEffect(() => {
    try {
      const saved = localStorage.getItem('cp_academy_theme');
      if (saved === 'dark' || saved === 'light') setModalTheme(saved);
    } catch {
      // ignore
    }
  }, []);

  // Paso 1: Idea del curso
  const [topic, setTopic] = useState('');
  const [categoria, setCategoria] = useState('Desarrollo de Software');
  const [nivel, setNivel] = useState<'principiante' | 'intermedio' | 'avanzado'>('intermedio');
  const [modulosCount, setModulosCount] = useState(3);
  const [incluirVideos, setIncluirVideos] = useState(true);
  const [incluirLabs, setIncluirLabs] = useState(true);
  const [incluirExamen, setIncluirExamen] = useState(true);
  const [otorgaCertificado, setOtorgaCertificado] = useState(true);
  const [instruccionesExtra, setInstruccionesExtra] = useState('');

  // Estado IA y borrador en Paso 2
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [draftCourse, setDraftCourse] = useState<CmsCourse | null>(null);

  const handleGenerateWithGemini = async () => {
    if (!topic.trim()) {
      setErrorMsg('Escribe el tema o título de tu curso primero.');
      return;
    }
    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/v1/cms/ai', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          action: 'generate_course',
          topic: topic.trim(),
          categoria,
          nivel,
          modulosCount,
          incluirVideos,
          incluirLabs,
          incluirExamen,
          instruccionesExtra,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.course) {
        throw new Error(data.detail || 'No se pudo generar el curso con Gemini IA.');
      }

      const generated: CmsCourse = {
        ...data.course,
        configuracion_curso: {
          ...(data.course.configuracion_curso || {}),
          otorga_certificado: otorgaCertificado,
        },
      };
      setDraftCourse(generated);
      setStep(2);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al contactar con Gemini IA.');
    } finally {
      setGenerating(false);
    }
  };

  const handleBuildManualTemplate = () => {
    const cleanTitle = topic.trim() || 'Nuevo Curso Práctico';
    const modulos: CmsModule[] = Array.from({ length: modulosCount }).map((_, idx) => {
      const mId = `mod_${Date.now()}_${idx}`;
      const isLast = idx === modulosCount - 1;
      const lessons: CmsModule['lecciones'] = [
        {
          id: `lec_${Date.now()}_${idx}_1`,
          clave_estable: `lec_${Date.now()}_${idx}_1`,
          titulo: idx === 0 ? `Bienvenida e Introducción a ${cleanTitle}` : `Clase Principal del Módulo ${idx + 1}`,
          orden: 1,
          tipo: incluirVideos ? 'video' : 'lectura',
          formato_unidad: 'leccion',
          peso_puntos: 10,
          duracion_estimada_minutos: 12,
          contenido_bloques: [
            {
              ...createDefaultBlock('banner'),
              badgeText: `MÓDULO 0${idx + 1}`,
              text: idx === 0 ? cleanTitle : `Módulo ${idx + 1}`,
              subtitle: 'Aprende paso a paso con ejemplos claros y prácticos.',
            },
            ...(incluirVideos ? [createDefaultBlock('video')] : []),
            createDefaultBlock('paragraph'),
          ],
          configuracion_pagina: { maxWidth: 'standard', sheetBg: '#0b0617', pattern: 'none' },
          configuracion_actividad: {},
        },
      ];

      if (incluirLabs && idx === Math.floor(modulosCount / 2)) {
        const labId = `lab_${Date.now()}_${idx}`;
        lessons.push({
          id: labId,
          clave_estable: labId,
          titulo: `Laboratorio Práctico: Aplicando ${cleanTitle}`,
          orden: lessons.length + 1,
          tipo: 'lectura',
          formato_unidad: 'laboratorio',
          peso_puntos: 30,
          duracion_estimada_minutos: 25,
          contenido_bloques: [],
          configuracion_actividad: { lab: createDefaultLabConfig() },
        });
      }

      if (incluirExamen && isLast) {
        const exId = `exam_${Date.now()}_${idx}`;
        lessons.push({
          id: exId,
          clave_estable: exId,
          titulo: `Examen Final: ${cleanTitle}`,
          orden: lessons.length + 1,
          tipo: 'examen',
          formato_unidad: 'examen',
          peso_puntos: 50,
          duracion_estimada_minutos: 20,
          contenido_bloques: [],
          configuracion_actividad: { exam: createDefaultExamConfig() },
        });
      }

      return {
        id: mId,
        titulo: `Módulo ${idx + 1}: ${idx === 0 ? 'Fundamentos' : isLast ? 'Proyecto y Cierre' : 'Desarrollo Práctico'}`,
        orden: idx + 1,
        lecciones: lessons,
      };
    });

    setDraftCourse({
      titulo: cleanTitle,
      slug: slugifyTitle(cleanTitle),
      descripcion: `Aprende ${cleanTitle} desde cero con clases claras, ejemplos reales y práctica guiada.`,
      categoria,
      nivel,
      imagen_portada_url: '',
      publicado: false,
      configuracion_curso: {
        estado_curso: 'borrador',
        visibilidad: 'publico',
        inscripciones_abiertas: true,
        navegacion_secuencial: false,
        otorga_certificado: otorgaCertificado,
        porcentaje_minimo_certificado: 80,
        horas_curriculares: modulosCount * 3,
        etiquetas: [categoria, nivel],
      },
      modulos,
    });
    setStep(2);
  };

  const addQuickUnit = (mIdx: number, kind: 'video' | 'lectura' | 'laboratorio' | 'examen') => {
    if (!draftCourse) return;
    const id = `u_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const newUnit = {
      id,
      clave_estable: id,
      titulo:
        kind === 'video'
          ? 'Nueva Clase en Video'
          : kind === 'laboratorio'
            ? 'Nuevo Laboratorio Práctico'
            : kind === 'examen'
              ? 'Nuevo Examen de Módulo'
              : 'Nueva Lección Escrita',
      orden: (draftCourse.modulos[mIdx]?.lecciones.length || 0) + 1,
      tipo: (kind === 'examen' ? 'examen' : kind === 'video' ? 'video' : 'lectura') as
        | 'video'
        | 'lectura'
        | 'quiz'
        | 'examen',
      formato_unidad: (kind === 'examen'
        ? 'examen'
        : kind === 'laboratorio'
          ? 'laboratorio'
          : 'leccion') as 'leccion' | 'examen' | 'laboratorio',
      peso_puntos: kind === 'examen' ? 50 : kind === 'laboratorio' ? 30 : 10,
      duracion_estimada_minutos: kind === 'examen' ? 20 : kind === 'laboratorio' ? 25 : 12,
      contenido_bloques:
        kind === 'video'
          ? [createDefaultBlock('video'), createDefaultBlock('paragraph')]
          : kind === 'lectura'
            ? [createDefaultBlock('heading2'), createDefaultBlock('paragraph')]
            : [],
      configuracion_actividad:
        kind === 'examen'
          ? { exam: createDefaultExamConfig() }
          : kind === 'laboratorio'
            ? { lab: createDefaultLabConfig() }
            : {},
    };

    setDraftCourse({
      ...draftCourse,
      modulos: draftCourse.modulos.map((m, idx) =>
        idx === mIdx ? { ...m, lecciones: [...m.lecciones, newUnit] } : m
      ),
    });
  };

  return (
    <div
      data-academy-theme={modalTheme}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: modalTheme === 'light' ? 'rgba(15, 23, 42, 0.45)' : 'rgba(4, 2, 10, 0.85)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 820,
          maxHeight: '90vh',
          overflowY: 'auto',
          background: 'var(--ac-surface)',
          border: '1px solid var(--ac-border-strong)',
          borderRadius: '18px',
          boxShadow: modalTheme === 'light' ? '0 24px 60px rgba(15, 23, 42, 0.16)' : '0 24px 70px rgba(0, 0, 0, 0.55)',
          padding: '1.85rem 2rem',
          color: 'var(--ac-heading)',
        }}
      >
        {/* Cabecera */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '1rem',
            marginBottom: '1.4rem',
          }}
        >
          <div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.22rem 0.7rem',
                borderRadius: '999px',
                background: 'var(--ac-accent-soft)',
                border: '1px solid var(--ac-border-strong)',
                color: 'var(--ac-accent)',
                fontSize: '0.72rem',
                fontWeight: 700,
                letterSpacing: '0.06em',
                marginBottom: '0.45rem',
              }}
            >
              <Sparkles size={13} /> ASISTENTE DE CREACIÓN DE CURSOS • GEMINI IA
            </div>
            <h2 style={{ fontFamily: "'Plus Jakarta Sans', 'Outfit', sans-serif", fontSize: '1.5rem', margin: 0, color: 'var(--ac-heading)' }}>
              {step === 1 ? 'Paso 1: Define la estructura de tu curso' : 'Paso 2: Revisa y ajusta el temario'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'var(--ac-surface-2)',
              border: '1px solid var(--ac-border)',
              borderRadius: '10px',
              padding: '0.45rem',
              color: 'var(--ac-muted)',
              cursor: 'pointer',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {errorMsg && (
          <div
            style={{
              marginBottom: '1rem',
              padding: '0.8rem 1rem',
              borderRadius: '12px',
              background: 'rgba(239, 68, 68, 0.16)',
              border: '1px solid #ef4444',
              color: '#fca5a5',
              fontSize: '0.86rem',
            }}
          >
            {errorMsg}
          </div>
        )}

        {step === 1 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Tema principal */}
            <div>
              <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: 'var(--ac-heading)', marginBottom: '0.45rem' }}>
                ¿De qué trata tu curso? (Tema o Título)
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => {
                  setTopic(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Ej. React y Next.js desde cero con proyectos reales, Python para Backend, Docker práctico..."
                style={{
                  width: '100%',
                  background: 'var(--ac-surface-2)',
                  border: '1px solid var(--ac-border-strong)',
                  borderRadius: '10px',
                  padding: '0.82rem 1rem',
                  color: 'var(--ac-heading)',
                  fontSize: '0.94rem',
                  outline: 'none',
                }}
              />
            </div>

            {/* Categoría con chips */}
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--ac-prose)', marginBottom: '0.45rem' }}>
                Categoría
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                {CATEGORIES.map((cat) => {
                  const active = categoria === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoria(cat)}
                      style={{
                        padding: '0.42rem 0.85rem',
                        borderRadius: '999px',
                        border: active ? '1px solid var(--ac-accent)' : '1px solid var(--ac-border)',
                        background: active ? 'var(--ac-accent)' : 'var(--ac-surface-2)',
                        color: active ? '#ffffff' : 'var(--ac-prose)',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Nivel + Número de módulos */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--ac-prose)', marginBottom: '0.45rem' }}>
                  Nivel del estudiante
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.4rem' }}>
                  {(['principiante', 'intermedio', 'avanzado'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setNivel(lvl)}
                      style={{
                        padding: '0.58rem 0.4rem',
                        borderRadius: '10px',
                        border: nivel === lvl ? '1.5px solid var(--ac-accent)' : '1px solid var(--ac-border)',
                        background: nivel === lvl ? 'var(--ac-accent-soft)' : 'var(--ac-surface-2)',
                        color: nivel === lvl ? 'var(--ac-accent)' : 'var(--ac-muted)',
                        fontWeight: 700,
                        fontSize: '0.78rem',
                        textTransform: 'capitalize',
                        cursor: 'pointer',
                      }}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--ac-prose)', marginBottom: '0.45rem' }}>
                  Cantidad de módulos: <strong style={{ color: 'var(--ac-accent)' }}>{modulosCount} módulos</strong>
                </label>
                <input
                  type="range"
                  min={2}
                  max={6}
                  value={modulosCount}
                  onChange={(e) => setModulosCount(Number(e.target.value))}
                  style={{ width: '100%', accentColor: '#4f46e5', marginTop: '0.45rem' }}
                />
              </div>
            </div>

            {/* Formato del curso (tarjetas amigables) */}
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--ac-prose)', marginBottom: '0.5rem' }}>
                ¿Qué incluirá tu curso?
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '0.6rem' }}>
                {[
                  {
                    active: incluirVideos,
                    toggle: () => setIncluirVideos((v) => !v),
                    icon: <Video size={17} color="#4f46e5" />,
                    title: 'Clases con Video',
                    sub: 'Espacio listo para tus videos',
                  },
                  {
                    active: incluirLabs,
                    toggle: () => setIncluirLabs((v) => !v),
                    icon: <FlaskConical size={17} color="#0284c7" />,
                    title: 'Laboratorios',
                    sub: 'Práctica guiada con código',
                  },
                  {
                    active: incluirExamen,
                    toggle: () => setIncluirExamen((v) => !v),
                    icon: <FileQuestion size={17} color="#4f46e5" />,
                    title: 'Examen Final',
                    sub: 'Calificación automática',
                  },
                  {
                    active: otorgaCertificado,
                    toggle: () => setOtorgaCertificado((v) => !v),
                    icon: <Award size={17} color="#059669" />,
                    title: 'Certificado QR',
                    sub: 'Diploma oficial descargable',
                  },
                ].map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={opt.toggle}
                    style={{
                      textAlign: 'left',
                      padding: '0.78rem 0.9rem',
                      borderRadius: '12px',
                      border: opt.active ? '1.5px solid var(--ac-accent)' : '1px solid var(--ac-border)',
                      background: opt.active ? 'var(--ac-accent-soft)' : 'var(--ac-surface-2)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.25rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                      {opt.icon}
                      {opt.active && <CheckCircle2 size={15} color="#059669" />}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--ac-heading)' }}>{opt.title}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ac-muted)' }}>{opt.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Notas opcionales */}
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--ac-prose)', marginBottom: '0.4rem' }}>
                Detalles o enfoque especial para Gemini IA (Opcional)
              </label>
              <textarea
                rows={2}
                value={instruccionesExtra}
                onChange={(e) => setInstruccionesExtra(e.target.value)}
                placeholder="Ej. Enfocado en estudiantes universitarios, usando ejemplos de una app real de e-commerce y videos cortos de 8 min..."
                style={{
                  width: '100%',
                  background: 'var(--ac-surface-2)',
                  border: '1px solid var(--ac-border-strong)',
                  borderRadius: '10px',
                  padding: '0.75rem 0.95rem',
                  color: 'var(--ac-heading)',
                  fontSize: '0.86rem',
                  outline: 'none',
                }}
              />
            </div>

            {/* Botones de acción */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                paddingTop: '0.75rem',
                borderTop: '1px solid var(--ac-border)',
              }}
            >
              <button
                type="button"
                onClick={handleBuildManualTemplate}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.75rem 1.2rem',
                  borderRadius: '10px',
                  border: '1px solid var(--ac-border-strong)',
                  background: 'var(--ac-surface)',
                  color: 'var(--ac-heading)',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                }}
              >
                <Layers size={16} /> Crear Plantilla Manual
              </button>

              <button
                type="button"
                disabled={generating}
                onClick={handleGenerateWithGemini}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.55rem',
                  padding: '0.8rem 1.5rem',
                  borderRadius: '10px',
                  border: 'none',
                  background: modalTheme === 'light' ? '#0f172a' : '#4f46e5',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                  cursor: generating ? 'wait' : 'pointer',
                }}
              >
                {generating ? <Loader2 size={17} /> : <Wand2 size={17} />}
                {generating ? 'Gemini IA diseñando tu curso...' : 'Generar Curso con Gemini IA'}
              </button>
            </div>
          </div>
        ) : draftCourse ? (
          /* PASO 2: REVISIÓN Y EDICIÓN RÁPIDA DEL TEMARIO */
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', color: 'var(--ac-accent)', fontWeight: 700, marginBottom: '0.3rem' }}>
                  TÍTULO DEL CURSO
                </label>
                <input
                  type="text"
                  value={draftCourse.titulo}
                  onChange={(e) =>
                    setDraftCourse({
                      ...draftCourse,
                      titulo: e.target.value,
                      slug: slugifyTitle(e.target.value),
                    })
                  }
                  style={{
                    width: '100%',
                    background: 'var(--ac-surface-2)',
                    border: '1px solid var(--ac-border-strong)',
                    borderRadius: '10px',
                    padding: '0.7rem 0.9rem',
                    color: 'var(--ac-heading)',
                    fontSize: '1.02rem',
                    fontWeight: 700,
                  }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', color: 'var(--ac-accent)', fontWeight: 700, marginBottom: '0.3rem' }}>
                  DESCRIPCIÓN BREVE
                </label>
                <textarea
                  rows={2}
                  value={draftCourse.descripcion}
                  onChange={(e) => setDraftCourse({ ...draftCourse, descripcion: e.target.value })}
                  style={{
                    width: '100%',
                    background: 'var(--ac-surface-2)',
                    border: '1px solid var(--ac-border-strong)',
                    borderRadius: '10px',
                    padding: '0.65rem 0.9rem',
                    color: 'var(--ac-prose)',
                    fontSize: '0.86rem',
                  }}
                />
              </div>
            </div>

            {/* Módulos editables de forma simple */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--ac-heading)' }}>
                  TEMARIO GENERADO ({draftCourse.modulos.length} MÓDULOS)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraftCourse({
                      ...draftCourse,
                      modulos: [
                        ...draftCourse.modulos,
                        {
                          id: `mod_${Date.now()}`,
                          titulo: `Módulo ${draftCourse.modulos.length + 1}: Nuevo Módulo`,
                          orden: draftCourse.modulos.length + 1,
                          lecciones: [],
                        },
                      ],
                    })
                  }
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid var(--ac-border-strong)',
                    background: 'var(--ac-accent-soft)',
                    color: 'var(--ac-accent)',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  + Añadir Módulo
                </button>
              </div>

              {draftCourse.modulos.map((mod, mIdx) => (
                <div
                  key={mod.id}
                  style={{
                    background: 'var(--ac-surface-2)',
                    border: '1px solid var(--ac-border)',
                    borderRadius: '12px',
                    padding: '0.95rem 1.1rem',
                  }}
                >
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.65rem' }}>
                    <input
                      type="text"
                      value={mod.titulo}
                      onChange={(e) =>
                        setDraftCourse({
                          ...draftCourse,
                          modulos: draftCourse.modulos.map((m, i) =>
                            i === mIdx ? { ...m, titulo: e.target.value } : m
                          ),
                        })
                      }
                      style={{
                        flex: 1,
                        background: 'var(--ac-surface)',
                        border: '1px solid var(--ac-border)',
                        borderRadius: '8px',
                        padding: '0.45rem 0.7rem',
                        color: 'var(--ac-heading)',
                        fontWeight: 700,
                        fontSize: '0.88rem',
                      }}
                    />
                    {draftCourse.modulos.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftCourse({
                            ...draftCourse,
                            modulos: draftCourse.modulos.filter((_, i) => i !== mIdx),
                          })
                        }
                        style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '0.65rem' }}>
                    {mod.lecciones.map((lec, lIdx) => (
                      <div key={lec.id} style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                        <span
                          style={{
                            fontSize: '0.66rem',
                            fontWeight: 800,
                            padding: '0.18rem 0.45rem',
                            borderRadius: '6px',
                            background:
                              lec.formato_unidad === 'examen'
                                ? 'rgba(160, 0, 255, 0.25)'
                                : lec.formato_unidad === 'laboratorio'
                                  ? 'rgba(34, 211, 238, 0.2)'
                                  : lec.tipo === 'video'
                                    ? 'rgba(236, 72, 153, 0.2)'
                                    : 'rgba(148, 163, 184, 0.2)',
                            color: '#ffffff',
                            minWidth: 52,
                            textAlign: 'center',
                          }}
                        >
                          {lec.formato_unidad === 'examen'
                            ? 'EXAM'
                            : lec.formato_unidad === 'laboratorio'
                              ? 'LAB'
                              : lec.tipo === 'video'
                                ? 'VIDEO'
                                : 'CLASE'}
                        </span>
                        <input
                          type="text"
                          value={lec.titulo}
                          onChange={(e) =>
                            setDraftCourse({
                              ...draftCourse,
                              modulos: draftCourse.modulos.map((m, i) =>
                                i === mIdx
                                  ? {
                                      ...m,
                                      lecciones: m.lecciones.map((l, j) =>
                                        j === lIdx ? { ...l, titulo: e.target.value } : l
                                      ),
                                    }
                                  : m
                              ),
                            })
                          }
                          style={{
                            flex: 1,
                            background: 'var(--ac-surface)',
                            border: '1px solid var(--ac-border)',
                            borderRadius: '7px',
                            padding: '0.35rem 0.6rem',
                            color: 'var(--ac-heading)',
                            fontSize: '0.82rem',
                          }}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraftCourse({
                              ...draftCourse,
                              modulos: draftCourse.modulos.map((m, i) =>
                                i === mIdx
                                  ? { ...m, lecciones: m.lecciones.filter((_, j) => j !== lIdx) }
                                  : m
                              ),
                            })
                          }
                          style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Botones rápidos para añadir unidad */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                    <button
                      type="button"
                      onClick={() => addQuickUnit(mIdx, 'video')}
                      style={{
                        padding: '0.3rem 0.6rem',
                        borderRadius: '7px',
                        border: '1px dashed rgba(236, 72, 153, 0.5)',
                        background: 'rgba(236, 72, 153, 0.08)',
                        color: '#f9a8d4',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      + Video
                    </button>
                    <button
                      type="button"
                      onClick={() => addQuickUnit(mIdx, 'lectura')}
                      style={{
                        padding: '0.3rem 0.6rem',
                        borderRadius: '7px',
                        border: '1px dashed rgba(168, 85, 247, 0.5)',
                        background: 'rgba(168, 85, 247, 0.08)',
                        color: '#d8b4fe',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      + Lectura
                    </button>
                    <button
                      type="button"
                      onClick={() => addQuickUnit(mIdx, 'laboratorio')}
                      style={{
                        padding: '0.3rem 0.6rem',
                        borderRadius: '7px',
                        border: '1px dashed rgba(34, 211, 238, 0.5)',
                        background: 'rgba(34, 211, 238, 0.08)',
                        color: '#67e8f9',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      + Laboratorio
                    </button>
                    <button
                      type="button"
                      onClick={() => addQuickUnit(mIdx, 'examen')}
                      style={{
                        padding: '0.3rem 0.6rem',
                        borderRadius: '7px',
                        border: '1px dashed rgba(160, 102, 255, 0.5)',
                        background: 'rgba(160, 102, 255, 0.08)',
                        color: '#c4a5ff',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      + Examen
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                paddingTop: '0.8rem',
                borderTop: '1px solid var(--ac-border)',
              }}
            >
              <button
                type="button"
                onClick={() => setStep(1)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.72rem 1.15rem',
                  borderRadius: '10px',
                  border: '1px solid var(--ac-border-strong)',
                  background: 'var(--ac-surface)',
                  color: 'var(--ac-heading)',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <ArrowLeft size={15} /> Volver al Paso 1
              </button>

              <button
                type="button"
                onClick={() => onComplete(draftCourse)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.8rem 1.6rem',
                  borderRadius: '10px',
                  border: 'none',
                  background: modalTheme === 'light' ? '#0f172a' : '#4f46e5',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.92rem',
                  cursor: 'pointer',
                }}
              >
                Abrir Curso en Studio <ArrowRight size={16} />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
