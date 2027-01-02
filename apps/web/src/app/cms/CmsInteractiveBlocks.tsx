'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Link2,
  Compass,
  MapPin,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import { CmsBlock, HotspotPin } from './CmsBlockTypes';

function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  if (arr.length <= 1) return arr;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    hash = (hash * 1664525 + 1013904223) >>> 0;
    const j = hash % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  // Asegurar que no quede exactamente igual al original cuando hay >= 2 elementos
  const sameAsOriginal = arr.every((v, idx) => v === items[idx]);
  if (sameAsOriginal && arr.length >= 2) {
    [arr[0], arr[1]] = [arr[1], arr[0]];
  }
  return arr;
}

/* =========================================================
   1. ORDENAR SECUENCIA (ORDER STEPS)
   ========================================================= */
export function OrderStepsBlock({
  block,
  editable,
  isSolved,
  onSolved,
}: {
  block: CmsBlock;
  editable?: boolean;
  isSolved?: boolean;
  onSolved?: () => void;
}) {
  const correctOrder = useMemo(
    () => (Array.isArray(block.orderSteps) && block.orderSteps.length > 0 ? block.orderSteps : []),
    [block.orderSteps]
  );

  const [items, setItems] = useState<string[]>(() =>
    editable ? [...correctOrder] : deterministicShuffle(correctOrder, block.id || 'order')
  );
  const [checked, setChecked] = useState<'idle' | 'ok' | 'err'>(isSolved ? 'ok' : 'idle');

  useEffect(() => {
    setItems(editable ? [...correctOrder] : deterministicShuffle(correctOrder, block.id || 'order'));
    setChecked(isSolved ? 'ok' : 'idle');
  }, [correctOrder, editable, block.id, isSolved]);

  const moveItem = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    setChecked('idle');
    setItems((prev) => {
      const next = [...prev];
      [next[idx], next[nextIdx]] = [next[nextIdx], next[idx]];
      return next;
    });
  };

  const handleVerify = () => {
    const allCorrect = items.length === correctOrder.length && items.every((val, i) => val === correctOrder[i]);
    setChecked(allCorrect ? 'ok' : 'err');
    if (allCorrect) onSolved?.();
  };

  const handleReset = () => {
    setItems(deterministicShuffle(correctOrder, `${block.id}_${Date.now()}`));
    setChecked('idle');
  };

  return (
    <div
      style={{
        background: 'var(--ac-surface, #ffffff)',
        border: `1px solid ${checked === 'ok' ? '#10b981' : 'var(--ac-border, #e2e8f0)'}`,
        borderRadius: '14px',
        padding: '1.35rem 1.45rem',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.55rem' }}>
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 700,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: 'var(--ac-accent, #4f46e5)',
          }}
        >
          Actividad · Ordenar Secuencia
        </span>
        {checked === 'ok' && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.74rem', fontWeight: 700, color: '#059669' }}>
            <CheckCircle2 size={14} /> Completada
          </span>
        )}
      </div>

      <div style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--ac-heading, #0f172a)', marginBottom: '0.95rem', lineHeight: 1.45 }}>
        {block.orderPrompt || 'Ordena los pasos en la secuencia correcta:'}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {items.map((text, idx) => {
          const isPositionOk = checked !== 'idle' && text === correctOrder[idx];
          const isPositionWrong = checked === 'err' && text !== correctOrder[idx];
          return (
            <div
              key={`${idx}_${text.slice(0, 16)}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.7rem',
                padding: '0.7rem 0.85rem',
                borderRadius: '10px',
                background: 'var(--ac-surface-2, #f8fafc)',
                border: `1px solid ${
                  isPositionOk ? '#10b981' : isPositionWrong ? '#ef4444' : 'var(--ac-border, #e2e8f0)'
                }`,
              }}
            >
              <span
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: '8px',
                  background: isPositionOk ? '#10b981' : isPositionWrong ? '#ef4444' : 'var(--ac-accent-soft, #eef2ff)',
                  color: isPositionOk || isPositionWrong ? '#ffffff' : 'var(--ac-accent, #4f46e5)',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {idx + 1}
              </span>
              <span style={{ flex: 1, fontSize: '0.88rem', color: 'var(--ac-prose, #334155)', lineHeight: 1.45 }}>
                {text}
              </span>
              {!editable && (
                <div style={{ display: 'inline-flex', gap: '0.25rem', flexShrink: 0 }}>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, -1)}
                    aria-label="Subir paso"
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '7px',
                      border: '1px solid var(--ac-border-strong, #cbd5e1)',
                      background: 'var(--ac-surface, #ffffff)',
                      color: 'var(--ac-heading, #0f172a)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: idx === 0 ? 'not-allowed' : 'pointer',
                      opacity: idx === 0 ? 0.35 : 1,
                    }}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => moveItem(idx, 1)}
                    aria-label="Bajar paso"
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '7px',
                      border: '1px solid var(--ac-border-strong, #cbd5e1)',
                      background: 'var(--ac-surface, #ffffff)',
                      color: 'var(--ac-heading, #0f172a)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: idx === items.length - 1 ? 'not-allowed' : 'pointer',
                      opacity: idx === items.length - 1 ? 0.35 : 1,
                    }}
                  >
                    <ArrowDown size={14} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!editable && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', marginTop: '0.95rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleReset}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.45rem 0.8rem',
              borderRadius: '8px',
              border: '1px solid var(--ac-border-strong, #cbd5e1)',
              background: 'transparent',
              color: 'var(--ac-muted, #64748b)',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={13} /> Barajar de nuevo
          </button>

          <button
            type="button"
            onClick={handleVerify}
            style={{
              padding: '0.52rem 1.1rem',
              borderRadius: '8px',
              border: 'none',
              background: 'var(--ac-accent, #4f46e5)',
              color: '#ffffff',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Verificar orden
          </button>
        </div>
      )}

      {checked === 'ok' && (
        <div style={{ marginTop: '0.8rem', padding: '0.72rem 0.95rem', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.35)', color: 'var(--ac-heading, #0f172a)', fontSize: '0.84rem', lineHeight: 1.5 }}>
          <strong style={{ color: '#059669' }}>¡Secuencia correcta!</strong>{' '}
          {block.orderExplanation || ''}
        </div>
      )}

      {checked === 'err' && (
        <div style={{ marginTop: '0.8rem', padding: '0.72rem 0.95rem', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#dc2626', fontSize: '0.83rem' }}>
          Algunos pasos están fuera de orden (marcados en rojo). Reordénalos y vuelve a verificar.
        </div>
      )}
    </div>
  );
}

/* =========================================================
   2. EMPAREJAR CONCEPTOS (MATCH PAIRS)
   ========================================================= */
const PAIR_COLORS = ['#4f46e5', '#0284c7', '#059669', '#d97706', '#7c3aed', '#db2777'];

export function MatchPairsBlock({
  block,
  editable,
  isSolved,
  onSolved,
}: {
  block: CmsBlock;
  editable?: boolean;
  isSolved?: boolean;
  onSolved?: () => void;
}) {
  const pairs = useMemo(
    () => (Array.isArray(block.matchPairs) ? block.matchPairs : []),
    [block.matchPairs]
  );

  const shuffledRight = useMemo(
    () => (editable ? pairs : deterministicShuffle(pairs, `${block.id}_right`)),
    [pairs, editable, block.id]
  );

  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null);
  // map: leftPairId -> rightPairId
  const [matches, setMatches] = useState<Record<string, string>>(() => {
    if (!isSolved) return {};
    const m: Record<string, string> = {};
    pairs.forEach((p) => {
      m[p.id] = p.id;
    });
    return m;
  });
  const [checked, setChecked] = useState<'idle' | 'ok' | 'err'>(isSolved ? 'ok' : 'idle');

  const handleSelectRight = (rightId: string) => {
    if (editable || !selectedLeftId) return;
    setChecked('idle');
    setMatches((prev) => {
      const next = { ...prev };
      // Si otro izquierdo tenía este derecho, liberarlo
      Object.keys(next).forEach((k) => {
        if (next[k] === rightId) delete next[k];
      });
      next[selectedLeftId] = rightId;
      return next;
    });
    setSelectedLeftId(null);
  };

  const handleVerify = () => {
    if (pairs.length === 0) return;
    const ok = pairs.every((p) => matches[p.id] === p.id);
    setChecked(ok ? 'ok' : 'err');
    if (ok) onSolved?.();
  };

  const getLeftIndexForRight = (rightId: string) => {
    const matchedLeftId = Object.keys(matches).find((k) => matches[k] === rightId);
    if (!matchedLeftId) return -1;
    return pairs.findIndex((p) => p.id === matchedLeftId);
  };

  return (
    <div
      style={{
        background: 'var(--ac-surface, #ffffff)',
        border: `1px solid ${checked === 'ok' ? '#10b981' : 'var(--ac-border, #e2e8f0)'}`,
        borderRadius: '14px',
        padding: '1.35rem 1.45rem',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
        <span style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ac-accent, #4f46e5)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <Link2 size={13} /> Actividad · Emparejar Conceptos
        </span>
        {checked === 'ok' && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.74rem', fontWeight: 700, color: '#059669' }}>
            <CheckCircle2 size={14} /> Completada
          </span>
        )}
      </div>

      <div style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--ac-heading, #0f172a)', marginBottom: '0.35rem' }}>
        {block.matchPrompt || 'Relaciona cada concepto de la izquierda con su definición correspondiente:'}
      </div>
      {!editable && (
        <div style={{ fontSize: '0.78rem', color: 'var(--ac-muted, #64748b)', marginBottom: '0.9rem' }}>
          Haz clic en un término de la izquierda y luego en su pareja a la derecha.
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.9rem' }}>
        {/* Columna izquierda */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {pairs.map((p, idx) => {
            const isSelected = selectedLeftId === p.id;
            const isPaired = Boolean(matches[p.id]);
            const pairColor = PAIR_COLORS[idx % PAIR_COLORS.length];
            const isWrong = checked === 'err' && matches[p.id] !== p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  if (editable) return;
                  setSelectedLeftId((curr) => (curr === p.id ? null : p.id));
                }}
                style={{
                  textAlign: 'left',
                  padding: '0.72rem 0.85rem',
                  borderRadius: '10px',
                  border: `1.5px solid ${
                    isWrong
                      ? '#ef4444'
                      : isSelected
                        ? 'var(--ac-accent, #4f46e5)'
                        : isPaired
                          ? pairColor
                          : 'var(--ac-border, #e2e8f0)'
                  }`,
                  background: isSelected ? 'var(--ac-accent-soft, #eef2ff)' : 'var(--ac-surface-2, #f8fafc)',
                  color: 'var(--ac-heading, #0f172a)',
                  fontSize: '0.86rem',
                  fontWeight: 600,
                  cursor: editable ? 'default' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.55rem',
                }}
              >
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: '6px',
                    background: isPaired ? pairColor : 'var(--ac-surface, #ffffff)',
                    border: `1px solid ${isPaired ? pairColor : 'var(--ac-border-strong, #cbd5e1)'}`,
                    color: isPaired ? '#ffffff' : 'var(--ac-muted, #64748b)',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {idx + 1}
                </span>
                <span>{p.left}</span>
              </button>
            );
          })}
        </div>

        {/* Columna derecha */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {shuffledRight.map((p) => {
            const matchedLeftIdx = getLeftIndexForRight(p.id);
            const pairColor = matchedLeftIdx >= 0 ? PAIR_COLORS[matchedLeftIdx % PAIR_COLORS.length] : undefined;
            const isCorrectMatch = checked !== 'idle' && matchedLeftIdx >= 0 && pairs[matchedLeftIdx]?.id === p.id;
            const isWrongMatch = checked === 'err' && matchedLeftIdx >= 0 && pairs[matchedLeftIdx]?.id !== p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectRight(p.id)}
                style={{
                  textAlign: 'left',
                  padding: '0.72rem 0.85rem',
                  borderRadius: '10px',
                  border: `1.5px solid ${
                    isWrongMatch
                      ? '#ef4444'
                      : isCorrectMatch
                        ? '#10b981'
                        : pairColor
                          ? pairColor
                          : selectedLeftId
                            ? 'var(--ac-border-strong, #94a3b8)'
                            : 'var(--ac-border, #e2e8f0)'
                  }`,
                  background: 'var(--ac-surface-2, #f8fafc)',
                  color: 'var(--ac-prose, #334155)',
                  fontSize: '0.84rem',
                  lineHeight: 1.45,
                  cursor: editable ? 'default' : selectedLeftId ? 'pointer' : 'default',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.6rem',
                }}
              >
                <span>{p.right}</span>
                {matchedLeftIdx >= 0 && (
                  <span
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: '6px',
                      background: isWrongMatch ? '#ef4444' : isCorrectMatch ? '#10b981' : pairColor,
                      color: '#ffffff',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {matchedLeftIdx + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {!editable && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.95rem', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => {
              setMatches({});
              setSelectedLeftId(null);
              setChecked('idle');
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.45rem 0.8rem',
              borderRadius: '8px',
              border: '1px solid var(--ac-border-strong, #cbd5e1)',
              background: 'transparent',
              color: 'var(--ac-muted, #64748b)',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={13} /> Reiniciar
          </button>

          <button
            type="button"
            disabled={Object.keys(matches).length < pairs.length}
            onClick={handleVerify}
            style={{
              padding: '0.52rem 1.1rem',
              borderRadius: '8px',
              border: 'none',
              background: 'var(--ac-accent, #4f46e5)',
              color: '#ffffff',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: Object.keys(matches).length < pairs.length ? 'not-allowed' : 'pointer',
              opacity: Object.keys(matches).length < pairs.length ? 0.5 : 1,
            }}
          >
            Verificar emparejamiento ({Object.keys(matches).length}/{pairs.length})
          </button>
        </div>
      )}

      {checked === 'ok' && (
        <div style={{ marginTop: '0.8rem', padding: '0.72rem 0.95rem', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.35)', color: '#059669', fontSize: '0.84rem', fontWeight: 600 }}>
          ¡Excelente! Todas las parejas son correctas.
        </div>
      )}

      {checked === 'err' && (
        <div style={{ marginTop: '0.8rem', padding: '0.72rem 0.95rem', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#dc2626', fontSize: '0.83rem' }}>
          Algunas relaciones no coinciden (marcadas en rojo). Ajusta las parejas y vuelve a comprobar.
        </div>
      )}
    </div>
  );
}

/* =========================================================
   3. ESCENARIO DE DECISIÓN / CASO PRÁCTICO
   ========================================================= */
export function DecisionScenarioBlock({
  block,
  editable,
  isSolved,
  onSolved,
}: {
  block: CmsBlock;
  editable?: boolean;
  isSolved?: boolean;
  onSolved?: () => void;
}) {
  const options = useMemo(
    () => (Array.isArray(block.scenarioOptions) ? block.scenarioOptions : []),
    [block.scenarioOptions]
  );
  const hasBestOption = options.some((o) => o.quality === 'best');
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    isSolved ? options.find((o) => o.quality === 'best')?.id || options[0]?.id || null : null
  );

  const selectedOpt = options.find((o) => o.id === selectedId) || null;
  const solvedNow = Boolean(
    isSolved || (selectedOpt && (selectedOpt.quality === 'best' || !hasBestOption))
  );

  const handleChoose = (optId: string) => {
    if (editable) return;
    setSelectedId(optId);
    const chosen = options.find((o) => o.id === optId);
    if (chosen && (chosen.quality === 'best' || !hasBestOption)) {
      onSolved?.();
    }
  };

  return (
    <div
      style={{
        background: 'var(--ac-surface, #ffffff)',
        border: `1px solid ${solvedNow ? '#10b981' : 'var(--ac-border, #e2e8f0)'}`,
        borderRadius: '14px',
        padding: '1.35rem 1.45rem',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
        <span style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ac-accent, #4f46e5)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <Compass size={13} /> Escenario de Decisión · Caso Práctico
        </span>
        {solvedNow && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.74rem', fontWeight: 700, color: '#059669' }}>
            <CheckCircle2 size={14} /> Resuelto
          </span>
        )}
      </div>

      <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.05rem', fontWeight: 700, color: 'var(--ac-heading, #0f172a)' }}>
        {block.scenarioTitle || 'Situación práctica profesional'}
      </h3>

      <p
        style={{
          margin: '0 0 1rem',
          padding: '0.85rem 1rem',
          borderRadius: '10px',
          background: 'var(--ac-surface-2, #f8fafc)',
          borderLeft: '3px solid var(--ac-accent, #4f46e5)',
          color: 'var(--ac-prose, #334155)',
          fontSize: '0.9rem',
          lineHeight: 1.6,
        }}
      >
        {block.scenarioContext || 'Analiza el escenario y selecciona la mejor decisión.'}
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
        {options.map((opt, idx) => {
          const isPicked = selectedId === opt.id;
          const borderColor = !isPicked
            ? 'var(--ac-border, #e2e8f0)'
            : opt.quality === 'best'
              ? '#10b981'
              : opt.quality === 'partial'
                ? '#f59e0b'
                : '#ef4444';

          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleChoose(opt.id)}
              style={{
                textAlign: 'left',
                padding: '0.8rem 0.95rem',
                borderRadius: '10px',
                border: `1.5px solid ${borderColor}`,
                background: isPicked ? 'var(--ac-surface-2, #f8fafc)' : 'var(--ac-surface, #ffffff)',
                color: 'var(--ac-heading, #0f172a)',
                fontSize: '0.88rem',
                lineHeight: 1.5,
                cursor: editable ? 'default' : 'pointer',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.6rem',
              }}
            >
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '999px',
                  background: isPicked ? borderColor : 'var(--ac-surface-2, #f1f5f9)',
                  color: isPicked ? '#ffffff' : 'var(--ac-muted, #64748b)',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  marginTop: 1,
                }}
              >
                {String.fromCharCode(65 + idx)}
              </span>
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      {selectedOpt && (
        <div
          style={{
            marginTop: '0.95rem',
            padding: '0.9rem 1rem',
            borderRadius: '10px',
            background:
              selectedOpt.quality === 'best'
                ? 'rgba(16, 185, 129, 0.12)'
                : selectedOpt.quality === 'partial'
                  ? 'rgba(245, 158, 11, 0.12)'
                  : 'rgba(239, 68, 68, 0.1)',
            border: `1px solid ${
              selectedOpt.quality === 'best'
                ? 'rgba(16, 185, 129, 0.35)'
                : selectedOpt.quality === 'partial'
                  ? 'rgba(245, 158, 11, 0.35)'
                  : 'rgba(239, 68, 68, 0.35)'
            }`,
            fontSize: '0.86rem',
            lineHeight: 1.58,
            color: 'var(--ac-prose, #334155)',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontWeight: 700,
              marginBottom: '0.3rem',
              color:
                selectedOpt.quality === 'best'
                  ? '#059669'
                  : selectedOpt.quality === 'partial'
                    ? '#b45309'
                    : '#dc2626',
            }}
          >
            {selectedOpt.quality === 'best' ? (
              <>
                <CheckCircle2 size={15} /> Decisión recomendada
              </>
            ) : selectedOpt.quality === 'partial' ? (
              <>
                <AlertTriangle size={15} /> Decisión parcial — prueba otra alternativa óptima
              </>
            ) : (
              <>
                <XCircle size={15} /> Decisión riesgosa — analiza la alternativa recomendada
              </>
            )}
          </div>
          <div>{selectedOpt.outcome}</div>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   4. IMAGEN CON HOTSPOTS INTERACTIVOS
   ========================================================= */
export function ImageHotspotsBlock({
  block,
  editable,
  isSolved,
  onSolved,
  onUpdateBlock,
}: {
  block: CmsBlock;
  editable?: boolean;
  isSolved?: boolean;
  onSolved?: () => void;
  onUpdateBlock?: (patch: Partial<CmsBlock>) => void;
}) {
  const hotspots = useMemo(
    () => (Array.isArray(block.hotspots) ? block.hotspots : []),
    [block.hotspots]
  );

  const [activeId, setActiveId] = useState<string | null>(hotspots[0]?.id || null);
  const [visitedIds, setVisitedIds] = useState<string[]>(() =>
    isSolved ? hotspots.map((h) => h.id) : []
  );

  const activePin = hotspots.find((h) => h.id === activeId) || hotspots[0] || null;

  const handleSelectPin = (pin: HotspotPin) => {
    setActiveId(pin.id);
    if (editable) return;
    setVisitedIds((prev) => {
      if (prev.includes(pin.id)) return prev;
      const next = [...prev, pin.id];
      if (hotspots.length > 0 && next.length >= hotspots.length) {
        onSolved?.();
      }
      return next;
    });
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!editable || !onUpdateBlock) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    const newPin: HotspotPin = {
      id: `hs_${Date.now()}`,
      x: Math.max(4, Math.min(96, x)),
      y: Math.max(6, Math.min(94, y)),
      title: `Punto ${hotspots.length + 1}`,
      description: 'Explica qué ocurre en esta sección del diagrama.',
    };
    onUpdateBlock({ hotspots: [...hotspots, newPin] });
    setActiveId(newPin.id);
  };

  const exploredCount = isSolved ? hotspots.length : visitedIds.length;
  const allExplored = hotspots.length > 0 && exploredCount >= hotspots.length;

  return (
    <div
      style={{
        background: 'var(--ac-surface, #ffffff)',
        border: `1px solid ${allExplored ? '#10b981' : 'var(--ac-border, #e2e8f0)'}`,
        borderRadius: '14px',
        padding: '1.25rem 1.35rem',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.55rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ac-accent, #4f46e5)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <MapPin size={13} /> Imagen Interactiva · Puntos Clave
        </span>
        {!editable && hotspots.length > 0 && (
          <span style={{ fontSize: '0.74rem', fontWeight: 700, color: allExplored ? '#059669' : 'var(--ac-muted, #64748b)' }}>
            {allExplored ? '✔ Todos explorados' : `${exploredCount} / ${hotspots.length} puntos explorados`}
          </span>
        )}
      </div>

      {block.hotspotsTitle && (
        <div style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--ac-heading, #0f172a)', marginBottom: '0.75rem' }}>
          {block.hotspotsTitle}
        </div>
      )}

      {/* Lienzo de la imagen + pines numerados */}
      <div
        onClick={handleCanvasClick}
        style={{
          position: 'relative',
          width: '100%',
          minHeight: block.hotspotImageUrl ? 220 : 260,
          borderRadius: '12px',
          overflow: 'hidden',
          border: '1px solid var(--ac-border-strong, #cbd5e1)',
          background: block.hotspotImageUrl
            ? '#0f172a'
            : 'linear-gradient(135deg, var(--ac-surface-2, #f8fafc) 0%, var(--ac-surface, #ffffff) 100%)',
          cursor: editable ? 'crosshair' : 'default',
        }}
      >
        {block.hotspotImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={block.hotspotImageUrl}
            alt={block.hotspotsTitle || 'Diagrama interactivo'}
            style={{ width: '100%', height: 'auto', display: 'block', maxHeight: 460, objectFit: 'contain' }}
          />
        ) : (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage:
                'radial-gradient(var(--ac-border-strong, #cbd5e1) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1.5rem',
              textAlign: 'center',
              pointerEvents: 'none',
            }}
          >
            <Sparkles size={22} color="var(--ac-accent, #4f46e5)" style={{ marginBottom: '0.4rem' }} />
            <span style={{ fontSize: '0.82rem', color: 'var(--ac-muted, #64748b)', maxWidth: 360 }}>
              {editable
                ? 'Sube una imagen o diagrama en el panel derecho. También puedes hacer clic aquí para colocar pines.'
                : 'Haz clic en cada pin numerado para explorar los detalles.'}
            </span>
          </div>
        )}

        {hotspots.map((pin, idx) => {
          const isCurrent = activePin?.id === pin.id;
          const isVisited = isSolved || visitedIds.includes(pin.id);
          return (
            <button
              key={pin.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSelectPin(pin);
              }}
              style={{
                position: 'absolute',
                left: `${pin.x}%`,
                top: `${pin.y}%`,
                transform: 'translate(-50%, -50%)',
                width: 30,
                height: 30,
                borderRadius: '999px',
                border: '2px solid #ffffff',
                background: isCurrent ? '#4f46e5' : isVisited ? '#059669' : '#0f172a',
                color: '#ffffff',
                fontSize: '0.76rem',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: isCurrent
                  ? '0 0 0 5px rgba(79, 70, 229, 0.28), 0 4px 12px rgba(0,0,0,0.28)'
                  : '0 3px 10px rgba(0,0,0,0.28)',
                zIndex: isCurrent ? 5 : 2,
              }}
              title={pin.title}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      {/* Tarjeta explicativa del pin activo */}
      {activePin && (
        <div
          style={{
            marginTop: '0.85rem',
            padding: '0.9rem 1rem',
            borderRadius: '10px',
            background: 'var(--ac-surface-2, #f8fafc)',
            border: '1px solid var(--ac-border, #e2e8f0)',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--ac-heading, #0f172a)', marginBottom: '0.25rem' }}>
            {activePin.title}
          </div>
          <div style={{ fontSize: '0.86rem', color: 'var(--ac-prose, #334155)', lineHeight: 1.55 }}>
            {activePin.description}
          </div>
        </div>
      )}

      {editable && (
        <div style={{ marginTop: '0.55rem', fontSize: '0.73rem', color: 'var(--ac-muted, #64748b)' }}>
          Tip: Haz clic en cualquier punto de la imagen para añadir un nuevo hotspot o edítalos en el panel derecho.
        </div>
      )}
    </div>
  );
}
