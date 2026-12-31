'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Award,
  Printer,
  Copy,
  Check,
  ArrowLeft,
  ShieldCheck,
  Loader2,
  AlertTriangle,
  Share2,
} from 'lucide-react';
import DashboardComponent from '../../DashboardComponent';

interface CertificateRecord {
  id: string;
  folio: string;
  curso_slug: string;
  curso_titulo: string;
  categoria: string;
  nivel: string;
  usuario_correo: string;
  usuario_nombre: string;
  instructor_nombre: string;
  instructor_rol: string;
  horas_curriculares: number;
  porcentaje_obtenido: number;
  fecha_emision: string;
}

export default function CertificateVerificationPage() {
  const params = useParams();
  const folio =
    typeof params?.folio === 'string'
      ? params.folio
      : Array.isArray(params?.folio)
        ? params.folio[0]
        : '';

  const [cert, setCert] = useState<CertificateRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!folio) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/v1/cms/certificates?folio=${encodeURIComponent(folio)}`,
          { cache: 'no-store' }
        );
        if (!res.ok) {
          if (active) setNotFound(true);
          return;
        }
        const data = await res.json();
        if (active && data.certificate) {
          setCert(data.certificate);
        } else if (active) {
          setNotFound(true);
        }
      } catch {
        if (active) setNotFound(true);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [folio]);

  const verifyUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/certificados/${encodeURIComponent(folio)}`
      : `/certificados/${folio}`;

  const handleCopy = () => {
    navigator.clipboard?.writeText(verifyUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  const formattedDate = cert?.fecha_emision
    ? new Date(cert.fecha_emision).toLocaleDateString('es-MX', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';

  return (
    <DashboardComponent allowPublic>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;0,8..60,700;1,8..60,400&display=swap');

        @page {
          size: landscape;
          margin: 0.35in;
        }
        @media print {
          .amber-navbar, .amber-footer, .cert-no-print {
            display: none !important;
          }
          body, .amber-shell, .amber-main, .cert-page-bg {
            background: #ffffff !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .cert-diploma-paper {
            box-shadow: none !important;
            border: 2px solid #0f172a !important;
            page-break-inside: avoid;
            margin: 0 auto !important;
          }
        }
      `}</style>

      <div
        className="cert-page-bg"
        style={{
          minHeight: 'calc(100vh - 68px)',
          background: '#f1f5f9',
          color: '#0f172a',
          fontFamily: "'Inter', -apple-system, sans-serif",
          padding: '2.25rem 1.5rem 4.5rem',
        }}
      >
        <div style={{ maxWidth: 1020, margin: '0 auto' }}>
          {/* Barra superior de acciones */}
          <div
            className="cert-no-print"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
              marginBottom: '1.5rem',
            }}
          >
            <Link
              href={cert ? `/cursos/${cert.curso_slug}` : '/cursos'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                color: '#334155',
                fontWeight: 600,
                fontSize: '0.86rem',
                textDecoration: 'none',
              }}
            >
              <ArrowLeft size={16} /> Volver al curso
            </Link>

            {cert && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
                <button
                  type="button"
                  onClick={handleCopy}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.58rem 1rem',
                    borderRadius: '9px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#1e293b',
                    fontWeight: 600,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  {copied ? <Check size={15} color="#059669" /> : <Copy size={15} />}
                  {copied ? 'Enlace copiado' : 'Copiar enlace'}
                </button>

                <a
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
                    verifyUrl
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.58rem 1rem',
                    borderRadius: '9px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#1e293b',
                    fontWeight: 600,
                    fontSize: '0.82rem',
                    textDecoration: 'none',
                  }}
                >
                  <Share2 size={14} /> LinkedIn
                </a>

                <button
                  type="button"
                  onClick={() => window.print()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.58rem 1.2rem',
                    borderRadius: '9px',
                    border: 'none',
                    background: '#0f172a',
                    color: '#ffffff',
                    fontWeight: 600,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  <Printer size={15} /> Descargar / Imprimir PDF
                </button>
              </div>
            )}
          </div>

          {loading ? (
            <div style={{ padding: '5rem 0', textAlign: 'center', color: '#475569' }}>
              <Loader2 size={30} style={{ marginBottom: '0.5rem' }} />
              <div>Verificando folio académico...</div>
            </div>
          ) : notFound || !cert ? (
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '16px',
                padding: '3.5rem 2rem',
                textAlign: 'center',
                boxShadow: '0 10px 30px rgba(15, 23, 42, 0.06)',
              }}
            >
              <AlertTriangle size={38} color="#dc2626" style={{ marginBottom: '0.75rem' }} />
              <h2 style={{ fontFamily: "'Source Serif 4', Georgia, serif", fontSize: '1.75rem', margin: '0 0 0.5rem', color: '#0f172a' }}>
                Certificado no encontrado
              </h2>
              <p style={{ color: '#475569', maxWidth: 460, margin: '0 auto 1.5rem', fontSize: '0.92rem' }}>
                El folio <code>{folio}</code> no corresponde a ningún registro válido en CodePulse Academy.
              </p>
              <Link
                href="/cursos"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.7rem 1.35rem',
                  borderRadius: '9px',
                  background: '#0f172a',
                  color: '#ffffff',
                  textDecoration: 'none',
                  fontWeight: 600,
                  fontSize: '0.88rem',
                }}
              >
                Explorar Catálogo
              </Link>
            </div>
          ) : (
            /* DIPLOMA INSTITUCIONAL EN PAPEL MARFIL */
            <article
              className="cert-diploma-paper"
              style={{
                position: 'relative',
                background: '#fdfcf9',
                border: '2px solid #0f172a',
                borderRadius: '6px',
                padding: 'clamp(2rem, 4.5vw, 3.75rem)',
                boxShadow: '0 24px 60px rgba(15, 23, 42, 0.14)',
                color: '#0f172a',
              }}
            >
              {/* Doble marco institucional dorado/marino */}
              <div
                style={{
                  position: 'absolute',
                  inset: 12,
                  border: '1px solid #b89146',
                  pointerEvents: 'none',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 17,
                  border: '1px solid rgba(15, 23, 42, 0.14)',
                  pointerEvents: 'none',
                }}
              />

              {/* Encabezado institucional */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '1rem',
                  paddingBottom: '1.5rem',
                  borderBottom: '1px solid #e2e8f0',
                  position: 'relative',
                }}
              >
                <div>
                  <div
                    style={{
                      fontFamily: "'Inter', sans-serif",
                      fontSize: '1.15rem',
                      fontWeight: 800,
                      letterSpacing: '0.12em',
                      color: '#0f172a',
                    }}
                  >
                    CODEPULSE <span style={{ color: '#4f46e5', fontWeight: 700 }}>ACADEMY</span>
                  </div>
                  <div
                    style={{
                      fontSize: '0.72rem',
                      color: '#64748b',
                      letterSpacing: '0.14em',
                      textTransform: 'uppercase',
                      marginTop: '0.2rem',
                    }}
                  >
                    Certificado Oficial de Acreditación Profesional
                  </div>
                </div>

                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.38rem 0.8rem',
                    borderRadius: '999px',
                    background: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    color: '#065f46',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                  }}
                >
                  <ShieldCheck size={15} /> Credencial verificada
                </div>
              </div>

              {/* Cuerpo formal del diploma */}
              <div style={{ textAlign: 'center', padding: '2.4rem 0 2.5rem', position: 'relative' }}>
                <div
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: '999px',
                    margin: '0 auto 1.1rem',
                    background: '#fefce8',
                    border: '1.5px solid #b89146',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Award size={26} color="#92400e" />
                </div>

                <div
                  style={{
                    fontSize: '0.82rem',
                    textTransform: 'uppercase',
                    letterSpacing: '0.18em',
                    color: '#475569',
                    marginBottom: '0.85rem',
                  }}
                >
                  Se otorga el presente certificado a
                </div>

                <h1
                  style={{
                    fontFamily: "'Source Serif 4', Georgia, serif",
                    fontSize: 'clamp(2.1rem, 4.5vw, 3.2rem)',
                    fontWeight: 700,
                    color: '#0f172a',
                    margin: '0 0 1.25rem',
                    lineHeight: 1.15,
                  }}
                >
                  {cert.usuario_nombre}
                </h1>

                <p
                  style={{
                    fontSize: '0.98rem',
                    color: '#475569',
                    maxWidth: 640,
                    margin: '0 auto 1.2rem',
                    lineHeight: 1.7,
                  }}
                >
                  Por haber cursado y aprobado satisfactoriamente el plan de estudios,
                  actividades prácticas y evaluaciones del programa académico:
                </p>

                <h2
                  style={{
                    fontFamily: "'Source Serif 4', Georgia, serif",
                    fontSize: 'clamp(1.45rem, 2.8vw, 2rem)',
                    fontWeight: 700,
                    color: '#1e293b',
                    margin: '0 0 1.5rem',
                    lineHeight: 1.25,
                  }}
                >
                  {cert.curso_titulo}
                </h2>

                <div
                  style={{
                    display: 'inline-flex',
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                    gap: '1.35rem',
                    padding: '0.65rem 1.4rem',
                    borderTop: '1px solid #e2e8f0',
                    borderBottom: '1px solid #e2e8f0',
                    fontSize: '0.84rem',
                    color: '#334155',
                  }}
                >
                  <span>
                    Aprovechamiento: <strong>{Math.round(cert.porcentaje_obtenido)}%</strong>
                  </span>
                  <span>
                    Duración: <strong>{cert.horas_curriculares} horas</strong>
                  </span>
                  <span>
                    Nivel: <strong style={{ textTransform: 'capitalize' }}>{cert.nivel || 'Intermedio'}</strong>
                  </span>
                  <span>
                    Fecha de emisión: <strong>{formattedDate}</strong>
                  </span>
                </div>
              </div>

              {/* Pie con firma, sello y QR */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'flex-end',
                  gap: '1.75rem',
                  paddingTop: '1.5rem',
                  position: 'relative',
                }}
              >
                <div>
                  <div
                    style={{
                      fontFamily: "'Source Serif 4', Georgia, serif",
                      fontStyle: 'italic',
                      fontSize: '1.4rem',
                      color: '#0f172a',
                      marginBottom: '0.3rem',
                    }}
                  >
                    {cert.instructor_nombre}
                  </div>
                  <div style={{ width: 220, height: 1, background: '#0f172a', marginBottom: '0.45rem' }} />
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>
                    {cert.instructor_nombre}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    {cert.instructor_rol} · CodePulse Academy
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.68rem', color: '#64748b', letterSpacing: '0.1em', fontWeight: 600 }}>
                      FOLIO DE VERIFICACIÓN
                    </div>
                    <div
                      style={{
                        fontFamily: 'monospace',
                        fontSize: '0.96rem',
                        fontWeight: 700,
                        color: '#0f172a',
                        marginTop: '0.15rem',
                      }}
                    >
                      {cert.folio}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.15rem' }}>
                      {cert.categoria}
                    </div>
                  </div>

                  <div
                    style={{
                      padding: 5,
                      borderRadius: 6,
                      background: '#ffffff',
                      border: '1px solid #cbd5e1',
                      width: 80,
                      height: 80,
                      flexShrink: 0,
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(
                        verifyUrl
                      )}`}
                      alt={`QR ${cert.folio}`}
                      style={{ width: '100%', height: '100%', display: 'block' }}
                    />
                  </div>
                </div>
              </div>
            </article>
          )}
        </div>
      </div>
    </DashboardComponent>
  );
}
