'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  BookOpen,
  Award,
  Lock,
  Star,
  Users,
  Layers,
  FlaskConical,
  FileQuestion,
  Play,
  Menu,
  X,
  MessageSquare,
  StickyNote,
  Send,
  Trash2,
  ShieldCheck,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Info,
  LogIn,
  PanelRightClose,
  PanelRightOpen,
  Check,
  Video,
  FileText,
  Search,
  ExternalLink,
  FolderDown,
  Trophy,
  Share2,
  Sun,
  Moon,
  Bookmark,
  Download,
} from 'lucide-react';
import DashboardComponent from '../../DashboardComponent';
import CmsBlockRenderer, { getVideoEmbedUrl } from '../../cms/CmsBlockRenderer';
import TrackedYouTubePlayer, { extractYouTubeVideoId } from '../TrackedYouTubePlayer';
import {
  StudentExamRunner,
  StudentLabWorkspace,
  ServerExamResult,
} from '../../cms/CmsExamAndLabBuilders';
import { CmsCourse, CmsLesson, resolveCourseGovernance } from '../../cms/CmsBlockTypes';
import {
  getActiveSessionUser,
  getAuthHeaders,
  isSessionStaff,
  StoredSessionUser,
} from '../../lib/authHeaders';
import '../../cms/cms.css';
import '../academy.css';

interface FlatLessonRef {
  modIdx: number;
  lecIdx: number;
  modId: string;
  modTitle: string;
  unitKey: string;
  unitFormat: 'leccion' | 'examen' | 'laboratorio';
  pesoPuntos: number;
  lesson: CmsLesson;
}

interface LessonComment {
  id: string;
  usuario_correo: string;
  usuario_nombre: string;
  usuario_rol: string;
  contenido: string;
  creado_en: string;
}

interface CourseReview {
  id: string;
  usuario_nombre: string;
  usuario_correo: string;
  calificacion: number;
  comentario: string;
  actualizado_en: string;
}

function getInitials(name: string): string {
  const parts = String(name || 'CP')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'CP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function lessonContentMatchesQuery(lesson: CmsLesson, query: string): boolean {
  if (!query) return false;
  const blocks = Array.isArray(lesson.contenido_bloques) ? lesson.contenido_bloques : [];
  for (const b of blocks) {
    const parts: string[] = [
      b.text || '',
      b.subtitle || '',
      b.code || '',
      b.question || '',
      b.explanation || '',
      b.challengePrompt || '',
      b.blankSentence || '',
      b.orderPrompt || '',
      b.matchPrompt || '',
      b.scenarioTitle || '',
      b.scenarioContext || '',
      b.hotspotsTitle || '',
      ...(b.orderSteps || []),
      ...(b.matchPairs || []).flatMap((p) => [p.left || '', p.right || '']),
      ...(b.scenarioOptions || []).flatMap((o) => [o.label || '', o.outcome || '']),
      ...(b.hotspots || []).flatMap((h) => [h.title || '', h.description || '']),
      ...(b.items || []),
      ...(b.options || []),
      ...(b.columns || []).flatMap((c) => [c.title || '', c.content || '']),
      ...(b.accordions || []).flatMap((a) => [a.title || '', a.content || '']),
      ...(b.steps || []).flatMap((s) => [s.title || '', s.content || '']),
      ...(b.timelineItems || []).flatMap((t) => [t.year || '', t.title || '', t.description || '']),
      ...(b.tabs || []).flatMap((t) => [t.label || '', t.title || '', t.content || '', t.code || '']),
    ];
    if (parts.some((p) => p.toLowerCase().includes(query))) return true;
  }
  return false;
}

