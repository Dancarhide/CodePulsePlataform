'use client';

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Search,
  Award,
  FlaskConical,
  Star,
  Clock,
  X,
  Lock,
  Sparkles,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  Play,
  ArrowRight,
  GraduationCap,
  Sun,
  Moon,
} from 'lucide-react';
import DashboardComponent from '../DashboardComponent';
import { CmsCourse, resolveCourseGovernance } from '../cms/CmsBlockTypes';
import { getActiveSessionUser, getAuthHeaders } from '../lib/authHeaders';
import './academy.css';

interface EnrollmentInfo {
  curso_slug: string;
  progreso_porcentaje: number;
  completado: boolean;
  ultima_unidad_clave?: string | null;
  certificado_folio?: string | null;
  actualizado_en?: string | null;
}

const PAGE_SIZE = 9;

function getInitials(name: string): string {
  const parts = String(name || 'CP')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'CP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getEditorialCoverArt(category: string, accent?: string): string {
  if (accent && accent !== '#9333ea') {
    return `radial-gradient(circle at 80% 18%, ${accent}48 0%, #111320 68%, #090b12 100%)`;
  }
  const cat = (category || '').toLowerCase();
  if (cat.includes('ciber') || cat.includes('seguridad')) {
    return 'radial-gradient(circle at 85% 20%, rgba(6, 182, 212, 0.35), transparent 55%), linear-gradient(135deg, #0b1322 0%, #11192e 60%, #090c14 100%)';
  }
  if (cat.includes('cloud') || cat.includes('devops') || cat.includes('redes')) {
    return 'radial-gradient(circle at 82% 20%, rgba(59, 130, 246, 0.38), transparent 55%), linear-gradient(135deg, #0b1124 0%, #121a35 60%, #090b12 100%)';
  }
  if (cat.includes('ia') || cat.includes('inteligencia') || cat.includes('datos')) {
    return 'radial-gradient(circle at 80% 20%, rgba(168, 85, 247, 0.42), transparent 55%), linear-gradient(135deg, #140f24 0%, #18132c 60%, #090b12 100%)';
  }
  return 'radial-gradient(circle at 82% 22%, rgba(139, 92, 246, 0.36), transparent 55%), linear-gradient(135deg, #111322 0%, #15172a 60%, #090b12 100%)';
}

