'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Check,
  Info,
  Lightbulb,
  AlertTriangle,
  ShieldAlert,
  HelpCircle,
  ChevronDown,
  ChevronRight,
  RotateCw,
  ArrowRight,
  ArrowDown,
  Terminal as TerminalIcon,
  ExternalLink,
} from 'lucide-react';
import { BlockBoxStyle, CmsBlock } from './CmsBlockTypes';
import {
  OrderStepsBlock,
  MatchPairsBlock,
  DecisionScenarioBlock,
  ImageHotspotsBlock,
} from './CmsInteractiveBlocks';
import CmsFreeCanvasBlock from './CmsFreeCanvasBlock';
import { getAuthHeaders } from '../lib/authHeaders';

export function getVideoEmbedUrl(url: string): { kind: 'iframe' | 'direct' | 'empty'; src: string; provider?: string } {
  const clean = (url || '').trim();
  if (!clean) return { kind: 'empty', src: '' };
  try {
    // YouTube (watch, youtu.be, shorts, embed)
    if (clean.includes('youtube.com/embed/')) {
      return { kind: 'iframe', src: clean, provider: 'YouTube' };
    }
    const ytShort = clean.match(/youtu\.be\/([a-zA-Z0-9_-]{6,})/);
    if (ytShort) {
      return { kind: 'iframe', src: `https://www.youtube.com/embed/${ytShort[1]}`, provider: 'YouTube' };
    }
    const ytShortsPath = clean.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]{6,})/);
    if (ytShortsPath) {
      return { kind: 'iframe', src: `https://www.youtube.com/embed/${ytShortsPath[1]}`, provider: 'YouTube' };
    }
    const ytWatch = clean.match(/[?&]v=([a-zA-Z0-9_-]{6,})/);
    if (ytWatch && clean.includes('youtube')) {
      return { kind: 'iframe', src: `https://www.youtube.com/embed/${ytWatch[1]}`, provider: 'YouTube' };
    }

    // Vimeo
    const vimeoMatch = clean.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vimeoMatch) {
      return { kind: 'iframe', src: `https://player.vimeo.com/video/${vimeoMatch[1]}`, provider: 'Vimeo' };
    }

    // Loom
    const loomMatch = clean.match(/loom\.com\/(?:share|embed)\/([a-zA-Z0-9]+)/);
    if (loomMatch) {
      return { kind: 'iframe', src: `https://www.loom.com/embed/${loomMatch[1]}`, provider: 'Loom' };
    }

    // Google Drive
    const driveMatch = clean.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (driveMatch) {
      return { kind: 'iframe', src: `https://drive.google.com/file/d/${driveMatch[1]}/preview`, provider: 'Google Drive' };
    }

    return { kind: 'direct', src: clean, provider: 'Video' };
  } catch {
    return { kind: 'direct', src: clean };
  }
}

const CODE_KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'return', 'async', 'await', 'import', 'export', 'from', 'default',
  'if', 'else', 'for', 'while', 'switch', 'case', 'break', 'continue', 'try', 'catch', 'finally', 'throw',
  'new', 'class', 'extends', 'interface', 'type', 'enum', 'public', 'private', 'readonly', 'typeof', 'in', 'of',
  'true', 'false', 'null', 'undefined', 'void', 'this', 'super',
  'def', 'elif', 'lambda', 'pass', 'with', 'as', 'yield', 'raise', 'None', 'True', 'False', 'and', 'or', 'not',
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE', 'TABLE', 'ALTER',
  'JOIN', 'INNER', 'LEFT', 'RIGHT', 'ON', 'ORDER', 'BY', 'GROUP', 'LIMIT', 'RETURNING', 'AND', 'OR', 'NOT', 'AS',
  'select', 'from', 'where', 'insert', 'into', 'values', 'update', 'set', 'delete', 'create', 'table', 'join',
  'RUN', 'COPY', 'WORKDIR', 'EXPOSE', 'CMD', 'ENTRYPOINT', 'ENV', 'ARG', 'docker', 'sudo', 'npm', 'npx', 'git', 'curl',
]);

function renderHighlightedLine(line: string, lineIdx: number): React.ReactNode {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('--')) {
    return (
      <span key={lineIdx} style={{ color: '#64748b', fontStyle: 'italic' }}>
        {line}
      </span>
    );
  }

  const tokenRegex =
    /(\/\/.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b(?=\s*\()|\b[A-Za-z_][A-Za-z0-9_]*\b|@[A-Za-z_][A-Za-z0-9_.]*)/g;

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('//')) {
      parts.push(
        <span key={key++} style={{ color: '#64748b', fontStyle: 'italic' }}>
          {token}
        </span>
      );
    } else if (token.startsWith('"') || token.startsWith("'") || token.startsWith('`')) {
      parts.push(
        <span key={key++} style={{ color: '#6ee7b7' }}>
          {token}
        </span>
      );
    } else if (token.startsWith('@')) {
      parts.push(
        <span key={key++} style={{ color: '#f472b6' }}>
          {token}
        </span>
      );
    } else if (/^\d/.test(token)) {
      parts.push(
        <span key={key++} style={{ color: '#fbbf24' }}>
          {token}
        </span>
      );
    } else if (CODE_KEYWORDS.has(token)) {
      parts.push(
        <span key={key++} style={{ color: '#c084fc', fontWeight: 600 }}>
          {token}
        </span>
      );
    } else if (line[match.index + token.length] === '(') {
      parts.push(
        <span key={key++} style={{ color: '#38bdf8' }}>
          {token}
        </span>
      );
    } else {
      parts.push(token);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }

  return parts.length > 0 ? parts : ' ';
}

/**
 * Renderiza formato enriquecido inline:
 * **negrita**, *cursiva*, __subrayado__, ==resaltado==, `código`, [texto](url)
 */