export default function CourseStudentViewerPage() {
  const params = useParams();
  const router = useRouter();
  const slug =
    typeof params?.slug === 'string'
      ? params.slug
      : Array.isArray(params?.slug)
        ? params.slug[0]
        : '';

  const [course, setCourse] = useState<CmsCourse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Sesión y acceso
  const [userSession, setUserSession] = useState<StoredSessionUser | null>(null);
  const [enrolled, setEnrolled] = useState(false);
  const [previewModeActive, setPreviewModeActive] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'overview' | 'classroom'>('overview');
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});
  const [videoTimesMap, setVideoTimesMap] = useState<Record<string, number>>({});
  const [bookmarkedUnits, setBookmarkedUnits] = useState<string[]>([]);
  const [onlyBookmarksFilter, setOnlyBookmarksFilter] = useState(false);
  const [exportingNotes, setExportingNotes] = useState(false);
  const lastVideoCloudSyncRef = React.useRef<number>(0);
  const heroVideoElRef = React.useRef<HTMLVideoElement | null>(null);
  const maxWatchedSecRef = React.useRef<number>(0);
  const [heroChapterStart, setHeroChapterStart] = useState<number | null>(null);
  const [videoWatchPct, setVideoWatchPct] = useState<number>(0);
  const [videoSkipWarning, setVideoSkipWarning] = useState<string | null>(null);

  // PIN verificado en servidor
  const [pinInput, setPinInput] = useState('');
  const [pinChecking, setPinChecking] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinUnlocked, setPinUnlocked] = useState(false);

  // Player / Aula inmersiva
  const [currentFlatIdx, setCurrentFlatIdx] = useState(0);
  useEffect(() => {
    setHeroChapterStart(null);
    setVideoWatchPct(0);
    setVideoSkipWarning(null);
    maxWatchedSecRef.current = 0;
  }, [currentFlatIdx]);
  const [restoredLastUnit, setRestoredLastUnit] = useState(false);
  const [theaterMode, setTheaterMode] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [playerTab, setPlayerTab] = useState<
    'notes_content' | 'resources' | 'comments' | 'personal_notes' | 'review'
  >('notes_content');
  const [sidebarOpenModules, setSidebarOpenModules] = useState<Record<string, boolean>>({});
  const [syllabusSearch, setSyllabusSearch] = useState('');
  const [readingProgress, setReadingProgress] = useState(0);
  const [academyTheme, setAcademyTheme] = useState<'dark' | 'light'>('light');
  const [recordsByKey, setRecordsByKey] = useState<Record<string, any>>({});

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
  const [solvedBlocksMap, setSolvedBlocksMap] = useState<Record<string, boolean>>({});

  // Toast de celebración XP
  const [xpToast, setXpToast] = useState<{ title: string; subtitle: string } | null>(null);

  // Certificado
  const [certificate, setCertificate] = useState<{ folio: string } | null>(null);
  const [issuingCert, setIssuingCert] = useState(false);
  const [certError, setCertError] = useState<string | null>(null);

  // Comunidad
  const [comments, setComments] = useState<LessonComment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const [personalNote, setPersonalNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteSavedMsg, setNoteSavedMsg] = useState(false);

  const [reviews, setReviews] = useState<CourseReview[]>([]);
  const [avgRating, setAvgRating] = useState(0);
  const [myRating, setMyRating] = useState(5);
  const [myReviewText, setMyReviewText] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [reviewSavedMsg, setReviewSavedMsg] = useState(false);

  const triggerToast = useCallback((title: string, subtitle: string) => {
    setXpToast({ title, subtitle });
    setTimeout(() => {
      setXpToast((curr) => (curr?.title === title ? null : curr));
    }, 3400);
  }, []);

  useEffect(() => {
    const sess = getActiveSessionUser();
    setUserSession(sess);
    if (
      slug &&
      typeof window !== 'undefined' &&
      localStorage.getItem(`cp_pin_unlocked_${slug}`) === '1'
    ) {
      setPinUnlocked(true);
    }
  }, [slug]);

  const isStaff = isSessionStaff(userSession);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/v1/cms/courses?slug=${encodeURIComponent(slug)}`, {
          cache: 'no-store',
          headers: getAuthHeaders(),
        });
        if (!res.ok) {
          if (active) setNotFound(true);
          return;
        }
        const data = await res.json();
        if (active && data.course) {
          setCourse(data.course);
          if (Array.isArray(data.course.modulos) && data.course.modulos.length > 0) {
            const firstId = data.course.modulos[0].id;
            setExpandedModules({ [firstId]: true });
            const allOpen: Record<string, boolean> = {};
            data.course.modulos.forEach((m: any) => {
              allOpen[m.id] = true;
            });
            setSidebarOpenModules(allOpen);
          }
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
  }, [slug]);

  const flatLessons: FlatLessonRef[] = useMemo(() => {
    if (!course?.modulos) return [];
    const list: FlatLessonRef[] = [];
    course.modulos.forEach((mod, mIdx) => {
      (mod.lecciones || []).forEach((lec, lIdx) => {
        const fmt =
          lec.formato_unidad || (lec.tipo === 'examen' ? 'examen' : 'leccion');
        const peso =
          Number(lec.peso_puntos) ||
          (fmt === 'examen' ? 50 : fmt === 'laboratorio' ? 30 : 10);
        const unitKey = String(lec.clave_estable || lec.id || `u_${mIdx}_${lIdx}`);
        list.push({
          modIdx: mIdx,
          lecIdx: lIdx,
          modId: mod.id,
          modTitle: mod.titulo,
          unitKey,
          unitFormat: fmt,
          pesoPuntos: peso,
          lesson: lec,
        });
      });
    });
    return list;
  }, [course]);

  const loadStudentState = useCallback(async () => {
    if (!slug) return;
    const headers = getAuthHeaders();

    fetch(`/api/v1/cms/community?cursoSlug=${encodeURIComponent(slug)}`, {
      cache: 'no-store',
      headers,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        if (Array.isArray(d.reviews)) setReviews(d.reviews);
        setAvgRating(Number(d.avgRating || 0));
        if (d.myReview) {
          setMyRating(Number(d.myReview.calificacion || 5));
          setMyReviewText(d.myReview.comentario || '');
        }
      })
      .catch(() => {});

    if (!headers.Authorization) return;

    try {
      const [enrRes, evalRes, certRes] = await Promise.all([
        fetch(`/api/v1/cms/enrollments?cursoSlug=${encodeURIComponent(slug)}`, {
          cache: 'no-store',
          headers,
        }),
        fetch(`/api/v1/cms/evaluations?cursoSlug=${encodeURIComponent(slug)}`, {
          cache: 'no-store',
          headers,
        }),
        fetch(`/api/v1/cms/certificates?cursoSlug=${encodeURIComponent(slug)}`, {
          cache: 'no-store',
          headers,
        }),
      ]);

      let isEnrolledNow = false;
      if (enrRes.ok) {
        const enrData = await enrRes.json();
        if (enrData.enrolled && enrData.enrollment) {
          isEnrolledNow = true;
          setEnrolled(true);
          if (
            enrData.enrollment.bloques_resueltos &&
            typeof enrData.enrollment.bloques_resueltos === 'object'
          ) {
            setSolvedBlocksMap(enrData.enrollment.bloques_resueltos);
          }
          if (
            enrData.enrollment.tiempos_video &&
            typeof enrData.enrollment.tiempos_video === 'object'
          ) {
            setVideoTimesMap(enrData.enrollment.tiempos_video);
          }
          if (Array.isArray(enrData.enrollment.marcadores_unidades)) {
            setBookmarkedUnits(enrData.enrollment.marcadores_unidades);
          }
          if (
            enrData.enrollment.ultima_unidad_clave &&
            flatLessons.length > 0 &&
            !restoredLastUnit
          ) {
            const idx = flatLessons.findIndex(
              (f) => f.unitKey === enrData.enrollment.ultima_unidad_clave
            );
            if (idx >= 0) {
              setCurrentFlatIdx(idx);
            }
            setRestoredLastUnit(true);
          }
        }
      }

      if (evalRes.ok) {
        const evalData = await evalRes.json();
        if (Array.isArray(evalData.records)) {
          const map: Record<string, any> = {};
          evalData.records.forEach((rec: any) => {
            map[rec.unidad_clave] = rec;
          });
          setRecordsByKey(map);
          if (evalData.records.length > 0) {
            isEnrolledNow = true;
            setEnrolled(true);
          }
        }
      }

      if (certRes.ok) {
        const certData = await certRes.json();
        if (certData.certificate?.folio) {
          setCertificate({ folio: certData.certificate.folio });
        }
      }

      const requestedView =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('view')
          : null;

      if (isEnrolledNow && requestedView !== 'overview') {
        setViewMode('classroom');
      } else if (requestedView === 'overview') {
        setViewMode('overview');
      }
    } catch {
      // silencioso
    }
  }, [slug, flatLessons, restoredLastUnit]);

  useEffect(() => {
    if (course) {
      loadStudentState();
    }
  }, [course, loadStudentState]);

  const activeItem = flatLessons[currentFlatIdx] || null;

  // Asegurar que el módulo activo esté abierto en el sidebar
  useEffect(() => {
    if (activeItem?.modId) {
      setSidebarOpenModules((prev) => ({ ...prev, [activeItem.modId]: true }));
    }
  }, [activeItem?.modId]);

  // Persistir última unidad y cargar comunidad
  useEffect(() => {
    if (!slug || !activeItem || viewMode !== 'classroom') return;
    const headers = getAuthHeaders();

    fetch(
      `/api/v1/cms/community?cursoSlug=${encodeURIComponent(
        slug
      )}&unidadClave=${encodeURIComponent(activeItem.unitKey)}`,
      { cache: 'no-store', headers }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setComments(Array.isArray(d.comments) ? d.comments : []);
        setPersonalNote(typeof d.note === 'string' ? d.note : '');
        setNoteSavedMsg(false);
      })
      .catch(() => {});

    if (headers.Authorization && (enrolled || isStaff)) {
      fetch('/api/v1/cms/enrollments', {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          curso_slug: slug,
          ultima_unidad_clave: activeItem.unitKey,
        }),
      }).catch(() => {});
    }
  }, [slug, activeItem, viewMode, enrolled, isStaff]);

  const isUnitAccredited = useCallback(
    (unitKey: string) => {
      const rec = recordsByKey[unitKey];
      return rec?.estado === 'completado' || rec?.estado === 'aprobado';
    },
    [recordsByKey]
  );

  const { totalPoints, earnedPoints, progressPercent, completedUnitsCount } = useMemo(() => {
    const total = flatLessons.reduce((acc, u) => acc + u.pesoPuntos, 0);
    let earned = 0;
    let doneCount = 0;
    flatLessons.forEach((u) => {
      if (isUnitAccredited(u.unitKey)) {
        earned += u.pesoPuntos;
        doneCount += 1;
      }
    });
    const pct = total > 0 ? Math.round((earned / total) * 100) : 0;
    return {
      totalPoints: total,
      earnedPoints: earned,
      progressPercent: pct,
      completedUnitsCount: doneCount,
    };
  }, [flatLessons, isUnitAccredited]);

  const courseGov = useMemo(
    () => (course ? resolveCourseGovernance(course) : resolveCourseGovernance({})),
    [course]
  );

  // Extraer primer bloque de video de la lección activa para mostrarlo en el Escenario Teatro 16:9
  const activeLessonBlocks = activeItem?.lesson.contenido_bloques || [];
  const heroVideoBlock =
    activeItem?.unitFormat === 'leccion'
      ? activeLessonBlocks.find((b) => b.type === 'video') || null
      : null;
  const heroVideoInfo = heroVideoBlock ? getVideoEmbedUrl(heroVideoBlock.mediaUrl || '') : null;
  const hasRealHeroVideo = Boolean(heroVideoBlock && heroVideoInfo && heroVideoInfo.kind !== 'empty');
  const videoSolvedKey = heroVideoBlock ? `video_done_${heroVideoBlock.id}` : '';
  const isHeroVideoWatched =
    !hasRealHeroVideo ||
    Boolean(videoSolvedKey && solvedBlocksMap[videoSolvedKey]) ||
    Boolean(activeItem && isUnitAccredited(activeItem.unitKey));

  const contentBlocksWithoutHeroVideo = heroVideoBlock
    ? activeLessonBlocks.filter((b) => b.id !== heroVideoBlock.id)
    : activeLessonBlocks;

  const requiredActivityBlocks = activeLessonBlocks.filter((b) =>
    [
      'quiz',
      'code_challenge',
      'fill_blank',
      'order_steps',
      'match_pairs',
      'decision_scenario',
      'image_hotspots',
    ].includes(b.type)
  );
  const solvedCountInActive = requiredActivityBlocks.filter((b) => solvedBlocksMap[b.id]).length;
  const allActivitiesSolved =
    requiredActivityBlocks.length === 0 ||
    solvedCountInActive >= requiredActivityBlocks.length;

  const canCompleteActiveLesson = isStaff || (allActivitiesSolved && isHeroVideoWatched);

  // Función auxiliar: ¿una unidad anterior tiene requisitos pendientes (video/actividades/examen)?
  const hasUnitStrictRequirements = useCallback((u: FlatLessonRef) => {
    if (u.unitFormat === 'examen' || u.unitFormat === 'laboratorio') return true;
    const blks = u.lesson.contenido_bloques || [];
    const hasVideo = blks.some((b) => b.type === 'video' && getVideoEmbedUrl(b.mediaUrl || '').kind !== 'empty');
    const hasAct = blks.some((b) =>
      [
        'quiz',
        'code_challenge',
        'fill_blank',
        'order_steps',
        'match_pairs',
        'decision_scenario',
        'image_hotspots',
      ].includes(b.type)
    );
    return hasVideo || hasAct;
  }, []);

  const isUnitSeqLocked = useCallback(
    (idx: number) => {
      if (isStaff || idx <= 0) return false;
      const target = flatLessons[idx];
      if (!target || isUnitAccredited(target.unitKey)) return false;
      // Si el curso tiene navegación secuencial O alguna unidad previa exige video/actividades, no permitir saltar adelante
      for (let i = 0; i < idx; i++) {
        const prev = flatLessons[i];
        if (!prev) continue;
        if (isUnitAccredited(prev.unitKey)) continue;
        if (courseGov.navegacion_secuencial || hasUnitStrictRequirements(prev)) {
          return true;
        }
      }
      return false;
    },
    [isStaff, courseGov.navegacion_secuencial, flatLessons, isUnitAccredited, hasUnitStrictRequirements]
  );

  const isPreviewLesson = useCallback(
    (flatIdx: number) => {
      const ref = flatLessons[flatIdx];
      if (!ref) return false;
      if (ref.lesson.configuracion_pagina?.vistaPreviaGratuita) return true;
      return flatIdx === 0 && ref.unitFormat === 'leccion';
    },
    [flatLessons]
  );

  const isNextDisabled = useMemo(() => {
    if (currentFlatIdx >= flatLessons.length - 1) return true;
    if (!enrolled && !isStaff && !isPreviewLesson(currentFlatIdx + 1)) return true;
    if (!activeItem || isStaff) return false;
    const nextUnit = flatLessons[currentFlatIdx + 1];
    if (nextUnit && isUnitAccredited(nextUnit.unitKey)) return false;
    if (activeItem.unitFormat === 'leccion') {
      if (!canCompleteActiveLesson && !isUnitAccredited(activeItem.unitKey)) return true;
      return false;
    }
    // Exámenes y laboratorios: exigir acreditación (o entrega pendiente de revisión en lab)
    const activeRec = recordsByKey[activeItem.unitKey];
    if (isUnitAccredited(activeItem.unitKey) || activeRec?.estado === 'pendiente_revision') {
      return false;
    }
    return true;
  }, [
    currentFlatIdx,
    flatLessons,
    enrolled,
    activeItem,
    isStaff,
    isPreviewLesson,
    canCompleteActiveLesson,
    isUnitAccredited,
    recordsByKey,
  ]);

  // Barra fina de progreso de lectura al hacer scroll en el aula
  useEffect(() => {
    if (viewMode !== 'classroom') return;
    const onScroll = () => {
      const doc = document.documentElement;
      const scrollTop = doc.scrollTop || document.body.scrollTop;
      const scrollHeight = doc.scrollHeight - doc.clientHeight;
      if (scrollHeight <= 40) {
        setReadingProgress(0);
        return;
      }
      setReadingProgress(Math.min(100, Math.max(0, Math.round((scrollTop / scrollHeight) * 100))));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [viewMode, currentFlatIdx, playerTab]);

  // Atajos de teclado Alt + ← / Alt + → para navegar entre clases
  useEffect(() => {
    if (viewMode !== 'classroom') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (!e.altKey) return;
      if (e.key === 'ArrowLeft' && currentFlatIdx > 0) {
        e.preventDefault();
        setCurrentFlatIdx((i) => Math.max(0, i - 1));
        setPlayerTab('notes_content');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (e.key === 'ArrowRight' && !isNextDisabled && currentFlatIdx < flatLessons.length - 1) {
        e.preventDefault();
        setCurrentFlatIdx((i) => Math.min(flatLessons.length - 1, i + 1));
        setPlayerTab('notes_content');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, currentFlatIdx, flatLessons.length, isNextDisabled]);

  const handleMarkBlockSolved = useCallback(
    (blkId: string) => {
      setSolvedBlocksMap((prev) => {
        if (prev[blkId]) return prev;
        const next = { ...prev, [blkId]: true };
        if (slug && getAuthHeaders().Authorization) {
          fetch('/api/v1/cms/enrollments', {
            method: 'PATCH',
            headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              curso_slug: slug,
              bloques_resueltos: { [blkId]: true },
            }),
          }).catch(() => {});
        }
        return next;
      });
    },
    [slug]
  );

  const saveEvaluationRecord = async (
    item: FlatLessonRef,
    estado: 'completado' | 'aprobado' | 'reprobado' | 'pendiente_revision' | 'no_completado',
    calificacion = 100,
    payload_entrega: any = {}
  ): Promise<ServerExamResult | null> => {
    const nombre = userSession?.nombre || userSession?.username || 'Estudiante';
    const wasAccredited = isUnitAccredited(item.unitKey);

    if (item.unitFormat === 'leccion') {
      setRecordsByKey((prev) => {
        const next = { ...prev };
        if (estado === 'no_completado') {
          delete next[item.unitKey];
        } else {
          next[item.unitKey] = {
            ...(next[item.unitKey] || {}),
            unidad_clave: item.unitKey,
            estado,
            calificacion,
            puntos_peso: item.pesoPuntos,
            puntos_obtenidos: estado === 'completado' ? item.pesoPuntos : 0,
            intentos: Number(next[item.unitKey]?.intentos || 0) + 1,
            payload_entrega,
          };
        }
        return next;
      });
    }

    try {
      const res = await fetch('/api/v1/cms/evaluations', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          curso_slug: slug,
          curso_titulo: course?.titulo || slug,
          unidad_clave: item.unitKey,
          unidad_titulo: item.lesson.titulo,
          tipo_unidad: item.unitFormat,
          usuario_nombre: nombre,
          estado,
          calificacion,
          puntos_peso: item.pesoPuntos,
          payload_entrega,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { score: 0, passed: false, error: data.detail || 'No se pudo calificar la entrega.' };
      }
      if (data.record) {
        setRecordsByKey((prev) => ({
          ...prev,
          [item.unitKey]: data.record,
        }));
      }
      if (!wasAccredited && (data.passed || estado === 'completado')) {
        triggerToast(`+${item.pesoPuntos} XP ganados`, `Completaste "${item.lesson.titulo}"`);
      }
      return {
        score: Number(data.score ?? calificacion),
        passed: Boolean(data.passed),
        review: data.review,
      };
    } catch {
      return { score: 0, passed: false, error: 'Error de red al conectar con el servidor.' };
    }
  };

  const toggleLessonComplete = async (item: FlatLessonRef) => {
    if (isUnitAccredited(item.unitKey)) {
      await saveEvaluationRecord(item, 'no_completado');
    } else {
      await saveEvaluationRecord(item, 'completado', 100);
    }
  };

  const handleEnroll = async () => {
    if (!userSession) {
      router.push('/');
      return;
    }
    setEnrolling(true);
    setEnrollError(null);
    try {
      const res = await fetch('/api/v1/cms/enrollments', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          curso_slug: slug,
          usuario_nombre: userSession.nombre || userSession.username,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEnrollError(data.detail || 'No fue posible inscribirte en este curso.');
        return;
      }
      setEnrolled(true);
      setViewMode('classroom');
      triggerToast('¡Inscripción confirmada!', `Bienvenido a ${course?.titulo || 'tu curso'}`);
    } catch {
      setEnrollError('Error de conexión al registrar tu inscripción.');
    } finally {
      setEnrolling(false);
    }
  };

  const handleVerifyPin = async () => {
    if (!pinInput.trim()) return;
    setPinChecking(true);
    setPinError(null);
    try {
      const res = await fetch('/api/v1/cms/courses/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, pin: pinInput.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.valid) {
        localStorage.setItem(`cp_pin_unlocked_${slug}`, '1');
        setPinUnlocked(true);
      } else {
        setPinError(data.detail || 'Código incorrecto. Verifica con tu instructor.');
      }
    } catch {
      setPinError('Error de conexión al validar el PIN.');
    } finally {
      setPinChecking(false);
    }
  };

  const handleIssueCertificate = async () => {
    if (certificate?.folio) {
      router.push(`/certificados/${certificate.folio}`);
      return;
    }
    setIssuingCert(true);
    setCertError(null);
    try {
      const res = await fetch('/api/v1/cms/certificates', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          curso_slug: slug,
          usuario_nombre: userSession?.nombre || userSession?.username,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCertError(data.detail || 'Aún no cumples los requisitos para emitir el certificado.');
        return;
      }
      if (data.certificate?.folio) {
        setCertificate({ folio: data.certificate.folio });
        router.push(`/certificados/${data.certificate.folio}`);
      }
    } catch {
      setCertError('Error de red al emitir el certificado.');
    } finally {
      setIssuingCert(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem || !newComment.trim()) return;
    setPostingComment(true);
    try {
      const res = await fetch('/api/v1/cms/community', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          type: 'comment',
          curso_slug: slug,
          unidad_clave: activeItem.unitKey,
          contenido: newComment.trim(),
          usuario_nombre: userSession?.nombre || userSession?.username,
        }),
      });
      const data = await res.json();
      if (res.ok && data.comment) {
        setComments((prev) => [...prev, data.comment]);
        setNewComment('');
      }
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      const res = await fetch(`/api/v1/cms/community?id=${encodeURIComponent(commentId)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        setComments((prev) => prev.filter((c) => c.id !== commentId));
      }
    } catch {
      // ignore
    }
  };

  const handleSaveNote = async () => {
    if (!activeItem) return;
    setSavingNote(true);
    setNoteSavedMsg(false);
    try {
      const res = await fetch('/api/v1/cms/community', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          type: 'note',
          curso_slug: slug,
          unidad_clave: activeItem.unitKey,
          contenido: personalNote,
        }),
      });
      if (res.ok) {
        setNoteSavedMsg(true);
        setTimeout(() => setNoteSavedMsg(false), 2500);
      }
    } finally {
      setSavingNote(false);
    }
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingReview(true);
    setReviewSavedMsg(false);
    try {
      const res = await fetch('/api/v1/cms/community', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          type: 'review',
          curso_slug: slug,
          calificacion: myRating,
          contenido: myReviewText.trim(),
          usuario_nombre: userSession?.nombre || userSession?.username,
        }),
      });
      const data = await res.json();
      if (res.ok && data.review) {
        setReviewSavedMsg(true);
        setReviews((prev) => {
          const others = prev.filter(
            (r) =>
              r.usuario_correo.toLowerCase() !==
              (userSession?.correo || '').toLowerCase()
          );
          const next = [data.review, ...others];
          const avg =
            next.reduce((s, r) => s + Number(r.calificacion || 0), 0) / next.length;
          setAvgRating(Number(avg.toFixed(1)));
          return next;
        });
        setTimeout(() => setReviewSavedMsg(false), 2500);
      }
    } finally {
      setSavingReview(false);
    }
  };

  const handleToggleBookmark = useCallback(
    (unitKey: string) => {
      setBookmarkedUnits((prev) => {
        const exists = prev.includes(unitKey);
        const next = exists ? prev.filter((k) => k !== unitKey) : [...prev, unitKey];
        if (slug && getAuthHeaders().Authorization) {
          fetch('/api/v1/cms/enrollments', {
            method: 'PATCH',
            headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              curso_slug: slug,
              marcadores_unidades: next,
            }),
          }).catch(() => {});
        }
        return next;
      });
    },
    [slug]
  );

  const syncVideoTimeToCloud = useCallback(
    (unitKey: string, seconds: number, force = false) => {
      if (!slug || !unitKey) return;
      const cleanSec = Math.floor(seconds);
      if (cleanSec < 2) return;
      setVideoTimesMap((prev) => ({ ...prev, [unitKey]: cleanSec }));
      const now = Date.now();
      if (!force && now - lastVideoCloudSyncRef.current < 12000) return;
      lastVideoCloudSyncRef.current = now;
      if (getAuthHeaders().Authorization) {
        fetch('/api/v1/cms/enrollments', {
          method: 'PATCH',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            curso_slug: slug,
            tiempos_video: { [unitKey]: cleanSec },
          }),
        }).catch(() => {});
      }
    },
    [slug]
  );

  const handleExportCourseNotes = async (mode: 'markdown' | 'print') => {
    if (!course || !slug) return;
    setExportingNotes(true);
    try {
      const res = await fetch(
        `/api/v1/cms/community?cursoSlug=${encodeURIComponent(slug)}&allNotes=true`,
        { cache: 'no-store', headers: getAuthHeaders() }
      );
      const data = res.ok ? await res.json() : { notes: [] };
      const notesMap: Record<string, string> = {};
      (data.notes || []).forEach((n: any) => {
        if (n.unidad_clave && n.contenido) notesMap[n.unidad_clave] = String(n.contenido);
      });
      const activeUnitKey = flatLessons[currentFlatIdx]?.unitKey;
      if (activeUnitKey && personalNote.trim()) {
        notesMap[activeUnitKey] = personalNote.trim();
      }

      const entries = flatLessons
        .map((f) => ({
          modTitle: f.modTitle,
          lessonTitle: f.lesson.titulo,
          content: (notesMap[f.unitKey] || '').trim(),
        }))
        .filter((e) => e.content.length > 0);

      if (entries.length === 0) {
        triggerToast('Sin apuntes todavía', 'Guarda al menos una nota en cualquier clase para exportar.');
        return;
      }

      if (mode === 'markdown') {
        const mdLines = [
          `# Apuntes — ${course.titulo}`,
          `Fecha de exportación: ${new Date().toLocaleDateString('es-MX')}`,
          '',
          ...entries.flatMap((e) => [
            `## ${e.lessonTitle}`,
            `*${e.modTitle}*`,
            '',
            e.content,
            '',
            '---',
            '',
          ]),
        ];
        const blob = new Blob([mdLines.join('\n')], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `apuntes-${course.slug || 'curso'}.md`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        const win = window.open('', '_blank', 'width=860,height=720');
        if (!win) return;
        const escapeHtml = (s: string) =>
          s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        win.document.write(`
          <!doctype html>
          <html lang="es">
            <head>
              <meta charset="utf-8" />
              <title>Apuntes — ${escapeHtml(course.titulo)}</title>
              <style>
                body { font-family: Georgia, serif; color: #0f172a; max-width: 740px; margin: 40px auto; padding: 0 24px; line-height: 1.7; }
                h1 { font-family: system-ui, sans-serif; font-size: 24px; border-bottom: 2px solid #e2e8f0; padding-bottom: 12px; }
                h2 { font-family: system-ui, sans-serif; font-size: 17px; margin: 28px 0 4px; color: #1e293b; }
                .mod { font-family: system-ui, sans-serif; font-size: 12px; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 10px; }
                .note { white-space: pre-wrap; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; font-size: 14px; }
              </style>
            </head>
            <body>
              <h1>Apuntes: ${escapeHtml(course.titulo)}</h1>
              ${entries
                .map(
                  (e) =>
                    `<h2>${escapeHtml(e.lessonTitle)}</h2><div class="mod">${escapeHtml(e.modTitle)}</div><div class="note">${escapeHtml(e.content)}</div>`
                )
                .join('')}
              <script>window.onload = () => window.print();</script>
            </body>
          </html>
        `);
        win.document.close();
      }
    } finally {
      setExportingNotes(false);
    }
  };

  const isBlockedByState =
    !isStaff &&
    ['borrador', 'pausado', 'proximamente', 'archivado'].includes(courseGov.estado_curso);
  const needsPin =
    !isStaff && courseGov.requiere_codigo_acceso && !pinUnlocked && viewMode === 'classroom';
  const isClosedForNew = !isStaff && !courseGov.inscripciones_abiertas && !enrolled;
  const canEarnCert =
    courseGov.otorga_certificado &&
    (progressPercent >= courseGov.porcentaje_minimo_certificado || Boolean(certificate));

  const totalLabsInCourse = flatLessons.filter((u) => u.unitFormat === 'laboratorio').length;
  const totalExamsInCourse = flatLessons.filter((u) => u.unitFormat === 'examen').length;
  const totalDurationMins = flatLessons.reduce(
    (s, u) => s + Number(u.lesson.duracion_estimada_minutos || 10),
    0
  );

  // Construir lista de "Lo que aprenderás" con base en módulos y etiquetas del curso
  const learningOutcomes = useMemo(() => {
    if (!course) return [];
    const items: string[] = [];
    course.modulos.forEach((m) => {
      const clean = m.titulo.replace(/^M[óo]dulo\s*\d+\s*[:.-]?\s*/i, '').trim();
      if (clean) items.push(`Dominar ${clean} con ejercicios aplicados.`);
    });
    if (totalLabsInCourse > 0) {
      items.push(`Resolver ${totalLabsInCourse} laboratorio(s) práctico(s) en sandbox.`);
    }
    if (courseGov.otorga_certificado) {
      items.push('Obtener un certificado oficial verificable con código QR.');
    }
    return items.slice(0, 6);
  }, [course, totalLabsInCourse, courseGov.otorga_certificado]);

  // Temporizador real de visualización para embeds externos sin API (Vimeo / Loom / Drive)
  useEffect(() => {
    if (
      viewMode !== 'classroom' ||
      !hasRealHeroVideo ||
      isHeroVideoWatched ||
      !heroVideoInfo ||
      heroVideoInfo.kind !== 'iframe'
    ) {
      return;
    }
    const ytId = extractYouTubeVideoId(heroVideoInfo.src);
    if (ytId) return; // YouTube usa TrackedYouTubePlayer con API oficial

    const targetSecs = Math.min(
      Math.max(30, (activeItem?.lesson.duracion_estimada_minutos || 2) * 20),
      150
    );
    let watched = 0;
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      watched += 1;
      const pct = Math.min(100, Math.round((watched / targetSecs) * 100));
      setVideoWatchPct(pct);
      if (watched >= targetSecs && videoSolvedKey) {
        clearInterval(timer);
        handleMarkBlockSolved(videoSolvedKey);
        triggerToast('Video completado', 'Ya desbloqueaste el requisito de video de esta clase.');
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [
    viewMode,
    hasRealHeroVideo,
    isHeroVideoWatched,
    heroVideoInfo,
    activeItem,
    videoSolvedKey,
    handleMarkBlockSolved,
    triggerToast,
  ]);

  const showSkipBlockedNotice = useCallback(() => {
    setVideoSkipWarning('Completa el video sin adelantar para desbloquear la siguiente clase.');
    setTimeout(() => setVideoSkipWarning(null), 3500);
  }, []);

  const handleHeroVideoCompleted = useCallback(() => {
    if (!videoSolvedKey || isHeroVideoWatched) return;
    setVideoWatchPct(100);
    handleMarkBlockSolved(videoSolvedKey);
    triggerToast('Video completado', 'Requisito de video acreditado en esta lección.');
  }, [videoSolvedKey, isHeroVideoWatched, handleMarkBlockSolved, triggerToast]);

  // =========================================================
  // RENDER: CARGANDO (SKELETON)
  // =========================================================
  if (loading) {
    return (
      <DashboardComponent allowPublic lightNavbar={academyTheme === 'light'}>
        <div className="ac-page-bg" data-academy-theme={academyTheme}>
          <div className="ac-landing-hero">
            <div className="ac-landing-grid">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div className="ac-skeleton" style={{ height: 14, width: 180 }} />
                <div className="ac-skeleton" style={{ height: 42, width: '85%' }} />
                <div className="ac-skeleton" style={{ height: 18, width: '95%' }} />
                <div className="ac-skeleton" style={{ height: 18, width: '75%' }} />
              </div>
              <div
                style={{
                  background: 'var(--ac-surface)',
                  border: '1px solid var(--ac-border)',
                  borderRadius: '18px',
                  overflow: 'hidden',
                }}
              >
                <div className="ac-skeleton" style={{ aspectRatio: '16/9', borderRadius: 0 }} />
                <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div className="ac-skeleton" style={{ height: 42, width: '100%' }} />
                  <div className="ac-skeleton" style={{ height: 14, width: '75%' }} />
                  <div className="ac-skeleton" style={{ height: 14, width: '60%' }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </DashboardComponent>
    );
  }

  // =========================================================
  // RENDER: NO ENCONTRADO
  // =========================================================
  if (notFound || !course) {
    return (
      <DashboardComponent allowPublic lightNavbar={academyTheme === 'light'}>
        <div className="ac-page-bg" data-academy-theme={academyTheme}>
          <div className="ac-container" style={{ textAlign: 'center', paddingTop: '6rem' }}>
            <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '2rem', marginBottom: '0.75rem' }}>
              Curso no encontrado
            </h2>
            <p style={{ color: '#94a3b8', marginBottom: '1.5rem' }}>
              El curso solicitado no existe o ya no está disponible.
            </p>
            <Link href="/cursos" className="ac-btn-primary">
              <ArrowLeft size={16} /> Volver al Catálogo
            </Link>
          </div>
        </div>
      </DashboardComponent>
    );
  }

  // =========================================================
  // RENDER: BLOQUEADO POR ESTADO (PRÓXIMAMENTE / PAUSADO / BORRADOR)
  // =========================================================
  if (isBlockedByState) {
    return (
      <DashboardComponent allowPublic lightNavbar={academyTheme === 'light'}>
        <div className="ac-page-bg" data-academy-theme={academyTheme}>
          <div className="ac-container" style={{ maxWidth: 680, paddingTop: '5rem', textAlign: 'center' }}>
            <div
              style={{
                background: 'var(--ac-surface)',
                border: '1px solid var(--ac-border)',
                borderRadius: '20px',
                padding: '2.75rem 2rem',
              }}
            >
              <Lock size={34} color="#a78bfa" style={{ marginBottom: '0.85rem' }} />
              <div className="ac-kicker" style={{ justifyContent: 'center' }}>
                {courseGov.estado_curso === 'proximamente'
                  ? 'Lanzamiento Próximamente'
                  : courseGov.estado_curso === 'pausado'
                    ? 'Curso en Mantenimiento'
                    : 'Acceso Restringido'}
              </div>
              <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '1.9rem', margin: '0 0 0.7rem' }}>
                {course.titulo}
              </h2>
              <p style={{ color: '#94a3b8', lineHeight: 1.65, margin: '0 auto 1.5rem' }}>
                {courseGov.estado_curso === 'pausado'
                  ? courseGov.mensaje_pausa
                  : courseGov.estado_curso === 'proximamente'
                    ? `${course.descripcion} — Este curso abrirá acceso muy pronto.`
                    : 'Este curso está actualmente en modo borrador o archivado.'}
              </p>

              {courseGov.estado_curso === 'proximamente' && course.modulos.length > 0 && (
                <div
                  style={{
                    textAlign: 'left',
                    background: 'var(--ac-bg)',
                    border: '1px solid var(--ac-border)',
                    borderRadius: '14px',
                    padding: '1.1rem 1.25rem',
                    marginBottom: '1.5rem',
                  }}
                >
                  <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#a78bfa', marginBottom: '0.5rem' }}>
                    ADELANTO DEL TEMARIO ({course.modulos.length} MÓDULOS)
                  </div>
                  {course.modulos.map((m) => (
                    <div key={m.id} style={{ fontSize: '0.86rem', color: '#cbd5e1', padding: '0.25rem 0' }}>
                      • {m.titulo} ({m.lecciones.length} clases)
                    </div>
                  ))}
                </div>
              )}

              <Link href="/cursos" className="ac-btn-primary">
                <ArrowLeft size={16} /> Explorar Cursos Activos
              </Link>
            </div>
          </div>
        </div>
      </DashboardComponent>
    );
  }

  // =========================================================
  // RENDER: FICHA DEL CURSO (LANDING TIPO COURSERA / UDEMY / PLATZI)
  // =========================================================
  if (viewMode === 'overview' || (!enrolled && !isStaff && !previewModeActive)) {
    return (
      <DashboardComponent allowPublic lightNavbar={academyTheme === 'light'}>
        <div className="ac-page-bg" data-academy-theme={academyTheme}>
          {/* HERO DE FICHA */}
          <section className="ac-landing-hero">
            <div className="ac-landing-grid">
              {/* Columna Izquierda Hero */}
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontSize: '0.8rem',
                    color: '#94a3b8',
                    marginBottom: '1rem',
                  }}
                >
                  <Link href="/cursos" style={{ color: '#a78bfa', textDecoration: 'none', fontWeight: 600 }}>
                    Cursos
                  </Link>
                  <span>/</span>
                  <span>{course.categoria || 'Desarrollo de Software'}</span>
                </div>

                <h1
                  style={{
                    fontFamily: "'Outfit', sans-serif",
                    fontSize: 'clamp(1.95rem, 3.8vw, 2.7rem)',
                    fontWeight: 700,
                    letterSpacing: '-0.025em',
                    lineHeight: 1.15,
                    margin: '0 0 1rem',
                    color: 'var(--ac-heading)',
                  }}
                >
                  {course.titulo}
                </h1>

                <p
                  style={{
                    fontSize: '1.02rem',
                    lineHeight: 1.68,
                    color: 'var(--ac-prose)',
                    margin: '0 0 1.4rem',
                    maxWidth: 650,
                  }}
                >
                  {course.descripcion}
                </p>

                {/* Metadatos clave en 1 fila */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '1.1rem',
                    fontSize: '0.85rem',
                    color: '#cbd5e1',
                    marginBottom: '1.5rem',
                  }}
                >
                  {reviews.length > 0 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: '#fbbf24', fontWeight: 700 }}>
                      <Star size={15} fill="#fbbf24" color="#fbbf24" />
                      {avgRating.toFixed(1)}
                      <span style={{ color: '#94a3b8', fontWeight: 400 }}>({reviews.length} reseñas)</span>
                    </span>
                  )}
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Users size={15} color="#94a3b8" /> {course.total_inscritos || 0} estudiantes
                  </span>
                  <span
                    style={{
                      padding: '0.2rem 0.65rem',
                      borderRadius: '999px',
                      background: 'rgba(255,255,255,0.06)',
                      border: '1px solid var(--ac-border)',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      textTransform: 'capitalize',
                    }}
                  >
                    Nivel {course.nivel || 'intermedio'}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Clock size={15} color="#94a3b8" />
                    {courseGov.horas_curriculares > 0
                      ? `${courseGov.horas_curriculares} horas`
                      : `${Math.max(1, Math.round(totalDurationMins / 60))}h estimadas`}
                  </span>
                </div>

                {/* Mini fila de instructor */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                  {courseGov.instructor_avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={courseGov.instructor_avatar_url}
                      alt={courseGov.instructor_nombre}
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: '999px',
                        objectFit: 'cover',
                        border: '1px solid var(--ac-border-strong)',
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <span className="ac-avatar" style={{ width: 36, height: 36, fontSize: '0.78rem' }}>
                      {getInitials(courseGov.instructor_nombre)}
                    </span>
                  )}
                  <div>
                    <div style={{ fontSize: '0.86rem', color: 'var(--ac-heading)', fontWeight: 600 }}>
                      Impartido por {courseGov.instructor_nombre}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--ac-muted)' }}>
                      {courseGov.instructor_rol}
                    </div>
                  </div>
                </div>
              </div>

              {/* TARJETA FLOTANTE STICKY A LA DERECHA (ESTILO UDEMY / COURSERA) */}
              <aside className="ac-landing-sticky">
                <div style={{ position: 'relative', aspectRatio: '16 / 9', background: '#111420', overflow: 'hidden' }}>
                  {course.imagen_portada_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={course.imagen_portada_url}
                      alt={course.titulo}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        background:
                          'radial-gradient(circle at 75% 25%, rgba(139, 92, 246, 0.35), transparent 60%), #101321',
                      }}
                    />
                  )}
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'linear-gradient(180deg, transparent 25%, rgba(7,8,13,0.75) 100%)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.5rem',
                    }}
                  >
                    <div
                      style={{
                        width: 54,
                        height: 54,
                        borderRadius: '999px',
                        background: 'rgba(124, 58, 237, 0.92)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 10px 30px rgba(124, 58, 237, 0.5)',
                      }}
                    >
                      <Play size={22} fill="#ffffff" color="#ffffff" style={{ marginLeft: 3 }} />
                    </div>
                    <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#e2e8f0' }}>
                      {flatLessons.length} unidades • {totalPoints} XP
                    </span>
                  </div>
                </div>

                <div style={{ padding: '1.35rem' }}>
                  {enrollError && (
                    <div
                      style={{
                        marginBottom: '0.9rem',
                        padding: '0.7rem 0.9rem',
                        borderRadius: '10px',
                        background: 'rgba(239, 68, 68, 0.14)',
                        border: '1px solid rgba(239, 68, 68, 0.4)',
                        color: '#fca5a5',
                        fontSize: '0.82rem',
                      }}
                    >
                      {enrollError}
                    </div>
                  )}

                  {isClosedForNew ? (
                    <div
                      style={{
                        padding: '0.85rem 1rem',
                        borderRadius: '11px',
                        background: 'rgba(239, 68, 68, 0.12)',
                        border: '1px solid rgba(239, 68, 68, 0.35)',
                        color: '#fca5a5',
                        fontSize: '0.84rem',
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        marginBottom: '1rem',
                      }}
                    >
                      <Lock size={16} /> Inscripciones cerradas (Cupo lleno)
                    </div>
                  ) : !userSession ? (
                    <Link href="/" className="ac-btn-primary" style={{ width: '100%', padding: '0.88rem', marginBottom: '1rem' }}>
                      <LogIn size={16} /> Inicia sesión para empezar
                    </Link>
                  ) : enrolled || isStaff ? (
                    <button
                      type="button"
                      onClick={() => setViewMode('classroom')}
                      className="ac-btn-primary"
                      style={{ width: '100%', padding: '0.88rem', marginBottom: '1rem' }}
                    >
                      <Play size={16} />
                      {enrolled ? `Continuar Curso (${progressPercent}%)` : 'Entrar al Aula (Staff)'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={enrolling}
                      onClick={handleEnroll}
                      className="ac-btn-primary"
                      style={{ width: '100%', padding: '0.88rem', marginBottom: '1rem' }}
                    >
                      <Sparkles size={16} />
                      {enrolling ? 'Inscribiendo...' : 'Inscribirme y Empezar Gratis'}
                    </button>
                  )}

                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#ffffff', marginBottom: '0.65rem' }}>
                    Este curso incluye:
                  </div>
                  <ul
                    style={{
                      listStyle: 'none',
                      padding: 0,
                      margin: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.55rem',
                      fontSize: '0.82rem',
                      color: '#94a3b8',
                    }}
                  >
                    <li style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                      <Layers size={14} color="#a78bfa" /> {course.modulos.length} módulos y {flatLessons.length} clases
                    </li>
                    {totalLabsInCourse > 0 && (
                      <li style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                        <FlaskConical size={14} color="#38bdf8" /> {totalLabsInCourse} laboratorio(s) práctico(s) en sandbox
                      </li>
                    )}
                    {totalExamsInCourse > 0 && (
                      <li style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                        <FileQuestion size={14} color="#c084fc" /> {totalExamsInCourse} examen(es) con calificación automática
                      </li>
                    )}
                    {courseGov.otorga_certificado && (
                      <li style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                        <Award size={14} color="#10b981" /> Certificado verificable con QR ({courseGov.porcentaje_minimo_certificado}% mín.)
                      </li>
                    )}
                    <li style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                      <Clock size={14} color="#94a3b8" /> Acceso 24/7 a tu propio ritmo
                    </li>
                  </ul>
                </div>
              </aside>
            </div>
          </section>

          {/* CUERPO EDITORIAL DE LA FICHA */}
          <div className="ac-landing-grid" style={{ paddingTop: '2.5rem', paddingBottom: '4.5rem' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2.25rem' }}>
              {/* LO QUE APRENDERÁS */}
              {learningOutcomes.length > 0 && (
                <section
                  style={{
                    background: 'var(--ac-surface)',
                    border: '1px solid var(--ac-border)',
                    borderRadius: '16px',
                    padding: '1.6rem 1.75rem',
                  }}
                >
                  <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '1.35rem', margin: '0 0 1.1rem' }}>
                    Lo que aprenderás
                  </h2>
                  <div className="ac-learn-grid">
                    {learningOutcomes.map((item, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem', fontSize: '0.88rem', color: '#cbd5e1', lineHeight: 1.55 }}>
                        <Check size={16} color="#10b981" style={{ marginTop: 3, flexShrink: 0 }} />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* PROYECTO FINAL DEL PROGRAMA */}
              {courseGov.proyecto_final && (
                <section
                  style={{
                    background: 'var(--ac-surface)',
                    border: '1px solid var(--ac-border)',
                    borderLeft: '3px solid var(--ac-accent)',
                    borderRadius: '14px',
                    padding: '1.45rem 1.65rem',
                  }}
                >
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ac-accent)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.35rem' }}>
                    Proyecto entregable
                  </div>
                  <h2 style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '1.22rem', fontWeight: 700, margin: '0 0 0.5rem', color: 'var(--ac-heading)' }}>
                    Lo que construirás al finalizar
                  </h2>
                  <p style={{ margin: 0, color: 'var(--ac-prose)', fontSize: '0.92rem', lineHeight: 1.68 }}>
                    {courseGov.proyecto_final}
                  </p>
                </section>
              )}

              {/* REQUISITOS PREVIOS */}
              {courseGov.requisitos_previos && (
                <section>
                  <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '1.35rem', margin: '0 0 0.75rem' }}>
                    Requisitos previos
                  </h2>
                  <p style={{ margin: 0, color: '#cbd5e1', fontSize: '0.92rem', lineHeight: 1.65 }}>
                    {courseGov.requisitos_previos}
                  </p>
                </section>
              )}

              {/* TEMARIO ACORDEÓN */}
              <section>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '1.35rem', margin: 0 }}>
                    Contenido del curso
                  </h2>
                  <span style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
                    {course.modulos.length} módulos · {flatLessons.length} unidades · {totalDurationMins} min totales
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {course.modulos.map((mod, mIdx) => {
                    const open = Boolean(expandedModules[mod.id]);
                    const modMins = mod.lecciones.reduce(
                      (s, l) => s + Number(l.duracion_estimada_minutos || 10),
                      0
                    );
                    return (
                      <div
                        key={mod.id}
                        style={{
                          background: 'var(--ac-surface)',
                          border: '1px solid var(--ac-border)',
                          borderRadius: '14px',
                          overflow: 'hidden',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedModules((prev) => ({ ...prev, [mod.id]: !open }))
                          }
                          style={{
                            width: '100%',
                            padding: '1rem 1.25rem',
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--ac-heading)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '1rem',
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                            {open ? <ChevronUp size={16} color="var(--ac-muted)" /> : <ChevronDown size={16} color="var(--ac-muted)" />}
                            <div>
                              <div style={{ fontSize: '0.7rem', color: 'var(--ac-accent)', fontWeight: 700, textTransform: 'uppercase' }}>
                                Módulo {mIdx + 1}
                              </div>
                              <div style={{ fontWeight: 600, fontSize: '0.96rem', color: 'var(--ac-heading)' }}>{mod.titulo}</div>
                            </div>
                          </div>
                          <span style={{ fontSize: '0.78rem', color: 'var(--ac-muted)', whiteSpace: 'nowrap' }}>
                            {mod.lecciones.length} clases · {modMins} min
                          </span>
                        </button>

                        {open && (
                          <div style={{ borderTop: '1px solid var(--ac-border)', padding: '0.5rem 1.25rem 0.85rem' }}>
                            {mod.lecciones.map((lec, lIdx) => {
                              const fmt = lec.formato_unidad || (lec.tipo === 'examen' ? 'examen' : 'leccion');
                              const fIdx = flatLessons.findIndex((f) => f.modIdx === mIdx && f.lecIdx === lIdx);
                              const canPreview = fIdx >= 0 && isPreviewLesson(fIdx);
                              return (
                                <div
                                  key={lec.id}
                                  style={{
                                    padding: '0.58rem 0',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: '0.75rem',
                                    fontSize: '0.86rem',
                                    color: 'var(--ac-prose)',
                                    borderBottom: '1px solid var(--ac-border)',
                                  }}
                                >
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                                    {fmt === 'laboratorio' ? (
                                      <FlaskConical size={14} color="#0284c7" />
                                    ) : fmt === 'examen' ? (
                                      <FileQuestion size={14} color="var(--ac-accent)" />
                                    ) : lec.tipo === 'video' ? (
                                      <Video size={14} color="var(--ac-accent)" />
                                    ) : (
                                      <FileText size={14} color="var(--ac-muted)" />
                                    )}
                                    {lec.titulo}
                                  </span>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexShrink: 0 }}>
                                    {canPreview && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPreviewModeActive(true);
                                          setCurrentFlatIdx(fIdx);
                                          setViewMode('classroom');
                                          setPlayerTab('notes_content');
                                          window.scrollTo({ top: 0, behavior: 'smooth' });
                                        }}
                                        style={{
                                          padding: '0.2rem 0.6rem',
                                          borderRadius: '999px',
                                          border: '1px solid var(--ac-accent)',
                                          background: 'var(--ac-accent-soft)',
                                          color: 'var(--ac-accent)',
                                          fontSize: '0.72rem',
                                          fontWeight: 700,
                                          cursor: 'pointer',
                                        }}
                                      >
                                        Vista previa gratis
                                      </button>
                                    )}
                                    <span style={{ fontSize: '0.76rem', color: 'var(--ac-muted)', whiteSpace: 'nowrap' }}>
                                      {lec.duracion_estimada_minutos || 10} min
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* INSTRUCTOR */}
              <section
                style={{
                  background: 'var(--ac-surface)',
                  border: '1px solid var(--ac-border)',
                  borderRadius: '16px',
                  padding: '1.5rem 1.65rem',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '1.2rem',
                  flexWrap: 'wrap',
                }}
              >
                {courseGov.instructor_avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={courseGov.instructor_avatar_url}
                    alt={courseGov.instructor_nombre}
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: '999px',
                      objectFit: 'cover',
                      border: '1px solid var(--ac-border-strong)',
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <span className="ac-avatar ac-avatar-lg">
                    {getInitials(courseGov.instructor_nombre)}
                  </span>
                )}
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ac-accent)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    Instructor del programa
                  </div>
                  <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '1.2rem', fontWeight: 700, color: 'var(--ac-heading)', marginTop: '0.15rem' }}>
                    {courseGov.instructor_nombre}
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--ac-muted)', marginBottom: courseGov.instructor_bio ? '0.6rem' : 0 }}>
                    {courseGov.instructor_rol} · CodePulse Academy
                  </div>
                  {courseGov.instructor_bio && (
                    <p style={{ margin: '0 0 0.7rem', fontSize: '0.88rem', color: 'var(--ac-prose)', lineHeight: 1.62 }}>
                      {courseGov.instructor_bio}
                    </p>
                  )}
                  {courseGov.instructor_linkedin && (
                    <a
                      href={courseGov.instructor_linkedin}
                      target="_blank"
                      rel="noreferrer"
                      className="ac-btn-ghost"
                      style={{ padding: '0.38rem 0.75rem', fontSize: '0.76rem' }}
                    >
                      Perfil profesional <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </section>

              {/* RESEÑAS */}
              <section>
                <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '1.35rem', margin: '0 0 1rem' }}>
                  Opiniones de estudiantes ({reviews.length})
                </h2>
                {reviews.length === 0 ? (
                  <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>
                    Todavía no hay reseñas. ¡Inscríbete y comparte tu opinión!
                  </p>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.85rem' }}>
                    {reviews.slice(0, 6).map((rev) => (
                      <div
                        key={rev.id}
                        style={{
                          background: 'var(--ac-surface)',
                          border: '1px solid var(--ac-border)',
                          borderRadius: '14px',
                          padding: '1.1rem 1.2rem',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span className="ac-avatar">{getInitials(rev.usuario_nombre)}</span>
                            <strong style={{ fontSize: '0.85rem', color: '#ffffff' }}>{rev.usuario_nombre}</strong>
                          </div>
                          <span style={{ display: 'inline-flex', gap: 2 }}>
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                size={12}
                                fill={n <= rev.calificacion ? '#fbbf24' : 'transparent'}
                                color={n <= rev.calificacion ? '#fbbf24' : '#475569'}
                              />
                            ))}
                          </span>
                        </div>
                        {rev.comentario && (
                          <p style={{ margin: 0, color: '#cbd5e1', fontSize: '0.85rem', lineHeight: 1.55 }}>
                            {rev.comentario}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <div />
          </div>
        </div>
      </DashboardComponent>
    );
  }

  // =========================================================
  // RENDER: BLOQUEO DE PIN (VERIFICADO EN SERVIDOR)
  // =========================================================
  if (needsPin) {
    return (
      <DashboardComponent allowPublic>
        <div className="ac-page-bg">
          <div className="ac-container" style={{ maxWidth: 460, paddingTop: '5.5rem', textAlign: 'center' }}>
            <div
              style={{
                background: 'var(--ac-surface)',
                border: '1px solid var(--ac-border-strong)',
                borderRadius: '20px',
                padding: '2.4rem 1.8rem',
              }}
            >
              <Lock size={32} color="#a78bfa" style={{ marginBottom: '0.7rem' }} />
              <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '1.6rem', margin: '0 0 0.45rem' }}>
                Cohorte con Código de Acceso
              </h2>
              <p style={{ color: '#94a3b8', fontSize: '0.88rem', marginBottom: '1.25rem' }}>
                Ingresa el PIN de tu instructor para entrar a <strong>{course.titulo}</strong>.
              </p>
              <input
                type="password"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleVerifyPin();
                }}
                placeholder="Código de acceso..."
                className="ac-search-input"
                style={{ paddingLeft: '1rem', textAlign: 'center', marginBottom: '0.75rem' }}
              />
              {pinError && (
                <div style={{ color: '#fca5a5', fontSize: '0.8rem', marginBottom: '0.75rem' }}>
                  {pinError}
                </div>
              )}
              <button
                type="button"
                disabled={pinChecking}
                onClick={handleVerifyPin}
                className="ac-btn-primary"
                style={{ width: '100%', padding: '0.82rem' }}
              >
                {pinChecking ? 'Verificando...' : 'Desbloquear Curso'}
              </button>
            </div>
          </div>
        </div>
      </DashboardComponent>
    );
  }

  // =========================================================
  // RENDER: COURSE PLAYER INMERSIVO (MODO TEATRO / PLATZI / FRONTEND MASTERS)
  // =========================================================
  const activeResources = (() => {
    const list = [...(activeItem?.lesson.configuracion_pagina?.recursos || [])];
    const labRepo = activeItem?.lesson.configuracion_actividad?.lab?.repoBaseUrl;
    if (labRepo && !list.some((r) => r.url === labRepo)) {
      list.push({
        id: 'lab-repo',
        titulo: 'Repositorio Plantilla del Laboratorio',
        url: labRepo,
        tipo: 'github',
      });
    }
    return list.filter((r) => r.url && r.url.trim());
  })();

  const customAccent =
    courseGov.color_acento && courseGov.color_acento !== '#9333ea'
      ? courseGov.color_acento
      : undefined;

  const playerThemeStyle = customAccent
    ? ({
        '--ac-accent': customAccent,
        '--ac-accent-bright': customAccent,
        '--ac-accent-solid': customAccent,
        '--ac-accent-soft': `${customAccent}24`,
      } as React.CSSProperties)
    : undefined;

  const videoPosKey = activeItem ? `cp_video_pos_${slug}_${activeItem.unitKey}` : '';

  return (
    <div className="ac-player-root" data-academy-theme={academyTheme} style={playerThemeStyle}>
      {/* HEADER COMPACTO EXCLUSIVO DEL PLAYER (SIN NAVBAR GIGANTE NI FOOTER) */}
      <header className="ac-player-topbar">
        <div className="ac-reading-bar-track">
          <div className="ac-reading-bar-fill" style={{ width: `${readingProgress}%` }} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: 0 }}>
          <Link
            href="/cursos"
            className="ac-btn-ghost"
            style={{ padding: '0.42rem 0.72rem', fontSize: '0.78rem', flexShrink: 0 }}
          >
            <ArrowLeft size={14} /> Cursos
          </Link>

          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontFamily: "'Outfit', sans-serif",
                fontWeight: 700,
                fontSize: '0.96rem',
                color: 'var(--ac-heading)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {course.titulo}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexShrink: 0 }}>
          {/* Indicador compacto de progreso */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div
              style={{
                width: 78,
                height: 6,
                borderRadius: 999,
                background: 'var(--ac-surface-3)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${progressPercent}%`,
                  background: canEarnCert ? 'var(--ac-emerald)' : 'var(--ac-accent)',
                  transition: 'width 0.3s ease',
                }}
              />
            </div>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ac-heading)' }}>
              {progressPercent}%
            </span>
          </div>

          {/* Botón único y sobrio de Certificado */}
          {canEarnCert && (
            <button
              type="button"
              disabled={issuingCert}
              onClick={handleIssueCertificate}
              className="ac-btn-ghost"
              style={{
                padding: '0.42rem 0.8rem',
                fontSize: '0.76rem',
                borderColor: 'rgba(16, 185, 129, 0.45)',
                color: 'var(--ac-emerald)',
              }}
            >
              <Award size={14} />
              {issuingCert ? 'Emitiendo...' : 'Certificado'}
            </button>
          )}

          {/* Switch Modo Claro Académico / Modo Oscuro */}
          <button
            type="button"
            onClick={toggleAcademyTheme}
            className="ac-btn-ghost"
            style={{ padding: '0.42rem 0.68rem', fontSize: '0.76rem' }}
            title={academyTheme === 'light' ? 'Cambiar a Modo Oscuro' : 'Cambiar a Modo Claro Académico'}
          >
            {academyTheme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
          </button>

          {/* Info de la ficha */}
          <button
            type="button"
            onClick={() => setViewMode('overview')}
            className="ac-btn-ghost"
            style={{ padding: '0.42rem 0.7rem', fontSize: '0.76rem' }}
            title="Ver ficha del curso"
          >
            <Info size={14} />
          </button>

          {/* Modo Cine (Desktop) / Abrir Temario (Móvil) */}
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined' && window.innerWidth <= 1040) {
                setMobileDrawerOpen((o) => !o);
              } else {
                setTheaterMode((t) => !t);
              }
            }}
            className="ac-btn-ghost"
            style={{ padding: '0.42rem 0.75rem', fontSize: '0.76rem' }}
            title="Alternar panel de temario / Modo Cine"
          >
            {theaterMode ? <PanelRightOpen size={15} /> : <PanelRightClose size={15} />}
            <span style={{ display: 'inline' }}>Temario</span>
          </button>
        </div>
      </header>

      {isStaff && courseGov.estado_curso !== 'publicado' && (
        <div
          style={{
            padding: '0.5rem 1.25rem',
            background: 'rgba(245, 158, 11, 0.14)',
            borderBottom: '1px solid rgba(245, 158, 11, 0.35)',
            color: '#fde68a',
            fontSize: '0.78rem',
            fontWeight: 600,
            textAlign: 'center',
          }}
        >
          Vista previa de administrador — Estado actual: {courseGov.estado_curso.toUpperCase()}
        </div>
      )}

      {certError && (
        <div
          style={{
            padding: '0.55rem 1.25rem',
            background: 'rgba(239, 68, 68, 0.14)',
            borderBottom: '1px solid rgba(239, 68, 68, 0.35)',
            color: '#fca5a5',
            fontSize: '0.8rem',
            textAlign: 'center',
          }}
        >
          {certError}
        </div>
      )}

      {/* CUERPO PRINCIPAL DEL PLAYER */}
      <div className={`ac-player-layout ${theaterMode ? 'theater-mode' : ''}`}>
        {/* COLUMNA PRINCIPAL: ESCENARIO VIDEO + CONTENIDO + PESTAÑAS */}
        <main className="ac-player-main">
          {activeItem ? (
            <>
              {/* ESCENARIO DE VIDEO 16:9 PROTAGONISTA (SI LA CLASE TIENE VIDEO) */}
              {heroVideoBlock && heroVideoInfo && (
                <div className="ac-player-stage">
                  <div className="ac-player-stage-inner">
                    <div
                      style={{
                        position: 'relative',
                        width: '100%',
                        paddingTop: heroVideoInfo.kind === 'empty' ? '0' : '56.25%',
                        borderRadius: '14px',
                        overflow: 'hidden',
                        background: '#080a10',
                        border: '1px solid var(--ac-border)',
                      }}
                    >
                      {heroVideoInfo.kind === 'empty' ? (
                        <div
                          style={{
                            padding: '4.25rem 1.5rem',
                            textAlign: 'center',
                            background:
                              'radial-gradient(circle at 50% 0%, rgba(124, 58, 237, 0.16), transparent 65%), #090b12',
                          }}
                        >
                          <Video size={34} color="#a78bfa" style={{ marginBottom: '0.7rem' }} />
                          <div style={{ fontFamily: "'Outfit', sans-serif", fontWeight: 700, fontSize: '1.15rem', marginBottom: '0.35rem' }}>
                            Video de clase próximamente disponible
                          </div>
                          <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>
                            {heroVideoBlock.caption || 'Mientras tanto puedes estudiar los apuntes y código debajo.'}
                          </div>
                        </div>
                      ) : heroVideoInfo.kind === 'iframe' ? (
                        (() => {
                          const ytId = extractYouTubeVideoId(heroVideoInfo.src);
                          if (ytId) {
                            const savedCloud = activeItem ? Number(videoTimesMap[activeItem.unitKey] || 0) : 0;
                            return (
                              <TrackedYouTubePlayer
                                key={`${ytId}_${activeItem.unitKey}`}
                                videoId={ytId}
                                initialSeconds={savedCloud}
                                seekToSeconds={heroChapterStart}
                                alreadyWatched={isHeroVideoWatched}
                                allowSkip={isStaff}
                                onProgress={(pct, sec) => {
                                  setVideoWatchPct((prev) => Math.max(prev, pct));
                                  if (activeItem && sec > 2) {
                                    syncVideoTimeToCloud(activeItem.unitKey, sec, false);
                                  }
                                }}
                                onSkipBlocked={showSkipBlockedNotice}
                                onComplete={handleHeroVideoCompleted}
                              />
                            );
                          }
                          return (
                            <iframe
                              src={heroVideoInfo.src}
                              title={activeItem.lesson.titulo}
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
                          );
                        })()
                      ) : (
                        <video
                          ref={heroVideoElRef}
                          src={heroVideoInfo.src}
                          controls
                          onLoadedMetadata={(e) => {
                            const cloudSaved = activeItem ? Number(videoTimesMap[activeItem.unitKey] || 0) : 0;
                            const localSaved = videoPosKey ? Number(localStorage.getItem(videoPosKey) || 0) : 0;
                            const saved = Math.max(cloudSaved, localSaved);
                            if (saved > 2 && saved < e.currentTarget.duration - 2) {
                              maxWatchedSecRef.current = saved;
                              e.currentTarget.currentTime = saved;
                            }
                          }}
                          onSeeking={(e) => {
                            if (isStaff || isHeroVideoWatched) return;
                            if (e.currentTarget.currentTime > maxWatchedSecRef.current + 3) {
                              e.currentTarget.currentTime = maxWatchedSecRef.current;
                              showSkipBlockedNotice();
                            }
                          }}
                          onTimeUpdate={(e) => {
                            const dur = e.currentTarget.duration || 0;
                            const curr = e.currentTarget.currentTime || 0;
                            if (!isStaff && !isHeroVideoWatched && curr > maxWatchedSecRef.current + 4) {
                              e.currentTarget.currentTime = maxWatchedSecRef.current;
                              showSkipBlockedNotice();
                              return;
                            }
                            if (curr > maxWatchedSecRef.current) {
                              maxWatchedSecRef.current = curr;
                            }
                            if (dur > 0) {
                              const pct = Math.min(100, Math.round((maxWatchedSecRef.current / dur) * 100));
                              setVideoWatchPct((prev) => Math.max(prev, pct));
                              if (pct >= 92 && !isHeroVideoWatched) {
                                handleHeroVideoCompleted();
                              }
                            }
                            const secs = Math.floor(curr);
                            if (videoPosKey && secs % 3 === 0) {
                              localStorage.setItem(videoPosKey, String(secs));
                            }
                            if (activeItem && secs > 2) {
                              syncVideoTimeToCloud(activeItem.unitKey, secs, false);
                            }
                          }}
                          onEnded={() => {
                            handleHeroVideoCompleted();
                          }}
                          onPause={(e) => {
                            const secs = Math.floor(e.currentTarget.currentTime);
                            if (videoPosKey && secs > 2) {
                              localStorage.setItem(videoPosKey, String(secs));
                            }
                            if (activeItem && secs > 2) {
                              syncVideoTimeToCloud(activeItem.unitKey, secs, true);
                            }
                          }}
                          style={{
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            objectFit: 'contain',
                            background: '#000',
                          }}
                        />
                      )}
                    </div>

                    {/* BARRA DE PROGRESO DE VISUALIZACIÓN DEL VIDEO */}
                    {hasRealHeroVideo && (
                      <div
                        style={{
                          marginTop: '0.65rem',
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.5rem',
                          fontSize: '0.76rem',
                          color: '#cbd5e1',
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600 }}>
                          {isHeroVideoWatched ? (
                            <>
                              <CheckCircle2 size={14} color="#10b981" />
                              <span style={{ color: '#6ee7b7' }}>Video completado</span>
                            </>
                          ) : (
                            <>
                              <Video size={14} color="#818cf8" />
                              <span>Progreso del video: {videoWatchPct}% (necesitas ver el video completo para avanzar)</span>
                            </>
                          )}
                        </span>
                        {videoSkipWarning && (
                          <span style={{ color: '#fbbf24', fontWeight: 600 }}>{videoSkipWarning}</span>
                        )}
                      </div>
                    )}

                    {/* CAPÍTULOS INTERACTIVOS DEL VIDEO (TIMESTAMPS) */}
                    {heroVideoBlock.videoChapters && heroVideoBlock.videoChapters.length > 0 && (
                      <div
                        style={{
                          marginTop: '0.8rem',
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          gap: '0.45rem',
                        }}
                      >
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            color: '#94a3b8',
                            textTransform: 'uppercase',
                            letterSpacing: '0.06em',
                            marginRight: '0.2rem',
                          }}
                        >
                          Capítulos:
                        </span>
                        {heroVideoBlock.videoChapters.map((ch, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              if (heroVideoInfo.kind === 'direct' && heroVideoElRef.current) {
                                heroVideoElRef.current.currentTime = ch.seconds;
                                heroVideoElRef.current.play().catch(() => {});
                              } else {
                                setHeroChapterStart(ch.seconds);
                              }
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              padding: '0.32rem 0.65rem',
                              borderRadius: '8px',
                              border:
                                heroChapterStart === ch.seconds
                                  ? '1px solid #818cf8'
                                  : '1px solid rgba(255,255,255,0.14)',
                              background:
                                heroChapterStart === ch.seconds
                                  ? 'rgba(79, 70, 229, 0.25)'
                                  : 'rgba(255,255,255,0.06)',
                              color: '#f1f5f9',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            <span style={{ fontFamily: 'monospace', color: '#a5b4fc', fontWeight: 700 }}>
                              {ch.time}
                            </span>
                            <span>{ch.title}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* CONTENIDO DE LA CLASE + PESTAÑAS */}
              <div className="ac-player-content-wrap">
                {/* Banner de Clase de Muestra Gratuita para visitantes no inscritos */}
                {!enrolled && !isStaff && previewModeActive && (
                  <div
                    style={{
                      marginBottom: '1.25rem',
                      padding: '0.9rem 1.15rem',
                      borderRadius: '12px',
                      background: 'var(--ac-accent-soft)',
                      border: '1px solid var(--ac-border-strong)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.75rem',
                    }}
                  >
                    <div style={{ fontSize: '0.84rem', color: 'var(--ac-heading)' }}>
                      <strong>Clase de muestra gratuita.</strong> Inscríbete gratis para desbloquear
                      todas las lecciones, guardar tu avance y obtener tu certificado.
                    </div>
                    <button
                      type="button"
                      disabled={enrolling}
                      onClick={handleEnroll}
                      className="ac-btn-primary"
                      style={{ padding: '0.48rem 0.95rem', fontSize: '0.78rem' }}
                    >
                      {enrolling
                        ? 'Inscribiendo...'
                        : userSession
                          ? 'Inscribirme gratis ahora'
                          : 'Iniciar sesión para inscribirme'}
                    </button>
                  </div>
                )}

                {/* Cabecera limpia de la unidad */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: '1rem',
                    marginBottom: '1.25rem',
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                        color: '#a78bfa',
                        marginBottom: '0.3rem',
                      }}
                    >
                      {activeItem.modTitle} · Clase {currentFlatIdx + 1} de {flatLessons.length}
                    </div>
                    <h1
                      style={{
                        fontFamily: "'Outfit', sans-serif",
                        fontSize: 'clamp(1.45rem, 2.6vw, 1.85rem)',
                        fontWeight: 700,
                        letterSpacing: '-0.02em',
                        margin: 0,
                        color: 'var(--ac-heading)',
                        lineHeight: 1.22,
                      }}
                    >
                      {activeItem.lesson.titulo}
                    </h1>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                    {(enrolled || isStaff) && (
                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(activeItem.unitKey)}
                        className="ac-btn-ghost"
                        style={{
                          padding: '0.46rem 0.78rem',
                          fontSize: '0.76rem',
                          ...(bookmarkedUnits.includes(activeItem.unitKey)
                            ? { borderColor: 'var(--ac-accent)', color: 'var(--ac-accent)', background: 'var(--ac-accent-soft)' }
                            : {}),
                        }}
                        title="Guardar clase como favorita para repasar"
                      >
                        <Bookmark
                          size={14}
                          fill={bookmarkedUnits.includes(activeItem.unitKey) ? 'currentColor' : 'none'}
                        />
                        {bookmarkedUnits.includes(activeItem.unitKey) ? 'Guardada' : 'Guardar'}
                      </button>
                    )}

                    <span
                      style={{
                        padding: '0.32rem 0.65rem',
                        borderRadius: '8px',
                        background: 'var(--ac-surface-2)',
                        border: '1px solid var(--ac-border)',
                        color: 'var(--ac-muted)',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                      }}
                    >
                      {activeItem.pesoPuntos} pts
                    </span>

                    {(enrolled || isStaff) && activeItem.unitFormat === 'leccion' && (
                      <button
                        type="button"
                        disabled={!canCompleteActiveLesson && !isUnitAccredited(activeItem.unitKey)}
                        onClick={() => toggleLessonComplete(activeItem)}
                        className={isUnitAccredited(activeItem.unitKey) ? 'ac-btn-ghost' : 'ac-btn-primary'}
                        style={{
                          padding: '0.52rem 1rem',
                          fontSize: '0.8rem',
                          ...(isUnitAccredited(activeItem.unitKey)
                            ? { borderColor: 'rgba(16, 185, 129, 0.45)', color: '#059669' }
                            : {}),
                        }}
                      >
                        {!isHeroVideoWatched && !isUnitAccredited(activeItem.unitKey) ? (
                          <>
                            <Lock size={14} /> Ver video ({videoWatchPct}%)
                          </>
                        ) : !allActivitiesSolved && !isUnitAccredited(activeItem.unitKey) ? (
                          <>
                            <Lock size={14} /> Resuelve actividades ({solvedCountInActive}/{requiredActivityBlocks.length})
                          </>
                        ) : isUnitAccredited(activeItem.unitKey) ? (
                          <>
                            <CheckCircle2 size={15} /> Completada
                          </>
                        ) : (
                          <>
                            <CheckCircle2 size={15} /> Marcar como vista
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* CHECKLIST DE REQUISITOS PARA AVANZAR (EVITA NEXT-NEXT-NEXT) */}
                {!isStaff &&
                  activeItem.unitFormat === 'leccion' &&
                  (hasRealHeroVideo || requiredActivityBlocks.length > 0) &&
                  !isUnitAccredited(activeItem.unitKey) && (
                    <div
                      style={{
                        marginBottom: '1.15rem',
                        padding: '0.72rem 1rem',
                        borderRadius: '10px',
                        background: 'var(--ac-surface-2)',
                        border: '1px solid var(--ac-border)',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.6rem',
                        fontSize: '0.78rem',
                      }}
                    >
                      <span style={{ fontWeight: 700, color: 'var(--ac-heading)' }}>
                        Requisitos para avanzar a la siguiente clase:
                      </span>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                        {hasRealHeroVideo && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              padding: '0.22rem 0.6rem',
                              borderRadius: '999px',
                              background: isHeroVideoWatched
                                ? 'rgba(16, 185, 129, 0.14)'
                                : 'var(--ac-surface)',
                              border: `1px solid ${
                                isHeroVideoWatched ? '#10b981' : 'var(--ac-border-strong)'
                              }`,
                              color: isHeroVideoWatched ? '#059669' : 'var(--ac-prose)',
                              fontWeight: 600,
                            }}
                          >
                            {isHeroVideoWatched ? <CheckCircle2 size={13} /> : <Video size={13} />}
                            {isHeroVideoWatched ? 'Video visto' : `Video (${videoWatchPct}%)`}
                          </span>
                        )}
                        {requiredActivityBlocks.length > 0 && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              padding: '0.22rem 0.6rem',
                              borderRadius: '999px',
                              background: allActivitiesSolved
                                ? 'rgba(16, 185, 129, 0.14)'
                                : 'var(--ac-surface)',
                              border: `1px solid ${
                                allActivitiesSolved ? '#10b981' : 'var(--ac-border-strong)'
                              }`,
                              color: allActivitiesSolved ? '#059669' : 'var(--ac-prose)',
                              fontWeight: 600,
                            }}
                          >
                            {allActivitiesSolved ? <CheckCircle2 size={13} /> : <Lock size={13} />}
                            Actividades ({solvedCountInActive}/{requiredActivityBlocks.length})
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                {/* PESTAÑAS LIMPIAS DEL PLAYER */}
                <div className="ac-tabs-bar">
                  <button
                    type="button"
                    onClick={() => setPlayerTab('notes_content')}
                    className={`ac-tab-btn ${playerTab === 'notes_content' ? 'active' : ''}`}
                  >
                    <BookOpen size={15} />
                    {activeItem.unitFormat === 'examen'
                      ? 'Evaluación'
                      : activeItem.unitFormat === 'laboratorio'
                        ? 'Laboratorio Práctico'
                        : 'Apuntes y Contenido'}
                  </button>
                  {activeResources.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPlayerTab('resources')}
                      className={`ac-tab-btn ${playerTab === 'resources' ? 'active' : ''}`}
                    >
                      <FolderDown size={15} /> Recursos ({activeResources.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPlayerTab('comments')}
                    className={`ac-tab-btn ${playerTab === 'comments' ? 'active' : ''}`}
                  >
                    <MessageSquare size={15} /> Dudas y Aportes ({comments.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlayerTab('personal_notes')}
                    className={`ac-tab-btn ${playerTab === 'personal_notes' ? 'active' : ''}`}
                  >
                    <StickyNote size={15} /> Mis Notas
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlayerTab('review')}
                    className={`ac-tab-btn ${playerTab === 'review' ? 'active' : ''}`}
                  >
                    <Star size={15} /> Calificar
                  </button>
                </div>

                {/* TAB 1: CONTENIDO / EXAMEN / LAB */}
                {playerTab === 'notes_content' && (
                  <div className="ac-prose-sheet">
                    {activeItem.unitFormat === 'examen' ? (
                      <StudentExamRunner
                        courseSlug={slug}
                        unitKey={activeItem.unitKey}
                        unitTitle={activeItem.lesson.titulo}
                        pesoPuntos={activeItem.pesoPuntos}
                        config={activeItem.lesson.configuracion_actividad?.exam}
                        existingRecord={recordsByKey[activeItem.unitKey]}
                        onSubmitExam={async ({ answers }) => {
                          return saveEvaluationRecord(activeItem, 'aprobado', 0, { answers });
                        }}
                      />
                    ) : activeItem.unitFormat === 'laboratorio' ? (
                      <StudentLabWorkspace
                        unitTitle={activeItem.lesson.titulo}
                        pesoPuntos={activeItem.pesoPuntos}
                        config={activeItem.lesson.configuracion_actividad?.lab}
                        existingRecord={recordsByKey[activeItem.unitKey]}
                        onSubmitLab={async ({ estado, calificacion, code, repoUrl, report }) => {
                          await saveEvaluationRecord(activeItem, estado, calificacion, {
                            code,
                            repoUrl,
                            report,
                          });
                        }}
                      />
                    ) : (
                      <>
                        {requiredActivityBlocks.length > 0 && !isUnitAccredited(activeItem.unitKey) && (
                          <div
                            style={{
                              marginBottom: '1.35rem',
                              padding: '0.8rem 1.05rem',
                              borderRadius: '12px',
                              background: allActivitiesSolved
                                ? 'rgba(16, 185, 129, 0.1)'
                                : 'rgba(139, 92, 246, 0.1)',
                              border: `1px solid ${
                                allActivitiesSolved
                                  ? 'rgba(16, 185, 129, 0.35)'
                                  : 'rgba(139, 92, 246, 0.3)'
                              }`,
                              fontSize: '0.84rem',
                              color: allActivitiesSolved ? '#6ee7b7' : '#ddd6fe',
                              display: 'flex',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: '0.5rem',
                            }}
                          >
                            <span>
                              Actividades de comprobación:{' '}
                              <strong>
                                {solvedCountInActive} de {requiredActivityBlocks.length} resueltas
                              </strong>
                            </span>
                            {!allActivitiesSolved && (
                              <span style={{ color: '#94a3b8' }}>
                                Completa los retos para acreditar +{activeItem.pesoPuntos} XP
                              </span>
                            )}
                          </div>
                        )}

                        {contentBlocksWithoutHeroVideo.length === 0 ? (
                          <div
                            style={{
                              padding: '2rem',
                              borderRadius: '14px',
                              background: 'var(--ac-surface)',
                              border: '1px solid var(--ac-border)',
                              color: '#94a3b8',
                              fontSize: '0.9rem',
                            }}
                          >
                            Esta clase está centrada en el video superior. Puedes tomar apuntes en la pestaña{' '}
                            <strong>Mis Notas</strong> o dejar una consulta en <strong>Dudas y Aportes</strong>.
                          </div>
                        ) : (
                          <div className="cms-blocks-flow" style={{ gap: '1.35rem' }}>
                            {contentBlocksWithoutHeroVideo.map((block) => {
                              const alignStyle: React.CSSProperties = {
                                ...(block.style?.blockAlign === 'center'
                                  ? { marginLeft: 'auto', marginRight: 'auto' }
                                  : block.style?.blockAlign === 'right'
                                    ? { marginLeft: 'auto' }
                                    : {}),
                                ...(block.style?.verticalAlign && block.style.verticalAlign !== 'stretch'
                                  ? { alignSelf: block.style.verticalAlign }
                                  : {}),
                              };
                              return (
                                <div
                                  key={block.id}
                                  className={`cms-flow-w-${block.style?.boxWidth || 100}`}
                                  style={alignStyle}
                                >
                                  <CmsBlockRenderer
                                    block={block}
                                    isSolved={Boolean(solvedBlocksMap[block.id])}
                                    onActivitySolved={handleMarkBlockSolved}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* TAB RECURSOS DESCARGABLES */}
                {playerTab === 'resources' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {activeResources.map((resItem) => (
                      <a
                        key={resItem.id}
                        href={resItem.url}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '1rem',
                          padding: '1rem 1.2rem',
                          borderRadius: '14px',
                          background: 'var(--ac-surface)',
                          border: '1px solid var(--ac-border)',
                          textDecoration: 'none',
                          color: '#ffffff',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
                          <span
                            style={{
                              padding: '0.35rem 0.6rem',
                              borderRadius: '8px',
                              background: 'var(--ac-accent-soft)',
                              color: 'var(--ac-accent-bright)',
                              fontSize: '0.7rem',
                              fontWeight: 800,
                              textTransform: 'uppercase',
                            }}
                          >
                            {resItem.tipo}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{resItem.titulo}</div>
                            <div
                              style={{
                                fontSize: '0.76rem',
                                color: '#64748b',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {resItem.url}
                            </div>
                          </div>
                        </div>
                        <ExternalLink size={16} color="#94a3b8" style={{ flexShrink: 0 }} />
                      </a>
                    ))}
                  </div>
                )}

                {/* TAB 2: DUDAS Y APORTES */}
                {playerTab === 'comments' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
                    <form onSubmit={handlePostComment} style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                      <textarea
                        rows={3}
                        value={newComment}
                        onChange={(e) => setNewComment(e.target.value)}
                        placeholder={`Haz una pregunta técnica o comparte un aporte sobre "${activeItem.lesson.titulo}"...`}
                        className="ac-search-input"
                        style={{ padding: '0.85rem 1rem', resize: 'vertical' }}
                      />
                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <button
                          type="submit"
                          disabled={postingComment || newComment.trim().length < 2}
                          className="ac-btn-primary"
                          style={{ padding: '0.58rem 1.15rem', fontSize: '0.82rem' }}
                        >
                          <Send size={14} /> {postingComment ? 'Publicando...' : 'Publicar'}
                        </button>
                      </div>
                    </form>

                    {comments.length === 0 ? (
                      <div style={{ color: '#94a3b8', fontSize: '0.88rem', padding: '1rem 0' }}>
                        Aún no hay preguntas en esta clase. ¡Sé el primero en participar!
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {comments.map((c) => {
                          const canDelete =
                            isStaff ||
                            c.usuario_correo.toLowerCase() ===
                              (userSession?.correo || '').toLowerCase();
                          const isCommentStaff =
                            c.usuario_rol === 'admin' || c.usuario_rol === 'instructor';
                          return (
                            <div
                              key={c.id}
                              style={{
                                padding: '1rem 1.15rem',
                                borderRadius: '14px',
                                background: 'var(--ac-surface)',
                                border: '1px solid var(--ac-border)',
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                                  <span className="ac-avatar">{getInitials(c.usuario_nombre)}</span>
                                  <strong style={{ fontSize: '0.86rem', color: '#ffffff' }}>
                                    {c.usuario_nombre}
                                  </strong>
                                  {isCommentStaff && (
                                    <span
                                      style={{
                                        fontSize: '0.66rem',
                                        fontWeight: 700,
                                        padding: '0.12rem 0.5rem',
                                        borderRadius: '999px',
                                        background: 'var(--ac-accent-soft)',
                                        color: '#c4b5fd',
                                      }}
                                    >
                                      Instructor
                                    </span>
                                  )}
                                  <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                                    {new Date(c.creado_en).toLocaleDateString('es-MX')}
                                  </span>
                                </div>
                                {canDelete && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteComment(c.id)}
                                    style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </div>
                              <p style={{ margin: 0, color: '#cbd5e1', fontSize: '0.9rem', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                                {c.contenido}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 3: MIS NOTAS PERSONALES */}
                {playerTab === 'personal_notes' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.6rem',
                      }}
                    >
                      <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ac-muted)' }}>
                        Apuntes privados para <strong>{activeItem.lesson.titulo}</strong> (solo visibles para ti).
                      </p>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                        <button
                          type="button"
                          disabled={exportingNotes}
                          onClick={() => handleExportCourseNotes('markdown')}
                          className="ac-btn-ghost"
                          style={{ padding: '0.38rem 0.72rem', fontSize: '0.75rem' }}
                        >
                          <Download size={13} /> Exportar curso (.md)
                        </button>
                        <button
                          type="button"
                          disabled={exportingNotes}
                          onClick={() => handleExportCourseNotes('print')}
                          className="ac-btn-ghost"
                          style={{ padding: '0.38rem 0.72rem', fontSize: '0.75rem' }}
                        >
                          <FileText size={13} /> Imprimir / PDF
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={7}
                      value={personalNote}
                      onChange={(e) => setPersonalNote(e.target.value)}
                      placeholder="Escribe tus apuntes, comandos clave o dudas mientras ves la clase..."
                      className="ac-search-input"
                      style={{ padding: '1rem', lineHeight: 1.65 }}
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.82rem', color: '#059669', fontWeight: 600 }}>
                        {noteSavedMsg ? '✔ Nota guardada en tu cuenta' : ''}
                      </span>
                      <button
                        type="button"
                        disabled={savingNote}
                        onClick={handleSaveNote}
                        className="ac-btn-primary"
                        style={{ padding: '0.58rem 1.2rem', fontSize: '0.82rem' }}
                      >
                        {savingNote ? 'Guardando...' : 'Guardar Apuntes'}
                      </button>
                    </div>
                  </div>
                )}

                {/* TAB 4: CALIFICAR CURSO */}
                {playerTab === 'review' && (
                  <form onSubmit={handleSaveReview} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', maxWidth: 600 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <span style={{ fontSize: '0.88rem', color: '#cbd5e1', fontWeight: 600, marginRight: '0.3rem' }}>
                        Tu valoración:
                      </span>
                      {[1, 2, 3, 4, 5].map((starVal) => (
                        <button
                          key={starVal}
                          type="button"
                          onClick={() => setMyRating(starVal)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}
                        >
                          <Star
                            size={24}
                            fill={starVal <= myRating ? '#fbbf24' : 'transparent'}
                            color={starVal <= myRating ? '#fbbf24' : '#475569'}
                          />
                        </button>
                      ))}
                    </div>

                    <textarea
                      rows={3}
                      value={myReviewText}
                      onChange={(e) => setMyReviewText(e.target.value)}
                      placeholder="¿Qué te ha parecido este curso?"
                      className="ac-search-input"
                      style={{ padding: '0.9rem 1rem' }}
                    />

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.82rem', color: '#34d399' }}>
                        {reviewSavedMsg ? '✔ ¡Gracias por tu reseña!' : ''}
                      </span>
                      <button
                        type="submit"
                        disabled={savingReview}
                        className="ac-btn-primary"
                        style={{ padding: '0.6rem 1.25rem', fontSize: '0.82rem' }}
                      >
                        {savingReview ? 'Enviando...' : 'Publicar Reseña'}
                      </button>
                    </div>
                  </form>
                )}

                {/* TARJETA FORMAL DE CIERRE (SOLO EN LA ÚLTIMA UNIDAD AL 100%) */}
                {progressPercent >= 100 && currentFlatIdx === flatLessons.length - 1 && (
                  <div
                    style={{
                      marginTop: '2.5rem',
                      padding: '1.6rem 1.75rem',
                      borderRadius: '14px',
                      background: 'var(--ac-surface)',
                      border: '1px solid var(--ac-border-strong)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '1.25rem',
                      boxShadow: 'var(--ac-shadow)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      <div
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: '12px',
                          background: 'rgba(16, 185, 129, 0.12)',
                          border: '1px solid rgba(16, 185, 129, 0.3)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Trophy size={22} color="var(--ac-emerald)" />
                      </div>
                      <div>
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ac-emerald)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                          Programa acreditado
                        </div>
                        <h3 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '1.2rem', fontWeight: 700, margin: '0.15rem 0 0.2rem', color: 'var(--ac-heading)' }}>
                          Has finalizado {course.titulo}
                        </h3>
                        <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ac-muted)' }}>
                          {completedUnitsCount} de {flatLessons.length} unidades completadas · {earnedPoints} pts obtenidos.
                        </p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                      {courseGov.otorga_certificado && (
                        <button
                          type="button"
                          disabled={issuingCert}
                          onClick={handleIssueCertificate}
                          className="ac-btn-primary"
                        >
                          <Award size={15} />
                          {certificate ? 'Ver Certificado Oficial' : 'Emitir Certificado'}
                        </button>
                      )}
                      <a
                        href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
                          typeof window !== 'undefined'
                            ? certificate
                              ? `${window.location.origin}/certificados/${certificate.folio}`
                              : window.location.href
                            : ''
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="ac-btn-ghost"
                      >
                        <Share2 size={14} /> Compartir
                      </a>
                    </div>
                  </div>
                )}

                {/* NAVEGACIÓN INFERIOR ANTERIOR / SIGUIENTE + ATAJO */}
                <div
                  style={{
                    marginTop: '2.5rem',
                    paddingTop: '1.35rem',
                    borderTop: '1px solid var(--ac-border)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '1rem',
                  }}
                >
                  <button
                    type="button"
                    disabled={currentFlatIdx === 0}
                    onClick={() => {
                      setCurrentFlatIdx((i) => Math.max(0, i - 1));
                      setPlayerTab('notes_content');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="ac-btn-ghost"
                  >
                    <ArrowLeft size={15} /> Clase anterior
                  </button>

                  <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                    Atajo: Alt + ← / →
                  </span>

                  <button
                    type="button"
                    disabled={isNextDisabled}
                    title={
                      isNextDisabled && currentFlatIdx < flatLessons.length - 1
                        ? 'Completa esta unidad para desbloquear la siguiente'
                        : undefined
                    }
                    onClick={async () => {
                      if (isNextDisabled) return;
                      if (
                        activeItem.unitFormat === 'leccion' &&
                        canCompleteActiveLesson &&
                        !isUnitAccredited(activeItem.unitKey)
                      ) {
                        await saveEvaluationRecord(activeItem, 'completado', 100);
                      }
                      setCurrentFlatIdx((i) => Math.min(flatLessons.length - 1, i + 1));
                      setPlayerTab('notes_content');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="ac-btn-primary"
                  >
                    {isNextDisabled && currentFlatIdx < flatLessons.length - 1 ? (
                      <>
                        <Lock size={14} />{' '}
                        {!isHeroVideoWatched
                          ? `Completa el video (${videoWatchPct}%)`
                          : !allActivitiesSolved
                            ? `Resuelve actividades (${solvedCountInActive}/${requiredActivityBlocks.length})`
                            : 'Completa esta unidad'}
                      </>
                    ) : (
                      <>
                        Siguiente clase <ArrowRight size={15} />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div style={{ padding: '4rem 2rem', textAlign: 'center', color: '#94a3b8' }}>
              Este curso aún no tiene unidades publicadas.
            </div>
          )}
        </main>

        {/* BACKDROP MÓVIL */}
        <div
          className={`ac-mobile-drawer-backdrop ${mobileDrawerOpen ? 'mobile-open' : ''}`}
          onClick={() => setMobileDrawerOpen(false)}
        />

        {/* SIDEBAR DEL TEMARIO (ACORDEÓN FIJO CON SCROLL PROPIO) */}
        <aside className={`ac-player-sidebar ${mobileDrawerOpen ? 'mobile-open' : ''}`}>
          <div
            style={{
              padding: '1rem 1.1rem',
              borderBottom: '1px solid var(--ac-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div style={{ fontFamily: "'Outfit', sans-serif", fontWeight: 700, fontSize: '0.94rem', color: 'var(--ac-heading)' }}>
                Temario del curso
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--ac-muted)' }}>
                {completedUnitsCount} de {flatLessons.length} clases · {earnedPoints}/{totalPoints} pts
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              className="ac-mobile-only-close"
              style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}
              title="Cerrar temario"
            >
              <X size={17} />
            </button>
          </div>

          {/* Buscador profundo en clases y contenido + filtro de marcadores */}
          <div style={{ padding: '0.65rem 0.85rem 0.35rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            <div style={{ position: 'relative' }}>
              <Search
                size={14}
                color="var(--ac-muted)"
                style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                type="text"
                value={syllabusSearch}
                onChange={(e) => setSyllabusSearch(e.target.value)}
                placeholder="Buscar en títulos y contenido..."
                className="ac-search-input"
                style={{ padding: '0.48rem 0.75rem 0.48rem 2rem', fontSize: '0.78rem' }}
              />
            </div>

            {(enrolled || isStaff) && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                <button
                  type="button"
                  onClick={() => setOnlyBookmarksFilter((v) => !v)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.32rem',
                    padding: '0.26rem 0.62rem',
                    borderRadius: '999px',
                    border: `1px solid ${onlyBookmarksFilter ? 'var(--ac-accent)' : 'var(--ac-border)'}`,
                    background: onlyBookmarksFilter ? 'var(--ac-accent-soft)' : 'transparent',
                    color: onlyBookmarksFilter ? 'var(--ac-accent)' : 'var(--ac-muted)',
                    fontSize: '0.71rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Bookmark size={12} fill={onlyBookmarksFilter ? 'currentColor' : 'none'} />
                  Solo guardadas ({bookmarkedUnits.length})
                </button>
                {(syllabusSearch || onlyBookmarksFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSyllabusSearch('');
                      setOnlyBookmarksFilter(false);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--ac-accent)',
                      fontSize: '0.71rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Limpiar
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="ac-player-sidebar-scroll">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              {course.modulos.map((mod, mIdx) => {
                const q = syllabusSearch.trim().toLowerCase();
                const filteredLecs = mod.lecciones.filter((l, lIdx) => {
                  const fRef = flatLessons.find((f) => f.modIdx === mIdx && f.lecIdx === lIdx);
                  if (onlyBookmarksFilter && (!fRef || !bookmarkedUnits.includes(fRef.unitKey))) {
                    return false;
                  }
                  if (!q) return true;
                  return (
                    l.titulo.toLowerCase().includes(q) ||
                    mod.titulo.toLowerCase().includes(q) ||
                    lessonContentMatchesQuery(l, q)
                  );
                });
                if ((q || onlyBookmarksFilter) && filteredLecs.length === 0) return null;

                const modOpen = q || onlyBookmarksFilter ? true : Boolean(sidebarOpenModules[mod.id]);
                const modUnits = flatLessons.filter((f) => f.modIdx === mIdx);
                const modDone = modUnits.filter((u) => isUnitAccredited(u.unitKey)).length;
                const modPct = modUnits.length > 0 ? Math.round((modDone / modUnits.length) * 100) : 0;

                return (
                  <div
                    key={mod.id}
                    style={{
                      borderRadius: '12px',
                      background: 'rgba(255,255,255,0.02)',
                      border: '1px solid var(--ac-border)',
                      overflow: 'hidden',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setSidebarOpenModules((prev) => ({ ...prev, [mod.id]: !modOpen }))
                      }
                      style={{
                        width: '100%',
                        padding: '0.78rem 0.9rem',
                        background: 'transparent',
                        border: 'none',
                        color: '#ffffff',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: '0.5rem',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.2rem' }}>
                          <span style={{ fontSize: '0.67rem', color: 'var(--ac-accent-bright)', fontWeight: 700, textTransform: 'uppercase' }}>
                            Módulo {mIdx + 1} · {modDone}/{modUnits.length}
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: '0.84rem',
                            fontWeight: 600,
                            color: 'var(--ac-heading)',
                            lineHeight: 1.35,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {mod.titulo}
                        </div>
                        <div
                          style={{
                            marginTop: '0.45rem',
                            height: 3,
                            borderRadius: 999,
                            background: 'rgba(255,255,255,0.07)',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              height: '100%',
                              width: `${modPct}%`,
                              background: modPct >= 100 ? '#10b981' : 'var(--ac-accent)',
                            }}
                          />
                        </div>
                      </div>
                      {modOpen ? <ChevronUp size={15} color="#64748b" style={{ marginTop: 2 }} /> : <ChevronDown size={15} color="#64748b" style={{ marginTop: 2 }} />}
                    </button>

                    {modOpen && (
                      <div style={{ borderTop: '1px solid var(--ac-border)', padding: '0.35rem' }}>
                        {filteredLecs.map((lec) => {
                          const lIdx = mod.lecciones.findIndex((orig) => orig.id === lec.id);
                          const fIdx = flatLessons.findIndex(
                            (f) => f.modIdx === mIdx && f.lecIdx === lIdx
                          );
                          const flatRef = flatLessons[fIdx];
                          if (!flatRef) return null;

                          const isCurrent = fIdx === currentFlatIdx;
                          const rec = recordsByKey[flatRef.unitKey];
                          const isDone = isUnitAccredited(flatRef.unitKey);
                          const isPending = rec?.estado === 'pendiente_revision';
                          const isPreviewLocked = !enrolled && !isStaff && !isPreviewLesson(fIdx);
                          const isSeqLocked = isPreviewLocked || isUnitSeqLocked(fIdx);
                          const isBookmarked = bookmarkedUnits.includes(flatRef.unitKey);
                          const matchedInBody =
                            Boolean(q) &&
                            !lec.titulo.toLowerCase().includes(q) &&
                            lessonContentMatchesQuery(lec, q);

                          return (
                            <button
                              key={lec.id}
                              type="button"
                              disabled={!isPreviewLocked && isSeqLocked}
                              onClick={() => {
                                if (isPreviewLocked) {
                                  setViewMode('overview');
                                  setPreviewModeActive(false);
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                  return;
                                }
                                if (isSeqLocked) return;
                                setCurrentFlatIdx(fIdx);
                                setPlayerTab('notes_content');
                                setMobileDrawerOpen(false);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className={`ac-syllabus-item ${isCurrent ? 'active' : ''}`}
                              title={
                                isPreviewLocked
                                  ? 'Inscríbete gratis para desbloquear esta clase'
                                  : undefined
                              }
                            >
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.5rem',
                                  minWidth: 0,
                                  fontSize: '0.81rem',
                                  fontWeight: isCurrent ? 600 : 400,
                                }}
                              >
                                {isDone ? (
                                  <CheckCircle2 size={15} color="#10b981" style={{ flexShrink: 0 }} />
                                ) : isSeqLocked ? (
                                  <Lock size={14} color="var(--ac-muted)" style={{ flexShrink: 0 }} />
                                ) : isPending ? (
                                  <Clock size={14} color="#f59e0b" style={{ flexShrink: 0 }} />
                                ) : flatRef.unitFormat === 'laboratorio' ? (
                                  <FlaskConical size={14} color="#0284c7" style={{ flexShrink: 0 }} />
                                ) : flatRef.unitFormat === 'examen' ? (
                                  <FileQuestion size={14} color="var(--ac-accent)" style={{ flexShrink: 0 }} />
                                ) : lec.tipo === 'video' ? (
                                  <Play size={13} color={isCurrent ? 'var(--ac-accent)' : 'var(--ac-muted)'} style={{ flexShrink: 0 }} />
                                ) : (
                                  <Circle size={13} color="var(--ac-muted)" style={{ flexShrink: 0 }} />
                                )}
                                <span
                                  style={{
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {lec.titulo}
                                  {matchedInBody && (
                                    <span style={{ display: 'block', fontSize: '0.67rem', color: 'var(--ac-accent)', fontWeight: 600 }}>
                                      Coincidencia en contenido
                                    </span>
                                  )}
                                </span>
                              </span>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.7rem', color: 'var(--ac-muted)', flexShrink: 0 }}>
                                {isBookmarked && <Bookmark size={11} color="var(--ac-accent)" fill="var(--ac-accent)" />}
                                {lec.duracion_estimada_minutos || 10}m
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {/* TOAST DE CELEBRACIÓN XP */}
      {xpToast && (
        <div className="ac-xp-toast">
          <CheckCircle2 size={20} color="#10b981" />
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{xpToast.title}</div>
            <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>{xpToast.subtitle}</div>
          </div>
        </div>
      )}
    </div>
  );
}
