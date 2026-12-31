'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  Award,
  BookOpen,
  CheckCircle2,
  User,
  Upload,
  Save,
  ArrowRight,
  ExternalLink,
  Share2,
  Sun,
  Moon,
  Loader2,
  Sparkles,
  GraduationCap,
} from 'lucide-react';
import DashboardComponent from '../DashboardComponent';
import { getAuthHeaders } from '../lib/authHeaders';
import '../cursos/academy.css';

interface ProfileData {
  id?: string;
  nombres: string;
  apellido1: string;
  apellido2?: string | null;
  nombre_usuario: string;
  correo: string;
  xp: number;
  nivel: number;
  biografia?: string | null;
  avatar_url?: string | null;
  rol: string;
}

interface EnrolledCourseItem {
  curso_slug: string;
  curso_titulo?: string;
  categoria?: string;
  nivel?: string;
  imagen_portada_url?: string | null;
  progreso_porcentaje: number;
  completado: boolean;
  actualizado_en?: string;
}

interface CertItem {
  id: string;
  folio: string;
  curso_slug: string;
  curso_titulo: string;
  horas_curriculares: number;
  porcentaje_obtenido: number;
  fecha_emision: string;
}

function getInitials(name: string): string {
  const parts = String(name || 'U')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function PerfilPage() {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [enrollments, setEnrollments] = useState<EnrolledCourseItem[]>([]);
  const [certificates, setCertificates] = useState<CertItem[]>([]);
  const [stats, setStats] = useState({
    unidades_completadas: 0,
    puntos_totales: 0,
    cursos_inscritos: 0,
    cursos_completados: 0,
    certificados_emitidos: 0,
  });

  const [activeTab, setActiveTab] = useState<'cursos' | 'certificados' | 'editar'>('cursos');
  const [academyTheme, setAcademyTheme] = useState<'light' | 'dark'>('light');

  // Form state para editar perfil
  const [nombres, setNombres] = useState('');
  const [apellido1, setApellido1] = useState('');
  const [apellido2, setApellido2] = useState('');
  const [biografia, setBiografia] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('cp_academy_theme');
      if (saved === 'dark' || saved === 'light') setAcademyTheme(saved);
    }
  }, []);

  const toggleTheme = () => {
    setAcademyTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      if (typeof window !== 'undefined') localStorage.setItem('cp_academy_theme', next);
      return next;
    });
  };

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/profile', {
        cache: 'no-store',
        headers: getAuthHeaders(),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.profile) {
        setProfile(data.profile);
        setNombres(data.profile.nombres || '');
        setApellido1(data.profile.apellido1 || '');
        setApellido2(data.profile.apellido2 || '');
        setBiografia(data.profile.biografia || '');
        setAvatarUrl(data.profile.avatar_url || '');
      }
      if (Array.isArray(data.enrollments)) setEnrollments(data.enrollments);
      if (Array.isArray(data.certificates)) setCertificates(data.certificates);
      if (data.stats) setStats(data.stats);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleUploadAvatar = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const size = 240;
        const scale = Math.min(size / img.width, size / img.height, 1);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        setAvatarUrl(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    try {
      const res = await fetch('/api/v1/profile', {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          nombres,
          apellido1,
          apellido2,
          biografia,
          avatar_url: avatarUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveMsg({ ok: false, text: data.detail || 'No se pudo actualizar el perfil.' });
        return;
      }
      if (data.profile) {
        setProfile(data.profile);
        // Sincronizar sesión local
        try {
          const raw = localStorage.getItem('codepulse_active_session');
          if (raw) {
            const parsed = JSON.parse(raw);
            parsed.nombre = data.profile.nombres;
            parsed.apellido1 = data.profile.apellido1 || '';
            localStorage.setItem('codepulse_active_session', JSON.stringify(parsed));
          }
        } catch {
          // ignore
        }
      }
      setSaveMsg({
        ok: true,
        text: 'Perfil actualizado correctamente. Tus certificados reflejarán tu nombre completo.',
      });
    } catch {
      setSaveMsg({ ok: false, text: 'Error de conexión al guardar cambios.' });
    } finally {
      setSaving(false);
    }
  };

  const fullName = profile
    ? [profile.nombres, profile.apellido1, profile.apellido2].filter(Boolean).join(' ')
    : 'Estudiante';

  return (
    <DashboardComponent lightNavbar={academyTheme === 'light'}>
      <div className="ac-page-bg" data-academy-theme={academyTheme}>
        <div className="ac-container" style={{ maxWidth: 1120 }}>
          {loading ? (
            <div style={{ padding: '5rem 0', textAlign: 'center', color: 'var(--ac-muted)' }}>
              <Loader2 size={28} style={{ marginBottom: '0.5rem' }} />
              <div>Cargando tu perfil académico...</div>
            </div>
          ) : (
            <>
              {/* TARJETA DE PERFIL PRINCIPAL */}
              <section
                style={{
                  background: 'var(--ac-surface)',
                  border: '1px solid var(--ac-border)',
                  borderRadius: '18px',
                  padding: '1.75rem 2rem',
                  marginBottom: '1.75rem',
                  boxShadow: 'var(--ac-shadow)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '1.5rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarUrl}
                      alt={fullName}
                      style={{
                        width: 74,
                        height: 74,
                        borderRadius: '999px',
                        objectFit: 'cover',
                        border: '2px solid var(--ac-border-strong)',
                      }}
                    />
                  ) : (
                    <span
                      className="ac-avatar"
                      style={{ width: 74, height: 74, fontSize: '1.5rem' }}
                    >
                      {getInitials(fullName)}
                    </span>
                  )}

                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                      <h1
                        style={{
                          fontFamily: "'Plus Jakarta Sans', sans-serif",
                          fontSize: '1.65rem',
                          fontWeight: 700,
                          margin: 0,
                          color: 'var(--ac-heading)',
                        }}
                      >
                        {fullName}
                      </h1>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '0.18rem 0.6rem',
                          borderRadius: '999px',
                          background: 'var(--ac-accent-soft)',
                          color: 'var(--ac-accent)',
                          textTransform: 'capitalize',
                        }}
                      >
                        {profile?.rol || 'Estudiante'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.86rem', color: 'var(--ac-muted)', marginTop: '0.25rem' }}>
                      @{profile?.nombre_usuario} · {profile?.correo}
                    </div>
                    {profile?.biografia && (
                      <p style={{ margin: '0.45rem 0 0', fontSize: '0.88rem', color: 'var(--ac-prose)', maxWidth: 540 }}>
                        {profile.biografia}
                      </p>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
                  <div className="ac-stat-pill">
                    <strong>{stats.cursos_inscritos}</strong> cursos
                  </div>
                  <div className="ac-stat-pill">
                    <strong>{stats.certificados_emitidos}</strong> certificados
                  </div>
                  <div className="ac-stat-pill">
                    <strong>{stats.puntos_totales}</strong> pts
                  </div>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="ac-btn-ghost"
                    style={{ padding: '0.52rem 0.78rem' }}
                    title="Cambiar tema claro/oscuro"
                  >
                    {academyTheme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
                  </button>
                </div>
              </section>

              {/* PESTAÑAS */}
              <div className="ac-tabs-bar">
                <button
                  type="button"
                  onClick={() => setActiveTab('cursos')}
                  className={`ac-tab-btn ${activeTab === 'cursos' ? 'active' : ''}`}
                >
                  <BookOpen size={15} /> Mis Cursos ({enrollments.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('certificados')}
                  className={`ac-tab-btn ${activeTab === 'certificados' ? 'active' : ''}`}
                >
                  <Award size={15} /> Mis Certificados ({certificates.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('editar')}
                  className={`ac-tab-btn ${activeTab === 'editar' ? 'active' : ''}`}
                >
                  <User size={15} /> Editar Perfil
                </button>
              </div>

              {/* TAB 1: MIS CURSOS */}
              {activeTab === 'cursos' && (
                <div>
                  {enrollments.length === 0 ? (
                    <div
                      style={{
                        background: 'var(--ac-surface)',
                        border: '1px solid var(--ac-border)',
                        borderRadius: '16px',
                        padding: '3.25rem 2rem',
                        textAlign: 'center',
                      }}
                    >
                      <GraduationCap size={34} color="var(--ac-accent)" style={{ marginBottom: '0.65rem' }} />
                      <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '1.25rem', margin: '0 0 0.45rem', color: 'var(--ac-heading)' }}>
                        Aún no te has inscrito a ningún curso
                      </h3>
                      <p style={{ color: 'var(--ac-muted)', margin: '0 auto 1.25rem', maxWidth: 420, fontSize: '0.9rem' }}>
                        Explora el catálogo académico y comienza tu primera ruta de aprendizaje.
                      </p>
                      <Link href="/cursos" className="ac-btn-primary">
                        Explorar Cursos <ArrowRight size={15} />
                      </Link>
                    </div>
                  ) : (
                    <div className="ac-course-grid">
                      {enrollments.map((item) => {
                        const pct = Math.round(Number(item.progreso_porcentaje || 0));
                        const done = Boolean(item.completado) || pct >= 100;
                        return (
                          <Link
                            key={item.curso_slug}
                            href={`/cursos/${item.curso_slug}`}
                            className="ac-course-card"
                          >
                            <div className="ac-card-body">
                              <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                                  <span style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--ac-accent)' }}>
                                    {item.categoria || 'Curso'}
                                  </span>
                                  {done && (
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.72rem', fontWeight: 700, color: 'var(--ac-emerald)' }}>
                                      <CheckCircle2 size={13} /> Completado
                                    </span>
                                  )}
                                </div>
                                <h3 className="ac-card-title">
                                  {item.curso_titulo || item.curso_slug}
                                </h3>
                              </div>

                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                                <div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--ac-muted)', marginBottom: '0.3rem' }}>
                                    <span>Progreso</span>
                                    <strong style={{ color: 'var(--ac-heading)' }}>{pct}%</strong>
                                  </div>
                                  <div style={{ height: 6, borderRadius: 999, background: 'var(--ac-surface-3)', overflow: 'hidden' }}>
                                    <div
                                      style={{
                                        height: '100%',
                                        width: `${pct}%`,
                                        background: done ? 'var(--ac-emerald)' : 'var(--ac-accent)',
                                      }}
                                    />
                                  </div>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'flex-end', fontSize: '0.8rem', fontWeight: 600, color: 'var(--ac-accent)' }}>
                                  {done ? 'Repasar curso' : 'Continuar clase'} →
                                </div>
                              </div>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: MIS CERTIFICADOS */}
              {activeTab === 'certificados' && (
                <div>
                  {certificates.length === 0 ? (
                    <div
                      style={{
                        background: 'var(--ac-surface)',
                        border: '1px solid var(--ac-border)',
                        borderRadius: '16px',
                        padding: '3.25rem 2rem',
                        textAlign: 'center',
                      }}
                    >
                      <Award size={34} color="var(--ac-muted)" style={{ marginBottom: '0.65rem' }} />
                      <h3 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '1.25rem', margin: '0 0 0.45rem', color: 'var(--ac-heading)' }}>
                        Todavía no tienes certificados emitidos
                      </h3>
                      <p style={{ color: 'var(--ac-muted)', margin: '0 auto 1.25rem', maxWidth: 450, fontSize: '0.9rem' }}>
                        Completa el puntaje mínimo de cualquiera de tus cursos para emitir tu diploma oficial verificable con código QR.
                      </p>
                      <Link href="/cursos" className="ac-btn-primary">
                        Ver Cursos con Certificado
                      </Link>
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1.25rem' }}>
                      {certificates.map((cert) => {
                        const url =
                          typeof window !== 'undefined'
                            ? `${window.location.origin}/certificados/${cert.folio}`
                            : `/certificados/${cert.folio}`;
                        return (
                          <div
                            key={cert.id}
                            style={{
                              background: 'var(--ac-surface)',
                              border: '1px solid var(--ac-border)',
                              borderRadius: '16px',
                              padding: '1.4rem 1.5rem',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                              gap: '1rem',
                              boxShadow: 'var(--ac-shadow)',
                            }}
                          >
                            <div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.55rem' }}>
                                <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '0.72rem', fontWeight: 700, color: 'var(--ac-accent)' }}>
                                  {cert.folio}
                                </span>
                                <span style={{ fontSize: '0.74rem', color: 'var(--ac-emerald)', fontWeight: 700 }}>
                                  {Math.round(cert.porcentaje_obtenido)}% acreditado
                                </span>
                              </div>
                              <h3 style={{ fontFamily: "'Source Serif 4', Georgia, serif", fontSize: '1.2rem', margin: '0 0 0.45rem', color: 'var(--ac-heading)', lineHeight: 1.3 }}>
                                {cert.curso_titulo}
                              </h3>
                              <div style={{ fontSize: '0.78rem', color: 'var(--ac-muted)' }}>
                                Emitido el {new Date(cert.fecha_emision).toLocaleDateString('es-MX', { year: 'numeric', month: 'long', day: 'numeric' })} · {cert.horas_curriculares}h
                              </div>
                            </div>

                            <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                              <Link
                                href={`/certificados/${cert.folio}`}
                                className="ac-btn-primary"
                                style={{ flex: 1, padding: '0.58rem 0.9rem', fontSize: '0.8rem' }}
                              >
                                <ExternalLink size={14} /> Ver / PDF
                              </Link>
                              <a
                                href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`}
                                target="_blank"
                                rel="noreferrer"
                                className="ac-btn-ghost"
                                style={{ padding: '0.58rem 0.85rem', fontSize: '0.8rem' }}
                              >
                                <Share2 size={14} /> LinkedIn
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: EDITAR PERFIL */}
              {activeTab === 'editar' && (
                <form
                  onSubmit={handleSaveProfile}
                  style={{
                    maxWidth: 660,
                    background: 'var(--ac-surface)',
                    border: '1px solid var(--ac-border)',
                    borderRadius: '16px',
                    padding: '1.75rem 2rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '1.15rem',
                  }}
                >
                  <div>
                    <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '1.25rem', margin: '0 0 0.25rem', color: 'var(--ac-heading)' }}>
                      Datos académicos y personales
                    </h2>
                    <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ac-muted)' }}>
                      Tu nombre completo aparecerá exactamente así en todos tus diplomas y constancias oficiales.
                    </p>
                  </div>

                  {saveMsg && (
                    <div
                      style={{
                        padding: '0.78rem 1rem',
                        borderRadius: '10px',
                        background: saveMsg.ok ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                        border: `1px solid ${saveMsg.ok ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'}`,
                        color: saveMsg.ok ? 'var(--ac-emerald)' : '#dc2626',
                        fontSize: '0.84rem',
                        fontWeight: 500,
                      }}
                    >
                      {saveMsg.text}
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    {avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarUrl}
                        alt={fullName}
                        style={{ width: 58, height: 58, borderRadius: '999px', objectFit: 'cover', border: '1px solid var(--ac-border-strong)' }}
                      />
                    ) : (
                      <span className="ac-avatar" style={{ width: 58, height: 58, fontSize: '1.2rem' }}>
                        {getInitials(fullName)}
                      </span>
                    )}
                    <label className="ac-btn-ghost" style={{ cursor: 'pointer' }}>
                      <Upload size={14} /> Cambiar foto de perfil
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadAvatar(file);
                        }}
                      />
                    </label>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ac-muted)', marginBottom: '0.35rem' }}>
                        Nombre(s)
                      </label>
                      <input
                        type="text"
                        required
                        value={nombres}
                        onChange={(e) => setNombres(e.target.value)}
                        className="ac-search-input"
                        style={{ paddingLeft: '0.85rem' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ac-muted)', marginBottom: '0.35rem' }}>
                        Primer Apellido
                      </label>
                      <input
                        type="text"
                        value={apellido1}
                        onChange={(e) => setApellido1(e.target.value)}
                        className="ac-search-input"
                        style={{ paddingLeft: '0.85rem' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ac-muted)', marginBottom: '0.35rem' }}>
                        Segundo Apellido (Opcional)
                      </label>
                      <input
                        type="text"
                        value={apellido2}
                        onChange={(e) => setApellido2(e.target.value)}
                        className="ac-search-input"
                        style={{ paddingLeft: '0.85rem' }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ac-muted)', marginBottom: '0.35rem' }}>
                      Biografía corta
                    </label>
                    <textarea
                      rows={3}
                      value={biografia}
                      onChange={(e) => setBiografia(e.target.value)}
                      placeholder="Cuéntanos tu perfil técnico o metas de aprendizaje..."
                      className="ac-search-input"
                      style={{ padding: '0.75rem 0.9rem' }}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button type="submit" disabled={saving} className="ac-btn-primary">
                      <Save size={15} /> {saving ? 'Guardando...' : 'Guardar Cambios'}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </DashboardComponent>
  );
}