function formatCatalogDuration(minutes?: number, customHours?: number): string {
  if (customHours && customHours > 0) return `${customHours}h`;
  const mins = Number(minutes) || 0;
  if (mins <= 0) return 'A tu ritmo';
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

export default function CursosPage() {
  const [courses, setCourses] = useState<CmsCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [enrollmentsBySlug, setEnrollmentsBySlug] = useState<Record<string, EnrollmentInfo>>({});
  const [earnedPointsBySlug, setEarnedPointsBySlug] = useState<Record<string, number>>({});

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todos');
  const [selectedLevel, setSelectedLevel] = useState<string>('Todos');
  const [progressTab, setProgressTab] = useState<'todos' | 'en_progreso' | 'completados'>('todos');
  const [featureFilter, setFeatureFilter] = useState<
    'todos' | 'con_labs' | 'con_examen' | 'certificado' | 'destacados'
  >('todos');
  const [sortBy, setSortBy] = useState<
    'destacados' | 'titulo' | 'puntos' | 'duracion' | 'calificacion'
  >('destacados');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [academyTheme, setAcademyTheme] = useState<'dark' | 'light'>('light');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('cp_academy_theme');
      if (saved === 'dark' || saved === 'light') {
        setAcademyTheme(saved);
      }
    }
  }, []);

  const toggleAcademyTheme = () => {
    setAcademyTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      if (typeof window !== 'undefined') {
        localStorage.setItem('cp_academy_theme', next);
      }
      return next;
    });
  };

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/v1/cms/courses?publishedOnly=true', { cache: 'no-store' });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Error HTTP ${res.status}`);
      }
      const data = await res.json();
      setCourses(Array.isArray(data.courses) ? data.courses : []);
    } catch (err: any) {
      setLoadError(err?.message || 'No se pudo conectar con el servidor de cursos.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadUserProgress = useCallback(async () => {
    const session = getActiveSessionUser();
    setIsLoggedIn(Boolean(session));
    if (!session) return;

    const headers = getAuthHeaders();
    if (!headers.Authorization) return;

    try {
      const [enrRes, sumRes] = await Promise.all([
        fetch('/api/v1/cms/enrollments', { cache: 'no-store', headers }),
        fetch('/api/v1/cms/evaluations?summary=true', { cache: 'no-store', headers }),
      ]);

      if (enrRes.ok) {
        const enrData = await enrRes.json();
        if (Array.isArray(enrData.enrollments)) {
          const map: Record<string, EnrollmentInfo> = {};
          enrData.enrollments.forEach((e: any) => {
            map[e.curso_slug] = {
              curso_slug: e.curso_slug,
              progreso_porcentaje: Math.round(Number(e.progreso_porcentaje || 0)),
              completado: Boolean(e.completado),
              ultima_unidad_clave: e.ultima_unidad_clave || null,
              certificado_folio: e.certificado_folio || null,
              actualizado_en: e.actualizado_en || null,
            };
          });
          setEnrollmentsBySlug(map);
        }
      }

      if (sumRes.ok) {
        const sumData = await sumRes.json();
        if (Array.isArray(sumData.summary)) {
          const ptsMap: Record<string, number> = {};
          sumData.summary.forEach((s: any) => {
            ptsMap[s.curso_slug] = Number(s.puntos_obtenidos || 0);
          });
          setEarnedPointsBySlug(ptsMap);
        }
      }
    } catch {
      // silencioso
    }
  }, []);

  useEffect(() => {
    loadCatalog();
    loadUserProgress();
  }, [loadCatalog, loadUserProgress]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [search, selectedCategory, selectedLevel, featureFilter, progressTab, sortBy]);

  const getCourseProgress = useCallback(
    (course: CmsCourse) => {
      const enr = enrollmentsBySlug[course.slug];
      const earned = earnedPointsBySlug[course.slug] || 0;
      const total = Number(course.total_puntos || 0);
      const calcPct = total > 0 ? Math.min(100, Math.round((earned / total) * 100)) : 0;
      const pct = enr ? Math.max(enr.progreso_porcentaje, calcPct) : calcPct;
      const enrolled = Boolean(enr) || earned > 0;
      const completed = Boolean(enr?.completado) || (total > 0 && pct >= 100);
      return {
        enrolled,
        percent: pct,
        completed,
        certFolio: enr?.certificado_folio,
        updatedAt: enr?.actualizado_en || '',
      };
    },
    [enrollmentsBySlug, earnedPointsBySlug]
  );

  const continueCourse = useMemo(() => {
    const inProgress = courses
      .map((c) => ({ course: c, prog: getCourseProgress(c) }))
      .filter((x) => x.prog.enrolled && !x.prog.completed);
    if (inProgress.length === 0) return null;
    inProgress.sort((a, b) => (b.prog.updatedAt || '').localeCompare(a.prog.updatedAt || ''));
    return inProgress[0];
  }, [courses, getCourseProgress]);

  const progressCounts = useMemo(() => {
    let enProgreso = 0;
    let completados = 0;
    courses.forEach((c) => {
      const p = getCourseProgress(c);
      if (p.completed) completados += 1;
      else if (p.enrolled) enProgreso += 1;
    });
    return { enProgreso, completados };
  }, [courses, getCourseProgress]);

  const categoriesWithCount = useMemo(() => {
    const counts: Record<string, number> = {};
    courses.forEach((c) => {
      const cat = c.categoria || 'Desarrollo de Software';
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return [
      { name: 'Todos', count: courses.length },
      ...Object.entries(counts).map(([name, count]) => ({ name, count })),
    ];
  }, [courses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    const list = courses.filter((c) => {
      const gov = resolveCourseGovernance(c);
      const prog = getCourseProgress(c);

      if (progressTab === 'en_progreso' && !(prog.enrolled && !prog.completed)) return false;
      if (progressTab === 'completados' && !prog.completed) return false;
      if (
        selectedCategory !== 'Todos' &&
        (c.categoria || 'Desarrollo de Software') !== selectedCategory
      ) {
        return false;
      }
      if (selectedLevel !== 'Todos' && (c.nivel || 'intermedio') !== selectedLevel) {
        return false;
      }
      if (featureFilter === 'con_labs' && Number(c.total_laboratorios || 0) === 0) return false;
      if (featureFilter === 'con_examen' && Number(c.total_examenes || 0) === 0) return false;
      if (featureFilter === 'certificado' && !gov.otorga_certificado) return false;
      if (featureFilter === 'destacados' && !gov.destacado) return false;

      if (q) {
        const match =
          c.titulo.toLowerCase().includes(q) ||
          (c.descripcion || '').toLowerCase().includes(q) ||
          (c.categoria || '').toLowerCase().includes(q) ||
          gov.instructor_nombre.toLowerCase().includes(q) ||
          gov.etiquetas.some((t) => t.toLowerCase().includes(q));
        if (!match) return false;
      }

      return true;
    });

    return list.sort((a, b) => {
      const govA = resolveCourseGovernance(a);
      const govB = resolveCourseGovernance(b);

      if (sortBy === 'titulo') return a.titulo.localeCompare(b.titulo);
      if (sortBy === 'puntos') return Number(b.total_puntos || 0) - Number(a.total_puntos || 0);
      if (sortBy === 'duracion')
        return Number(b.duracion_total_minutos || 0) - Number(a.duracion_total_minutos || 0);
      if (sortBy === 'calificacion')
        return Number(b.promedio_calificacion || 0) - Number(a.promedio_calificacion || 0);

      if (govB.destacado !== govA.destacado) return govB.destacado ? 1 : -1;
      if (govA.estado_curso !== govB.estado_curso) {
        return govA.estado_curso === 'publicado' ? -1 : 1;
      }
      return 0;
    });
  }, [
    courses,
    search,
    selectedCategory,
    selectedLevel,
    featureFilter,
    progressTab,
    sortBy,
    getCourseProgress,
  ]);

  const displayedCourses = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;
  const hasFilters =
    search.trim() !== '' ||
    selectedCategory !== 'Todos' ||
    selectedLevel !== 'Todos' ||
    featureFilter !== 'todos' ||
    progressTab !== 'todos';

  const totalLabs = courses.reduce((s, c) => s + Number(c.total_laboratorios || 0), 0);

  return (
    <DashboardComponent allowPublic lightNavbar={academyTheme === 'light'}>
      <div className="ac-page-bg" data-academy-theme={academyTheme}>
        <div className="ac-container">
          {/* HERO EDITORIAL */}
          <header className="ac-catalog-hero">
            <div>
              <div className="ac-kicker">
                <GraduationCap size={15} /> CodePulse Academy
              </div>
              <h1 className="ac-hero-title">Cursos de Ingeniería de Software</h1>
              <p className="ac-hero-sub">
                Aprende con clases en video, código real paso a paso, laboratorios interactivos y
                certificados verificables.
              </p>
            </div>

            <div className="ac-stat-strip">
              <div className="ac-stat-pill">
                <strong>{courses.length}</strong> cursos
              </div>
              <div className="ac-stat-pill">
                <strong>{totalLabs}</strong> laboratorios
              </div>
              <button
                type="button"
                onClick={toggleAcademyTheme}
                className="ac-btn-ghost"
                style={{ padding: '0.5rem 0.85rem', fontSize: '0.78rem' }}
              >
                {academyTheme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
                {academyTheme === 'light' ? 'Modo Oscuro' : 'Modo Claro'}
              </button>
              {isLoggedIn && progressCounts.completados > 0 && (
                <div
                  className="ac-stat-pill"
                  style={{ borderColor: 'rgba(16, 185, 129, 0.35)', color: '#a7f3d0' }}
                >
                  <CheckCircle2 size={14} color="#10b981" />
                  <strong>{progressCounts.completados}</strong> completados
                </div>
              )}
            </div>
          </header>

          {/* BANNER "CONTINÚA DONDE TE QUEDASTE" */}
          {!loading && continueCourse && (
            <div className="ac-continue-card">
              <Link
                href={`/cursos/${continueCourse.course.slug}?view=overview`}
                className="ac-continue-thumb"
                title="Ver información y temario del curso"
              >
                {continueCourse.course.imagen_portada_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={continueCourse.course.imagen_portada_url}
                    alt={continueCourse.course.titulo}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      background: getEditorialCoverArt(continueCourse.course.categoria),
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Play size={28} color="#a78bfa" />
                  </div>
                )}
              </Link>

              <Link
                href={`/cursos/${continueCourse.course.slug}?view=overview`}
                style={{ minWidth: 0, textDecoration: 'none', color: 'inherit', display: 'block' }}
                title="Ver información y temario del curso"
              >
                <div
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: 'var(--ac-accent)',
                    marginBottom: '0.3rem',
                  }}
                >
                  Continúa donde te quedaste
                </div>
                <div
                  style={{
                    fontFamily: "'Plus Jakarta Sans', 'Outfit', sans-serif",
                    fontSize: '1.22rem',
                    fontWeight: 700,
                    color: 'var(--ac-heading)',
                    marginBottom: '0.55rem',
                  }}
                >
                  {continueCourse.course.titulo}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', maxWidth: 420 }}>
                  <div
                    style={{
                      flex: 1,
                      height: 6,
                      borderRadius: 999,
                      background: 'var(--ac-border)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${continueCourse.prog.percent}%`,
                        background: 'var(--ac-accent)',
                        borderRadius: 999,
                      }}
                    />
                  </div>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ac-heading)' }}>
                    {continueCourse.prog.percent}%
                  </span>
                </div>
              </Link>

              <Link
                href={`/cursos/${continueCourse.course.slug}?view=classroom`}
                className="ac-btn-primary"
                style={{ whiteSpace: 'nowrap' }}
              >
                Reanudar clase <ArrowRight size={15} />
              </Link>
            </div>
          )}

          {/* PESTAÑAS PERSONALES */}
          {isLoggedIn && (
            <div className="ac-tabs-bar" style={{ marginBottom: '1.25rem' }}>
              {[
                { id: 'todos', label: `Explorar (${courses.length})` },
                { id: 'en_progreso', label: `En progreso (${progressCounts.enProgreso})` },
                { id: 'completados', label: `Completados (${progressCounts.completados})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setProgressTab(t.id as any)}
                  className={`ac-tab-btn ${progressTab === t.id ? 'active' : ''}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {/* BARRA DE BÚSQUEDA Y FILTROS LIMPIA */}
          <div className="ac-filter-shell">
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.7rem',
                alignItems: 'center',
              }}
            >
              <div style={{ position: 'relative', flex: '1 1 280px' }}>
                <Search
                  size={16}
                  color="#64748b"
                  style={{
                    position: 'absolute',
                    left: 13,
                    top: '50%',
                    transform: 'translateY(-50%)',
                  }}
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar cursos, tecnologías (React, Python, Docker) o instructores..."
                  className="ac-search-input"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      color: '#64748b',
                      cursor: 'pointer',
                    }}
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              <select
                aria-label="Filtrar por nivel"
                value={selectedLevel}
                onChange={(e) => setSelectedLevel(e.target.value)}
                className="ac-select"
              >
                <option value="Todos">Todos los niveles</option>
                <option value="principiante">Principiante</option>
                <option value="intermedio">Intermedio</option>
                <option value="avanzado">Avanzado</option>
              </select>

              <select
                aria-label="Filtrar por formato"
                value={featureFilter}
                onChange={(e) => setFeatureFilter(e.target.value as any)}
                className="ac-select"
              >
                <option value="todos">Todos los formatos</option>
                <option value="con_labs">Con Laboratorios</option>
                <option value="con_examen">Con Examen</option>
                <option value="certificado">Con Certificado</option>
                <option value="destacados">Destacados</option>
              </select>

              <select
                aria-label="Ordenar catálogo"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="ac-select"
              >
                <option value="destacados">Recomendados</option>
                <option value="calificacion">Mejor valorados</option>
                <option value="titulo">Alfabético (A–Z)</option>
                <option value="puntos">Mayor XP</option>
                <option value="duracion">Mayor duración</option>
              </select>
            </div>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                {categoriesWithCount.map((cat) => (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setSelectedCategory(cat.name)}
                    className={`ac-cat-pill ${selectedCategory === cat.name ? 'active' : ''}`}
                  >
                    {cat.name}{' '}
                    <span style={{ opacity: 0.65, fontWeight: 500 }}>{cat.count}</span>
                  </button>
                ))}
              </div>

              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setSelectedCategory('Todos');
                    setSelectedLevel('Todos');
                    setFeatureFilter('todos');
                    setProgressTab('todos');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#a78bfa',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Limpiar filtros ({filtered.length})
                </button>
              )}
            </div>
          </div>

          {/* SKELETON LOADERS / ERROR / EMPTY / EDITORIAL GRID */}
          {loading ? (
            <div className="ac-course-grid">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  style={{
                    background: 'var(--ac-surface)',
                    border: '1px solid var(--ac-border)',
                    borderRadius: '16px',
                    overflow: 'hidden',
                  }}
                >
                  <div className="ac-skeleton" style={{ aspectRatio: '16/9', borderRadius: 0 }} />
                  <div style={{ padding: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                    <div className="ac-skeleton" style={{ height: 12, width: '38%' }} />
                    <div className="ac-skeleton" style={{ height: 22, width: '88%' }} />
                    <div className="ac-skeleton" style={{ height: 14, width: '100%' }} />
                    <div className="ac-skeleton" style={{ height: 14, width: '70%' }} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.5rem' }}>
                      <div className="ac-skeleton" style={{ height: 14, width: '35%' }} />
                      <div className="ac-skeleton" style={{ height: 14, width: '25%' }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div
              style={{
                background: 'var(--ac-surface)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                borderRadius: '18px',
                padding: '3rem 2rem',
                textAlign: 'center',
              }}
            >
              <AlertTriangle size={34} color="#f87171" style={{ marginBottom: '0.65rem' }} />
              <h3 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '1.35rem', margin: '0 0 0.45rem' }}>
                No pudimos cargar los cursos
              </h3>
              <p style={{ color: '#94a3b8', maxWidth: 440, margin: '0 auto 1.25rem', fontSize: '0.9rem' }}>
                {loadError}
              </p>
              <button type="button" onClick={loadCatalog} className="ac-btn-primary">
                <RefreshCw size={15} /> Reintentar
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div
              style={{
                background: 'var(--ac-surface)',
                border: '1px solid var(--ac-border)',
                borderRadius: '18px',
                padding: '3.5rem 2rem',
                textAlign: 'center',
              }}
            >
              <Sparkles size={30} color="#a78bfa" style={{ marginBottom: '0.65rem' }} />
              <h3 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '1.4rem', margin: '0 0 0.45rem' }}>
                {courses.length === 0
                  ? 'Próximamente nuevos cursos disponibles'
                  : 'No hay cursos que coincidan con tu búsqueda'}
              </h3>
              <p style={{ color: '#94a3b8', maxWidth: 460, margin: '0 auto 1.25rem', fontSize: '0.9rem' }}>
                {courses.length === 0
                  ? 'Publica tu primer curso desde el CMS Studio para que aparezca aquí.'
                  : 'Prueba limpiando los filtros o buscando otra tecnología.'}
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setSelectedCategory('Todos');
                    setSelectedLevel('Todos');
                    setFeatureFilter('todos');
                    setProgressTab('todos');
                  }}
                  className="ac-btn-ghost"
                >
                  Ver todos los cursos
                </button>
              )}
            </div>
          ) : (
            <>
              <section className="ac-course-grid">
                {displayedCourses.map((course) => {
                  const gov = resolveCourseGovernance(course);
                  const prog = getCourseProgress(course);
                  const isComingSoon = gov.estado_curso === 'proximamente';
                  const isClosed = !gov.inscripciones_abiertas && !prog.enrolled;
                  const rating = Number(course.promedio_calificacion || 0);
                  const totalReviews = Number(course.total_resenas || 0);

                  // Máximo 1 insignia discreta en la portada para mantener diseño limpio
                  const singleBadge = prog.completed
                    ? { text: 'Completado', bg: 'rgba(16, 185, 129, 0.9)', color: '#052e16' }
                    : isComingSoon
                      ? { text: 'Próximamente', bg: 'rgba(14, 116, 144, 0.9)', color: '#ecfeff' }
                      : isClosed
                        ? { text: 'Cupo cerrado', bg: 'rgba(127, 29, 29, 0.92)', color: '#fecaca' }
                        : gov.destacado
                          ? { text: 'Destacado', bg: 'rgba(245, 158, 11, 0.92)', color: '#1c1917' }
                          : null;

                  return (
                    <Link
                      key={course.id || course.slug}
                      href={`/cursos/${course.slug}?view=overview`}
                      className="ac-course-card"
                    >
                      {/* Portada limpia 16:9 */}
                      <div className="ac-card-media">
                        {course.imagen_portada_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={course.imagen_portada_url}
                            alt={course.titulo}
                            onError={(e) => {
                              (e.currentTarget as HTMLElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              position: 'absolute',
                              inset: 0,
                              background: getEditorialCoverArt(course.categoria, gov.color_acento),
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'flex-end',
                              padding: '1.15rem',
                            }}
                          >
                            <span
                              style={{
                                fontFamily: "'Outfit', sans-serif",
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                letterSpacing: '0.1em',
                                textTransform: 'uppercase',
                                color: 'rgba(255,255,255,0.55)',
                              }}
                            >
                              {course.categoria || 'Ingeniería'}
                            </span>
                          </div>
                        )}

                        {singleBadge && (
                          <span
                            style={{
                              position: 'absolute',
                              top: 12,
                              left: 12,
                              padding: '0.24rem 0.65rem',
                              borderRadius: '999px',
                              background: singleBadge.bg,
                              color: singleBadge.color,
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              letterSpacing: '0.03em',
                              backdropFilter: 'blur(6px)',
                            }}
                          >
                            {singleBadge.text}
                          </span>
                        )}

                        <span
                          style={{
                            position: 'absolute',
                            bottom: 10,
                            right: 10,
                            padding: '0.2rem 0.55rem',
                            borderRadius: '7px',
                            background: 'rgba(7, 8, 13, 0.82)',
                            border: '1px solid rgba(255,255,255,0.1)',
                            color: '#e2e8f0',
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.28rem',
                          }}
                        >
                          <Clock size={11} />
                          {formatCatalogDuration(course.duracion_total_minutos, gov.horas_curriculares)}
                        </span>
                      </div>

                      {/* Cuerpo editorial limpio */}
                      <div className="ac-card-body">
                        <div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '0.5rem',
                              fontSize: '0.73rem',
                              color: '#a78bfa',
                              fontWeight: 600,
                            }}
                          >
                            <span>{course.categoria || 'Desarrollo de Software'}</span>
                            <span style={{ color: '#64748b', textTransform: 'capitalize' }}>
                              {course.nivel || 'intermedio'}
                            </span>
                          </div>

                          <h3 className="ac-card-title">{course.titulo}</h3>
                          <p className="ac-card-desc">{course.descripcion}</p>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                          {/* Instructor con foto real o iniciales */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                            {gov.instructor_avatar_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={gov.instructor_avatar_url}
                                alt={gov.instructor_nombre}
                                style={{
                                  width: 26,
                                  height: 26,
                                  borderRadius: '999px',
                                  objectFit: 'cover',
                                  border: '1px solid var(--ac-border)',
                                  flexShrink: 0,
                                }}
                              />
                            ) : (
                              <span className="ac-avatar">{getInitials(gov.instructor_nombre)}</span>
                            )}
                            <span style={{ fontSize: '0.8rem', color: 'var(--ac-muted)', fontWeight: 500 }}>
                              {gov.instructor_nombre}
                            </span>
                          </div>

                          {/* Progreso discreto si ya está inscrito */}
                          {prog.enrolled && (
                            <div>
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  fontSize: '0.73rem',
                                  color: prog.completed ? '#059669' : 'var(--ac-heading)',
                                  fontWeight: 600,
                                  marginBottom: '0.3rem',
                                }}
                              >
                                <span>{prog.completed ? 'Curso completado' : 'En progreso'}</span>
                                <span>{prog.percent}%</span>
                              </div>
                              <div
                                style={{
                                  height: 5,
                                  borderRadius: 999,
                                  background: 'var(--ac-border)',
                                  overflow: 'hidden',
                                }}
                              >
                                <div
                                  style={{
                                    height: '100%',
                                    width: `${prog.percent}%`,
                                    background: prog.completed ? '#10b981' : 'var(--ac-accent)',
                                    borderRadius: 999,
                                  }}
                                />
                              </div>
                            </div>
                          )}

                          {/* Fila de metadata limpia */}
                          <div className="ac-card-meta-row">
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.65rem' }}>
                              {totalReviews > 0 ? (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.22rem',
                                    color: '#fbbf24',
                                    fontWeight: 600,
                                  }}
                                >
                                  <Star size={12} fill="#fbbf24" color="#fbbf24" />
                                  {rating.toFixed(1)}
                                  <span style={{ color: '#64748b', fontWeight: 400 }}>
                                    ({totalReviews})
                                  </span>
                                </span>
                              ) : (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem' }}>
                                  <BookOpen size={12} /> {course.total_lecciones ?? 0} clases
                                </span>
                              )}

                              {Number(course.total_laboratorios || 0) > 0 && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                  <FlaskConical size={12} color="#38bdf8" />
                                  {course.total_laboratorios} labs
                                </span>
                              )}
                            </div>

                            {gov.otorga_certificado ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem',
                                  color: '#94a3b8',
                                  fontWeight: 500,
                                }}
                              >
                                <Award size={13} color="#10b981" /> Certificado
                              </span>
                            ) : isClosed ? (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', color: '#f87171' }}>
                                <Lock size={12} /> Cerrado
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </section>

              {hasMore && (
                <div style={{ textAlign: 'center', marginTop: '2.5rem' }}>
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                    className="ac-btn-ghost"
                    style={{ padding: '0.75rem 1.75rem' }}
                  >
                    Cargar más cursos ({filtered.length - visibleCount} restantes)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </DashboardComponent>
  );
}
