'use client';

import React, { useState } from 'react';
import {
  Sparkles,
  X,
  Video,
  FileQuestion,
  FlaskConical,
  BookOpen,
  Loader2,
  Copy,
  Check,
  Wand2,
  Plus,
} from 'lucide-react';
import { CmsBlock, ExamUnitConfig, LabUnitConfig, createDefaultBlock } from './CmsBlockTypes';
import { getAuthHeaders } from '../lib/authHeaders';

export type AiAssistantMode = 'lesson' | 'video_script' | 'exam' | 'lab';

interface VideoScriptResult {
  titulo_video?: string;
  duracion_objetivo?: string;
  hook?: string;
  secciones?: Array<{
    tiempo: string;
    titulo: string;
    que_decir: string;
    que_mostrar_en_pantalla: string;
  }>;
  demo_codigo?: string;
  cierre_cta?: string;
  resumen_para_leccion?: string[];
}

export default function CmsAiAssistantModal({
  initialMode,
  courseTitle,
  courseLevel,
  moduleTitle,
  unitTitle,
  onClose,
  onApplyLessonBlocks,
  onApplyExamConfig,
  onApplyLabConfig,
}: {
  initialMode: AiAssistantMode;
  courseTitle: string;
  courseLevel: string;
  moduleTitle: string;
  unitTitle: string;
  onClose: () => void;
  onApplyLessonBlocks: (
    blocks: CmsBlock[],
    mode: 'replace' | 'append',
    meta?: { titulo?: string; duracion?: number }
  ) => void;
  onApplyExamConfig: (exam: ExamUnitConfig) => void;
  onApplyLabConfig: (lab: LabUnitConfig) => void;
}) {
  const [tab, setTab] = useState<AiAssistantMode>(initialMode);
  const [prompt, setPrompt] = useState(unitTitle || '');
  const [extraNotes, setExtraNotes] = useState('');
  const [incluirVideo, setIncluirVideo] = useState(true);
  const [incluirQuiz, setIncluirQuiz] = useState(true);
  const [insertMode, setInsertMode] = useState<'replace' | 'append'>('replace');
  const [videoDuration, setVideoDuration] = useState(8);
  const [examQuestionsCount, setExamQuestionsCount] = useState(5);
  const [labEnv, setLabEnv] = useState('TypeScript');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [videoScript, setVideoScript] = useState<VideoScriptResult | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);

  const handleGenerate = async () => {
    setLoading(true);
    setErrorMsg(null);
    setVideoScript(null);

    try {
      const headers = getAuthHeaders({ 'Content-Type': 'application/json' });

      if (tab === 'lesson') {
        const res = await fetch('/api/v1/cms/ai', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'generate_lesson',
            courseTitle,
            moduleTitle,
            lessonTitle: prompt.trim() || unitTitle,
            topic: prompt.trim() || unitTitle,
            incluirVideo,
            incluirQuiz,
            instruccionesExtra: extraNotes,
          }),
        });
        const data = await res.json();
        if (!res.ok || !Array.isArray(data.blocks)) {
          throw new Error(data.detail || 'No se pudo generar la lección.');
        }
        onApplyLessonBlocks(data.blocks, insertMode, {
          titulo: data.titulo_sugerido,
          duracion: data.duracion_estimada_minutos,
        });
        onClose();
        return;
      }

      if (tab === 'video_script') {
        const res = await fetch('/api/v1/cms/ai', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'generate_video_script',
            courseTitle,
            lessonTitle: prompt.trim() || unitTitle,
            durationMinutes: videoDuration,
            instruccionesExtra: extraNotes,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.script) {
          throw new Error(data.detail || 'No se pudo generar el guion de video.');
        }
        setVideoScript(data.script);
        return;
      }

      if (tab === 'exam') {
        const res = await fetch('/api/v1/cms/ai', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'generate_exam',
            courseTitle,
            examTitle: prompt.trim() || unitTitle,
            nivel: courseLevel,
            preguntasCount: examQuestionsCount,
            instruccionesExtra: extraNotes,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.exam) {
          throw new Error(data.detail || 'No se pudo generar el examen.');
        }
        onApplyExamConfig(data.exam);
        onClose();
        return;
      }

      if (tab === 'lab') {
        const res = await fetch('/api/v1/cms/ai', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'generate_lab',
            courseTitle,
            labTitle: prompt.trim() || unitTitle,
            entorno: labEnv,
            nivel: courseLevel,
            instruccionesExtra: extraNotes,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.lab) {
          throw new Error(data.detail || 'No se pudo generar el laboratorio.');
        }
        onApplyLabConfig(data.lab);
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al comunicarse con Gemini IA.');
    } finally {
      setLoading(false);
    }
  };

  const formatScriptPlainText = (s: VideoScriptResult): string => {
    const lines: string[] = [];
    lines.push(`TÍTULO: ${s.titulo_video || unitTitle} (${s.duracion_objetivo || ''})`);
    lines.push('');
    lines.push(`HOOK (00:00 - 00:30):\n${s.hook || ''}`);
    lines.push('');
    (s.secciones || []).forEach((sec) => {
      lines.push(`[${sec.tiempo}] ${sec.titulo}`);
      lines.push(`QUÉ DECIR: ${sec.que_decir}`);
      lines.push(`EN PANTALLA: ${sec.que_mostrar_en_pantalla}`);
      lines.push('');
    });
    if (s.demo_codigo) {
      lines.push(`DEMO DE CÓDIGO:\n${s.demo_codigo}\n`);
    }
    if (s.cierre_cta) {
      lines.push(`CIERRE:\n${s.cierre_cta}`);
    }
    return lines.join('\n');
  };

  const handleInsertVideoBundleToLesson = () => {
    if (!videoScript) return;
    const blocks: CmsBlock[] = [
      {
        ...createDefaultBlock('video'),
        mediaUrl: '',
        caption: `${videoScript.titulo_video || unitTitle} (${videoScript.duracion_objetivo || `${videoDuration} min`})`,
      },
    ];

    if (videoScript.resumen_para_leccion && videoScript.resumen_para_leccion.length > 0) {
      blocks.push({
        ...createDefaultBlock('heading2'),
        text: 'Puntos Clave del Video',
      });
      blocks.push({
        ...createDefaultBlock('list'),
        listStyle: 'check',
        items: videoScript.resumen_para_leccion,
      });
    }

    if (videoScript.demo_codigo && videoScript.demo_codigo.trim()) {
      blocks.push({
        ...createDefaultBlock('code'),
        language: 'typescript',
        filename: 'demo-clase.ts',
        code: videoScript.demo_codigo,
      });
    }

    onApplyLessonBlocks(blocks, 'append');
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(4, 2, 10, 0.84)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 760,
          maxHeight: '90vh',
          overflowY: 'auto',
          background: '#0c051a',
          border: '1px solid #7c3aed',
          borderRadius: '20px',
          boxShadow: '0 24px 64px rgba(124, 58, 237, 0.35)',
          padding: '1.65rem 1.85rem',
          color: '#ffffff',
        }}
      >
        {/* Cabecera */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.15rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: '11px',
                background: 'linear-gradient(135deg, #7c3aed, #06b6d4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Sparkles size={19} color="#ffffff" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontFamily: "'Outfit', sans-serif", fontSize: '1.35rem' }}>
                Copiloto Gemini IA para Cursos
              </h3>
              <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
                Curso: {courseTitle} • Unidad: {unitTitle}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.14)',
              borderRadius: '9px',
              padding: '0.4rem',
              color: '#cbd5e1',
              cursor: 'pointer',
            }}
          >
            <X size={17} />
          </button>
        </div>

        {/* Pestañas de herramientas IA */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '1.25rem' }}>
          {[
            { id: 'lesson', label: 'Crear Lección', icon: <BookOpen size={14} /> },
            { id: 'video_script', label: 'Guion para Video', icon: <Video size={14} /> },
            { id: 'exam', label: 'Crear Examen', icon: <FileQuestion size={14} /> },
            { id: 'lab', label: 'Crear Laboratorio', icon: <FlaskConical size={14} /> },
          ].map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id as AiAssistantMode);
                  setErrorMsg(null);
                  setVideoScript(null);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.5rem 0.9rem',
                  borderRadius: '10px',
                  border: active ? '1px solid #a066ff' : '1px solid rgba(255,255,255,0.12)',
                  background: active ? 'rgba(160, 0, 255, 0.24)' : '#070312',
                  color: active ? '#ffffff' : '#94a3b8',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                }}
              >
                {t.icon} {t.label}
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div
            style={{
              marginBottom: '1rem',
              padding: '0.75rem 1rem',
              borderRadius: '10px',
              background: 'rgba(239, 68, 68, 0.16)',
              border: '1px solid #ef4444',
              color: '#fca5a5',
              fontSize: '0.84rem',
            }}
          >
            {errorMsg}
          </div>
        )}

        {/* Formulario dinámico */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#e9d5ff', marginBottom: '0.35rem' }}>
              {tab === 'lesson'
                ? 'Tema o título de la lección a redactar'
                : tab === 'video_script'
                  ? 'Tema del video que vas a grabar'
                  : tab === 'exam'
                    ? 'Temas a evaluar en este examen'
                    : 'Objetivo del laboratorio práctico'}
            </label>
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe brevemente el tema..."
              style={{
                width: '100%',
                background: '#060210',
                border: '1px solid #5b21b6',
                borderRadius: '10px',
                padding: '0.75rem 0.95rem',
                color: '#ffffff',
                fontSize: '0.9rem',
                outline: 'none',
              }}
            />
          </div>

          {tab === 'lesson' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', fontSize: '0.82rem', color: '#cbd5e1' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={incluirVideo} onChange={(e) => setIncluirVideo(e.target.checked)} />
                Incluir espacio de Video 🎥
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={incluirQuiz} onChange={(e) => setIncluirQuiz(e.target.checked)} />
                Incluir Quiz al final
              </label>
              <select
                value={insertMode}
                onChange={(e) => setInsertMode(e.target.value as any)}
                style={{
                  background: '#060210',
                  border: '1px solid #4a21a5',
                  borderRadius: '8px',
                  padding: '0.3rem 0.65rem',
                  color: '#ffffff',
                  fontSize: '0.78rem',
                }}
              >
                <option value="replace">Reemplazar bloques actuales</option>
                <option value="append">Añadir debajo de los bloques actuales</option>
              </select>
            </div>
          )}

          {tab === 'video_script' && (
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', color: '#cbd5e1', marginBottom: '0.3rem' }}>
                Duración aproximada del video: <strong style={{ color: '#c084fc' }}>{videoDuration} minutos</strong>
              </label>
              <input
                type="range"
                min={3}
                max={25}
                value={videoDuration}
                onChange={(e) => setVideoDuration(Number(e.target.value))}
                style={{ width: '100%', accentColor: '#a000ff' }}
              />
            </div>
          )}

          {tab === 'exam' && (
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', color: '#cbd5e1', marginBottom: '0.3rem' }}>
                Número de preguntas: <strong style={{ color: '#c084fc' }}>{examQuestionsCount}</strong>
              </label>
              <input
                type="range"
                min={3}
                max={12}
                value={examQuestionsCount}
                onChange={(e) => setExamQuestionsCount(Number(e.target.value))}
                style={{ width: '100%', accentColor: '#a000ff' }}
              />
            </div>
          )}

          {tab === 'lab' && (
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', color: '#cbd5e1', marginBottom: '0.35rem' }}>
                Lenguaje / Entorno del Laboratorio
              </label>
              <select
                value={labEnv}
                onChange={(e) => setLabEnv(e.target.value)}
                style={{
                  width: '100%',
                  background: '#060210',
                  border: '1px solid #4a21a5',
                  borderRadius: '10px',
                  padding: '0.65rem 0.9rem',
                  color: '#ffffff',
                }}
              >
                <option value="TypeScript">TypeScript / JavaScript</option>
                <option value="Python">Python / FastAPI</option>
                <option value="SQL">PostgreSQL / SQL</option>
                <option value="Bash / Linux">Bash / Ciberseguridad</option>
                <option value="Docker">Docker / Cloud</option>
              </select>
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', color: '#94a3b8', marginBottom: '0.3rem' }}>
              Instrucciones extra o borrador (opcional)
            </label>
            <textarea
              rows={2}
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder="Ej. Usa tono cercano, incluye un ejemplo con Express y explica errores comunes..."
              style={{
                width: '100%',
                background: '#060210',
                border: '1px solid rgba(168,85,247,0.3)',
                borderRadius: '10px',
                padding: '0.7rem 0.9rem',
                color: '#ffffff',
                fontSize: '0.84rem',
                outline: 'none',
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              disabled={loading}
              onClick={handleGenerate}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.78rem 1.45rem',
                borderRadius: '11px',
                border: 'none',
                background: 'linear-gradient(90deg, #7c3aed, #a000ff, #06b6d4)',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '0.9rem',
                cursor: loading ? 'wait' : 'pointer',
              }}
            >
              {loading ? <Loader2 size={16} /> : <Wand2 size={16} />}
              {loading
                ? 'Generando con Gemini IA...'
                : tab === 'lesson'
                  ? 'Generar Lección Completa'
                  : tab === 'video_script'
                    ? 'Generar Guion de Video'
                    : tab === 'exam'
                      ? 'Generar Preguntas del Examen'
                      : 'Generar Laboratorio Práctico'}
            </button>
          </div>
        </div>

        {/* Resultado visual del Guion de Video */}
        {videoScript && (
          <div
            style={{
              marginTop: '1.35rem',
              padding: '1.25rem',
              borderRadius: '14px',
              background: '#070312',
              border: '1px solid rgba(34, 211, 238, 0.45)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.9rem',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#67e8f9' }}>
                  GUION LISTO PARA GRABAR • {videoScript.duracion_objetivo || `${videoDuration} min`}
                </div>
                <h4 style={{ margin: '0.2rem 0 0', fontSize: '1.1rem' }}>
                  {videoScript.titulo_video || unitTitle}
                </h4>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(formatScriptPlainText(videoScript)).catch(() => {});
                    setCopiedScript(true);
                    setTimeout(() => setCopiedScript(false), 2000);
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.45rem 0.85rem',
                    borderRadius: '8px',
                    border: '1px solid rgba(255,255,255,0.16)',
                    background: 'rgba(255,255,255,0.05)',
                    color: '#e2e8f0',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {copiedScript ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                  {copiedScript ? 'Guion Copiado' : 'Copiar Guion'}
                </button>
                <button
                  type="button"
                  onClick={handleInsertVideoBundleToLesson}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.45rem 0.9rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#10b981',
                    color: '#052e16',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  <Plus size={14} /> Insertar Bloque Video + Resumen en Lección
                </button>
              </div>
            </div>

            {videoScript.hook && (
              <div style={{ padding: '0.8rem', borderRadius: '10px', background: 'rgba(160,0,255,0.12)', border: '1px solid rgba(160,102,255,0.35)' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#d8b4fe', marginBottom: '0.25rem' }}>
                  HOOK (00:00 – 00:30)
                </div>
                <div style={{ fontSize: '0.86rem', color: '#f1f5f9', lineHeight: 1.55 }}>{videoScript.hook}</div>
              </div>
            )}

            {(videoScript.secciones || []).map((sec, idx) => (
              <div
                key={idx}
                style={{
                  padding: '0.8rem 0.95rem',
                  borderRadius: '10px',
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <div style={{ fontSize: '0.76rem', fontWeight: 800, color: '#67e8f9', marginBottom: '0.25rem' }}>
                  [{sec.tiempo}] {sec.titulo}
                </div>
                <div style={{ fontSize: '0.85rem', color: '#e2e8f0', lineHeight: 1.55, marginBottom: '0.35rem' }}>
                  <strong>Qué decir:</strong> {sec.que_decir}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                  <strong>En pantalla:</strong> {sec.que_mostrar_en_pantalla}
                </div>
              </div>
            ))}

            {videoScript.cierre_cta && (
              <div style={{ fontSize: '0.84rem', color: '#a7f3d0' }}>
                <strong>Cierre:</strong> {videoScript.cierre_cta}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
