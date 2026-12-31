'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Award,
  CheckCircle2,
  Printer,
  Copy,
  Check,
  ArrowLeft,
  ShieldCheck,
  Clock,
  Calendar,
  Loader2,
  AlertTriangle,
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
        @media print {
          .amber-navbar, .amber-footer, .cert-no-print {
            display: none !important;
          }
          body, .amber-shell, .amber-main {
            background: #090414 !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .cert-diploma-card {
            box-shadow: none !important;
            border: 2px solid #a066ff !important;
            page-break-inside: avoid;
          }
        }
      `}</style>

      <div
        className="amber-inner-container"
        style={{ maxWidth: 1020, margin: '0 auto', padding: '2.25rem 1.5rem 4rem' }}
      >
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
              color: '#a066ff',
              fontWeight: 700,
              fontSize: '0.88rem',
              textDecoration: 'none',
            }}
          >
            <ArrowLeft size={16} /> Volver a Cursos
          </Link>

          {cert && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
              <button
                type="button"
                onClick={handleCopy}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.62rem 1.1rem',
                  borderRadius: '10px',
                  border: '1px solid #4a21a5',
                  background: '#0d061c',
                  color: '#e2e8f0',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                }}
              >
                {copied ? <Check size={15} color="#10b981" /> : <Copy size={15} />}
                {copied ? 'Enlace Copiado' : 'Copiar Enlace de Verificación'}
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.62rem 1.25rem',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#a000ff',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  boxShadow: '0 4px 16px rgba(160, 0, 255, 0.4)',
                }}
              >
                <Printer size={15} /> Descargar / Imprimir PDF
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div style={{ padding: '5rem 0', textAlign: 'center', color: '#c084fc' }}>
            <Loader2 size={32} style={{ marginBottom: '0.5rem' }} />
            <div>Verificando autenticidad del folio...</div>
          </div>
        ) : notFound || !cert ? (
          <div
            style={{
              background: '#0d061c',
              border: '1px solid rgba(239, 68, 68, 0.45)',
              borderRadius: '20px',
              padding: '3.5rem 2rem',
              textAlign: 'center',
            }}
          >
            <AlertTriangle size={40} color="#ef4444" style={{ marginBottom: '0.75rem' }} />
            <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '1.8rem', margin: '0 0 0.5rem' }}>
              Certificado no encontrado
            </h2>
            <p style={{ color: '#94a3b8', maxWidth: 460, margin: '0 auto 1.5rem' }}>
              El folio <code>{folio}</code> no corresponde a ningún certificado oficial emitido por CodePulse Platform.
            </p>
            <Link
              href="/cursos"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.7rem 1.35rem',
                borderRadius: '12px',
                background: '#a000ff',
                color: '#ffffff',
                textDecoration: 'none',
                fontWeight: 700,
              }}
            >
              Explorar Catálogo de Cursos
            </Link>
          </div>
        ) : (
          <div
            className="cert-diploma-card"
            style={{
              position: 'relative',
              background:
                'radial-gradient(circle at 12% 15%, rgba(160, 0, 255, 0.24) 0%, rgba(11, 5, 24, 0.98) 52%, #06020e 100%)',
              border: '2px solid #7c3aed',
              borderRadius: '24px',
              padding: 'clamp(1.75rem, 4vw, 3.5rem)',
              boxShadow: '0 24px 65px rgba(107, 33, 168, 0.35)',
              overflow: 'hidden',
            }}
          >
            {/* Borde interior decorativo */}
            <div
              style={{
                position: 'absolute',
                inset: 14,
                border: '1px solid rgba(160, 102, 255, 0.28)',
                borderRadius: '16px',
                pointerEvents: 'none',
              }}
            />

            {/* Cabecera oficial */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '1rem',
                marginBottom: '2.25rem',
                position: 'relative',
              }}
            >
              <div>
                <div
                  style={{
                    fontFamily: "'Outfit', sans-serif",
                    fontSize: '1.65rem',
                    fontWeight: 900,
                    letterSpacing: '0.08em',
                  }}
                >
                  CODE<span style={{ color: '#a066ff' }}>PULSE</span>{' '}
                  <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 700 }}>
                    ACADEMY
                  </span>
                </div>
                <div
                  style={{
                    fontSize: '0.75rem',
                    color: '#a066ff',
                    letterSpacing: '0.16em',
                    fontWeight: 800,
                    marginTop: '0.2rem',
                  }}
                >
                  CERTIFICADO OFICIAL DE ACREDITACIÓN TÉCNICA
                </div>
              </div>

              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.45rem 0.9rem',
                  borderRadius: '999px',
                  background: 'rgba(16, 185, 129, 0.16)',
                  border: '1px solid #10b981',
                  color: '#6ee7b7',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                }}
              >
                <ShieldCheck size={16} /> VERIFICADO EN NEON DB
              </div>
            </div>

            {/* Cuerpo principal */}
            <div style={{ textAlign: 'center', padding: '1rem 0 2.2rem', position: 'relative' }}>
              <Award size={52} color="#fbbf24" style={{ marginBottom: '0.85rem' }} />
              <div
                style={{
                  fontSize: '0.86rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.18em',
                  color: '#cbd5e1',
                  marginBottom: '0.75rem',
                }}
              >
                Se otorga el presente reconocimiento a
              </div>

              <h1
                style={{
                  fontFamily: "'Outfit', sans-serif",
                  fontSize: 'clamp(2rem, 4.5vw, 3.1rem)',
                  fontWeight: 900,
                  margin: '0 0 1.2rem',
                  background: 'linear-gradient(90deg, #ffffff 0%, #e9d5ff 50%, #c084fc 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                {cert.usuario_nombre}
              </h1>

              <p
                style={{
                  fontSize: '1rem',
                  color: '#cbd5e1',
                  maxWidth: 660,
                  margin: '0 auto 1.2rem',
                  lineHeight: 1.7,
                }}
              >
                Por haber concluido y acreditado satisfactoriamente todos los módulos,
                evaluaciones y actividades prácticas del programa de especialización:
              </p>

              <h2
                style={{
                  fontFamily: "'Outfit', sans-serif",
                  fontSize: 'clamp(1.4rem, 3vw, 2.05rem)',
                  fontWeight: 800,
                  color: '#ffffff',
                  margin: '0 0 1.4rem',
                }}
              >
                {cert.curso_titulo}
              </h2>

              <div
                style={{
                  display: 'inline-flex',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                  gap: '1rem',
                  padding: '0.7rem 1.35rem',
                  borderRadius: '14px',
                  background: 'rgba(160, 102, 255, 0.1)',
                  border: '1px solid rgba(160, 102, 255, 0.35)',
                  fontSize: '0.84rem',
                  color: '#e2e8f0',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <CheckCircle2 size={15} color="#10b981" /> Aprovechamiento:{' '}
                  <strong>{Math.round(cert.porcentaje_obtenido)}%</strong>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Clock size={15} color="#a066ff" /> Duración:{' '}
                  <strong>{cert.horas_curriculares} horas curriculares</strong>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Calendar size={15} color="#22d3ee" /> Emisión: <strong>{formattedDate}</strong>
                </span>
              </div>
            </div>

            {/* Pie del diploma: Firmas + Folio + QR */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                gap: '1.5rem',
                paddingTop: '1.75rem',
                borderTop: '1px solid rgba(160, 102, 255, 0.28)',
                position: 'relative',
              }}
            >
              <div>
                <div
                  style={{
                    fontFamily: 'Georgia, serif',
                    fontStyle: 'italic',
                    fontSize: '1.35rem',
                    color: '#e9d5ff',
                    marginBottom: '0.25rem',
                  }}
                >
                  {cert.instructor_nombre}
                </div>
                <div
                  style={{
                    width: 210,
                    height: 1,
                    background: 'rgba(160, 102, 255, 0.5)',
                    marginBottom: '0.4rem',
                  }}
                />
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#ffffff' }}>
                  {cert.instructor_nombre}
                </div>
                <div style={{ fontSize: '0.73rem', color: '#94a3b8' }}>
                  {cert.instructor_rol} • CodePulse Platform
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.7rem', color: '#94a3b8', letterSpacing: '0.08em' }}>
                    FOLIO DE VERIFICACIÓN
                  </div>
                  <div
                    style={{
                      fontFamily: 'monospace',
                      fontSize: '0.96rem',
                      fontWeight: 800,
                      color: '#c4a5ff',
                    }}
                  >
                    {cert.folio}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.15rem' }}>
                    Nivel: {(cert.nivel || 'intermedio').toUpperCase()} • {cert.categoria}
                  </div>
                </div>

                {/* Código QR de verificación */}
                <div
                  style={{
                    padding: 6,
                    borderRadius: 10,
                    background: '#ffffff',
                    width: 82,
                    height: 82,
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
          </div>
        )}
      </div>
    </DashboardComponent>
  );
}
