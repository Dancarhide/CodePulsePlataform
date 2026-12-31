'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  Plus,
  Edit3,
  Trash2,
  Globe,
  Lock,
  Layers,
  ExternalLink,
  Loader2,
  Sparkles,
  FlaskConical,
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Power,
  Copy,
  Settings,
  Star,
  Award,
  LayoutGrid,
  List as ListIcon,
  X,
  Link2,
  UserCheck,
  KeyRound,
  GitCommit,
  Upload,
  Sun,
  Moon,
  Users,
  MessageSquare,
  Send,
  GraduationCap,
} from 'lucide-react';
import DashboardComponent from '../DashboardComponent';
import CmsStudioEditor from './CmsStudioEditor';
import CmsCourseWizardModal from './CmsCourseWizardModal';
import { getAuthHeaders } from '../lib/authHeaders';
import {
  CmsCourse,
  CourseGovernanceConfig,
  CourseStatus,
  CourseVisibility,
  resolveCourseGovernance,
} from './CmsBlockTypes';
import '../cursos/academy.css';
import './cms.css';

interface AdminEvaluationRecord {
  id: string;
  curso_slug: string;
  curso_titulo?: string;
  unidad_clave: string;
  unidad_titulo: string;
  tipo_unidad: 'leccion' | 'examen' | 'laboratorio';
  usuario_correo: string;
  usuario_nombre?: string;
  estado: 'completado' | 'aprobado' | 'reprobado' | 'rechazado' | 'pendiente_revision';
  calificacion: number;
  puntos_peso: number;
  puntos_obtenidos: number;
  intentos: number;
  payload_entrega?: {
    code?: string;
    repoUrl?: string;
    report?: string;
    respuestas?: Record<string, any>;
  };
  retroalimentacion?: string;
  actualizado_en?: string;
}

interface AdminEnrollmentRecord {
  id: string;
  curso_slug: string;
  curso_titulo: string;
  usuario_correo: string;
  usuario_nombre?: string;
  progreso_porcentaje: number;
  completado: boolean;
  ultima_unidad_clave?: string;
  fecha_inicio?: string;
  fecha_completado?: string;
  actualizado_en?: string;
  certificado_folio?: string | null;
}

interface AdminQuestionRecord {
  id: string;
  curso_slug: string;
  curso_titulo: string;
  unidad_clave: string;
  unidad_titulo: string;
  usuario_correo: string;
  usuario_nombre: string;
  usuario_rol: string;
  contenido: string;
  creado_en: string;
}

function getStatusBadgeStyle(status: CourseStatus, isLight: boolean) {
  const map: Record<
    CourseStatus,
    { label: string; light: { color: string; bg: string; border: string }; dark: { color: string; bg: string; border: string } }
  > = {
    publicado: {
      label: 'Publicado',
      light: { color: '#047857', bg: '#ecfdf5', border: '#a7f3d0' },
      dark: { color: '#6ee7b7', bg: 'rgba(16, 185, 129, 0.16)', border: 'rgba(16, 185, 129, 0.4)' },
    },
    borrador: {
      label: 'Borrador',
      light: { color: '#475569', bg: '#f1f5f9', border: '#cbd5e1' },
      dark: { color: '#cbd5e1', bg: 'rgba(148, 163, 184, 0.14)', border: 'rgba(148, 163, 184, 0.35)' },
    },
    pausado: {
      label: 'En Pausa',
      light: { color: '#6d28d9', bg: '#f5f3ff', border: '#ddd6fe' },
      dark: { color: '#c4b5fd', bg: 'rgba(124, 58, 237, 0.18)', border: 'rgba(139, 92, 246, 0.4)' },
    },
    proximamente: {
      label: 'Próximamente',
      light: { color: '#0369a1', bg: '#f0f9ff', border: '#bae6fd' },
      dark: { color: '#7dd3fc', bg: 'rgba(14, 165, 233, 0.16)', border: 'rgba(56, 189, 248, 0.4)' },
    },
    archivado: {
      label: 'Archivado',
      light: { color: '#b45309', bg: '#fffbeb', border: '#fde68a' },
      dark: { color: '#fcd34d', bg: 'rgba(245, 158, 11, 0.14)', border: 'rgba(245, 158, 11, 0.35)' },
    },
  };
  const entry = map[status];
  return { label: entry.label, ...(isLight ? entry.light : entry.dark) };
}

function getCoverGradient(category: string, accent?: string): string {
  if (accent && accent !== '#9333ea') {
    return `linear-gradient(135deg, #0f172a 0%, ${accent} 100%)`;
  }
  const cat = (category || '').toLowerCase();
  if (cat.includes('ciber') || cat.includes('seguridad')) {
    return 'linear-gradient(135deg, #0f172a 0%, #0e7490 100%)';
  }
  if (cat.includes('cloud') || cat.includes('devops') || cat.includes('redes')) {
    return 'linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%)';
  }
  if (cat.includes('ia') || cat.includes('inteligencia') || cat.includes('datos')) {
    return 'linear-gradient(135deg, #1e1b4b 0%, #4f46e5 100%)';
  }
  return 'linear-gradient(135deg, #0f172a 0%, #334155 100%)';
}