export function renderRichInline(text?: string): React.ReactNode {
  if (!text) return null;

  const tokenRegex =
    /(\*\*[^*]+\*\*|==[^=]+==|__[^_]+__|`[^`]+`|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} style={{ fontWeight: 700, color: 'inherit' }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('==') && part.endsWith('==') && part.length > 4) {
      return (
        <mark
          key={idx}
          style={{
            background: 'var(--ac-accent-soft, rgba(99, 102, 241, 0.14))',
            color: 'inherit',
            padding: '0.06rem 0.34rem',
            borderRadius: '4px',
            fontWeight: 600,
          }}
        >
          {part.slice(2, -2)}
        </mark>
      );
    }
    if (part.startsWith('__') && part.endsWith('__') && part.length > 4) {
      return (
        <span
          key={idx}
          style={{ textDecoration: 'underline', textDecorationColor: '#a066ff', textUnderlineOffset: '3px' }}
        >
          {part.slice(2, -2)}
        </span>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          style={{
            fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
            fontSize: '0.86em',
            background: 'var(--ac-surface-2, rgba(255, 255, 255, 0.07))',
            border: '1px solid var(--ac-border, rgba(255, 255, 255, 0.12))',
            color: 'var(--ac-accent-bright, #818cf8)',
            padding: '0.1rem 0.38rem',
            borderRadius: '5px',
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={idx}
          href={linkMatch[2]}
          target="_blank"
          rel="noreferrer"
          style={{
            color: 'var(--ac-accent, #4f46e5)',
            textDecoration: 'underline',
            fontWeight: 600,
          }}
        >
          {linkMatch[1]}
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function getFontFamilyCss(ff?: BlockBoxStyle['fontFamily']): string | undefined {
  if (!ff) return undefined;
  switch (ff) {
    case 'display':
      return "'Rajdhani', sans-serif";
    case 'mono':
      return "'Fira Code', Consolas, Monaco, monospace";
    case 'serif':
      return "Georgia, 'Times New Roman', serif";
    case 'sans':
      return "'Inter', system-ui, sans-serif";
  }
}

function getShadowCss(preset?: BlockBoxStyle['shadowPreset']): string | undefined {
  switch (preset) {
    case 'soft':
      return '0 10px 28px rgba(0,0,0,0.35)';
    case 'deep':
      return '0 22px 54px rgba(0,0,0,0.68)';
    case 'glow-purple':
      return '0 0 32px rgba(168, 85, 247, 0.38)';
    case 'glow-red':
      return '0 0 32px rgba(160, 102, 255, 0.38)';
    case 'glow-cyan':
      return '0 0 32px rgba(34, 211, 238, 0.35)';
    default:
      return undefined;
  }
}

export default function CmsBlockRenderer({
  block,
  editable = false,
  isSolved = false,
  onUpdateBlock,
  onActivitySolved,
}: {
  block: CmsBlock;
  editable?: boolean;
  isSolved?: boolean;
  onUpdateBlock?: (patch: Partial<CmsBlock>) => void;
  onActivitySolved?: (blockId: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [activeTabIdx, setActiveTabIdx] = useState(0);
  const [openAccMap, setOpenAccMap] = useState<Record<number, boolean>>({ 0: true });
  const [flippedMap, setFlippedMap] = useState<Record<number, boolean>>({});
  const [challengeInput, setChallengeInput] = useState<string>(block.challengeStarter || '');
  const [challengeResult, setChallengeResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [showChallengeHint, setShowChallengeHint] = useState(false);
  const [blankValues, setBlankValues] = useState<Record<number, string>>({});
  const [blankChecked, setBlankChecked] = useState<boolean | null>(null);

  const st = block.style || {};

  const getGradientStyle = (grad?: string): React.CSSProperties => {
    if (grad === 'purple-red') {
      return {
        background: 'linear-gradient(90deg, #c084fc 0%, #a066ff 100%)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
      };
    }
    if (grad === 'cyan-blue') {
      return {
        background: 'linear-gradient(90deg, #22d3ee 0%, #818cf8 100%)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
      };
    }
    if (grad === 'gold') {
      return {
        background: 'linear-gradient(90deg, #fde047 0%, #f97316 100%)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
      };
    }
    if (grad === 'emerald') {
      return {
        background: 'linear-gradient(90deg, #34d399 0%, #22d3ee 100%)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
      };
    }
    return {};
  };

  const typographyOverrides: React.CSSProperties = {
    ...(st.fontFamily ? { fontFamily: getFontFamilyCss(st.fontFamily) } : {}),
    ...(st.fontSizePx ? { fontSize: `${st.fontSizePx}px` } : {}),
    ...(st.fontWeight ? { fontWeight: st.fontWeight } : {}),
    ...(typeof st.letterSpacing === 'number' ? { letterSpacing: `${st.letterSpacing}px` } : {}),
    ...(typeof st.lineHeight === 'number' ? { lineHeight: st.lineHeight } : {}),
    ...(st.textTransform && st.textTransform !== 'none'
      ? { textTransform: st.textTransform }
      : {}),
  };

  const shapeStyles: React.CSSProperties = (() => {
    switch (st.shapePreset) {
      case 'rounded':
        return {
          borderRadius: '28px',
          padding: `${st.paddingY ?? 18}px ${st.paddingX ?? 22}px`,
          background: st.bgCustom || 'rgba(14, 16, 24, 0.9)',
          border: '1px solid rgba(255,255,255,0.09)',
        };
      case 'pill':
        return {
          borderRadius: '44px',
          padding: `${st.paddingY ?? 18}px ${st.paddingX ?? 28}px`,
          background: st.bgCustom || 'rgba(14, 16, 24, 0.92)',
          border: '1px solid rgba(255,255,255,0.1)',
        };
      case 'cut-corner':
        return {
          clipPath: 'polygon(18px 0, 100% 0, 100% calc(100% - 18px), calc(100% - 18px) 100%, 0 100%, 0 18px)',
          padding: `${st.paddingY ?? 20}px ${st.paddingX ?? 24}px`,
          background: st.bgCustom || '#101320',
          border: '1px solid rgba(167, 139, 250, 0.28)',
        };
      case 'left-accent':
        return {
          borderRadius: '0 14px 14px 0',
          borderLeft: `4px solid ${st.accentColor || st.borderColor || '#8b5cf6'}`,
          padding: `${st.paddingY ?? 16}px ${st.paddingX ?? 22}px`,
          background: st.bgCustom || 'rgba(14, 16, 24, 0.88)',
        };
      case 'glass':
        return {
          borderRadius: `${st.borderRadius ?? 18}px`,
          padding: `${st.paddingY ?? 20}px ${st.paddingX ?? 22}px`,
          background: st.bgCustom || 'rgba(255, 255, 255, 0.04)',
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
        };
      case 'floating':
        return {
          borderRadius: `${st.borderRadius ?? 20}px`,
          padding: `${st.paddingY ?? 22}px ${st.paddingX ?? 24}px`,
          background: st.bgCustom || '#111421',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          boxShadow: '0 22px 52px rgba(0, 0, 0, 0.55)',
        };
      default:
        return {};
    }
  })();

  const hasBoxWrapper =
    st.paddingY !== undefined ||
    st.paddingX !== undefined ||
    st.marginY !== undefined ||
    st.bgCustom ||
    st.useGradientBg ||
    (st.shapePreset && st.shapePreset !== 'default') ||
    (st.borderWidth && st.borderWidth > 0) ||
    (st.shadowPreset && st.shadowPreset !== 'none');

  const wrapperStyle: React.CSSProperties = hasBoxWrapper
    ? {
        ...shapeStyles,
        ...(st.paddingY !== undefined || st.paddingX !== undefined
          ? { padding: `${st.paddingY ?? 0}px ${st.paddingX ?? 0}px` }
          : {}),
        ...(st.marginY !== undefined ? { margin: `${st.marginY}px 0` } : {}),
        ...(st.useGradientBg
          ? {
              background: `linear-gradient(${st.bgAngle ?? 135}deg, ${st.bgCustom || '#4c1d95'}, ${
                st.bgGradient2 || '#1e1b4b'
              })`,
            }
          : st.bgCustom
            ? { background: st.bgCustom }
            : {}),
        ...(st.borderWidth && st.borderWidth > 0
          ? {
              border: `${st.borderWidth}px ${st.borderStyle || 'solid'} ${
                st.borderColor || 'rgba(255,255,255,0.14)'
              }`,
            }
          : {}),
        ...(st.borderRadius !== undefined ? { borderRadius: `${st.borderRadius}px` } : {}),
        ...(st.shadowPreset && st.shadowPreset !== 'none'
          ? { boxShadow: getShadowCss(st.shadowPreset) }
          : {}),
      }
    : {};

  const DEFAULT_LIGHT_TEXTS = new Set([
    '#ffffff',
    '#fff',
    '#f8fafc',
    '#f1f5f9',
    '#e2e8f0',
    '#cbd5e1',
    '#a066ff',
    '#c084fc',
  ]);

  const resolveHeadingColor = (raw?: string) => {
    if (!raw || DEFAULT_LIGHT_TEXTS.has(raw.trim().toLowerCase())) {
      return 'var(--ac-heading, #f8fafc)';
    }
    return raw;
  };

  const resolveBodyColor = (raw?: string) => {
    if (!raw || DEFAULT_LIGHT_TEXTS.has(raw.trim().toLowerCase())) {
      return 'var(--ac-prose, #cbd5e1)';
    }
    return raw;
  };

  const renderInner = (): React.ReactNode => {
    switch (block.type) {
      case 'heading1':
        return (
          <h1
            style={{
              fontFamily: "'Source Serif 4', Georgia, serif",
              fontSize: 'clamp(1.75rem, 3vw, 2.35rem)',
              fontWeight: 700,
              lineHeight: 1.2,
              letterSpacing: '-0.02em',
              textAlign: block.align || 'left',
              color: resolveHeadingColor(block.color),
              margin: '0.35rem 0',
              ...typographyOverrides,
              ...getGradientStyle(block.gradientText),
            }}
          >
            {renderRichInline(block.text)}
          </h1>
        );

      case 'heading2':
        return (
          <h2
            style={{
              fontFamily: "'Source Serif 4', Georgia, serif",
              fontSize: 'clamp(1.4rem, 2.2vw, 1.8rem)',
              fontWeight: 700,
              lineHeight: 1.25,
              letterSpacing: '-0.015em',
              textAlign: block.align || 'left',
              color: resolveHeadingColor(block.color),
              margin: '0.35rem 0',
              paddingBottom: '0.45rem',
              borderBottom: '1px solid var(--ac-border, rgba(255, 255, 255, 0.1))',
              ...typographyOverrides,
            }}
          >
            {renderRichInline(block.text)}
          </h2>
        );

      case 'heading3':
        return (
          <div style={{ textAlign: block.align || 'left', margin: '0.3rem 0' }}>
            {block.subtitle && (
              <div
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  color: 'var(--ac-accent, #6366f1)',
                  marginBottom: '0.25rem',
                }}
              >
                {block.subtitle}
              </div>
            )}
            <h3
              style={{
                fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
                fontSize: '1.25rem',
                fontWeight: 700,
                color: resolveHeadingColor(block.color),
                margin: 0,
                ...typographyOverrides,
              }}
            >
              {renderRichInline(block.text)}
            </h3>
          </div>
        );

      case 'paragraph': {
        const sizeMap = { sm: '0.9rem', md: '1rem', lg: '1.12rem', xl: '1.25rem' };
        const hasBg = block.bgColor && block.bgColor !== 'transparent';
        return (
          <p
            style={{
              fontSize: sizeMap[block.fontSize || 'md'],
              lineHeight: 1.78,
              textAlign: block.align || 'left',
              color: resolveBodyColor(block.color),
              backgroundColor: hasBg ? block.bgColor : 'transparent',
              padding: hasBg ? '1.25rem 1.5rem' : 0,
              borderRadius: hasBg ? '12px' : 0,
              border: hasBg ? '1px solid var(--ac-border, rgba(255,255,255,0.08))' : 'none',
              whiteSpace: 'pre-wrap',
              margin: 0,
              ...typographyOverrides,
            }}
          >
            {renderRichInline(block.text)}
          </p>
        );
      }

      case 'banner':
        return (
          <div
            data-cms-banner="true"
            style={{
              background:
                block.bannerGradient || 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
              borderRadius: '16px',
              padding: '2.2rem 2.1rem',
              textAlign: block.align || 'left',
              border: '1px solid rgba(255,255,255,0.12)',
              boxShadow: 'var(--ac-shadow, 0 14px 36px rgba(0,0,0,0.35))',
            }}
          >
            {block.badgeText && (
              <span
                style={{
                  display: 'inline-block',
                  padding: '0.25rem 0.75rem',
                  borderRadius: '999px',
                  background: 'rgba(0,0,0,0.35)',
                  border: '1px solid rgba(255,255,255,0.28)',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  letterSpacing: '0.14em',
                  color: '#ffffff',
                  marginBottom: '0.85rem',
                  textTransform: 'uppercase',
                }}
              >
                {block.badgeText}
              </span>
            )}
            <h2
              style={{
                fontFamily: "'Outfit', sans-serif",
                fontSize: 'clamp(1.75rem, 3vw, 2.4rem)',
                fontWeight: 800,
                color: '#ffffff',
                margin: '0 0 0.6rem 0',
                ...typographyOverrides,
              }}
            >
              {renderRichInline(block.text)}
            </h2>
            {block.subtitle && (
              <p
                style={{
                  fontSize: '1rem',
                  color: 'rgba(255,255,255,0.88)',
                  lineHeight: 1.6,
                  margin: 0,
                }}
              >
                {renderRichInline(block.subtitle)}
              </p>
            )}
            {block.buttonText && (
              <a
                href={block.buttonUrl || '#'}
                target={block.buttonUrl?.startsWith('http') ? '_blank' : undefined}
                rel="noreferrer"
                style={{
                  display: 'inline-block',
                  marginTop: '1.25rem',
                  padding: '0.6rem 1.35rem',
                  borderRadius: '8px',
                  background: '#ffffff',
                  color: '#090414',
                  fontWeight: 800,
                  fontSize: '0.85rem',
                  textDecoration: 'none',
                }}
              >
                {block.buttonText}
              </a>
            )}
          </div>
        );

      case 'table': {
        const headers = block.headers || [];
        const rows = block.rows || [];
        const accent = block.tableAccent || '#1e293b';
        return (
          <div
            style={{
              width: '100%',
              overflowX: 'auto',
              borderRadius: '12px',
              border: '1px solid var(--ac-border, rgba(255, 255, 255, 0.1))',
              background: 'var(--ac-surface, #10131c)',
            }}
          >
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '0.93rem',
                textAlign: 'left',
              }}
            >
              <thead>
                <tr style={{ background: accent }}>
                  {headers.map((h, i) => (
                    <th
                      key={i}
                      style={{
                        padding: '0.85rem 1.1rem',
                        color: '#ffffff',
                        fontFamily: "'Outfit', sans-serif",
                        fontSize: '1.02rem',
                        fontWeight: 700,
                        letterSpacing: '0.06em',
                        textTransform: 'uppercase',
                        borderBottom: '1px solid rgba(255,255,255,0.15)',
                      }}
                    >
                      {editable ? (
                        <input
                          type="text"
                          value={h}
                          onChange={(e) => {
                            const next = [...headers];
                            next[i] = e.target.value;
                            onUpdateBlock?.({ headers: next });
                          }}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: '#ffffff',
                            fontFamily: 'inherit',
                            fontSize: 'inherit',
                            fontWeight: 'inherit',
                            textTransform: 'uppercase',
                            width: '100%',
                            outline: 'none',
                          }}
                        />
                      ) : (
                        renderRichInline(h)
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    style={{
                      background:
                        block.striped && rIdx % 2 === 1
                          ? 'var(--ac-surface-2, rgba(255, 255, 255, 0.03))'
                          : 'transparent',
                      borderBottom:
                        rIdx < rows.length - 1 ? '1px solid var(--ac-border, rgba(255,255,255,0.07))' : 'none',
                    }}
                  >
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        style={{
                          padding: '0.8rem 1.1rem',
                          color: 'var(--ac-prose, #e2e8f0)',
                        }}
                      >
                        {editable ? (
                          <input
                            type="text"
                            value={cell}
                            onChange={(e) => {
                              const nextRows = rows.map((r, ri) =>
                                ri === rIdx
                                  ? r.map((c, ci) => (ci === cIdx ? e.target.value : c))
                                  : r
                              );
                              onUpdateBlock?.({ rows: nextRows });
                            }}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: 'var(--ac-prose, #334155)',
                              fontFamily: 'inherit',
                              fontSize: 'inherit',
                              width: '100%',
                              outline: 'none',
                            }}
                          />
                        ) : (
                          renderRichInline(cell)
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }

      case 'columns2':
      case 'columns3': {
        const cols = block.columns || [];
        return (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(auto-fit, minmax(220px, 1fr))`,
              gap: '1.15rem',
            }}
          >
            {cols.map((col, idx) => (
              <div
                key={idx}
                style={{
                  background: 'var(--ac-surface, #10131c)',
                  border: '1px solid var(--ac-border, rgba(255, 255, 255, 0.08))',
                  borderRadius: '12px',
                  padding: '1.4rem 1.45rem',
                }}
              >
                <h4
                  style={{
                    fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
                    fontSize: '1.08rem',
                    fontWeight: 700,
                    color: 'var(--ac-heading, #f8fafc)',
                    margin: '0 0 0.55rem 0',
                  }}
                >
                  {renderRichInline(col.title)}
                </h4>
                <p
                  style={{
                    fontSize: '0.93rem',
                    lineHeight: 1.68,
                    color: 'var(--ac-prose, #cbd5e1)',
                    margin: 0,
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {renderRichInline(col.content)}
                </p>
              </div>
            ))}
          </div>
        );
      }

      case 'callout': {
        const variantConfig = {
          info: {
            bg: 'rgba(59, 130, 246, 0.08)',
            border: 'rgba(59, 130, 246, 0.3)',
            accent: '#3b82f6',
            icon: <Info size={19} color="#3b82f6" />,
          },
          tip: {
            bg: 'var(--ac-accent-soft, rgba(99, 102, 241, 0.1))',
            border: 'rgba(99, 102, 241, 0.28)',
            accent: 'var(--ac-accent, #6366f1)',
            icon: <Lightbulb size={19} color="#6366f1" />,
          },
          warning: {
            bg: 'rgba(245, 158, 11, 0.09)',
            border: 'rgba(245, 158, 11, 0.35)',
            accent: '#d97706',
            icon: <AlertTriangle size={19} color="#d97706" />,
          },
          danger: {
            bg: 'rgba(239, 68, 68, 0.08)',
            border: 'rgba(239, 68, 68, 0.32)',
            accent: '#dc2626',
            icon: <ShieldAlert size={19} color="#dc2626" />,
          },
        }[block.calloutVariant || 'tip'];

        return (
          <div
            style={{
              background: variantConfig.bg,
              border: `1px solid ${variantConfig.border}`,
              borderLeft: `3px solid ${variantConfig.accent}`,
              borderRadius: '0 10px 10px 0',
              padding: '1.15rem 1.35rem',
              display: 'flex',
              gap: '0.85rem',
              alignItems: 'flex-start',
            }}
          >
            <div style={{ marginTop: '2px', flexShrink: 0 }}>{variantConfig.icon}</div>
            <div>
              {block.calloutTitle && (
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: '0.96rem',
                    color: 'var(--ac-heading, #f8fafc)',
                    marginBottom: '0.28rem',
                  }}
                >
                  {renderRichInline(block.calloutTitle)}
                </div>
              )}
              <div style={{ fontSize: '0.93rem', lineHeight: 1.65, color: 'var(--ac-prose, #cbd5e1)' }}>
                {renderRichInline(block.text)}
              </div>
            </div>
          </div>
        );
      }

      case 'code': {
        const handleCopy = () => {
          navigator.clipboard.writeText(block.code || '');
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        };

        const codeLines = (block.code || '').split('\n');

        return (
          <div
            style={{
              borderRadius: '14px',
              overflow: 'hidden',
              border: '1px solid rgba(255, 255, 255, 0.09)',
              background: '#0b0d15',
              boxShadow: '0 14px 32px rgba(0,0,0,0.38)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.62rem 1rem',
                background: '#121522',
                borderBottom: '1px solid rgba(255,255,255,0.07)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: 'rgba(239,68,68,0.75)' }} />
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: 'rgba(245,158,11,0.75)' }} />
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: 'rgba(16,185,129,0.75)' }} />
                <span
                  style={{
                    marginLeft: '0.5rem',
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: '0.76rem',
                    color: '#cbd5e1',
                  }}
                >
                  {block.filename || `snippet.${block.language || 'txt'}`}
                </span>
                {block.language && (
                  <span
                    style={{
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      padding: '0.12rem 0.45rem',
                      borderRadius: '5px',
                      background: 'rgba(139, 92, 246, 0.16)',
                      color: '#c4b5fd',
                      letterSpacing: '0.05em',
                    }}
                  >
                    {block.language}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleCopy}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  color: '#cbd5e1',
                  borderRadius: '7px',
                  padding: '0.26rem 0.65rem',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {copied ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>

            <pre
              style={{
                margin: 0,
                padding: '1.1rem 1.25rem',
                overflowX: 'auto',
                fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
                fontSize: '0.855rem',
                lineHeight: 1.7,
                color: '#e2e8f0',
              }}
            >
              <code>
                {codeLines.map((line, idx) => (
                  <div key={idx} style={{ display: 'flex', gap: '1rem' }}>
                    <span
                      style={{
                        minWidth: '1.75rem',
                        textAlign: 'right',
                        color: '#475569',
                        userSelect: 'none',
                        fontSize: '0.78rem',
                      }}
                    >
                      {idx + 1}
                    </span>
                    <span style={{ flex: 1 }}>{renderHighlightedLine(line, idx)}</span>
                  </div>
                ))}
              </code>
            </pre>
          </div>
        );
      }

      case 'image':
        return (
          <figure
            style={{
              margin: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems:
                block.align === 'left'
                  ? 'flex-start'
                  : block.align === 'right'
                  ? 'flex-end'
                  : 'center',
            }}
          >
            {block.mediaUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={block.mediaUrl}
                alt={block.caption || 'Imagen de la lección'}
                style={{
                  width: `${block.widthPercent || 100}%`,
                  maxWidth: '100%',
                  borderRadius: block.rounded !== false ? '16px' : '4px',
                  border: '1px solid rgba(255,255,255,0.12)',
                  boxShadow: '0 14px 36px rgba(0,0,0,0.45)',
                }}
              />
            )}
            {block.caption && (
              <figcaption
                style={{
                  marginTop: '0.65rem',
                  fontSize: '0.84rem',
                  color: '#94a3b8',
                  textAlign: 'center',
                }}
              >
                {renderRichInline(block.caption)}
              </figcaption>
            )}
          </figure>
        );

      case 'video': {
        const videoInfo = getVideoEmbedUrl(block.mediaUrl || '');
        const chapters = Array.isArray(block.videoChapters) ? block.videoChapters : [];
        return (
          <div style={{ width: '100%' }}>
            <div
              style={{
                position: 'relative',
                width: '100%',
                paddingTop: videoInfo.kind === 'empty' ? '0' : '56.25%',
                borderRadius: '14px',
                overflow: 'hidden',
                border:
                  videoInfo.kind === 'empty'
                    ? '1.5px dashed var(--ac-border-strong, rgba(160, 102, 255, 0.55))'
                    : '1px solid var(--ac-border, rgba(168, 85, 247, 0.35))',
                background:
                  videoInfo.kind === 'empty'
                    ? 'var(--ac-surface-2, #120924)'
                    : '#05020a',
              }}
            >
              {videoInfo.kind === 'empty' ? (
                <div
                  style={{
                    padding: '2.25rem 1.5rem',
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '0.55rem',
                  }}
                >
                  <div
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: '12px',
                      background: 'var(--ac-accent-soft, rgba(160, 0, 255, 0.2))',
                      border: '1px solid var(--ac-border-strong, #a066ff)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.3rem',
                    }}
                  >
                    🎥
                  </div>
                  <div style={{ fontFamily: "'Plus Jakarta Sans', 'Outfit', sans-serif", fontWeight: 700, fontSize: '1.02rem', color: 'var(--ac-heading, #ffffff)' }}>
                    Espacio listo para tu video de clase
                  </div>
                  <p style={{ margin: 0, maxWidth: 460, fontSize: '0.84rem', color: 'var(--ac-muted, #94a3b8)', lineHeight: 1.55 }}>
                    {editable
                      ? 'Haz clic en este bloque y pega la URL de YouTube, Vimeo, Loom, Google Drive o un archivo .mp4 en el panel derecho.'
                      : 'El video de esta clase estará disponible muy pronto.'}
                  </p>
                </div>
              ) : videoInfo.kind === 'iframe' ? (
                <iframe
                  src={videoInfo.src}
                  title={block.caption || 'Video'}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    border: 'none',
                  }}
                />
              ) : (
                <video
                  src={videoInfo.src}
                  controls
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                    background: '#000000',
                  }}
                />
              )}
            </div>
            {chapters.length > 0 && (
              <div
                style={{
                  marginTop: '0.65rem',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '0.4rem',
                }}
              >
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ac-muted, #94a3b8)' }}>
                  Capítulos:
                </span>
                {chapters.map((ch, idx) => (
                  <span
                    key={idx}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      padding: '0.22rem 0.55rem',
                      borderRadius: '7px',
                      background: 'var(--ac-surface-2, rgba(255,255,255,0.05))',
                      border: '1px solid var(--ac-border, rgba(255,255,255,0.12))',
                      fontSize: '0.74rem',
                      color: 'var(--ac-prose, #e2e8f0)',
                    }}
                  >
                    <strong style={{ fontFamily: 'monospace', color: 'var(--ac-accent, #a78bfa)' }}>
                      {ch.time}
                    </strong>
                    {ch.title}
                  </span>
                ))}
              </div>
            )}
            {block.caption && (
              <div
                style={{
                  marginTop: '0.6rem',
                  fontSize: '0.84rem',
                  color: '#94a3b8',
                  textAlign: 'center',
                }}
              >
                {renderRichInline(block.caption)}
              </div>
            )}
          </div>
        );
      }

      case 'list': {
        const items = block.items || [];
        if (block.listStyle === 'number') {
          return (
            <ol
              style={{
                margin: 0,
                paddingLeft: '1.4rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.6rem',
                color: resolveBodyColor(block.color),
                fontSize: '0.98rem',
                lineHeight: 1.65,
                ...typographyOverrides,
              }}
            >
              {items.map((it, i) => (
                <li key={i}>{renderRichInline(it)}</li>
              ))}
            </ol>
          );
        }

        return (
          <ul
            style={{
              listStyle: block.listStyle === 'check' ? 'none' : 'disc',
              paddingLeft: block.listStyle === 'check' ? 0 : '1.4rem',
              margin: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.65rem',
              color: resolveBodyColor(block.color),
              fontSize: '0.98rem',
              lineHeight: 1.65,
              ...typographyOverrides,
            }}
          >
            {items.map((it, i) => (
              <li
                key={i}
                style={{
                  display: block.listStyle === 'check' ? 'flex' : 'list-item',
                  alignItems: 'flex-start',
                  gap: '0.65rem',
                }}
              >
                {block.listStyle === 'check' && (
                  <CheckCircle2
                    size={18}
                    color="#a066ff"
                    style={{ marginTop: '4px', flexShrink: 0 }}
                  />
                )}
                <span>{renderRichInline(it)}</span>
              </li>
            ))}
          </ul>
        );
      }

      case 'quote':
        return (
          <blockquote
            style={{
              margin: 0,
              padding: '1.2rem 1.45rem',
              background: 'var(--ac-surface, rgba(255, 255, 255, 0.03))',
              border: '1px solid var(--ac-border, rgba(255, 255, 255, 0.1))',
              borderLeft: '3px solid var(--ac-accent, #6366f1)',
              borderRadius: '0 10px 10px 0',
            }}
          >
            <p
              style={{
                margin: 0,
                fontFamily: "'Source Serif 4', Georgia, serif",
                fontSize: '1.12rem',
                fontStyle: 'italic',
                color: resolveHeadingColor(block.color),
                lineHeight: 1.65,
                ...typographyOverrides,
              }}
            >
              &ldquo;{renderRichInline(block.text)}&rdquo;
            </p>
            {block.author && (
              <footer
                style={{
                  marginTop: '0.55rem',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  color: 'var(--ac-muted, #94a3b8)',
                }}
              >
                — {block.author}
              </footer>
            )}
          </blockquote>
        );

      case 'quiz': {
        const opts = block.options || [];
        const isAnswered = selectedOption !== null;
        const isCorrect = selectedOption === (block.correctIndex ?? 0);

        return (
          <div
            style={{
              background: 'var(--ac-surface, #10131c)',
              border: '1px solid var(--ac-border-strong, rgba(255, 255, 255, 0.12))',
              borderRadius: '14px',
              padding: '1.5rem',
              boxShadow: 'var(--ac-shadow, none)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontSize: '0.74rem',
                fontWeight: 700,
                color: 'var(--ac-accent, #6366f1)',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                marginBottom: '0.6rem',
              }}
            >
              <HelpCircle size={15} /> Comprobación de lectura
            </div>
            <h4
              style={{
                fontSize: '1.08rem',
                fontWeight: 700,
                color: 'var(--ac-heading, #f8fafc)',
                margin: '0 0 1rem 0',
                lineHeight: 1.45,
              }}
            >
              {renderRichInline(block.question)}
            </h4>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              {opts.map((opt, idx) => {
                const chosen = selectedOption === idx;
                const right = idx === (block.correctIndex ?? 0);
                let border = 'var(--ac-border-strong, rgba(255,255,255,0.12))';
                let bg = 'var(--ac-bg, rgba(255,255,255,0.03))';
                if (isAnswered) {
                  if (right) {
                    border = '#10b981';
                    bg = 'rgba(16, 185, 129, 0.12)';
                  } else if (chosen) {
                    border = '#ef4444';
                    bg = 'rgba(239, 68, 68, 0.12)';
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setSelectedOption(idx);
                      if (idx === (block.correctIndex ?? 0)) {
                        onActivitySolved?.(block.id);
                      }
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '0.75rem 1rem',
                      borderRadius: '10px',
                      border: `1px solid ${border}`,
                      background: bg,
                      color: 'var(--ac-text, #f1f5f9)',
                      fontSize: '0.92rem',
                      cursor: 'pointer',
                      transition: 'all 0.18s ease',
                    }}
                  >
                    {renderRichInline(opt)}
                  </button>
                );
              })}
            </div>

            {isAnswered && (
              <div
                style={{
                  marginTop: '1rem',
                  padding: '0.8rem 1rem',
                  borderRadius: '9px',
                  background: isCorrect ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                  border: `1px solid ${isCorrect ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'}`,
                  color: isCorrect ? 'var(--ac-emerald, #10b981)' : '#dc2626',
                  fontSize: '0.88rem',
                  lineHeight: 1.55,
                }}
              >
                <strong>{isCorrect ? 'Respuesta correcta.' : 'Respuesta incorrecta.'}</strong>{' '}
                <span style={{ color: 'var(--ac-prose, #cbd5e1)' }}>
                  {renderRichInline(block.explanation)}
                </span>
              </div>
            )}
          </div>
        );
      }

      case 'divider':
        if (block.dividerStyle === 'space') {
          return <div style={{ height: '2.4rem' }} />;
        }
        if (block.dividerStyle === 'dots') {
          return (
            <div style={{ textAlign: 'center', letterSpacing: '0.6rem', color: '#c084fc', margin: '0.8rem 0' }}>
              • • •
            </div>
          );
        }
        if (block.dividerStyle === 'gradient') {
          return (
            <div
              style={{
                height: '1px',
                width: '100%',
                background: 'var(--ac-border-strong, rgba(255,255,255,0.12))',
                margin: '0.75rem 0',
              }}
            />
          );
        }
        return (
          <hr
            style={{
              border: 'none',
              borderTop: '1px solid rgba(255,255,255,0.12)',
              margin: '0.75rem 0',
            }}
          />
        );

      // ======================================================
      // NUEVOS BLOQUES DE ALTA LIBERTAD CREATIVA E INTERACCIÓN
      // ======================================================

      case 'canvas_free':
        return (
          <CmsFreeCanvasBlock
            block={block}
            editable={editable}
            onUpdateBlock={onUpdateBlock}
          />
        );

      case 'tabs': {
        const tabs = block.tabs || [];
        const safeIdx = Math.min(activeTabIdx, Math.max(0, tabs.length - 1));
        const activeTab = tabs[safeIdx];
        return (
          <div
            style={{
              borderRadius: '14px',
              border: '1px solid var(--ac-border, rgba(255, 255, 255, 0.09))',
              background: 'var(--ac-surface, #10131c)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.35rem',
                padding: '0.55rem 0.65rem',
                background: 'var(--ac-surface-2, rgba(255,255,255,0.03))',
                borderBottom: '1px solid var(--ac-border, rgba(255,255,255,0.08))',
              }}
            >
              {tabs.map((t, idx) => {
                const isAct = idx === safeIdx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveTabIdx(idx)}
                    style={{
                      padding: '0.46rem 0.95rem',
                      borderRadius: '8px',
                      border: isAct
                        ? '1px solid var(--ac-border-strong, rgba(255,255,255,0.16))'
                        : '1px solid transparent',
                      background: isAct ? 'var(--ac-surface, rgba(255,255,255,0.08))' : 'transparent',
                      color: isAct ? 'var(--ac-heading, #ffffff)' : 'var(--ac-muted, #94a3b8)',
                      fontWeight: 600,
                      fontSize: '0.84rem',
                      cursor: 'pointer',
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
            {activeTab && (
              <div style={{ padding: '1.35rem 1.45rem' }}>
                {activeTab.title && (
                  <h4
                    style={{
                      fontFamily: "'Plus Jakarta Sans', sans-serif",
                      fontSize: '1.15rem',
                      fontWeight: 700,
                      color: 'var(--ac-heading, #ffffff)',
                      margin: '0 0 0.5rem 0',
                    }}
                  >
                    {renderRichInline(activeTab.title)}
                  </h4>
                )}
                <p style={{ margin: 0, color: 'var(--ac-prose, #cbd5e1)', lineHeight: 1.72, whiteSpace: 'pre-wrap' }}>
                  {renderRichInline(activeTab.content)}
                </p>
                {activeTab.code && (
                  <pre
                    style={{
                      marginTop: '1rem',
                      marginBottom: 0,
                      padding: '1rem 1.2rem',
                      borderRadius: '10px',
                      background: '#0b0d15',
                      border: '1px solid rgba(255,255,255,0.09)',
                      overflowX: 'auto',
                      fontFamily: "'JetBrains Mono', Consolas, monospace",
                      fontSize: '0.84rem',
                      color: '#f8fafc',
                    }}
                  >
                    <code>{activeTab.code}</code>
                  </pre>
                )}
              </div>
            )}
          </div>
        );
      }

      case 'accordion': {
        const items = block.accordions || [];
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {items.map((acc, idx) => {
              const isOpen = Boolean(openAccMap[idx]);
              return (
                <div
                  key={idx}
                  style={{
                    borderRadius: '12px',
                    border: '1px solid var(--ac-border, rgba(255, 255, 255, 0.08))',
                    background: 'var(--ac-surface, #10131c)',
                    overflow: 'hidden',
                  }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOpenAccMap((prev) => ({ ...prev, [idx]: !prev[idx] }))
                    }
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.75rem',
                      padding: '0.95rem 1.2rem',
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--ac-heading, #ffffff)',
                      fontSize: '0.95rem',
                      fontWeight: 600,
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <span>{renderRichInline(acc.title)}</span>
                    {isOpen ? (
                      <ChevronDown size={17} color="var(--ac-accent, #6366f1)" />
                    ) : (
                      <ChevronRight size={17} color="var(--ac-muted, #94a3b8)" />
                    )}
                  </button>
                  {isOpen && (
                    <div
                      style={{
                        padding: '0 1.2rem 1.1rem',
                        color: 'var(--ac-prose, #cbd5e1)',
                        fontSize: '0.92rem',
                        lineHeight: 1.68,
                        whiteSpace: 'pre-wrap',
                      }}
                    >
                      {renderRichInline(acc.content)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      }

      case 'steps': {
        const steps = block.steps || [];
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
            {steps.map((step, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  gap: '1rem',
                  alignItems: 'stretch',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: '50%',
                      background: 'var(--ac-accent-solid, #4f46e5)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: "'Inter', sans-serif",
                      fontWeight: 700,
                      fontSize: '0.86rem',
                      color: '#ffffff',
                    }}
                  >
                    {idx + 1}
                  </div>
                  {idx < steps.length - 1 && (
                    <div
                      style={{
                        flex: 1,
                        width: 2,
                        background: 'var(--ac-border-strong, rgba(255, 255, 255, 0.14))',
                        marginTop: '0.35rem',
                      }}
                    />
                  )}
                </div>

                <div
                  style={{
                    flex: 1,
                    background: 'var(--ac-surface, #10131c)',
                    border: '1px solid var(--ac-border, rgba(255, 255, 255, 0.08))',
                    borderRadius: '12px',
                    padding: '1.15rem 1.35rem',
                  }}
                >
                  {step.badge && (
                    <span
                      style={{
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        letterSpacing: '0.1em',
                        color: 'var(--ac-accent, #6366f1)',
                      }}
                    >
                      {step.badge}
                    </span>
                  )}
                  <h4
                    style={{
                      fontFamily: "'Plus Jakarta Sans', sans-serif",
                      fontSize: '1.12rem',
                      fontWeight: 700,
                      color: 'var(--ac-heading, #ffffff)',
                      margin: '0.2rem 0 0.4rem 0',
                    }}
                  >
                    {renderRichInline(step.title)}
                  </h4>
                  <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--ac-prose, #cbd5e1)', lineHeight: 1.65 }}>
                    {renderRichInline(step.content)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        );
      }

      case 'stats': {
        const stats = (block.stats || []).filter(
          (s) => (s.value && s.value.trim()) || (s.label && s.label.trim())
        );
        return (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '1rem',
              width: '100%',
            }}
          >
            {stats.map((s, idx) => (
              <div
                key={idx}
                style={{
                  background: 'var(--ac-surface, #10131c)',
                  border: '1px solid var(--ac-border, rgba(255, 255, 255, 0.08))',
                  borderRadius: '12px',
                  padding: '1.3rem 1.25rem',
                  textAlign: 'left',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.45rem',
                }}
              >
                <div
                  style={{
                    fontFamily: "'Plus Jakarta Sans', sans-serif",
                    fontSize: '1.85rem',
                    fontWeight: 700,
                    color: 'var(--ac-heading, #f8fafc)',
                    lineHeight: 1.05,
                    letterSpacing: '-0.02em',
                  }}
                >
                  {s.value}
                </div>
                <div
                  style={{
                    fontSize: '0.88rem',
                    fontWeight: 400,
                    lineHeight: 1.58,
                    color: 'var(--ac-prose, #cbd5e1)',
                  }}
                >
                  {s.label}
                </div>
              </div>
            ))}
          </div>
        );
      }

      case 'timeline': {
        const items = block.timelineItems || [];
        return (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '1rem',
              width: '100%',
            }}
          >
            {items.map((item, idx) => (
              <div
                key={idx}
                style={{
                  position: 'relative',
                  background: 'var(--ac-surface, #10131c)',
                  border: '1px solid var(--ac-border, rgba(255, 255, 255, 0.08))',
                  borderRadius: '12px',
                  padding: '1.3rem 1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.55rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '0.22rem 0.7rem',
                      borderRadius: '999px',
                      background: `${item.accent || '#8b5cf6'}22`,
                      border: `1px solid ${item.accent || '#8b5cf6'}66`,
                      color: item.accent || '#c4b5fd',
                      fontFamily: "'Outfit', sans-serif",
                      fontSize: '0.82rem',
                      fontWeight: 800,
                    }}
                  >
                    {item.year}
                  </span>
                  <span style={{ fontSize: '0.72rem', color: '#475569', fontFamily: 'monospace' }}>
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                </div>
                <h4
                  style={{
                    margin: 0,
                    fontFamily: "'Outfit', sans-serif",
                    fontSize: '1.08rem',
                    fontWeight: 700,
                    color: '#ffffff',
                    lineHeight: 1.3,
                  }}
                >
                  {renderRichInline(item.title)}
                </h4>
                <p
                  style={{
                    margin: 0,
                    fontSize: '0.87rem',
                    color: '#94a3b8',
                    lineHeight: 1.6,
                  }}
                >
                  {renderRichInline(item.description)}
                </p>
              </div>
            ))}
          </div>
        );
      }

      case 'terminal': {
        const lines = block.terminalLines || [];
        return (
          <div
            style={{
              borderRadius: '14px',
              overflow: 'hidden',
              border: '1px solid rgba(34, 211, 238, 0.35)',
              background: '#050608',
              boxShadow: '0 16px 38px rgba(0,0,0,0.55)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.55rem',
                padding: '0.6rem 1rem',
                background: '#0c1117',
                borderBottom: '1px solid rgba(255,255,255,0.08)',
                fontFamily: 'monospace',
                fontSize: '0.78rem',
                color: '#22d3ee',
              }}
            >
              <TerminalIcon size={14} />
              <span>{block.terminalTitle || 'root@codepulse:~'}</span>
            </div>
            <div
              style={{
                padding: '1.15rem 1.3rem',
                fontFamily: "'Fira Code', Consolas, monospace",
                fontSize: '0.85rem',
                lineHeight: 1.7,
                display: 'flex',
                flexDirection: 'column',
                gap: '0.25rem',
              }}
            >
              {lines.map((ln, idx) => {
                const colorMap = {
                  cmd: '#f8fafc',
                  out: '#94a3b8',
                  success: '#34d399',
                  warn: '#fbbf24',
                };
                return (
                  <div key={idx} style={{ color: colorMap[ln.type || 'out'] }}>
                    {ln.type === 'cmd' && (
                      <span style={{ color: '#22d3ee', marginRight: '0.5rem', fontWeight: 700 }}>
                        $
                      </span>
                    )}
                    {ln.text}
                  </div>
                );
              })}
            </div>
          </div>
        );
      }

      case 'flashcards': {
        const cards = block.flashcards || [];
        return (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: '1rem',
            }}
          >
            {cards.map((card, idx) => {
              const isFlipped = Boolean(flippedMap[idx]);
              return (
                <div
                  key={idx}
                  onClick={() =>
                    setFlippedMap((prev) => ({ ...prev, [idx]: !prev[idx] }))
                  }
                  style={{
                    cursor: 'pointer',
                    minHeight: 168,
                    borderRadius: '14px',
                    padding: '1.35rem',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    background: isFlipped
                      ? 'var(--ac-accent-soft, rgba(99, 102, 241, 0.14))'
                      : 'var(--ac-surface, #10131c)',
                    border: isFlipped
                      ? '1px solid var(--ac-accent, #6366f1)'
                      : '1px solid var(--ac-border-strong, rgba(255, 255, 255, 0.12))',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span
                      style={{
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        letterSpacing: '0.1em',
                        color: 'var(--ac-accent, #6366f1)',
                      }}
                    >
                      {isFlipped ? 'RESPUESTA' : card.tag || 'CONCEPTO'}
                    </span>
                    <RotateCw size={14} color="var(--ac-muted, #94a3b8)" />
                  </div>

                  <div
                    style={{
                      margin: '0.85rem 0',
                      fontSize: isFlipped ? '0.93rem' : '1.04rem',
                      fontWeight: isFlipped ? 400 : 700,
                      color: 'var(--ac-heading, #f8fafc)',
                      lineHeight: 1.58,
                    }}
                  >
                    {renderRichInline(isFlipped ? card.back : card.front)}
                  </div>

                  <span style={{ fontSize: '0.72rem', color: 'var(--ac-muted, #94a3b8)' }}>
                    Haz clic para voltear tarjeta
                  </span>
                </div>
              );
            })}
          </div>
        );
      }

      case 'architecture': {
        const nodes = block.archNodes || [];
        const isVert = block.archDirection === 'vertical';
        return (
          <div
            style={{
              display: 'flex',
              flexDirection: isVert ? 'column' : 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.75rem',
              padding: '1.45rem',
              borderRadius: '14px',
              background: 'var(--ac-surface-2, #141724)',
              border: '1px solid var(--ac-border, rgba(255, 255, 255, 0.09))',
            }}
          >
            {nodes.map((node, idx) => (
              <React.Fragment key={idx}>
                <div
                  style={{
                    minWidth: 165,
                    padding: '0.95rem 1.2rem',
                    borderRadius: '12px',
                    background: 'var(--ac-surface, #10131c)',
                    border: '1px solid var(--ac-border-strong, rgba(255,255,255,0.12))',
                    borderTop: `3px solid ${node.accent || 'var(--ac-accent, #6366f1)'}`,
                    textAlign: 'center',
                  }}
                >
                  <div
                    style={{
                      fontFamily: "'Plus Jakarta Sans', sans-serif",
                      fontSize: '1rem',
                      fontWeight: 700,
                      color: 'var(--ac-heading, #ffffff)',
                    }}
                  >
                    {node.title}
                  </div>
                  {node.subtitle && (
                    <div
                      style={{
                        fontSize: '0.75rem',
                        color: 'var(--ac-muted, #94a3b8)',
                        marginTop: '0.2rem',
                        fontFamily: "'JetBrains Mono', monospace",
                      }}
                    >
                      {node.subtitle}
                    </div>
                  )}
                </div>
                {idx < nodes.length - 1 &&
                  (isVert ? (
                    <ArrowDown size={18} color="var(--ac-muted, #94a3b8)" />
                  ) : (
                    <ArrowRight size={18} color="var(--ac-muted, #94a3b8)" />
                  ))}
              </React.Fragment>
            ))}
          </div>
        );
      }

      case 'badges': {
        const chips = block.badges || [];
        return (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.5rem',
              justifyContent:
                block.align === 'center'
                  ? 'center'
                  : block.align === 'right'
                  ? 'flex-end'
                  : 'flex-start',
            }}
          >
            {chips.map((chip, idx) => (
              <span
                key={idx}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '0.32rem 0.85rem',
                  borderRadius: '999px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  color: 'var(--ac-heading, #ffffff)',
                  background: `${chip.color || '#6366f1'}1a`,
                  border: `1px solid ${chip.color || '#6366f1'}66`,
                }}
              >
                {chip.label}
              </span>
            ))}
          </div>
        );
      }

      case 'cta_buttons': {
        const btns = block.ctaButtons || [];
        return (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.75rem',
              justifyContent:
                block.align === 'center'
                  ? 'center'
                  : block.align === 'right'
                  ? 'flex-end'
                  : 'flex-start',
            }}
          >
            {btns.map((btn, idx) => {
              const styleByVariant: Record<string, React.CSSProperties> = {
                gradient: {
                  background: '#a000ff',
                  color: '#ffffff',
                  border: 'none',
                },
                outline: {
                  background: 'transparent',
                  color: '#ffffff',
                  border: '1.5px solid #a066ff',
                },
                glass: {
                  background: 'rgba(168, 85, 247, 0.16)',
                  color: '#e9d5ff',
                  border: '1px solid rgba(168, 85, 247, 0.45)',
                },
                white: {
                  background: '#ffffff',
                  color: '#090414',
                  border: 'none',
                },
              };
              return (
                <a
                  key={idx}
                  href={btn.url || '#'}
                  target={btn.url?.startsWith('http') ? '_blank' : undefined}
                  rel="noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.7rem 1.35rem',
                    borderRadius: '10px',
                    fontFamily: "'Outfit', sans-serif",
                    fontSize: '0.96rem',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    textDecoration: 'none',
                    ...styleByVariant[btn.variant || 'gradient'],
                  }}
                >
                  {btn.label}
                  <ExternalLink size={14} />
                </a>
              );
            })}
          </div>
        );
      }

      case 'embed':
        return (
          <div style={{ width: '100%' }}>
            <div
              style={{
                width: '100%',
                height: block.embedHeight || 420,
                borderRadius: '16px',
                overflow: 'hidden',
                border: '1px solid rgba(168, 85, 247, 0.35)',
                background: '#05020a',
              }}
            >
              {block.embedUrl ? (
                <iframe
                  src={block.embedUrl}
                  title={block.caption || 'Contenido embebido'}
                  style={{ width: '100%', height: '100%', border: 'none' }}
                  allow="accelerometer; ambient-light-sensor; camera; encrypted-media; geolocation; gyroscope; hid; microphone; midi; payment; usb; vr; xr-spatial-tracking"
                  sandbox="allow-forms allow-modals allow-popups allow-presentation allow-same-origin allow-scripts"
                />
              ) : null}
            </div>
            {block.caption && (
              <div
                style={{
                  marginTop: '0.55rem',
                  fontSize: '0.82rem',
                  color: '#94a3b8',
                  textAlign: 'center',
                }}
              >
                {renderRichInline(block.caption)}
              </div>
            )}
          </div>
        );

      case 'code_challenge': {
        const expected = block.challengeExpectedTokens || [];
        const runChallenge = async () => {
          // Intentar ejecución real / validación en el sandbox del servidor
          const headers = getAuthHeaders({ 'Content-Type': 'application/json' });
          if (headers.Authorization) {
            try {
              const res = await fetch('/api/v1/cms/run-code', {
                method: 'POST',
                headers,
                body: JSON.stringify({
                  code: challengeInput,
                  language: block.challengeLanguage || 'javascript',
                  expectedTokens: expected,
                }),
              });
              if (res.ok) {
                const data = await res.json();
                const outLines = [
                  ...(Array.isArray(data.stdout) ? data.stdout : []),
                  ...(Array.isArray(data.stderr) ? data.stderr.map((e: string) => `[ERROR] ${e}`) : []),
                ];
                if (data.ok && challengeInput.trim().length > 2) {
                  const summary = block.challengeSuccessMsg || '¡Reto superado! Actividad acreditada.';
                  setChallengeResult({
                    ok: true,
                    msg: outLines.length > 0 ? `${summary}\n${outLines.join('\n')}` : summary,
                  });
                  onActivitySolved?.(block.id);
                  return;
                } else {
                  const failedChecks = Array.isArray(data.checks)
                    ? data.checks.filter((c: any) => !c.ok).map((c: any) => c.message)
                    : [];
                  setChallengeResult({
                    ok: false,
                    msg: [...failedChecks, ...outLines].join('\n') || 'Revisa tu solución e intenta nuevamente.',
                  });
                  return;
                }
              }
            } catch {
              // fallback local
            }
          }

          const missing = expected.filter(
            (tk) => !challengeInput.toLowerCase().includes(tk.toLowerCase())
          );
          if (missing.length === 0 && challengeInput.trim().length > 2) {
            setChallengeResult({
              ok: true,
              msg: block.challengeSuccessMsg || '¡Reto superado! Actividad acreditada.',
            });
            onActivitySolved?.(block.id);
          } else {
            setChallengeResult({
              ok: false,
              msg: `Revisa tu solución. Asegúrate de incluir o aplicar: ${missing.join(', ')}`,
            });
          }
        };

        return (
          <div
            style={{
              background: 'var(--ac-surface, #10131c)',
              border: '1px solid var(--ac-border-strong, rgba(255, 255, 255, 0.12))',
              borderRadius: '14px',
              padding: '1.45rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '0.6rem',
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  fontFamily: 'monospace',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  color: '#22d3ee',
                  letterSpacing: '0.12em',
                }}
              >
                <TerminalIcon size={15} /> RETO PRÁCTICO DE CÓDIGO / TERMINAL ({(block.challengeLanguage || 'code').toUpperCase()})
              </span>
              {challengeResult?.ok && (
                <span style={{ fontSize: '0.74rem', color: '#10b981', fontWeight: 800 }}>
                  ✔ RESUELTO
                </span>
              )}
            </div>

            <p style={{ margin: '0 0 0.9rem', color: 'var(--ac-prose, #334155)', fontSize: '0.96rem', lineHeight: 1.6 }}>
              {renderRichInline(block.challengePrompt)}
            </p>

            <textarea
              rows={5}
              value={challengeInput}
              onChange={(e) => setChallengeInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Tab') {
                  e.preventDefault();
                  const start = e.currentTarget.selectionStart;
                  const end = e.currentTarget.selectionEnd;
                  const nextVal =
                    challengeInput.substring(0, start) + '  ' + challengeInput.substring(end);
                  setChallengeInput(nextVal);
                }
              }}
              style={{
                width: '100%',
                background: '#040208',
                border: '1px solid rgba(168, 85, 247, 0.35)',
                borderRadius: '10px',
                padding: '0.95rem 1.1rem',
                color: '#34d399',
                fontFamily: "'Fira Code', Consolas, monospace",
                fontSize: '0.86rem',
                lineHeight: 1.6,
                outline: 'none',
              }}
              placeholder="Escribe el comando o código aquí..."
            />

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginTop: '0.85rem' }}>
              {block.challengeHint ? (
                <button
                  type="button"
                  onClick={() => setShowChallengeHint((h) => !h)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#fbbf24',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  {showChallengeHint ? 'Ocultar Pista' : '💡 Ver Pista'}
                </button>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={runChallenge}
                style={{
                  padding: '0.55rem 1.2rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(90deg, #0891b2, #9333ea)',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                }}
              >
                Ejecutar y Validar
              </button>
            </div>

            {showChallengeHint && block.challengeHint && (
              <div style={{ marginTop: '0.6rem', fontSize: '0.82rem', color: 'var(--ac-muted, #64748b)' }}>
                {block.challengeHint}
              </div>
            )}

            {challengeResult && (
              <div
                style={{
                  marginTop: '0.85rem',
                  padding: '0.75rem 1rem',
                  borderRadius: '8px',
                  background: challengeResult.ok
                    ? 'rgba(16, 185, 129, 0.14)'
                    : 'rgba(239, 68, 68, 0.14)',
                  color: challengeResult.ok ? '#6ee7b7' : '#fca5a5',
                  fontSize: '0.85rem',
                  fontFamily: 'monospace',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {challengeResult.msg}
              </div>
            )}
          </div>
        );
      }

      case 'fill_blank': {
        const raw = block.blankSentence || '';
        const segments = raw.split(/(\[\[[^\]]+\]\])/g);
        const expectedAnswers: string[] = [];
        segments.forEach((seg) => {
          if (seg.startsWith('[[') && seg.endsWith(']]')) {
            expectedAnswers.push(seg.slice(2, -2).trim());
          }
        });

        const checkBlanks = () => {
          const allOk =
            expectedAnswers.length > 0 &&
            expectedAnswers.every(
              (ans, idx) =>
                (blankValues[idx] || '').trim().toLowerCase() === ans.toLowerCase()
            );
          setBlankChecked(allOk);
          if (allOk) {
            onActivitySolved?.(block.id);
          }
        };

        let slotCounter = -1;

        return (
          <div
            style={{
              background: 'var(--ac-surface, #10131c)',
              border: '1px solid var(--ac-border-strong, rgba(255, 255, 255, 0.12))',
              borderRadius: '14px',
              padding: '1.45rem',
            }}
          >
            <div
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: '0.72rem',
                fontWeight: 700,
                color: 'var(--ac-accent, #6366f1)',
                letterSpacing: '0.1em',
                marginBottom: '0.55rem',
              }}
            >
              ACTIVIDAD INTERACTIVA · COMPLETAR CONCEPTO
            </div>
            {block.question && (
              <div style={{ fontWeight: 700, color: 'var(--ac-heading, #ffffff)', marginBottom: '0.85rem' }}>
                {renderRichInline(block.question)}
              </div>
            )}

            <div
              style={{
                padding: '1rem 1.15rem',
                borderRadius: '10px',
                background: 'var(--ac-surface-2, #141724)',
                border: '1px solid var(--ac-border, rgba(255,255,255,0.08))',
                lineHeight: 2.2,
                fontSize: '0.96rem',
                color: 'var(--ac-prose, #e2e8f0)',
              }}
            >
              {segments.map((seg, i) => {
                if (seg.startsWith('[[') && seg.endsWith(']]')) {
                  slotCounter += 1;
                  const sIdx = slotCounter;
                  const targetAns = seg.slice(2, -2).trim();
                  const userVal = blankValues[sIdx] || '';
                  const isSlotOk =
                    blankChecked !== null &&
                    userVal.trim().toLowerCase() === targetAns.toLowerCase();

                  return (
                    <input
                      key={i}
                      type="text"
                      value={userVal}
                      onChange={(e) => {
                        setBlankChecked(null);
                        setBlankValues((prev) => ({ ...prev, [sIdx]: e.target.value }));
                      }}
                      placeholder="..."
                      style={{
                        width: Math.max(85, targetAns.length * 11 + 26),
                        margin: '0 0.3rem',
                        padding: '0.2rem 0.55rem',
                        borderRadius: '6px',
                        background: 'var(--ac-surface, #ffffff)',
                        border: `1.5px solid ${
                          blankChecked === null
                            ? 'var(--ac-accent, #4f46e5)'
                            : isSlotOk
                            ? '#10b981'
                            : '#ef4444'
                        }`,
                        color: 'var(--ac-heading, #0f172a)',
                        fontFamily: "'Fira Code', Consolas, monospace",
                        fontSize: '0.88rem',
                        textAlign: 'center',
                        outline: 'none',
                      }}
                    />
                  );
                }
                return <span key={i}>{seg}</span>;
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.9rem' }}>
              <button
                type="button"
                onClick={checkBlanks}
                style={{
                  padding: '0.52rem 1.15rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#a000ff',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                }}
              >
                Comprobar Espacios
              </button>
            </div>

            {blankChecked !== null && (
              <div
                style={{
                  marginTop: '0.75rem',
                  padding: '0.7rem 0.95rem',
                  borderRadius: '8px',
                  background: blankChecked
                    ? 'rgba(16, 185, 129, 0.14)'
                    : 'rgba(239, 68, 68, 0.14)',
                  color: blankChecked ? '#6ee7b7' : '#fca5a5',
                  fontSize: '0.85rem',
                }}
              >
                <strong>
                  {blankChecked
                    ? '¡Correcto! Todos los espacios coinciden.'
                    : 'Algunos espacios aún no coinciden, intenta de nuevo.'}
                </strong>{' '}
                {blankChecked && block.blankExplanation}
              </div>
            )}
          </div>
        );
      }

      case 'order_steps':
        return (
          <OrderStepsBlock
            block={block}
            editable={editable}
            isSolved={isSolved}
            onSolved={() => onActivitySolved?.(block.id)}
          />
        );

      case 'match_pairs':
        return (
          <MatchPairsBlock
            block={block}
            editable={editable}
            isSolved={isSolved}
            onSolved={() => onActivitySolved?.(block.id)}
          />
        );

      case 'decision_scenario':
        return (
          <DecisionScenarioBlock
            block={block}
            editable={editable}
            isSolved={isSolved}
            onSolved={() => onActivitySolved?.(block.id)}
          />
        );

      case 'image_hotspots':
        return (
          <ImageHotspotsBlock
            block={block}
            editable={editable}
            isSolved={isSolved}
            onSolved={() => onActivitySolved?.(block.id)}
            onUpdateBlock={onUpdateBlock}
          />
        );
    }
  };

  // Paleta libre de colores internos (texto, títulos, acento, superficies, botones)
  const colorVars: Record<string, string> = {};
  const colorFlags: Record<string, string> = {};
  const colorMap: [keyof typeof st, string, string][] = [
    ['textColor', '--cx-text', 'data-cx-text'],
    ['headingColor', '--cx-heading', 'data-cx-heading'],
    ['accentColor', '--cx-accent', 'data-cx-accent'],
    ['surfaceColor', '--cx-surface', 'data-cx-surface'],
    ['buttonBg', '--cx-btn', 'data-cx-btn'],
    ['buttonText', '--cx-btn-text', 'data-cx-btn-text'],
  ];
  colorMap.forEach(([key, cssVar, attr]) => {
    const val = st[key] as string | undefined;
    if (val) {
      colorVars[cssVar] = val;
      colorFlags[attr] = '1';
    }
  });
  const hasColorOverrides = Object.keys(colorFlags).length > 0;

  if (hasBoxWrapper || hasColorOverrides) {
    return (
      <div
        className={hasColorOverrides ? 'cms-cx' : undefined}
        {...colorFlags}
        style={{ ...wrapperStyle, ...(colorVars as React.CSSProperties) }}
      >
        {renderInner()}
      </div>
    );
  }

  return <>{renderInner()}</>;
}