function formatDuration(minutes?: number, customHours?: number): string {
  if (customHours && customHours > 0) return `${customHours}h`;
  const mins = Number(minutes) || 0;
  if (mins <= 0) return 'A tu ritmo';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('es-MX', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

async function compressImageToDataUrl(file: File, maxWidth = 1080, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Formato de imagen no válido.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function CmsPage() {
  const [cmsTheme, setCmsTheme] = useState<'light' | 'dark'>('light');
  const [courses, setCourses] = useState<CmsCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [busyCourseId, setBusyCourseId] = useState<string | null>(null);
  const [editingCourse, setEditingCourse] = useState<CmsCourse | null>(null);
  const [showWizard, setShowWizard] = useState(false);

  // Pestaña superior
  const [activeTab, setActiveTab] = useState<'cursos' | 'revisiones' | 'alumnos' | 'dudas'>('cursos');

  // Buscador, filtros y vista de cursos en Admin
  const [courseSearch, setCourseSearch] = useState('');
  const [courseStateFilter, setCourseStateFilter] = useState<
    'todos' | CourseStatus | 'destacados'
  >('todos');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todas');
  const [levelFilter, setLevelFilter] = useState<string>('Todos');
  const [sortBy, setSortBy] = useState<'recientes' | 'titulo' | 'unidades' | 'puntos'>('recientes');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  // Modal de Configuración del Curso
  const [configModalCourse, setConfigModalCourse] = useState<CmsCourse | null>(null);
  const [modalDraft, setModalDraft] = useState<{
    titulo: string;
    slug: string;
    categoria: string;
    nivel: CmsCourse['nivel'];
    descripcion: string;
    imagen_portada_url: string;
    gov: Required<CourseGovernanceConfig>;
  } | null>(null);
  const [modalTagInput, setModalTagInput] = useState('');
  const [savingModal, setSavingModal] = useState(false);
  const modalCoverInputRef = React.useRef<HTMLInputElement | null>(null);

  // Estado de revisiones de Labs & Exámenes
  const [submissions, setSubmissions] = useState<AdminEvaluationRecord[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [statusFilter, setStatusFilter] = useState<
    'todos' | 'pendiente_revision' | 'aprobado' | 'observados'
  >('todos');
  const [gradingDrafts, setGradingDrafts] = useState<
    Record<string, { calificacion: number; retroalimentacion: string; saving?: boolean }>
  >({});

  // Estado de Alumnos Inscritos y Dudas (Q&A)
  const [adminEnrollments, setAdminEnrollments] = useState<AdminEnrollmentRecord[]>([]);
  const [adminQuestions, setAdminQuestions] = useState<AdminQuestionRecord[]>([]);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [studentCourseFilter, setStudentCourseFilter] = useState('todos');
  const [studentSearch, setStudentSearch] = useState('');
  const [qaCourseFilter, setQaCourseFilter] = useState('todos');
  const [qaSearch, setQaSearch] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReplyId, setSendingReplyId] = useState<string | null>(null);
  const [replyNotice, setReplyNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('cp_academy_theme');
      if (saved === 'dark' || saved === 'light') setCmsTheme(saved);
    } catch {
      // ignore
    }
  }, []);

  const toggleCmsTheme = () => {
    setCmsTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      try {
        localStorage.setItem('cp_academy_theme', next);
      } catch {
        // ignore
      }
      return next;
    });
  };

  const isLight = cmsTheme === 'light';

  const loadCourses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/cms/courses', {
        cache: 'no-store',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (Array.isArray(data.courses)) {
        setCourses(data.courses);
      }
    } catch (err) {
      console.error('Error cargando cursos CMS:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSubmissions = useCallback(async () => {
    setLoadingSubs(true);
    try {
      const res = await fetch('/api/v1/cms/evaluations?admin=true', {
        cache: 'no-store',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (Array.isArray(data.submissions)) {
        setSubmissions(data.submissions);
        setGradingDrafts((prev) => {
          const next = { ...prev };
          data.submissions.forEach((s: AdminEvaluationRecord) => {
            if (!next[s.id]) {
              next[s.id] = {
                calificacion:
                  s.estado === 'pendiente_revision' ? 100 : Math.round(Number(s.calificacion ?? 100)),
                retroalimentacion: s.retroalimentacion || '',
              };
            }
          });
          return next;
        });
      }
    } catch (err) {
      console.error('Error cargando entregas de evaluación:', err);
    } finally {
      setLoadingSubs(false);
    }
  }, []);

  const loadAdminInsights = useCallback(async () => {
    setLoadingInsights(true);
    try {
      const res = await fetch('/api/v1/cms/admin-insights', {
        cache: 'no-store',
        headers: getAuthHeaders(),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.enrollments)) setAdminEnrollments(data.enrollments);
      if (Array.isArray(data.questions)) setAdminQuestions(data.questions);
    } catch (err) {
      console.error('Error cargando alumnos y dudas:', err);
    } finally {
      setLoadingInsights(false);
    }
  }, []);

  useEffect(() => {
    loadCourses();
    loadSubmissions();
    loadAdminInsights();
  }, [loadCourses, loadSubmissions, loadAdminInsights]);

  // --- Acciones Rápidas de Administración de Cursos ---
  const quickPatchCourse = async (courseId: string | undefined, payload: Record<string, any>) => {
    if (!courseId) return;
    setBusyCourseId(courseId);
    try {
      const res = await fetch('/api/v1/cms/courses', {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ id: courseId, ...payload }),
      });
      if (res.ok) {
        await loadCourses();
      }
    } catch (err) {
      console.error('Error en actualización rápida de curso:', err);
    } finally {
      setBusyCourseId(null);
    }
  };

  const handleTogglePower = async (course: CmsCourse) => {
    const gov = resolveCourseGovernance(course);
    const nextState: CourseStatus = gov.estado_curso === 'publicado' ? 'pausado' : 'publicado';
    await quickPatchCourse(course.id, { estado_curso: nextState });
  };

  const handleToggleFeatured = async (course: CmsCourse) => {
    const gov = resolveCourseGovernance(course);
    await quickPatchCourse(course.id, {
      configuracion_curso: {
        ...(course.configuracion_curso || {}),
        destacado: !gov.destacado,
      },
    });
  };

  const handleDuplicateCourse = async (course: CmsCourse) => {
    if (!course.id) return;
    setBusyCourseId(course.id);
    try {
      const res = await fetch('/api/v1/cms/courses', {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ id: course.id, action: 'duplicate' }),
      });
      if (res.ok) {
        await loadCourses();
      }
    } catch (err) {
      console.error('Error duplicando curso:', err);
    } finally {
      setBusyCourseId(null);
    }
  };

  const openConfigModal = (course: CmsCourse) => {
    setConfigModalCourse(course);
    setModalTagInput('');
    setModalDraft({
      titulo: course.titulo,
      slug: course.slug,
      categoria: course.categoria || 'Desarrollo de Software',
      nivel: course.nivel || 'intermedio',
      descripcion: course.descripcion || '',
      imagen_portada_url: course.imagen_portada_url || '',
      gov: resolveCourseGovernance(course),
    });
  };

  const handleSaveConfigModal = async () => {
    if (!configModalCourse?.id || !modalDraft) return;
    setSavingModal(true);
    try {
      const res = await fetch('/api/v1/cms/courses', {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          id: configModalCourse.id,
          titulo: modalDraft.titulo.trim() || configModalCourse.titulo,
          slug: modalDraft.slug.trim() || configModalCourse.slug,
          categoria: modalDraft.categoria,
          nivel: modalDraft.nivel,
          descripcion: modalDraft.descripcion,
          imagen_portada_url: modalDraft.imagen_portada_url,
          estado_curso: modalDraft.gov.estado_curso,
          configuracion_curso: modalDraft.gov,
        }),
      });
      if (res.ok) {
        await loadCourses();
        setConfigModalCourse(null);
        setModalDraft(null);
      }
    } catch (err) {
      console.error('Error guardando configuración del curso:', err);
    } finally {
      setSavingModal(false);
    }
  };

  const handleCopyCourseLink = (slug: string) => {
    const url = `${window.location.origin}/cursos/${slug}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug(null), 2200);
  };

  const handleGradeSubmission = async (
    submissionId: string,
    nuevoEstado: 'aprobado' | 'rechazado'
  ) => {
    const draft = gradingDrafts[submissionId] || { calificacion: 100, retroalimentacion: '' };
    setGradingDrafts((prev) => ({
      ...prev,
      [submissionId]: { ...draft, saving: true },
    }));

    try {
      const res = await fetch('/api/v1/cms/evaluations', {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          id: submissionId,
          estado: nuevoEstado,
          calificacion:
            nuevoEstado === 'aprobado' ? draft.calificacion : Math.min(draft.calificacion, 59),
          retroalimentacion: draft.retroalimentacion,
        }),
      });
      const data = await res.json();
      if (data.record) {
        setSubmissions((prev) =>
          prev.map((item) => (item.id === submissionId ? data.record : item))
        );
      }
    } catch (err) {
      console.error('Error guardando calificación:', err);
    } finally {
      setGradingDrafts((prev) => ({
        ...prev,
        [submissionId]: { ...draft, saving: false },
      }));
    }
  };

  const handleReplyQuestion = async (q: AdminQuestionRecord) => {
    const text = (replyDrafts[q.id] || '').trim();
    if (text.length < 2) return;
    setSendingReplyId(q.id);
    setReplyNotice(null);
    try {
      const res = await fetch('/api/v1/cms/admin-insights', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          curso_slug: q.curso_slug,
          unidad_clave: q.unidad_clave,
          contenido: `@${q.usuario_nombre}: ${text}`,
        }),
      });
      if (res.ok) {
        setReplyDrafts((prev) => ({ ...prev, [q.id]: '' }));
        setReplyNotice('Respuesta publicada correctamente en la clase.');
        await loadAdminInsights();
        setTimeout(() => setReplyNotice(null), 3000);
      }
    } finally {
      setSendingReplyId(null);
    }
  };

  const handleOpenCourse = async (courseId?: string) => {
    if (!courseId) return;
    setOpeningId(courseId);
    try {
      const res = await fetch(`/api/v1/cms/courses?id=${courseId}`, {
        cache: 'no-store',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (data.course) {
        setEditingCourse(data.course);
      }
    } catch (err) {
      console.error('No se pudo abrir el curso:', err);
    } finally {
      setOpeningId(null);
    }
  };

  const handleDeleteCourse = async (courseId?: string, title?: string) => {
    if (!courseId) return;
    const ok = window.confirm(`¿Seguro que deseas enviar a la papelera el curso "${title}"?`);
    if (!ok) return;
    try {
      await fetch(`/api/v1/cms/courses?id=${courseId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      await loadCourses();
    } catch (err) {
      console.error('Error eliminando curso:', err);
    }
  };

  // --- Cálculos y Filtros ---
  const stats = useMemo(() => {
    let publicados = 0;
    let borradores = 0;
    let pausados = 0;
    let proximamente = 0;
    let archivados = 0;
    let destacados = 0;
    let unidades = 0;
    let labs = 0;
    let examenes = 0;

    courses.forEach((c) => {
      const gov = resolveCourseGovernance(c);
      if (gov.estado_curso === 'publicado') publicados++;
      else if (gov.estado_curso === 'borrador') borradores++;
      else if (gov.estado_curso === 'pausado') pausados++;
      else if (gov.estado_curso === 'proximamente') proximamente++;
      else if (gov.estado_curso === 'archivado') archivados++;
      if (gov.destacado) destacados++;
      unidades += Number(c.total_lecciones || 0);
      labs += Number(c.total_laboratorios || 0);
      examenes += Number(c.total_examenes || 0);
    });

    return {
      publicados,
      borradores,
      pausados,
      proximamente,
      archivados,
      destacados,
      unidades,
      labs,
      examenes,
    };
  }, [courses]);

  const categoriesList = useMemo(
    () => [
      'Todas',
      ...Array.from(
        new Set(courses.map((c) => c.categoria || 'Desarrollo de Software').filter(Boolean))
      ),
    ],
    [courses]
  );

  const filteredCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase();
    const list = courses.filter((c) => {
      const gov = resolveCourseGovernance(c);
      if (courseStateFilter === 'destacados' && !gov.destacado) return false;
      if (
        courseStateFilter !== 'todos' &&
        courseStateFilter !== 'destacados' &&
        gov.estado_curso !== courseStateFilter
      ) {
        return false;
      }
      if (
        categoryFilter !== 'Todas' &&
        (c.categoria || 'Desarrollo de Software') !== categoryFilter
      ) {
        return false;
      }
      if (levelFilter !== 'Todos' && (c.nivel || 'intermedio') !== levelFilter) {
        return false;
      }
      if (q) {
        const match =
          c.titulo.toLowerCase().includes(q) ||
          (c.slug || '').toLowerCase().includes(q) ||
          (c.descripcion || '').toLowerCase().includes(q) ||
          (c.categoria || '').toLowerCase().includes(q) ||
          gov.instructor_nombre.toLowerCase().includes(q) ||
          gov.etiquetas.some((t) => t.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'titulo') return a.titulo.localeCompare(b.titulo);
      if (sortBy === 'unidades') return Number(b.total_lecciones || 0) - Number(a.total_lecciones || 0);
      if (sortBy === 'puntos') return Number(b.total_puntos || 0) - Number(a.total_puntos || 0);
      const aDest = resolveCourseGovernance(a).destacado ? 1 : 0;
      const bDest = resolveCourseGovernance(b).destacado ? 1 : 0;
      if (bDest !== aDest) return bDest - aDest;
      return 0;
    });
  }, [courses, courseSearch, courseStateFilter, categoryFilter, levelFilter, sortBy]);

  const filteredEnrollments = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return adminEnrollments.filter((enr) => {
      if (studentCourseFilter !== 'todos' && enr.curso_slug !== studentCourseFilter) return false;
      if (q) {
        const hit =
          (enr.usuario_nombre || '').toLowerCase().includes(q) ||
          (enr.usuario_correo || '').toLowerCase().includes(q) ||
          (enr.curso_titulo || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [adminEnrollments, studentCourseFilter, studentSearch]);

  const filteredQuestions = useMemo(() => {
    const q = qaSearch.trim().toLowerCase();
    return adminQuestions.filter((item) => {
      if (qaCourseFilter !== 'todos' && item.curso_slug !== qaCourseFilter) return false;
      if (q) {
        const hit =
          (item.contenido || '').toLowerCase().includes(q) ||
          (item.usuario_nombre || '').toLowerCase().includes(q) ||
          (item.curso_titulo || '').toLowerCase().includes(q) ||
          (item.unidad_titulo || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [adminQuestions, qaCourseFilter, qaSearch]);

  if (editingCourse) {
    return (
      <DashboardComponent hideFooter lightNavbar={isLight}>
        <CmsStudioEditor
          initialCourse={editingCourse}
          cmsTheme={cmsTheme}
          onToggleTheme={toggleCmsTheme}
          onBack={() => {
            setEditingCourse(null);
            loadCourses();
          }}
          onSaved={() => {
            loadCourses();
          }}
        />
      </DashboardComponent>
    );
  }

  const pendingReviewCount = submissions.filter((s) => s.estado === 'pendiente_revision').length;
  const studentQuestionsCount = adminQuestions.filter(
    (q) => q.usuario_rol !== 'admin' && q.usuario_rol !== 'instructor'
  ).length;
  const uniqueStudentsCount = new Set(
    adminEnrollments.map((e) => (e.usuario_correo || '').toLowerCase())
  ).size;
  const issuedCertificatesCount = adminEnrollments.filter((e) => Boolean(e.certificado_folio)).length;

  const filteredSubmissions = submissions.filter((s) => {
    if (statusFilter === 'todos') return true;
    if (statusFilter === 'pendiente_revision') return s.estado === 'pendiente_revision';
    if (statusFilter === 'aprobado') return s.estado === 'aprobado';
    return s.estado === 'rechazado' || s.estado === 'reprobado';
  });

  const hasActiveCourseFilters =
    courseSearch.trim() !== '' ||
    courseStateFilter !== 'todos' ||
    categoryFilter !== 'Todas' ||
    levelFilter !== 'Todos';

  return (
    <DashboardComponent lightNavbar={isLight}>
      <div className="cms-admin-page" data-academy-theme={cmsTheme} data-cms-theme={cmsTheme}>
        <div className="cms-admin-container">
          {/* ENCABEZADO FORMAL */}
          <header
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: '1.25rem',
              paddingBottom: '1.5rem',
              marginBottom: '1.5rem',
              borderBottom: '1px solid var(--ac-border)',
            }}
          >
            <div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: 'var(--ac-accent)',
                  marginBottom: '0.4rem',
                }}
              >
                <GraduationCap size={15} /> Consola Académica · CodePulse Studio
              </div>
              <h1
                style={{
                  fontFamily: "'Plus Jakarta Sans', 'Outfit', sans-serif",
                  fontSize: 'clamp(1.65rem, 3vw, 2.15rem)',
                  fontWeight: 800,
                  letterSpacing: '-0.025em',
                  margin: '0 0 0.35rem',
                  color: 'var(--ac-heading)',
                }}
              >
                Gestión de Cursos y Alumnos
              </h1>
              <p style={{ color: 'var(--ac-muted)', fontSize: '0.92rem', margin: 0, maxWidth: 660 }}>
                Administra tu catálogo académico, califica laboratorios, supervisa el progreso de
                tus estudiantes y responde dudas desde un solo lugar.
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
              <button
                type="button"
                onClick={toggleCmsTheme}
                className="cms-admin-btn-ghost"
                title={isLight ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
              >
                {isLight ? <Moon size={15} /> : <Sun size={15} />}
                {isLight ? 'Oscuro' : 'Claro'}
              </button>

              <Link href="/cursos" className="cms-admin-btn-ghost">
                <ExternalLink size={15} /> Ver Catálogo
              </Link>

              <button
                type="button"
                onClick={() => setShowWizard(true)}
                className="cms-admin-btn-primary"
                style={{ background: isLight ? '#0f172a' : '#4f46e5' }}
              >
                <Plus size={16} /> Crear Curso
              </button>
            </div>
          </header>

          {/* TARJETAS KPI SOBRIAS */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
              gap: '0.85rem',
              marginBottom: '1.6rem',
            }}
          >
            <div
              onClick={() => {
                setActiveTab('cursos');
                setCourseStateFilter('todos');
              }}
              className="cms-admin-card"
              style={{ padding: '1rem 1.2rem', cursor: 'pointer' }}
            >
              <div style={{ fontSize: '0.72rem', color: 'var(--ac-muted)', fontWeight: 700, letterSpacing: '0.06em' }}>
                TOTAL DE CURSOS
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--ac-heading)', margin: '0.2rem 0' }}>
                {courses.length}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ac-muted)' }}>
                {stats.publicados} activos · {stats.borradores} borradores
              </div>
            </div>

            <div
              onClick={() => setActiveTab('alumnos')}
              className="cms-admin-card"
              style={{ padding: '1rem 1.2rem', cursor: 'pointer' }}
            >
              <div style={{ fontSize: '0.72rem', color: 'var(--ac-muted)', fontWeight: 700, letterSpacing: '0.06em' }}>
                ALUMNOS INSCRITOS
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--ac-heading)', margin: '0.2rem 0' }}>
                {uniqueStudentsCount}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ac-muted)' }}>
                {adminEnrollments.length} inscripciones · {issuedCertificatesCount} diplomas
              </div>
            </div>

            <div
              onClick={() => {
                setActiveTab('revisiones');
                setStatusFilter('pendiente_revision');
              }}
              className="cms-admin-card"
              style={{ padding: '1rem 1.2rem', cursor: 'pointer' }}
            >
              <div style={{ fontSize: '0.72rem', color: 'var(--ac-muted)', fontWeight: 700, letterSpacing: '0.06em' }}>
                ENTREGAS POR REVISAR
              </div>
              <div
                style={{
                  fontSize: '1.85rem',
                  fontWeight: 800,
                  color: pendingReviewCount > 0 ? '#d97706' : 'var(--ac-heading)',
                  margin: '0.2rem 0',
                }}
              >
                {pendingReviewCount}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ac-muted)' }}>
                {submissions.length} evaluaciones recibidas
              </div>
            </div>

            <div
              onClick={() => setActiveTab('dudas')}
              className="cms-admin-card"
              style={{ padding: '1rem 1.2rem', cursor: 'pointer' }}
            >
              <div style={{ fontSize: '0.72rem', color: 'var(--ac-muted)', fontWeight: 700, letterSpacing: '0.06em' }}>
                DUDAS EN CLASES (Q&amp;A)
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--ac-heading)', margin: '0.2rem 0' }}>
                {studentQuestionsCount}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ac-muted)' }}>
                {adminQuestions.length} mensajes totales
              </div>
            </div>

            <div className="cms-admin-card" style={{ padding: '1rem 1.2rem' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--ac-muted)', fontWeight: 700, letterSpacing: '0.06em' }}>
                CONTENIDO TOTAL
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--ac-heading)', margin: '0.2rem 0' }}>
                {stats.unidades}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ac-muted)' }}>
                {stats.labs} labs · {stats.examenes} exámenes
              </div>
            </div>
          </div>

          {/* NAVEGACIÓN DE PESTAÑAS */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.4rem',
              padding: '0.35rem',
              borderRadius: '12px',
              background: 'var(--ac-surface-2)',
              border: '1px solid var(--ac-border)',
              marginBottom: '1.5rem',
              width: 'fit-content',
              maxWidth: '100%',
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTab('cursos')}
              className={`cms-admin-tab ${activeTab === 'cursos' ? 'active' : ''}`}
            >
              <Layers size={15} /> Cursos ({courses.length})
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('revisiones');
                loadSubmissions();
              }}
              className={`cms-admin-tab ${activeTab === 'revisiones' ? 'active' : ''}`}
            >
              <FlaskConical size={15} /> Revisiones
              {pendingReviewCount > 0 && (
                <span
                  style={{
                    padding: '0.1rem 0.5rem',
                    borderRadius: '999px',
                    background: '#f59e0b',
                    color: '#ffffff',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                  }}
                >
                  {pendingReviewCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('alumnos');
                loadAdminInsights();
              }}
              className={`cms-admin-tab ${activeTab === 'alumnos' ? 'active' : ''}`}
            >
              <Users size={15} /> Alumnos Inscritos ({adminEnrollments.length})
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('dudas');
                loadAdminInsights();
              }}
              className={`cms-admin-tab ${activeTab === 'dudas' ? 'active' : ''}`}
            >
              <MessageSquare size={15} /> Dudas Q&amp;A ({adminQuestions.length})
            </button>
          </div>

          {/* =========================================================
              PESTAÑA 3: ALUMNOS INSCRITOS Y PROGRESO
             ========================================================= */}
          {activeTab === 'alumnos' ? (
            <div>
              <div
                className="cms-admin-card"
                style={{
                  padding: '1rem 1.2rem',
                  marginBottom: '1.25rem',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ position: 'relative', flex: '1 1 260px', minWidth: 220 }}>
                  <Search
                    size={15}
                    color="var(--ac-muted)"
                    style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
                  />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Buscar estudiante por nombre, correo o curso..."
                    className="cms-admin-input"
                    style={{ width: '100%', padding: '0.6rem 0.9rem 0.6rem 2.25rem', fontSize: '0.86rem' }}
                  />
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
                  <select
                    value={studentCourseFilter}
                    onChange={(e) => setStudentCourseFilter(e.target.value)}
                    className="cms-admin-select"
                    style={{ padding: '0.6rem 0.85rem', fontSize: '0.84rem' }}
                  >
                    <option value="todos">Todos los cursos</option>
                    {courses.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.titulo}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={loadAdminInsights}
                    className="cms-admin-btn-ghost"
                    style={{ padding: '0.58rem 0.9rem', fontSize: '0.82rem' }}
                  >
                    <RefreshCw size={14} /> Actualizar
                  </button>
                </div>
              </div>

              {loadingInsights ? (
                <div style={{ padding: '3.5rem 0', textAlign: 'center', color: 'var(--ac-muted)' }}>
                  <Loader2 size={24} style={{ marginBottom: '0.5rem' }} />
                  <div>Cargando registros de estudiantes...</div>
                </div>
              ) : filteredEnrollments.length === 0 ? (
                <div className="cms-admin-card" style={{ padding: '3rem 2rem', textAlign: 'center' }}>
                  <Users size={30} color="var(--ac-muted)" style={{ marginBottom: '0.65rem' }} />
                  <h3 style={{ margin: '0 0 0.35rem', fontSize: '1.15rem', color: 'var(--ac-heading)' }}>
                    Aún no hay alumnos inscritos en este filtro
                  </h3>
                  <p style={{ margin: 0, color: 'var(--ac-muted)', fontSize: '0.88rem' }}>
                    Cuando un estudiante se inscriba a un curso desde /cursos, su progreso y
                    certificado aparecerán aquí en tiempo real.
                  </p>
                </div>
              ) : (
                <div className="cms-admin-card" style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                    <thead>
                      <tr
                        style={{
                          borderBottom: '1px solid var(--ac-border)',
                          background: 'var(--ac-surface-2)',
                          textAlign: 'left',
                        }}
                      >
                        <th style={{ padding: '0.85rem 1.1rem', color: 'var(--ac-muted)', fontWeight: 700, fontSize: '0.73rem', letterSpacing: '0.06em' }}>
                          ESTUDIANTE
                        </th>
                        <th style={{ padding: '0.85rem 1rem', color: 'var(--ac-muted)', fontWeight: 700, fontSize: '0.73rem', letterSpacing: '0.06em' }}>
                          CURSO
                        </th>
                        <th style={{ padding: '0.85rem 1rem', color: 'var(--ac-muted)', fontWeight: 700, fontSize: '0.73rem', letterSpacing: '0.06em', minWidth: 165 }}>
                          PROGRESO
                        </th>
                        <th style={{ padding: '0.85rem 1rem', color: 'var(--ac-muted)', fontWeight: 700, fontSize: '0.73rem', letterSpacing: '0.06em' }}>
                          CERTIFICADO
                        </th>
                        <th style={{ padding: '0.85rem 1.1rem', color: 'var(--ac-muted)', fontWeight: 700, fontSize: '0.73rem', letterSpacing: '0.06em' }}>
                          ÚLTIMA ACTIVIDAD
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEnrollments.map((enr) => {
                        const pct = Math.min(100, Math.max(0, Math.round(Number(enr.progreso_porcentaje || 0))));
                        return (
                          <tr key={enr.id} style={{ borderBottom: '1px solid var(--ac-border)' }}>
                            <td style={{ padding: '0.9rem 1.1rem' }}>
                              <div style={{ fontWeight: 700, color: 'var(--ac-heading)' }}>
                                {enr.usuario_nombre || enr.usuario_correo}
                              </div>
                              <div style={{ fontSize: '0.76rem', color: 'var(--ac-muted)' }}>
                                {enr.usuario_correo}
                              </div>
                            </td>
                            <td style={{ padding: '0.9rem 1rem', fontWeight: 600, color: 'var(--ac-prose)' }}>
                              <Link
                                href={`/cursos/${enr.curso_slug}`}
                                style={{ color: 'inherit', textDecoration: 'none' }}
                              >
                                {enr.curso_titulo}
                              </Link>
                            </td>
                            <td style={{ padding: '0.9rem 1rem' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                <div
                                  style={{
                                    flex: 1,
                                    height: 7,
                                    borderRadius: 999,
                                    background: 'var(--ac-border)',
                                    overflow: 'hidden',
                                  }}
                                >
                                  <div
                                    style={{
                                      width: `${pct}%`,
                                      height: '100%',
                                      background: pct >= 100 || enr.completado ? '#059669' : 'var(--ac-accent)',
                                    }}
                                  />
                                </div>
                                <span style={{ fontWeight: 700, fontSize: '0.78rem', color: 'var(--ac-heading)', minWidth: 36 }}>
                                  {pct}%
                                </span>
                              </div>
                            </td>
                            <td style={{ padding: '0.9rem 1rem' }}>
                              {enr.certificado_folio ? (
                                <Link
                                  href={`/certificados/${enr.certificado_folio}`}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.3rem',
                                    padding: '0.24rem 0.65rem',
                                    borderRadius: '999px',
                                    background: isLight ? '#ecfdf5' : 'rgba(16,185,129,0.16)',
                                    border: `1px solid ${isLight ? '#a7f3d0' : 'rgba(16,185,129,0.4)'}`,
                                    color: isLight ? '#047857' : '#6ee7b7',
                                    fontSize: '0.74rem',
                                    fontWeight: 700,
                                    textDecoration: 'none',
                                  }}
                                >
                                  <Award size={13} /> {enr.certificado_folio}
                                </Link>
                              ) : enr.completado ? (
                                <span style={{ fontSize: '0.76rem', color: '#059669', fontWeight: 600 }}>
                                  Completado (sin emitir)
                                </span>
                              ) : (
                                <span style={{ fontSize: '0.76rem', color: 'var(--ac-muted)' }}>En curso</span>
                              )}
                            </td>
                            <td style={{ padding: '0.9rem 1.1rem', color: 'var(--ac-muted)', fontSize: '0.8rem' }}>
                              {formatShortDate(enr.actualizado_en || enr.fecha_inicio)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : activeTab === 'dudas' ? (
            /* =========================================================
               PESTAÑA 4: BANDEJA UNIFICADA DE DUDAS DE ALUMNOS (Q&A)
               ========================================================= */
            <div>
              <div
                className="cms-admin-card"
                style={{
                  padding: '1rem 1.2rem',
                  marginBottom: '1.25rem',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ position: 'relative', flex: '1 1 260px', minWidth: 220 }}>
                  <Search
                    size={15}
                    color="var(--ac-muted)"
                    style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
                  />
                  <input
                    type="text"
                    value={qaSearch}
                    onChange={(e) => setQaSearch(e.target.value)}
                    placeholder="Buscar en dudas por estudiante, mensaje, clase o curso..."
                    className="cms-admin-input"
                    style={{ width: '100%', padding: '0.6rem 0.9rem 0.6rem 2.25rem', fontSize: '0.86rem' }}
                  />
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
                  <select
                    value={qaCourseFilter}
                    onChange={(e) => setQaCourseFilter(e.target.value)}
                    className="cms-admin-select"
                    style={{ padding: '0.6rem 0.85rem', fontSize: '0.84rem' }}
                  >
                    <option value="todos">Todos los cursos</option>
                    {courses.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.titulo}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={loadAdminInsights}
                    className="cms-admin-btn-ghost"
                    style={{ padding: '0.58rem 0.9rem', fontSize: '0.82rem' }}
                  >
                    <RefreshCw size={14} /> Actualizar
                  </button>
                </div>
              </div>

              {replyNotice && (
                <div
                  style={{
                    marginBottom: '1rem',
                    padding: '0.75rem 1rem',
                    borderRadius: '10px',
                    background: isLight ? '#ecfdf5' : 'rgba(16,185,129,0.16)',
                    border: `1px solid ${isLight ? '#a7f3d0' : 'rgba(16,185,129,0.4)'}`,
                    color: isLight ? '#047857' : '#6ee7b7',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                  }}
                >
                  {replyNotice}
                </div>
              )}

              {loadingInsights ? (
                <div style={{ padding: '3.5rem 0', textAlign: 'center', color: 'var(--ac-muted)' }}>
                  <Loader2 size={24} style={{ marginBottom: '0.5rem' }} />
                  <div>Cargando dudas de las clases...</div>
                </div>
              ) : filteredQuestions.length === 0 ? (
                <div className="cms-admin-card" style={{ padding: '3rem 2rem', textAlign: 'center' }}>
                  <MessageSquare size={30} color="var(--ac-muted)" style={{ marginBottom: '0.65rem' }} />
                  <h3 style={{ margin: '0 0 0.35rem', fontSize: '1.15rem', color: 'var(--ac-heading)' }}>
                    No hay dudas registradas todavía
                  </h3>
                  <p style={{ margin: 0, color: 'var(--ac-muted)', fontSize: '0.88rem' }}>
                    Cuando tus alumnos publiquen preguntas o aportes en cualquier lección, podrás
                    responderles directamente desde aquí.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                  {filteredQuestions.map((q) => {
                    const isStaffMsg = q.usuario_rol === 'admin' || q.usuario_rol === 'instructor';
                    return (
                      <div
                        key={q.id}
                        className="cms-admin-card"
                        style={{ padding: '1.15rem 1.35rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '0.5rem',
                          }}
                        >
                          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                            <strong style={{ color: 'var(--ac-heading)', fontSize: '0.9rem' }}>
                              {q.usuario_nombre}
                            </strong>
                            <span
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                padding: '0.14rem 0.5rem',
                                borderRadius: '999px',
                                background: isStaffMsg
                                  ? 'var(--ac-accent-soft)'
                                  : 'var(--ac-surface-2)',
                                border: '1px solid var(--ac-border)',
                                color: isStaffMsg ? 'var(--ac-accent)' : 'var(--ac-muted)',
                              }}
                            >
                              {isStaffMsg ? 'Instructor / Staff' : 'Estudiante'}
                            </span>
                            <span style={{ fontSize: '0.76rem', color: 'var(--ac-muted)' }}>
                              {q.curso_titulo} · <strong>{q.unidad_titulo}</strong>
                            </span>
                          </div>
                          <span style={{ fontSize: '0.75rem', color: 'var(--ac-muted)' }}>
                            {formatShortDate(q.creado_en)}
                          </span>
                        </div>

                        <p
                          style={{
                            margin: 0,
                            color: 'var(--ac-prose)',
                            fontSize: '0.9rem',
                            lineHeight: 1.6,
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {q.contenido}
                        </p>

                        {!isStaffMsg && (
                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: '0.55rem',
                              paddingTop: '0.65rem',
                              borderTop: '1px solid var(--ac-border)',
                            }}
                          >
                            <input
                              type="text"
                              value={replyDrafts[q.id] || ''}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleReplyQuestion(q);
                                }
                              }}
                              placeholder={`Responder a ${q.usuario_nombre} como instructor...`}
                              className="cms-admin-input"
                              style={{ flex: '1 1 260px', padding: '0.55rem 0.85rem', fontSize: '0.84rem' }}
                            />
                            <button
                              type="button"
                              disabled={sendingReplyId === q.id || !(replyDrafts[q.id] || '').trim()}
                              onClick={() => handleReplyQuestion(q)}
                              className="cms-admin-btn-primary"
                              style={{
                                padding: '0.55rem 1rem',
                                fontSize: '0.8rem',
                                background: isLight ? '#0f172a' : '#4f46e5',
                              }}
                            >
                              <Send size={13} />
                              {sendingReplyId === q.id ? 'Publicando...' : 'Responder'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : activeTab === 'revisiones' ? (
            /* =========================================================
               PESTAÑA 2: REVISIÓN DE LABORATORIOS Y EXÁMENES
               ========================================================= */
            <div>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                  marginBottom: '1.25rem',
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  {(
                    [
                      { id: 'todos', label: `Todas (${submissions.length})` },
                      { id: 'pendiente_revision', label: `Pendientes (${pendingReviewCount})` },
                      {
                        id: 'aprobado',
                        label: `Aprobadas (${submissions.filter((s) => s.estado === 'aprobado').length})`,
                      },
                      {
                        id: 'observados',
                        label: `No Acreditadas (${
                          submissions.filter(
                            (s) => s.estado === 'rechazado' || s.estado === 'reprobado'
                          ).length
                        })`,
                      },
                    ] as const
                  ).map((tab) => {
                    const active = statusFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setStatusFilter(tab.id)}
                        style={{
                          padding: '0.45rem 0.9rem',
                          borderRadius: '999px',
                          border: `1px solid ${active ? 'var(--ac-accent)' : 'var(--ac-border)'}`,
                          background: active ? 'var(--ac-accent-soft)' : 'var(--ac-surface)',
                          color: active ? 'var(--ac-accent)' : 'var(--ac-muted)',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={loadSubmissions}
                  className="cms-admin-btn-ghost"
                  style={{ padding: '0.5rem 0.9rem', fontSize: '0.8rem' }}
                >
                  <RefreshCw size={14} /> Actualizar Entregas
                </button>
              </div>

              {loadingSubs ? (
                <div style={{ padding: '3.5rem 0', textAlign: 'center', color: 'var(--ac-muted)' }}>
                  <Loader2 size={24} style={{ marginBottom: '0.5rem' }} />
                  <div>Consultando entregas de laboratorios y exámenes...</div>
                </div>
              ) : filteredSubmissions.length === 0 ? (
                <div className="cms-admin-card" style={{ padding: '3rem 2rem', textAlign: 'center' }}>
                  <ClipboardCheck size={30} color="var(--ac-muted)" style={{ marginBottom: '0.65rem' }} />
                  <h3 style={{ margin: '0 0 0.35rem', fontSize: '1.15rem', color: 'var(--ac-heading)' }}>
                    No hay entregas registradas en este filtro
                  </h3>
                  <p style={{ color: 'var(--ac-muted)', maxWidth: 500, margin: '0 auto', fontSize: '0.88rem' }}>
                    Cuando los estudiantes resuelvan exámenes o envíen laboratorios desde un curso,
                    aparecerán aquí para revisión y calificación.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {filteredSubmissions.map((sub) => {
                    const draft = gradingDrafts[sub.id] || {
                      calificacion: Math.round(Number(sub.calificacion ?? 100)),
                      retroalimentacion: sub.retroalimentacion || '',
                    };
                    const payload = sub.payload_entrega || {};
                    const isLab = sub.tipo_unidad === 'laboratorio';

                    return (
                      <div
                        key={sub.id}
                        className="cms-admin-card"
                        style={{
                          padding: '1.35rem 1.5rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '1rem',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: '0.85rem',
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', marginBottom: '0.3rem' }}>
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  padding: '0.16rem 0.58rem',
                                  borderRadius: '999px',
                                  background: 'var(--ac-accent-soft)',
                                  color: 'var(--ac-accent)',
                                  border: '1px solid var(--ac-border)',
                                }}
                              >
                                {isLab ? 'LABORATORIO' : 'EXAMEN'} · {sub.puntos_peso} PTS
                              </span>
                              <span style={{ fontSize: '0.8rem', color: 'var(--ac-muted)', fontWeight: 600 }}>
                                {sub.curso_titulo || sub.curso_slug}
                              </span>
                              <span style={{ fontSize: '0.75rem', color: 'var(--ac-muted)' }}>
                                · Intento #{sub.intentos || 1}
                              </span>
                            </div>

                            <h3 style={{ fontSize: '1.15rem', margin: 0, color: 'var(--ac-heading)' }}>
                              {sub.unidad_titulo}
                            </h3>
                            <div style={{ fontSize: '0.82rem', color: 'var(--ac-muted)', marginTop: '0.2rem' }}>
                              Estudiante:{' '}
                              <strong style={{ color: 'var(--ac-heading)' }}>
                                {sub.usuario_nombre || sub.usuario_correo}
                              </strong>{' '}
                              ({sub.usuario_correo})
                            </div>
                          </div>

                          <div>
                            {sub.estado === 'pendiente_revision' ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.35rem',
                                  padding: '0.28rem 0.72rem',
                                  borderRadius: '999px',
                                  background: isLight ? '#fffbeb' : 'rgba(245, 158, 11, 0.16)',
                                  border: `1px solid ${isLight ? '#fde68a' : '#f59e0b'}`,
                                  color: isLight ? '#b45309' : '#fcd34d',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                }}
                              >
                                <Clock size={13} /> Pendiente de revisión
                              </span>
                            ) : sub.estado === 'aprobado' ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.35rem',
                                  padding: '0.28rem 0.72rem',
                                  borderRadius: '999px',
                                  background: isLight ? '#ecfdf5' : 'rgba(16, 185, 129, 0.16)',
                                  border: `1px solid ${isLight ? '#a7f3d0' : '#10b981'}`,
                                  color: isLight ? '#047857' : '#6ee7b7',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                }}
                              >
                                <CheckCircle2 size={13} /> Acreditado ({Math.round(Number(sub.calificacion || 100))}%)
                              </span>
                            ) : (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.35rem',
                                  padding: '0.28rem 0.72rem',
                                  borderRadius: '999px',
                                  background: isLight ? '#fef2f2' : 'rgba(239, 68, 68, 0.16)',
                                  border: `1px solid ${isLight ? '#fecaca' : '#ef4444'}`,
                                  color: isLight ? '#b91c1c' : '#fca5a5',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                }}
                              >
                                <XCircle size={13} /> No acreditado ({Math.round(Number(sub.calificacion || 0))}%)
                              </span>
                            )}
                          </div>
                        </div>

                        {(payload.repoUrl || payload.report || payload.code) && (
                          <div
                            style={{
                              background: 'var(--ac-surface-2)',
                              border: '1px solid var(--ac-border)',
                              borderRadius: '10px',
                              padding: '0.95rem 1.1rem',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '0.7rem',
                            }}
                          >
                            {payload.repoUrl && (
                              <div style={{ fontSize: '0.84rem' }}>
                                <strong style={{ color: 'var(--ac-heading)' }}>Repositorio / Demo: </strong>
                                <a
                                  href={payload.repoUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ color: 'var(--ac-accent)', textDecoration: 'underline' }}
                                >
                                  {payload.repoUrl}
                                </a>
                              </div>
                            )}

                            {payload.report && (
                              <div style={{ fontSize: '0.85rem', color: 'var(--ac-prose)', whiteSpace: 'pre-wrap' }}>
                                <strong style={{ color: 'var(--ac-heading)', display: 'block', marginBottom: '0.2rem' }}>
                                  Notas del Estudiante:
                                </strong>
                                {payload.report}
                              </div>
                            )}

                            {payload.code && (
                              <div>
                                <strong style={{ fontSize: '0.74rem', color: 'var(--ac-muted)', display: 'block', marginBottom: '0.3rem' }}>
                                  CÓDIGO ENTREGADO:
                                </strong>
                                <pre
                                  style={{
                                    margin: 0,
                                    padding: '0.85rem 1rem',
                                    borderRadius: '8px',
                                    background: '#0f172a',
                                    color: '#f8fafc',
                                    fontFamily: 'monospace',
                                    fontSize: '0.8rem',
                                    maxHeight: 240,
                                    overflow: 'auto',
                                  }}
                                >
                                  {payload.code}
                                </pre>
                              </div>
                            )}
                          </div>
                        )}

                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                            gap: '0.75rem',
                            alignItems: 'end',
                          }}
                        >
                          <div style={{ maxWidth: 145 }}>
                            <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--ac-muted)', marginBottom: '0.3rem', fontWeight: 700 }}>
                              Calificación (%)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={draft.calificacion}
                              onChange={(e) =>
                                setGradingDrafts((prev) => ({
                                  ...prev,
                                  [sub.id]: {
                                    ...draft,
                                    calificacion: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                                  },
                                }))
                              }
                              className="cms-admin-input"
                              style={{ width: '100%', padding: '0.52rem 0.7rem', fontWeight: 700 }}
                            />
                          </div>

                          <div style={{ gridColumn: 'span 2' }}>
                            <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--ac-muted)', marginBottom: '0.3rem', fontWeight: 700 }}>
                              Retroalimentación del Instructor
                            </label>
                            <input
                              type="text"
                              placeholder="Ej. Buena implementación, te recomiendo validar casos borde..."
                              value={draft.retroalimentacion}
                              onChange={(e) =>
                                setGradingDrafts((prev) => ({
                                  ...prev,
                                  [sub.id]: {
                                    ...draft,
                                    retroalimentacion: e.target.value,
                                  },
                                }))
                              }
                              className="cms-admin-input"
                              style={{ width: '100%', padding: '0.52rem 0.8rem', fontSize: '0.84rem' }}
                            />
                          </div>

                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <button
                              type="button"
                              disabled={draft.saving}
                              onClick={() => handleGradeSubmission(sub.id, 'aprobado')}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                padding: '0.55rem 0.9rem',
                                borderRadius: '8px',
                                border: '1px solid #059669',
                                background: '#059669',
                                color: '#ffffff',
                                fontWeight: 700,
                                fontSize: '0.79rem',
                                cursor: 'pointer',
                              }}
                            >
                              <CheckCircle2 size={14} /> Aprobar (+{sub.puntos_peso} pts)
                            </button>

                            <button
                              type="button"
                              disabled={draft.saving}
                              onClick={() => handleGradeSubmission(sub.id, 'rechazado')}
                              className="cms-admin-btn-ghost"
                              style={{ padding: '0.55rem 0.85rem', fontSize: '0.79rem' }}
                            >
                              <XCircle size={14} /> Pedir Ajustes
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* =========================================================
               PESTAÑA 1: CENTRO DE CURSOS, BUSCADOR Y FILTROS
               ========================================================= */
            <div>
              {/* BARRA DE BÚSQUEDA Y FILTROS */}
              <div
                className="cms-admin-card"
                style={{
                  padding: '1rem 1.25rem',
                  marginBottom: '1.5rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.85rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.7rem',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ position: 'relative', flex: '1 1 280px', minWidth: 230 }}>
                    <Search
                      size={15}
                      color="var(--ac-muted)"
                      style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
                    />
                    <input
                      type="text"
                      value={courseSearch}
                      onChange={(e) => setCourseSearch(e.target.value)}
                      placeholder="Buscar por título, slug, instructor o etiquetas..."
                      className="cms-admin-input"
                      style={{ width: '100%', padding: '0.62rem 2.1rem 0.62rem 2.3rem', fontSize: '0.86rem' }}
                    />
                    {courseSearch && (
                      <button
                        type="button"
                        onClick={() => setCourseSearch('')}
                        style={{
                          position: 'absolute',
                          right: 10,
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'none',
                          border: 'none',
                          color: 'var(--ac-muted)',
                          cursor: 'pointer',
                        }}
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="cms-admin-select"
                      style={{ padding: '0.58rem 0.8rem', fontSize: '0.82rem' }}
                    >
                      {categoriesList.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat === 'Todas' ? 'Categoría: Todas' : cat}
                        </option>
                      ))}
                    </select>

                    <select
                      value={levelFilter}
                      onChange={(e) => setLevelFilter(e.target.value)}
                      className="cms-admin-select"
                      style={{ padding: '0.58rem 0.8rem', fontSize: '0.82rem' }}
                    >
                      <option value="Todos">Nivel: Todos</option>
                      <option value="principiante">Principiante</option>
                      <option value="intermedio">Intermedio</option>
                      <option value="avanzado">Avanzado</option>
                    </select>

                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
                      className="cms-admin-select"
                      style={{ padding: '0.58rem 0.8rem', fontSize: '0.82rem' }}
                    >
                      <option value="recientes">Orden: Recientes</option>
                      <option value="titulo">Orden: A–Z</option>
                      <option value="unidades">Más unidades</option>
                      <option value="puntos">Más puntos</option>
                    </select>

                    <div
                      style={{
                        display: 'inline-flex',
                        borderRadius: '9px',
                        border: '1px solid var(--ac-border-strong)',
                        overflow: 'hidden',
                        background: 'var(--ac-surface-2)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        title="Vista en Tarjetas"
                        style={{
                          padding: '0.52rem 0.65rem',
                          border: 'none',
                          background: viewMode === 'grid' ? 'var(--ac-surface)' : 'transparent',
                          color: viewMode === 'grid' ? 'var(--ac-heading)' : 'var(--ac-muted)',
                          cursor: 'pointer',
                          display: 'inline-flex',
                        }}
                      >
                        <LayoutGrid size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('list')}
                        title="Vista en Lista"
                        style={{
                          padding: '0.52rem 0.65rem',
                          border: 'none',
                          background: viewMode === 'list' ? 'var(--ac-surface)' : 'transparent',
                          color: viewMode === 'list' ? 'var(--ac-heading)' : 'var(--ac-muted)',
                          cursor: 'pointer',
                          display: 'inline-flex',
                        }}
                      >
                        <ListIcon size={15} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Píldoras de estado */}
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.73rem', color: 'var(--ac-muted)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.3rem', marginRight: '0.2rem' }}>
                      <SlidersHorizontal size={13} /> Estado:
                    </span>
                    {(
                      [
                        { id: 'todos', label: `Todos (${courses.length})` },
                        { id: 'publicado', label: `Publicados (${stats.publicados})` },
                        { id: 'borrador', label: `Borradores (${stats.borradores})` },
                        { id: 'pausado', label: `En Pausa (${stats.pausados})` },
                        { id: 'proximamente', label: `Próximamente (${stats.proximamente})` },
                        { id: 'archivado', label: `Archivados (${stats.archivados})` },
                        { id: 'destacados', label: `Destacados (${stats.destacados})` },
                      ] as const
                    ).map((pill) => {
                      const active = courseStateFilter === pill.id;
                      return (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => setCourseStateFilter(pill.id)}
                          style={{
                            padding: '0.34rem 0.78rem',
                            borderRadius: '999px',
                            border: `1px solid ${active ? 'var(--ac-accent)' : 'var(--ac-border)'}`,
                            background: active ? 'var(--ac-accent-soft)' : 'var(--ac-surface-2)',
                            color: active ? 'var(--ac-accent)' : 'var(--ac-muted)',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          {pill.label}
                        </button>
                      );
                    })}
                  </div>

                  {hasActiveCourseFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setCourseSearch('');
                        setCourseStateFilter('todos');
                        setCategoryFilter('Todas');
                        setLevelFilter('Todos');
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--ac-accent)',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        textDecoration: 'underline',
                      }}
                    >
                      Limpiar filtros ({filteredCourses.length})
                    </button>
                  )}
                </div>
              </div>

              {/* LISTADO DE CURSOS */}
              {loading ? (
                <div style={{ padding: '4rem 0', textAlign: 'center', color: 'var(--ac-muted)' }}>
                  <Loader2 size={26} style={{ marginBottom: '0.5rem' }} />
                  <div>Cargando cursos...</div>
                </div>
              ) : filteredCourses.length === 0 ? (
                <div className="cms-admin-card" style={{ padding: '3.2rem 2rem', textAlign: 'center' }}>
                  <Sparkles size={30} color="var(--ac-accent)" style={{ marginBottom: '0.65rem' }} />
                  <h3 style={{ fontSize: '1.3rem', margin: '0 0 0.45rem', color: 'var(--ac-heading)' }}>
                    {courses.length === 0
                      ? 'Aún no has creado ningún curso'
                      : 'Ningún curso coincide con los filtros actuales'}
                  </h3>
                  <p style={{ color: 'var(--ac-muted)', maxWidth: 480, margin: '0 auto 1.3rem', fontSize: '0.88rem' }}>
                    {courses.length === 0
                      ? 'Crea tu primer curso usando el asistente asistido con Gemini IA o una plantilla manual.'
                      : 'Prueba cambiando el filtro de estado o limpiando la búsqueda.'}
                  </p>
                  {courses.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setShowWizard(true)}
                      className="cms-admin-btn-primary"
                      style={{ background: isLight ? '#0f172a' : '#4f46e5' }}
                    >
                      <Plus size={16} /> Crear Primer Curso
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setCourseSearch('');
                        setCourseStateFilter('todos');
                        setCategoryFilter('Todas');
                        setLevelFilter('Todos');
                      }}
                      className="cms-admin-btn-ghost"
                    >
                      Mostrar todos los cursos
                    </button>
                  )}
                </div>
              ) : viewMode === 'list' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                  {filteredCourses.map((course) => {
                    const gov = resolveCourseGovernance(course);
                    const st = getStatusBadgeStyle(gov.estado_curso, isLight);
                    const isBusy = busyCourseId === course.id;

                    return (
                      <div
                        key={course.id}
                        className="cms-admin-card"
                        style={{
                          padding: '1rem 1.2rem',
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '1rem',
                        }}
                      >
                        <div style={{ flex: '1 1 300px', minWidth: 230 }}>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center', marginBottom: '0.25rem' }}>
                            <span
                              style={{
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                padding: '0.14rem 0.55rem',
                                borderRadius: '999px',
                                background: st.bg,
                                color: st.color,
                                border: `1px solid ${st.border}`,
                              }}
                            >
                              {st.label}
                            </span>
                            <span style={{ fontSize: '0.74rem', color: 'var(--ac-muted)', fontWeight: 600 }}>
                              {course.categoria || 'Desarrollo de Software'} · {String(course.nivel || 'intermedio')}
                            </span>
                            {gov.destacado && (
                              <span style={{ fontSize: '0.72rem', color: '#d97706', fontWeight: 700 }}>
                                ★ Destacado
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--ac-heading)' }}>
                            {course.titulo}
                          </div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--ac-muted)' }}>
                            /cursos/{course.slug} · {course.total_modulos ?? 0} mód · {course.total_lecciones ?? 0} uds · {course.total_puntos ?? 0} pts
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
                          <select
                            aria-label="Cambiar estado"
                            disabled={isBusy}
                            value={gov.estado_curso}
                            onChange={(e) =>
                              quickPatchCourse(course.id, { estado_curso: e.target.value as CourseStatus })
                            }
                            className="cms-admin-select"
                            style={{ padding: '0.42rem 0.65rem', fontSize: '0.76rem', fontWeight: 600 }}
                          >
                            <option value="publicado">Publicado</option>
                            <option value="borrador">Borrador</option>
                            <option value="pausado">En Pausa</option>
                            <option value="proximamente">Próximamente</option>
                            <option value="archivado">Archivado</option>
                          </select>

                          <button
                            type="button"
                            onClick={() => openConfigModal(course)}
                            className="cms-admin-btn-ghost"
                            style={{ padding: '0.46rem 0.72rem', fontSize: '0.78rem' }}
                          >
                            <Settings size={14} /> Config
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenCourse(course.id)}
                            className="cms-admin-btn-primary"
                            style={{ padding: '0.48rem 0.85rem', fontSize: '0.79rem', background: isLight ? '#0f172a' : '#4f46e5' }}
                          >
                            <Edit3 size={14} /> Studio
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDuplicateCourse(course)}
                            title="Duplicar curso"
                            className="cms-admin-btn-ghost"
                            style={{ padding: '0.46rem' }}
                          >
                            <Copy size={14} />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteCourse(course.id, course.titulo)}
                            title="Eliminar curso"
                            className="cms-admin-btn-ghost"
                            style={{ padding: '0.46rem', color: '#dc2626' }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <section
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
                    gap: '1.25rem',
                  }}
                >
                  {filteredCourses.map((course) => {
                    const gov = resolveCourseGovernance(course);
                    const st = getStatusBadgeStyle(gov.estado_curso, isLight);
                    const isBusy = busyCourseId === course.id;
                    const isLive = gov.estado_curso === 'publicado';

                    return (
                      <div
                        key={course.id}
                        className="cms-admin-card"
                        style={{
                          overflow: 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          opacity: gov.estado_curso === 'archivado' ? 0.78 : 1,
                        }}
                      >
                        <div>
                          {/* PORTADA */}
                          <div
                            style={{
                              position: 'relative',
                              height: 152,
                              background: course.imagen_portada_url
                                ? '#0f172a'
                                : getCoverGradient(course.categoria, gov.color_acento),
                              borderBottom: '1px solid var(--ac-border)',
                              overflow: 'hidden',
                            }}
                          >
                            {course.imagen_portada_url && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={course.imagen_portada_url}
                                alt={course.titulo}
                                style={{
                                  width: '100%',
                                  height: '100%',
                                  objectFit: 'cover',
                                  opacity: gov.estado_curso === 'pausado' ? 0.5 : 0.9,
                                }}
                              />
                            )}

                            <div
                              style={{
                                position: 'absolute',
                                inset: 0,
                                background:
                                  'linear-gradient(180deg, rgba(15,23,42,0.35) 0%, rgba(15,23,42,0.78) 100%)',
                              }}
                            />

                            {/* Fila superior */}
                            <div
                              style={{
                                position: 'absolute',
                                top: 12,
                                left: 12,
                                right: 12,
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: '0.5rem',
                              }}
                            >
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.32rem',
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  padding: '0.22rem 0.65rem',
                                  borderRadius: '999px',
                                  background: st.bg,
                                  color: st.color,
                                  border: `1px solid ${st.border}`,
                                }}
                              >
                                {isLive ? <Globe size={11} /> : <Lock size={11} />}
                                {st.label}
                              </span>

                              <div style={{ display: 'flex', gap: '0.35rem' }}>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggleFeatured(course)}
                                  title={gov.destacado ? 'Quitar destacado' : 'Destacar curso'}
                                  style={{
                                    width: 29,
                                    height: 29,
                                    borderRadius: '8px',
                                    border: '1px solid rgba(255,255,255,0.22)',
                                    background: gov.destacado ? 'rgba(245,158,11,0.9)' : 'rgba(15,23,42,0.65)',
                                    color: '#ffffff',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <Star size={13} fill={gov.destacado ? '#ffffff' : 'none'} />
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleTogglePower(course)}
                                  title={isLive ? 'Pausar curso' : 'Publicar curso ahora'}
                                  style={{
                                    height: 29,
                                    padding: '0 0.55rem',
                                    borderRadius: '8px',
                                    border: '1px solid rgba(255,255,255,0.22)',
                                    background: isLive ? '#059669' : 'rgba(15,23,42,0.75)',
                                    color: '#ffffff',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.28rem',
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  <Power size={11} />
                                  {isLive ? 'ON' : 'OFF'}
                                </button>
                              </div>
                            </div>

                            {/* Fila inferior */}
                            <div
                              style={{
                                position: 'absolute',
                                bottom: 11,
                                left: 14,
                                right: 14,
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'flex-end',
                                gap: '0.5rem',
                              }}
                            >
                              <div>
                                <div style={{ fontSize: '0.72rem', color: '#e2e8f0', fontWeight: 700 }}>
                                  {course.categoria || 'Desarrollo de Software'}
                                </div>
                                <div style={{ fontFamily: 'monospace', fontSize: '0.7rem', color: '#cbd5e1' }}>
                                  /cursos/{course.slug}
                                </div>
                              </div>

                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  padding: '0.18rem 0.52rem',
                                  borderRadius: '6px',
                                  background: 'rgba(255,255,255,0.16)',
                                  color: '#ffffff',
                                  textTransform: 'capitalize',
                                }}
                              >
                                {course.nivel || 'intermedio'}
                              </span>
                            </div>
                          </div>

                          {/* CUERPO */}
                          <div style={{ padding: '1.15rem 1.25rem 0.9rem' }}>
                            <h3
                              style={{
                                fontFamily: "'Plus Jakarta Sans', 'Outfit', sans-serif",
                                fontSize: '1.15rem',
                                fontWeight: 800,
                                margin: '0 0 0.4rem',
                                color: 'var(--ac-heading)',
                                lineHeight: 1.28,
                              }}
                            >
                              {course.titulo}
                            </h3>

                            <p
                              style={{
                                color: 'var(--ac-muted)',
                                fontSize: '0.84rem',
                                lineHeight: 1.55,
                                margin: '0 0 0.85rem',
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                              }}
                            >
                              {course.descripcion || 'Sin descripción de catálogo.'}
                            </p>

                            {/* Métricas */}
                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(3, 1fr)',
                                gap: '0.45rem',
                                padding: '0.65rem 0.75rem',
                                borderRadius: '10px',
                                background: 'var(--ac-surface-2)',
                                border: '1px solid var(--ac-border)',
                                fontSize: '0.73rem',
                                color: 'var(--ac-prose)',
                              }}
                            >
                              <div>
                                <span style={{ color: 'var(--ac-muted)', display: 'block', fontSize: '0.64rem', fontWeight: 700 }}>
                                  TEMARIO
                                </span>
                                <strong style={{ color: 'var(--ac-heading)' }}>
                                  {course.total_modulos ?? 0} mód · {course.total_lecciones ?? 0} uds
                                </strong>
                              </div>
                              <div>
                                <span style={{ color: 'var(--ac-muted)', display: 'block', fontSize: '0.64rem', fontWeight: 700 }}>
                                  PRÁCTICA
                                </span>
                                <strong style={{ color: 'var(--ac-heading)' }}>
                                  {course.total_laboratorios ?? 0} labs · {course.total_examenes ?? 0} ex
                                </strong>
                              </div>
                              <div>
                                <span style={{ color: 'var(--ac-muted)', display: 'block', fontSize: '0.64rem', fontWeight: 700 }}>
                                  DURACIÓN
                                </span>
                                <strong style={{ color: 'var(--ac-heading)' }}>
                                  {formatDuration(course.duracion_total_minutos, gov.horas_curriculares)}
                                </strong>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* ACCIONES */}
                        <div
                          style={{
                            padding: '0.85rem 1.25rem 1.15rem',
                            borderTop: '1px solid var(--ac-border)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.6rem',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                            <span style={{ fontSize: '0.72rem', color: 'var(--ac-muted)', fontWeight: 600 }}>
                              Estado:
                            </span>
                            <select
                              aria-label="Cambiar estado"
                              disabled={isBusy}
                              value={gov.estado_curso}
                              onChange={(e) =>
                                quickPatchCourse(course.id, { estado_curso: e.target.value as CourseStatus })
                              }
                              className="cms-admin-select"
                              style={{ flex: 1, padding: '0.38rem 0.6rem', fontSize: '0.76rem', fontWeight: 600 }}
                            >
                              <option value="publicado">Publicado (Visible y Activo)</option>
                              <option value="borrador">Borrador (Oculto)</option>
                              <option value="pausado">En Pausa / Mantenimiento</option>
                              <option value="proximamente">Próximamente</option>
                              <option value="archivado">Archivado</option>
                            </select>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <button
                              type="button"
                              disabled={openingId === course.id}
                              onClick={() => handleOpenCourse(course.id)}
                              className="cms-admin-btn-primary"
                              style={{
                                flex: 1,
                                padding: '0.56rem 0.85rem',
                                fontSize: '0.8rem',
                                background: isLight ? '#0f172a' : '#4f46e5',
                              }}
                            >
                              <Edit3 size={14} />
                              {openingId === course.id ? 'Abriendo...' : 'Editar en Studio'}
                            </button>

                            <button
                              type="button"
                              onClick={() => openConfigModal(course)}
                              title="Configuración avanzada"
                              className="cms-admin-btn-ghost"
                              style={{ padding: '0.54rem' }}
                            >
                              <Settings size={15} />
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDuplicateCourse(course)}
                              title="Duplicar curso"
                              className="cms-admin-btn-ghost"
                              style={{ padding: '0.54rem' }}
                            >
                              <Copy size={15} />
                            </button>

                            {course.slug && (
                              <button
                                type="button"
                                onClick={() => handleCopyCourseLink(course.slug)}
                                title="Copiar enlace directo"
                                className="cms-admin-btn-ghost"
                                style={{
                                  padding: '0.54rem',
                                  color: copiedSlug === course.slug ? '#059669' : undefined,
                                }}
                              >
                                {copiedSlug === course.slug ? <CheckCircle2 size={15} /> : <Link2 size={15} />}
                              </button>
                            )}

                            {course.slug && (
                              <Link
                                href={`/cursos/${course.slug}`}
                                title="Abrir vista del estudiante"
                                className="cms-admin-btn-ghost"
                                style={{ padding: '0.54rem' }}
                              >
                                <ExternalLink size={15} />
                              </Link>
                            )}

                            <button
                              type="button"
                              onClick={() => handleDeleteCourse(course.id, course.titulo)}
                              title="Eliminar curso"
                              className="cms-admin-btn-ghost"
                              style={{ padding: '0.54rem', color: '#dc2626' }}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}
            </div>
          )}

          {/* =========================================================
              MODAL DE CONFIGURACIÓN DEL CURSO
             ========================================================= */}
          {configModalCourse && modalDraft && (
            <div
              onClick={() => setConfigModalCourse(null)}
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 9999,
                background: isLight ? 'rgba(15, 23, 42, 0.45)' : 'rgba(4, 2, 10, 0.8)',
                backdropFilter: 'blur(6px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1.25rem',
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="cms-admin-card"
                style={{
                  width: '100%',
                  maxWidth: 740,
                  maxHeight: '90vh',
                  overflowY: 'auto',
                  padding: '1.7rem',
                  borderRadius: '18px',
                  boxShadow: isLight ? '0 24px 60px rgba(15, 23, 42, 0.16)' : '0 24px 64px rgba(0,0,0,0.7)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '1rem',
                    marginBottom: '1.25rem',
                    paddingBottom: '1rem',
                    borderBottom: '1px solid var(--ac-border)',
                  }}
                >
                  <div>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ac-accent)', letterSpacing: '0.06em' }}>
                      CONFIGURACIÓN Y GOBERNANZA
                    </span>
                    <h2 style={{ fontSize: '1.35rem', margin: '0.2rem 0 0', color: 'var(--ac-heading)' }}>
                      {configModalCourse.titulo}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfigModalCourse(null)}
                    className="cms-admin-btn-ghost"
                    style={{ padding: '0.4rem' }}
                  >
                    <X size={17} />
                  </button>
                </div>

                {/* Estado, Visibilidad, PIN */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem', marginBottom: '1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.74rem', color: 'var(--ac-muted)', fontWeight: 700, marginBottom: '0.35rem' }}>
                      Estado Operativo
                    </label>
                    <select
                      value={modalDraft.gov.estado_curso}
                      onChange={(e) =>
                        setModalDraft({
                          ...modalDraft,
                          gov: { ...modalDraft.gov, estado_curso: e.target.value as CourseStatus },
                        })
                      }
                      className="cms-admin-select"
                      style={{ width: '100%', padding: '0.58rem 0.75rem', fontWeight: 600 }}
                    >
                      <option value="publicado">Publicado (Activo)</option>
                      <option value="borrador">Borrador (Oculto)</option>
                      <option value="pausado">En Pausa / Mantenimiento</option>
                      <option value="proximamente">Próximamente</option>
                      <option value="archivado">Archivado</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.74rem', color: 'var(--ac-muted)', fontWeight: 700, marginBottom: '0.35rem' }}>
                      Visibilidad
                    </label>
                    <select
                      value={modalDraft.gov.visibilidad}
                      onChange={(e) =>
                        setModalDraft({
                          ...modalDraft,
                          gov: { ...modalDraft.gov, visibilidad: e.target.value as CourseVisibility },
                        })
                      }
                      className="cms-admin-select"
                      style={{ width: '100%', padding: '0.58rem 0.75rem' }}
                    >
                      <option value="publico">Público en Catálogo</option>
                      <option value="privado_link">Oculto (Solo con Link)</option>
                      <option value="solo_miembros">Solo Usuarios Registrados</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.74rem', color: 'var(--ac-muted)', fontWeight: 700, marginBottom: '0.35rem' }}>
                      PIN de Acceso (Opcional)
                    </label>
                    <div style={{ position: 'relative' }}>
                      <KeyRound
                        size={14}
                        color="var(--ac-muted)"
                        style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}
                      />
                      <input
                        type="text"
                        placeholder="Vacío = sin PIN"
                        value={modalDraft.gov.codigo_acceso}
                        onChange={(e) =>
                          setModalDraft({
                            ...modalDraft,
                            gov: { ...modalDraft.gov, codigo_acceso: e.target.value },
                          })
                        }
                        className="cms-admin-input"
                        style={{ width: '100%', padding: '0.58rem 0.75rem 0.58rem 2rem' }}
                      />
                    </div>
                  </div>
                </div>

                {/* Switches */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                    gap: '0.6rem',
                    padding: '0.9rem 1rem',
                    borderRadius: '10px',
                    background: 'var(--ac-surface-2)',
                    border: '1px solid var(--ac-border)',
                    marginBottom: '1.1rem',
                    fontSize: '0.82rem',
                    color: 'var(--ac-prose)',
                  }}
                >
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={modalDraft.gov.destacado}
                      onChange={(e) =>
                        setModalDraft({ ...modalDraft, gov: { ...modalDraft.gov, destacado: e.target.checked } })
                      }
                    />
                    <Star size={13} color="#d97706" /> Destacar en catálogo
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={modalDraft.gov.inscripciones_abiertas}
                      onChange={(e) =>
                        setModalDraft({
                          ...modalDraft,
                          gov: { ...modalDraft.gov, inscripciones_abiertas: e.target.checked },
                        })
                      }
                    />
                    <UserCheck size={13} color="#059669" /> Inscripciones abiertas
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={modalDraft.gov.navegacion_secuencial}
                      onChange={(e) =>
                        setModalDraft({
                          ...modalDraft,
                          gov: { ...modalDraft.gov, navegacion_secuencial: e.target.checked },
                        })
                      }
                    />
                    <GitCommit size={13} color="var(--ac-accent)" /> Orden secuencial
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={modalDraft.gov.otorga_certificado}
                      onChange={(e) =>
                        setModalDraft({
                          ...modalDraft,
                          gov: { ...modalDraft.gov, otorga_certificado: e.target.checked },
                        })
                      }
                    />
                    <Award size={13} color="var(--ac-accent)" /> Otorga certificado
                  </label>
                </div>

                {/* Campos principales */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.8rem', marginBottom: '1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.73rem', color: 'var(--ac-muted)', marginBottom: '0.3rem', fontWeight: 700 }}>
                      Título del Curso
                    </label>
                    <input
                      type="text"
                      value={modalDraft.titulo}
                      onChange={(e) => setModalDraft({ ...modalDraft, titulo: e.target.value })}
                      className="cms-admin-input"
                      style={{ width: '100%', padding: '0.56rem 0.75rem' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.73rem', color: 'var(--ac-muted)', marginBottom: '0.3rem', fontWeight: 700 }}>
                      Slug (/cursos/...)
                    </label>
                    <input
                      type="text"
                      value={modalDraft.slug}
                      onChange={(e) => setModalDraft({ ...modalDraft, slug: e.target.value })}
                      className="cms-admin-input"
                      style={{ width: '100%', padding: '0.56rem 0.75rem', fontFamily: 'monospace' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.73rem', color: 'var(--ac-muted)', marginBottom: '0.3rem', fontWeight: 700 }}>
                      Categoría
                    </label>
                    <input
                      type="text"
                      value={modalDraft.categoria}
                      onChange={(e) => setModalDraft({ ...modalDraft, categoria: e.target.value })}
                      className="cms-admin-input"
                      style={{ width: '100%', padding: '0.56rem 0.75rem' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.73rem', color: 'var(--ac-muted)', marginBottom: '0.3rem', fontWeight: 700 }}>
                      Nivel
                    </label>
                    <select
                      value={modalDraft.nivel}
                      onChange={(e) =>
                        setModalDraft({ ...modalDraft, nivel: e.target.value as CmsCourse['nivel'] })
                      }
                      className="cms-admin-select"
                      style={{ width: '100%', padding: '0.56rem 0.75rem' }}
                    >
                      <option value="principiante">Principiante</option>
                      <option value="intermedio">Intermedio</option>
                      <option value="avanzado">Avanzado</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.73rem', color: 'var(--ac-muted)', marginBottom: '0.3rem', fontWeight: 700 }}>
                      Instructor
                    </label>
                    <input
                      type="text"
                      value={modalDraft.gov.instructor_nombre}
                      onChange={(e) =>
                        setModalDraft({
                          ...modalDraft,
                          gov: { ...modalDraft.gov, instructor_nombre: e.target.value },
                        })
                      }
                      className="cms-admin-input"
                      style={{ width: '100%', padding: '0.56rem 0.75rem' }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--ac-muted)', marginBottom: '0.3rem', fontWeight: 700 }}>
                        % Cert.
                      </label>
                      <input
                        type="number"
                        min={50}
                        max={100}
                        value={modalDraft.gov.porcentaje_minimo_certificado}
                        onChange={(e) =>
                          setModalDraft({
                            ...modalDraft,
                            gov: {
                              ...modalDraft.gov,
                              porcentaje_minimo_certificado: Math.max(50, Math.min(100, Number(e.target.value) || 100)),
                            },
                          })
                        }
                        className="cms-admin-input"
                        style={{ width: '100%', padding: '0.56rem 0.6rem' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--ac-muted)', marginBottom: '0.3rem', fontWeight: 700 }}>
                        Horas
                      </label>
                      <input
                        type="number"
                        min={0}
                        placeholder="Auto"
                        value={modalDraft.gov.horas_curriculares || ''}
                        onChange={(e) =>
                          setModalDraft({
                            ...modalDraft,
                            gov: { ...modalDraft.gov, horas_curriculares: Number(e.target.value) || 0 },
                          })
                        }
                        className="cms-admin-input"
                        style={{ width: '100%', padding: '0.56rem 0.6rem' }}
                      />
                    </div>
                  </div>
                </div>

                {/* Etiquetas */}
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', fontSize: '0.73rem', color: 'var(--ac-muted)', marginBottom: '0.35rem', fontWeight: 700 }}>
                    Etiquetas
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.45rem' }}>
                    {modalDraft.gov.etiquetas.map((t, i) => (
                      <span
                        key={i}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          padding: '0.18rem 0.55rem',
                          borderRadius: '999px',
                          background: 'var(--ac-accent-soft)',
                          border: '1px solid var(--ac-border)',
                          color: 'var(--ac-accent)',
                          fontSize: '0.74rem',
                          fontWeight: 600,
                        }}
                      >
                        {t}
                        <button
                          type="button"
                          onClick={() =>
                            setModalDraft({
                              ...modalDraft,
                              gov: { ...modalDraft.gov, etiquetas: modalDraft.gov.etiquetas.filter((_, idx) => idx !== i) },
                            })
                          }
                          style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem' }}>
                    <input
                      type="text"
                      placeholder="Añadir etiqueta..."
                      value={modalTagInput}
                      onChange={(e) => setModalTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && modalTagInput.trim()) {
                          e.preventDefault();
                          setModalDraft({
                            ...modalDraft,
                            gov: { ...modalDraft.gov, etiquetas: [...modalDraft.gov.etiquetas, modalTagInput.trim()] },
                          });
                          setModalTagInput('');
                        }
                      }}
                      className="cms-admin-input"
                      style={{ flex: 1, padding: '0.52rem 0.75rem' }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!modalTagInput.trim()) return;
                        setModalDraft({
                          ...modalDraft,
                          gov: { ...modalDraft.gov, etiquetas: [...modalDraft.gov.etiquetas, modalTagInput.trim()] },
                        });
                        setModalTagInput('');
                      }}
                      className="cms-admin-btn-ghost"
                      style={{ padding: '0.52rem 0.9rem' }}
                    >
                      + Añadir
                    </button>
                  </div>
                </div>

                {/* Descripción */}
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', fontSize: '0.73rem', color: 'var(--ac-muted)', marginBottom: '0.3rem', fontWeight: 700 }}>
                    Descripción
                  </label>
                  <textarea
                    rows={3}
                    value={modalDraft.descripcion}
                    onChange={(e) => setModalDraft({ ...modalDraft, descripcion: e.target.value })}
                    className="cms-admin-textarea"
                    style={{ width: '100%', padding: '0.6rem 0.8rem' }}
                  />
                </div>

                {/* Portada */}
                <div style={{ marginBottom: '1.4rem' }}>
                  <label style={{ display: 'block', fontSize: '0.73rem', color: 'var(--ac-muted)', marginBottom: '0.35rem', fontWeight: 700 }}>
                    Portada (URL o Subir imagen)
                  </label>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                      type="text"
                      placeholder="https://... o sube desde tu equipo"
                      value={modalDraft.imagen_portada_url || ''}
                      onChange={(e) => setModalDraft({ ...modalDraft, imagen_portada_url: e.target.value })}
                      className="cms-admin-input"
                      style={{ flex: 1, padding: '0.55rem 0.75rem', fontSize: '0.84rem' }}
                    />
                    <input
                      ref={modalCoverInputRef}
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const dataUrl = await compressImageToDataUrl(f, 960, 0.78);
                        setModalDraft((prev) => (prev ? { ...prev, imagen_portada_url: dataUrl } : prev));
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => modalCoverInputRef.current?.click()}
                      className="cms-admin-btn-ghost"
                      style={{ padding: '0.55rem 0.85rem', fontSize: '0.8rem' }}
                    >
                      <Upload size={14} /> Subir
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                  <button
                    type="button"
                    onClick={() => setConfigModalCourse(null)}
                    className="cms-admin-btn-ghost"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={savingModal}
                    onClick={handleSaveConfigModal}
                    className="cms-admin-btn-primary"
                    style={{ background: isLight ? '#0f172a' : '#4f46e5' }}
                  >
                    {savingModal ? 'Guardando...' : 'Guardar Configuración'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {showWizard && (
            <CmsCourseWizardModal
              onClose={() => setShowWizard(false)}
              onComplete={(generatedCourse) => {
                setShowWizard(false);
                setEditingCourse(generatedCourse);
              }}
            />
          )}
        </div>
      </div>
    </DashboardComponent>
  );
}
