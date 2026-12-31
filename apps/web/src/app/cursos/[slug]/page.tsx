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
  Loader2,
  Lock,
  Star,
  User,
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
} from 'lucide-react';
import DashboardComponent from '../../DashboardComponent';
import CmsBlockRenderer from '../../cms/CmsBlockRenderer';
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

interface FlatLessonRef {
  modIdx: number;
  lecIdx: number;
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
  const [enrolling, setEnrolling] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'overview' | 'classroom'>('overview');
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});

  // PIN verificado en servidor
  const [pinInput, setPinInput] = useState('');
  const [pinChecking, setPinChecking] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinUnlocked, setPinUnlocked] = useState(false);

  // Estado del aula virtual
  const [currentFlatIdx, setCurrentFlatIdx] = useState(0);
  const [restoredLastUnit, setRestoredLastUnit] = useState(false);
  const [mobileSyllabusOpen, setMobileSyllabusOpen] = useState(false);
  const [recordsByKey, setRecordsByKey] = useState<Record<string, any>>({});
  const [solvedBlocksMap, setSolvedBlocksMap] = useState<Record<string, boolean>>({});

  // Certificado
  const [certificate, setCertificate] = useState<{ folio: string } | null>(null);
  const [issuingCert, setIssuingCert] = useState(false);
  const [certError, setCertError] = useState<string | null>(null);

  // Comunidad: comentarios, notas personales y reseñas
  const [communityTab, setCommunityTab] = useState<'comments' | 'notes' | 'review'>('comments');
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

  useEffect(() => {
    const sess = getActiveSessionUser();
    setUserSession(sess);
    if (slug && typeof window !== 'undefined' && localStorage.getItem(`cp_pin_unlocked_${slug}`) === '1') {
      setPinUnlocked(true);
    }
  }, [slug]);

  const isStaff = isSessionStaff(userSession);

  // Cargar curso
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
          // Expandir primer módulo por defecto en el temario de la ficha
          if (Array.isArray(data.course.modulos) && data.course.modulos.length > 0) {
            setExpandedModules({ [data.course.modulos[0].id]: true });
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

  // Cargar inscripción, registros de evaluación y certificado si hay sesión
  const loadStudentState = useCallback(async () => {
    if (!slug) return;
    const headers = getAuthHeaders();

    // Reseñas públicas siempre se cargan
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
          if (enrData.enrollment.ultima_unidad_clave && flatLessons.length > 0 && !restoredLastUnit) {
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

      // Si el estudiante ya está inscrito (o es staff), entrar directo al aula
      if (isEnrolledNow) {
        setViewMode('classroom');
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

  // Persistir última unidad visitada y cargar comentarios/notas de esa unidad
  useEffect(() => {
    if (!slug || !activeItem || viewMode !== 'classroom') return;
    const headers = getAuthHeaders();

    // Cargar comentarios y nota personal de la unidad activa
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

    // Guardar última unidad visitada en backend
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

  const { totalPoints, earnedPoints, progressPercent } = useMemo(() => {
    const total = flatLessons.reduce((acc, u) => acc + u.pesoPuntos, 0);
    const earned = flatLessons.reduce(
      (acc, u) => acc + (isUnitAccredited(u.unitKey) ? u.pesoPuntos : 0),
      0
    );
    const pct = total > 0 ? Math.round((earned / total) * 100) : 0;
    return { totalPoints: total, earnedPoints: earned, progressPercent: pct };
  }, [flatLessons, isUnitAccredited]);

  const courseGov = useMemo(
    () => (course ? resolveCourseGovernance(course) : resolveCourseGovernance({})),
    [course]
  );

  // Actividades evaluables dentro de una lección normal
  const activeLessonBlocks = activeItem?.lesson.contenido_bloques || [];
  const requiredActivityBlocks = activeLessonBlocks.filter(
    (b) => b.type === 'quiz' || b.type === 'code_challenge' || b.type === 'fill_blank'
  );
  const solvedCountInActive = requiredActivityBlocks.filter((b) => solvedBlocksMap[b.id]).length;
  const allActivitiesSolved =
    requiredActivityBlocks.length === 0 ||
    solvedCountInActive >= requiredActivityBlocks.length;

  const isUnitSeqLocked = useCallback(
    (idx: number) => {
      if (isStaff || !courseGov.navegacion_secuencial || idx <= 0) return false;
      const target = flatLessons[idx];
      const prev = flatLessons[idx - 1];
      if (!target || !prev) return false;
      return !isUnitAccredited(target.unitKey) && !isUnitAccredited(prev.unitKey);
    },
    [isStaff, courseGov.navegacion_secuencial, flatLessons, isUnitAccredited]
  );

  // Para el botón "Siguiente", verificar bloqueo secuencial real
  const isNextDisabled = useMemo(() => {
    if (currentFlatIdx >= flatLessons.length - 1) return true;
    if (!activeItem || isStaff || !courseGov.navegacion_secuencial) return false;
    // Si la unidad siguiente ya está acreditada, se puede pasar
    const nextUnit = flatLessons[currentFlatIdx + 1];
    if (nextUnit && isUnitAccredited(nextUnit.unitKey)) return false;
    // Si es lección normal con todas las actividades resueltas, el botón la acredita al avanzar
    if (activeItem.unitFormat === 'leccion' && allActivitiesSolved) return false;
    // En exámenes, laboratorios o lecciones con actividades pendientes, exige acreditarla antes
    return !isUnitAccredited(activeItem.unitKey);
  }, [
    currentFlatIdx,
    flatLessons,
    activeItem,
    isStaff,
    courseGov.navegacion_secuencial,
    isUnitAccredited,
    allActivitiesSolved,
  ]);

  const handleMarkBlockSolved = useCallback(
    (blkId: string) => {
      setSolvedBlocksMap((prev) => {
        if (prev[blkId]) return prev;
        const next = { ...prev, [blkId]: true };
        // Persistir bloques resueltos en BD para no perderlos al recargar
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

    // Actualización optimista solo para lecciones normales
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

  return (
    <DashboardComponent allowPublic>
      {loading ? (
        <div style={{ padding: '6rem 1.5rem', textAlign: 'center', color: '#c084fc' }}>
          <Loader2 size={32} style={{ marginBottom: '0.6rem' }} />
          <div>Cargando información del curso...</div>
        </div>
      ) : notFound || !course ? (
        <div
          className="amber-inner-container"
          style={{ textAlign: 'center', padding: '5rem 1.5rem' }}
        >
          <h2
            style={{
              fontFamily: "'Outfit', sans-serif",
              fontSize: '2rem',
              marginBottom: '0.75rem',
            }}
          >
            Curso no encontrado
          </h2>
          <p style={{ color: '#94a3b8', marginBottom: '1.5rem' }}>
            El curso solicitado no existe o ya no se encuentra disponible.
          </p>
          <Link
            href="/cursos"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.7rem 1.35rem',
              borderRadius: '12px',
              background: '#a000ff',
              color: '#ffffff',
              textDecoration: 'none',
              fontWeight: 700,
              boxShadow: '0 4px 16px rgba(160, 0, 255, 0.35)',
            }}
          >
            <ArrowLeft size={16} /> Volver al Catálogo
          </Link>
        </div>
      ) : isBlockedByState ? (
        <div
          className="amber-inner-container"
          style={{ maxWidth: 720, margin: '0 auto', padding: '4.5rem 1.5rem', textAlign: 'center' }}
        >
          <div
            style={{
              background: '#0d061c',
              border: '1px solid #4a21a5',
              borderRadius: '20px',
              padding: '2.8rem 2rem',
            }}
          >
            <Lock size={38} color="#a066ff" style={{ marginBottom: '0.8rem' }} />
            <div
              style={{
                fontSize: '0.74rem',
                fontWeight: 800,
                color: '#a066ff',
                letterSpacing: '0.12em',
                marginBottom: '0.35rem',
              }}
            >
              {courseGov.estado_curso === 'proximamente'
                ? '// LANZAMIENTO PRÓXIMAMENTE'
                : courseGov.estado_curso === 'pausado'
                  ? '// CURSO TEMPORALMENTE PAUSADO'
                  : '// ACCESO RESTRINGIDO'}
            </div>
            <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '2rem', margin: '0 0 0.7rem' }}>
              {course.titulo}
            </h2>
            <p style={{ color: '#cbd5e1', lineHeight: 1.65, maxWidth: 540, margin: '0 auto 1.5rem' }}>
              {courseGov.estado_curso === 'pausado'
                ? courseGov.mensaje_pausa
                : courseGov.estado_curso === 'proximamente'
                  ? `${course.descripcion} — Este curso abrirá acceso muy pronto.`
                  : 'Este curso se encuentra actualmente en modo borrador o archivado por la administración académica.'}
            </p>

            {courseGov.estado_curso === 'proximamente' && course.modulos.length > 0 && (
              <div
                style={{
                  textAlign: 'left',
                  background: '#080312',
                  border: '1px solid #4a21a5',
                  borderRadius: '14px',
                  padding: '1.1rem 1.3rem',
                  marginBottom: '1.5rem',
                }}
              >
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#a066ff', marginBottom: '0.5rem' }}>
                  ADELANTO DEL TEMARIO ({course.modulos.length} MÓDULOS):
                </div>
                {course.modulos.map((m) => (
                  <div key={m.id} style={{ fontSize: '0.86rem', color: '#e2e8f0', padding: '0.25rem 0' }}>
                    • {m.titulo} ({m.lecciones.length} unidades)
                  </div>
                ))}
              </div>
            )}

            <Link
              href="/cursos"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.75rem 1.4rem',
                borderRadius: '12px',
                background: '#a000ff',
                color: '#ffffff',
                textDecoration: 'none',
                fontWeight: 700,
                boxShadow: '0 4px 16px rgba(160, 0, 255, 0.35)',
              }}
            >
              <ArrowLeft size={16} /> Explorar Cursos Activos
            </Link>
          </div>
        </div>
      ) : viewMode === 'overview' || (!enrolled && !isStaff) ? (
        /* =========================================================
           VISTA 1: FICHA PREVIA / LANDING DEL CURSO + INSCRIPCIÓN
           ========================================================= */
        <div
          className="amber-inner-container"
          style={{ maxWidth: 1180, margin: '0 auto', padding: '2rem 1.5rem 4.5rem' }}
        >
          <div style={{ marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
            <Link
              href="/cursos"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                color: '#a066ff',
                fontSize: '0.84rem',
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              <ArrowLeft size={15} /> Volver al Catálogo de Cursos
            </Link>

            {(enrolled || isStaff) && (
              <button
                type="button"
                onClick={() => setViewMode('classroom')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.55rem 1.1rem',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#a000ff',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                }}
              >
                <Play size={14} /> Entrar al Aula Virtual
              </button>
            )}
          </div>

          {/* Hero del Curso */}
          <div
            style={{
              background: '#0d061c',
              border: '1px solid #4a21a5',
              borderRadius: '20px',
              overflow: 'hidden',
              marginBottom: '2rem',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            }}
          >
            <div style={{ padding: '2.2rem 2rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1.25rem' }}>
              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.85rem' }}>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      padding: '0.24rem 0.65rem',
                      borderRadius: '999px',
                      background: 'rgba(160, 102, 255, 0.16)',
                      border: '1px solid #4a21a5',
                      color: '#a066ff',
                      textTransform: 'uppercase',
                    }}
                  >
                    {course.categoria || 'Desarrollo de Software'}
                  </span>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      padding: '0.24rem 0.65rem',
                      borderRadius: '999px',
                      background: 'rgba(255,255,255,0.06)',
                      color: '#e2e8f0',
                      textTransform: 'uppercase',
                    }}
                  >
                    Nivel: {course.nivel || 'intermedio'}
                  </span>
                  {courseGov.visibilidad === 'solo_miembros' && (
                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        padding: '0.24rem 0.65rem',
                        borderRadius: '999px',
                        background: 'rgba(245, 158, 11, 0.18)',
                        border: '1px solid rgba(251, 191, 36, 0.45)',
                        color: '#fde68a',
                      }}
                    >
                      SOLO MIEMBROS
                    </span>
                  )}
                </div>

                <h1
                  style={{
                    fontFamily: "'Outfit', sans-serif",
                    fontSize: 'clamp(1.8rem, 3.5vw, 2.55rem)',
                    fontWeight: 900,
                    margin: '0 0 0.85rem',
                    lineHeight: 1.15,
                  }}
                >
                  {course.titulo}
                </h1>

                <p style={{ color: '#cbd5e1', fontSize: '0.98rem', lineHeight: 1.65, margin: '0 0 1.2rem' }}>
                  {course.descripcion}
                </p>

                {/* Métricas rápidas */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', fontSize: '0.84rem', color: '#cbd5e1' }}>
                  {reviews.length > 0 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: '#fde68a', fontWeight: 700 }}>
                      <Star size={15} fill="#fbbf24" color="#fbbf24" /> {avgRating.toFixed(1)} ({reviews.length} reseñas)
                    </span>
                  )}
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Users size={15} color="#a066ff" /> {course.total_inscritos || 0} estudiantes
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Layers size={15} color="#a066ff" /> {course.modulos.length} módulos • {flatLessons.length} unidades
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Clock size={15} color="#a066ff" />{' '}
                    {courseGov.horas_curriculares > 0
                      ? `${courseGov.horas_curriculares} horas curriculares`
                      : `${Math.max(1, Math.round(totalDurationMins / 60))}h estimadas`}
                  </span>
                  {totalLabsInCourse > 0 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: '#67e8f9' }}>
                      <FlaskConical size={15} /> {totalLabsInCourse} laboratorios
                    </span>
                  )}
                  {totalExamsInCourse > 0 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: '#c4a5ff' }}>
                      <FileQuestion size={15} /> {totalExamsInCourse} exámenes
                    </span>
                  )}
                </div>
              </div>

              {/* Bloque de inscripción / estado */}
              <div style={{ paddingTop: '1rem', borderTop: '1px solid rgba(74, 33, 165, 0.4)' }}>
                {enrollError && (
                  <div
                    style={{
                      marginBottom: '0.85rem',
                      padding: '0.75rem 1rem',
                      borderRadius: '10px',
                      background: 'rgba(239, 68, 68, 0.16)',
                      border: '1px solid #ef4444',
                      color: '#fca5a5',
                      fontSize: '0.85rem',
                    }}
                  >
                    {enrollError}
                  </div>
                )}

                {isClosedForNew ? (
                  <div
                    style={{
                      padding: '1rem 1.2rem',
                      borderRadius: '12px',
                      background: 'rgba(239, 68, 68, 0.14)',
                      border: '1px solid rgba(239, 68, 68, 0.45)',
                      color: '#fca5a5',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.65rem',
                      fontWeight: 700,
                      fontSize: '0.9rem',
                    }}
                  >
                    <Lock size={18} />
                    Inscripciones cerradas temporalmente (Cupo Lleno). Solo estudiantes ya inscritos pueden acceder.
                  </div>
                ) : !userSession ? (
                  <Link
                    href="/"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.55rem',
                      padding: '0.9rem 1.75rem',
                      borderRadius: '12px',
                      background: '#a000ff',
                      color: '#ffffff',
                      textDecoration: 'none',
                      fontWeight: 800,
                      fontSize: '0.95rem',
                      boxShadow: '0 6px 22px rgba(160, 0, 255, 0.4)',
                    }}
                  >
                    <LogIn size={17} /> Inicia Sesión para Inscribirte Gratis
                  </Link>
                ) : enrolled || isStaff ? (
                  <button
                    type="button"
                    onClick={() => setViewMode('classroom')}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.55rem',
                      padding: '0.9rem 1.85rem',
                      borderRadius: '12px',
                      border: 'none',
                      background: 'linear-gradient(90deg, #9333ea, #a000ff)',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '0.95rem',
                      cursor: 'pointer',
                      boxShadow: '0 6px 22px rgba(160, 0, 255, 0.4)',
                    }}
                  >
                    <Play size={17} />
                    {enrolled ? `Continuar Curso (${progressPercent}%)` : 'Abrir Vista de Instructor'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={enrolling}
                    onClick={handleEnroll}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.55rem',
                      padding: '0.92rem 1.9rem',
                      borderRadius: '12px',
                      border: 'none',
                      background: '#a000ff',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '0.96rem',
                      cursor: 'pointer',
                      boxShadow: '0 6px 22px rgba(160, 0, 255, 0.45)',
                    }}
                  >
                    <Sparkles size={17} />
                    {enrolling ? 'Inscribiendo...' : 'Inscribirme y Comenzar Curso'}
                  </button>
                )}
              </div>
            </div>

            {/* Columna derecha de portada + instructor + certificado */}
            <div
              style={{
                background: '#080312',
                borderLeft: '1px solid rgba(74, 33, 165, 0.4)',
                padding: '1.75rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '1.25rem',
              }}
            >
              {course.imagen_portada_url && (
                <div style={{ borderRadius: '14px', overflow: 'hidden', border: '1px solid #4a21a5', height: 190 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={course.imagen_portada_url}
                    alt={course.titulo}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div
                  style={{
                    padding: '1rem',
                    borderRadius: '12px',
                    background: 'rgba(160, 102, 255, 0.08)',
                    border: '1px solid rgba(160, 102, 255, 0.3)',
                  }}
                >
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#a066ff', letterSpacing: '0.08em', marginBottom: '0.35rem' }}>
                    INSTRUCTOR DEL PROGRAMA
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <User size={18} color="#c084fc" />
                    <div>
                      <div style={{ fontWeight: 700, color: '#ffffff', fontSize: '0.92rem' }}>
                        {courseGov.instructor_nombre}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                        {courseGov.instructor_rol}
                      </div>
                    </div>
                  </div>
                </div>

                {courseGov.otorga_certificado && (
                  <div
                    style={{
                      padding: '0.95rem 1rem',
                      borderRadius: '12px',
                      background: 'rgba(16, 185, 129, 0.1)',
                      border: '1px solid rgba(16, 185, 129, 0.35)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.65rem',
                    }}
                  >
                    <Award size={20} color="#10b981" style={{ flexShrink: 0 }} />
                    <div style={{ fontSize: '0.82rem', color: '#a7f3d0' }}>
                      <strong>Incluye Certificado Oficial CodePulse</strong> verificable con QR al
                      alcanzar {courseGov.porcentaje_minimo_certificado}% del puntaje ponderado ({totalPoints} pts).
                    </div>
                  </div>
                )}

                {courseGov.requisitos_previos && (
                  <div
                    style={{
                      padding: '0.95rem 1rem',
                      borderRadius: '12px',
                      background: 'rgba(255,255,255,0.03)',
                      border: '1px solid rgba(255,255,255,0.1)',
                    }}
                  >
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#c084fc', letterSpacing: '0.08em', marginBottom: '0.3rem' }}>
                      REQUISITOS PREVIOS
                    </div>
                    <p style={{ margin: 0, fontSize: '0.84rem', color: '#cbd5e1', lineHeight: 1.55 }}>
                      {courseGov.requisitos_previos}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Temario Expandible + Reseñas */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.75rem' }}>
            <div>
              <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '1.45rem', margin: '0 0 1rem' }}>
                Temario del Curso ({course.modulos.length} módulos)
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {course.modulos.map((mod, mIdx) => {
                  const open = Boolean(expandedModules[mod.id]);
                  return (
                    <div
                      key={mod.id}
                      style={{
                        background: '#0d061c',
                        border: '1px solid #4a21a5',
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
                          color: '#ffffff',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '0.72rem', color: '#a066ff', fontWeight: 800 }}>
                            MÓDULO {String(mIdx + 1).padStart(2, '0')}
                          </div>
                          <div style={{ fontWeight: 700, fontSize: '1rem' }}>{mod.titulo}</div>
                        </div>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', color: '#94a3b8', fontSize: '0.78rem' }}>
                          <span>{mod.lecciones.length} unidades</span>
                          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </div>
                      </button>

                      {open && (
                        <div style={{ padding: '0 1.25rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                          {mod.lecciones.map((lec) => {
                            const fmt = lec.formato_unidad || (lec.tipo === 'examen' ? 'examen' : 'leccion');
                            return (
                              <div
                                key={lec.id}
                                style={{
                                  padding: '0.55rem 0.75rem',
                                  borderRadius: '8px',
                                  background: '#080312',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  fontSize: '0.84rem',
                                  color: '#cbd5e1',
                                }}
                              >
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                                  {fmt === 'laboratorio' ? (
                                    <FlaskConical size={14} color="#22d3ee" />
                                  ) : fmt === 'examen' ? (
                                    <FileQuestion size={14} color="#a066ff" />
                                  ) : (
                                    <BookOpen size={14} color="#94a3b8" />
                                  )}
                                  {lec.titulo}
                                </span>
                                <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                                  {lec.duracion_estimada_minutos || 10} min
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Reseñas */}
            <div>
              <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '1.45rem', margin: '0 0 1rem' }}>
                Reseñas de Estudiantes ({reviews.length})
              </h2>
              {reviews.length === 0 ? (
                <div
                  style={{
                    background: '#0d061c',
                    border: '1px solid rgba(74, 33, 165, 0.5)',
                    borderRadius: '14px',
                    padding: '1.5rem',
                    color: '#94a3b8',
                    fontSize: '0.88rem',
                  }}
                >
                  Aún no hay reseñas para este curso. ¡Inscríbete y sé el primero en calificarlo!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {reviews.slice(0, 6).map((rev) => (
                    <div
                      key={rev.id}
                      style={{
                        background: '#0d061c',
                        border: '1px solid rgba(74, 33, 165, 0.5)',
                        borderRadius: '14px',
                        padding: '1rem 1.2rem',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                        <strong style={{ color: '#ffffff', fontSize: '0.88rem' }}>{rev.usuario_nombre}</strong>
                        <span style={{ display: 'inline-flex', gap: '0.15rem' }}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              size={13}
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
            </div>
          </div>
        </div>
      ) : needsPin ? (
        /* =========================================================
           VISTA 2: DESBLOQUEO DE COHORTE CON PIN (VERIFICADO EN SERVIDOR)
           ========================================================= */
        <div
          className="amber-inner-container"
          style={{ maxWidth: 500, margin: '0 auto', padding: '5rem 1.5rem', textAlign: 'center' }}
        >
          <div
            style={{
              background: '#0d061c',
              border: '1px solid #4a21a5',
              borderRadius: '20px',
              padding: '2.4rem 1.8rem',
            }}
          >
            <Lock size={34} color="#a066ff" style={{ marginBottom: '0.7rem' }} />
            <h2 style={{ fontFamily: "'Outfit', sans-serif", fontSize: '1.75rem', margin: '0 0 0.45rem' }}>
              Cohorte con Código de Acceso
            </h2>
            <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '1.25rem' }}>
              Ingresa el PIN proporcionado por tu instructor para desbloquear <strong>{course.titulo}</strong>.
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
              style={{
                width: '100%',
                padding: '0.72rem 0.9rem',
                borderRadius: '12px',
                border: `1px solid ${pinError ? '#ef4444' : '#4a21a5'}`,
                background: '#080312',
                color: '#ffffff',
                textAlign: 'center',
                fontSize: '1rem',
                marginBottom: '0.75rem',
                outline: 'none',
              }}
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
              style={{
                width: '100%',
                padding: '0.85rem',
                borderRadius: '12px',
                border: 'none',
                background: '#a000ff',
                color: '#ffffff',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 4px 16px rgba(160, 0, 255, 0.4)',
              }}
            >
              {pinChecking ? 'Verificando en servidor...' : 'Desbloquear Curso'}
            </button>
          </div>
        </div>
      ) : (
        /* =========================================================
           VISTA 3: AULA VIRTUAL RESPONSIVA
           ========================================================= */
        <>
          {isStaff && courseGov.estado_curso !== 'publicado' && (
            <div style={{ maxWidth: 1380, margin: '1.2rem auto -1rem', padding: '0 1.5rem' }}>
              <div
                style={{
                  padding: '0.65rem 1.1rem',
                  borderRadius: '10px',
                  background: 'rgba(245, 158, 11, 0.16)',
                  border: '1px solid rgba(245, 158, 11, 0.45)',
                  color: '#fde68a',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                }}
              >
                VISTA PREVIA DE ADMINISTRADOR — Este curso está en estado{' '}
                <strong>{courseGov.estado_curso.toUpperCase()}</strong>.
              </div>
            </div>
          )}

          <div className="cp-course-classroom-grid">
            {/* Barra móvil para abrir/cerrar temario */}
            <div className="cp-mobile-syllabus-bar">
              <div>
                <div style={{ fontSize: '0.72rem', color: '#a066ff', fontWeight: 800 }}>
                  PROGRESO: {progressPercent}% ({earnedPoints}/{totalPoints} pts)
                </div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#ffffff' }}>
                  {course.titulo}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileSyllabusOpen((o) => !o)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.5rem 0.9rem',
                  borderRadius: '10px',
                  border: '1px solid #a066ff',
                  background: 'rgba(160, 0, 255, 0.2)',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {mobileSyllabusOpen ? <X size={15} /> : <Menu size={15} />}
                {mobileSyllabusOpen ? 'Ocultar Temario' : 'Ver Temario'}
              </button>
            </div>

            {/* SIDEBAR DE TEMARIO Y PROGRESO PONDERADO */}
            <aside className={`cp-course-sidebar ${mobileSyllabusOpen ? '' : 'mobile-collapsed'}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
                <Link
                  href="/cursos"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    color: '#a066ff',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    textDecoration: 'none',
                    fontFamily: "'Outfit', sans-serif",
                  }}
                >
                  <ArrowLeft size={14} /> Catálogo
                </Link>

                <button
                  type="button"
                  onClick={() => setViewMode('overview')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Info size={13} /> Ficha del curso
                </button>
              </div>

              <h2
                style={{
                  fontFamily: "'Outfit', sans-serif",
                  fontSize: '1.3rem',
                  fontWeight: 800,
                  color: '#ffffff',
                  margin: '0 0 0.85rem 0',
                  lineHeight: 1.25,
                }}
              >
                {course.titulo}
              </h2>

              {/* Barra de Progreso Ponderado por Puntos */}
              <div
                style={{
                  marginBottom: '1rem',
                  padding: '0.9rem 1rem',
                  borderRadius: '12px',
                  background: 'rgba(160, 102, 255, 0.08)',
                  border: '1px solid #4a21a5',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '0.78rem',
                    color: '#cbd5e1',
                    marginBottom: '0.4rem',
                    fontFamily: "'Outfit', sans-serif",
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700, color: '#a066ff' }}>
                    <Award size={14} color="#a066ff" /> Progreso Ponderado
                  </span>
                  <strong style={{ color: '#ffffff' }}>{progressPercent}%</strong>
                </div>
                <div
                  style={{
                    height: 8,
                    borderRadius: 999,
                    background: 'rgba(255,255,255,0.08)',
                    overflow: 'hidden',
                    marginBottom: '0.4rem',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${progressPercent}%`,
                      background:
                        progressPercent >= courseGov.porcentaje_minimo_certificado
                          ? 'linear-gradient(90deg, #10b981, #34d399)'
                          : 'linear-gradient(90deg, #7928ca, #a000ff)',
                      transition: 'width 0.35s ease',
                    }}
                  />
                </div>
                <div style={{ fontSize: '0.72rem', color: '#94a3b8', textAlign: 'right', fontFamily: "'Outfit', sans-serif" }}>
                  <strong>{earnedPoints}</strong> / {totalPoints} pts obtenidos
                </div>
              </div>

              {/* Botón de Certificado Oficial cuando alcanza el % mínimo */}
              {canEarnCert && (
                <div
                  style={{
                    marginBottom: '1.2rem',
                    padding: '0.9rem',
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.16), rgba(160, 0, 255, 0.18))',
                    border: '1px solid #10b981',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', fontWeight: 800, color: '#6ee7b7', marginBottom: '0.5rem' }}>
                    <ShieldCheck size={16} /> ¡CERTIFICADO DESBLOQUEADO!
                  </div>
                  <button
                    type="button"
                    disabled={issuingCert}
                    onClick={handleIssueCertificate}
                    style={{
                      width: '100%',
                      padding: '0.62rem 0.9rem',
                      borderRadius: '9px',
                      border: 'none',
                      background: 'linear-gradient(90deg, #10b981, #059669)',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.4rem',
                    }}
                  >
                    <Award size={15} />
                    {issuingCert
                      ? 'Emitiendo Certificado...'
                      : certificate
                        ? 'Ver / Descargar Certificado'
                        : 'Obtener Certificado Oficial'}
                  </button>
                  {certError && (
                    <div style={{ marginTop: '0.45rem', fontSize: '0.75rem', color: '#fca5a5' }}>
                      {certError}
                    </div>
                  )}
                </div>
              )}

              {/* Módulos y Unidades */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1rem',
                  maxHeight: '54vh',
                  overflowY: 'auto',
                }}
              >
                {course.modulos.map((mod, mIdx) => (
                  <div key={mod.id}>
                    <div
                      style={{
                        fontFamily: "'Outfit', sans-serif",
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        letterSpacing: '0.06em',
                        textTransform: 'uppercase',
                        color: '#a066ff',
                        marginBottom: '0.45rem',
                      }}
                    >
                      {mod.titulo}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                      {mod.lecciones.map((lec, lIdx) => {
                        const fIdx = flatLessons.findIndex(
                          (f) => f.modIdx === mIdx && f.lecIdx === lIdx
                        );
                        const flatRef = flatLessons[fIdx];
                        if (!flatRef) return null;

                        const isCurrent = fIdx === currentFlatIdx;
                        const rec = recordsByKey[flatRef.unitKey];
                        const isDone = isUnitAccredited(flatRef.unitKey);
                        const isPending = rec?.estado === 'pendiente_revision';
                        const isSeqLocked = isUnitSeqLocked(fIdx);

                        const badge =
                          flatRef.unitFormat === 'examen'
                            ? { label: 'EXAMEN', color: '#a066ff', bg: 'rgba(160,102,255,0.18)' }
                            : flatRef.unitFormat === 'laboratorio'
                              ? { label: 'LAB', color: '#67e8f9', bg: 'rgba(34,211,238,0.18)' }
                              : null;

                        return (
                          <button
                            key={lec.id}
                            type="button"
                            disabled={isSeqLocked}
                            title={
                              isSeqLocked
                                ? 'Acredita la unidad anterior para desbloquear esta sección'
                                : undefined
                            }
                            onClick={() => {
                              if (isSeqLocked) return;
                              setCurrentFlatIdx(fIdx);
                              setMobileSyllabusOpen(false);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '0.5rem',
                              textAlign: 'left',
                              padding: '0.62rem 0.75rem',
                              borderRadius: '10px',
                              border: isCurrent
                                ? '1px solid #a066ff'
                                : '1px solid rgba(74, 33, 165, 0.35)',
                              background: isCurrent
                                ? 'rgba(160, 102, 255, 0.16)'
                                : 'transparent',
                              color: isSeqLocked
                                ? '#64748b'
                                : isCurrent
                                  ? '#ffffff'
                                  : '#cbd5e1',
                              cursor: isSeqLocked ? 'not-allowed' : 'pointer',
                              opacity: isSeqLocked ? 0.62 : 1,
                              fontFamily: "'Outfit', sans-serif",
                              transition: 'all 0.15s ease',
                            }}
                          >
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.45rem',
                                fontSize: '0.82rem',
                                fontWeight: isCurrent ? 700 : 500,
                                minWidth: 0,
                              }}
                            >
                              {isDone ? (
                                <CheckCircle2 size={15} color="#10b981" style={{ flexShrink: 0 }} />
                              ) : isSeqLocked ? (
                                <Lock size={14} color="#64748b" style={{ flexShrink: 0 }} />
                              ) : isPending ? (
                                <Clock size={15} color="#fbbf24" style={{ flexShrink: 0 }} />
                              ) : (
                                <Circle size={15} color="#64748b" style={{ flexShrink: 0 }} />
                              )}
                              {badge && (
                                <span
                                  style={{
                                    padding: '0.08rem 0.35rem',
                                    borderRadius: '4px',
                                    background: badge.bg,
                                    color: badge.color,
                                    fontFamily: 'monospace',
                                    fontSize: '0.62rem',
                                    fontWeight: 800,
                                    flexShrink: 0,
                                  }}
                                >
                                  {badge.label}
                                </span>
                              )}
                              <span
                                style={{
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {lec.titulo}
                              </span>
                            </span>
                            <span
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                color: isDone ? '#6ee7b7' : '#a066ff',
                                flexShrink: 0,
                              }}
                            >
                              +{flatRef.pesoPuntos}p
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </aside>

            {/* HOJA PRINCIPAL DE UNIDAD + COMUNIDAD */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', minWidth: 0 }}>
              <section
                className={`cms-page-sheet ${
                  activeItem?.lesson.configuracion_pagina?.maxWidth === 'wide'
                    ? 'wide'
                    : activeItem?.lesson.configuracion_pagina?.maxWidth === 'full'
                      ? 'full'
                      : ''
                } ${
                  activeItem?.lesson.configuracion_pagina?.pattern === 'grid'
                    ? 'pattern-grid'
                    : activeItem?.lesson.configuracion_pagina?.pattern === 'dots'
                      ? 'pattern-dots'
                      : ''
                }`}
                style={{
                  margin: 0,
                  maxWidth: '100%',
                  backgroundColor:
                    activeItem?.lesson.configuracion_pagina?.sheetBg || '#0b0617',
                  borderColor:
                    activeItem?.lesson.configuracion_pagina?.accentBorder ||
                    'rgba(168, 85, 247, 0.22)',
                  minWidth: 0,
                }}
              >
                {activeItem ? (
                  <>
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
                        {/* Cabecera de Lección */}
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.75rem',
                            paddingBottom: '1.15rem',
                            marginBottom: '1.75rem',
                            borderBottom: '1px solid rgba(168, 85, 247, 0.18)',
                          }}
                        >
                          <div>
                            <span
                              style={{
                                fontFamily: 'monospace',
                                fontSize: '0.74rem',
                                color: '#c084fc',
                                letterSpacing: '0.12em',
                                textTransform: 'uppercase',
                              }}
                            >
                              {activeItem.modTitle}
                            </span>
                            <h1
                              style={{
                                fontFamily: "'Outfit', sans-serif",
                                fontSize: '1.75rem',
                                fontWeight: 800,
                                color: '#ffffff',
                                margin: '0.2rem 0 0 0',
                              }}
                            >
                              {activeItem.lesson.titulo}
                            </h1>
                          </div>

                          <div
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              gap: '0.85rem',
                              fontSize: '0.8rem',
                              color: '#cbd5e1',
                              fontFamily: "'Outfit', sans-serif",
                            }}
                          >
                            <span
                              style={{
                                padding: '0.22rem 0.65rem',
                                borderRadius: '999px',
                                background: 'rgba(160, 102, 255, 0.16)',
                                border: '1px solid #4a21a5',
                                color: '#a066ff',
                                fontWeight: 700,
                                fontSize: '0.74rem',
                              }}
                            >
                              Valor: +{activeItem.pesoPuntos} pts
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                              <BookOpen size={14} color="#a066ff" />
                              {activeItem.lesson.tipo.toUpperCase()}
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                              <Clock size={14} color="#a066ff" />
                              {activeItem.lesson.duracion_estimada_minutos} min
                            </span>
                          </div>
                        </div>

                        {requiredActivityBlocks.length > 0 && !isUnitAccredited(activeItem.unitKey) && (
                          <div
                            style={{
                              marginBottom: '1.4rem',
                              padding: '0.75rem 1.1rem',
                              borderRadius: '10px',
                              background: allActivitiesSolved
                                ? 'rgba(16, 185, 129, 0.12)'
                                : 'rgba(147, 51, 234, 0.12)',
                              border: `1px solid ${
                                allActivitiesSolved
                                  ? 'rgba(16, 185, 129, 0.4)'
                                  : 'rgba(168, 85, 247, 0.35)'
                              }`,
                              fontSize: '0.83rem',
                              color: allActivitiesSolved ? '#6ee7b7' : '#e9d5ff',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              gap: '0.5rem',
                            }}
                          >
                            <span>
                              Actividades prácticas de esta lección:{' '}
                              <strong>
                                {solvedCountInActive} / {requiredActivityBlocks.length} resueltas
                              </strong>
                            </span>
                            {!allActivitiesSolved && (
                              <span style={{ fontSize: '0.76rem', color: '#cbd5e1' }}>
                                Resuélvelas para desbloquear los +{activeItem.pesoPuntos} pts
                              </span>
                            )}
                          </div>
                        )}

                        <div className="cms-blocks-flow" style={{ gap: '1.25rem' }}>
                          {activeLessonBlocks.map((block) => (
                            <div
                              key={block.id}
                              className={`cms-flow-w-${block.style?.boxWidth || 100}`}
                            >
                              <CmsBlockRenderer
                                block={block}
                                onActivitySolved={handleMarkBlockSolved}
                              />
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    {/* Navegación Inferior (respeta bloqueo secuencial) */}
                    <div
                      style={{
                        marginTop: '3rem',
                        paddingTop: '1.5rem',
                        borderTop: '1px solid rgba(168, 85, 247, 0.2)',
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
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.45rem',
                          padding: '0.65rem 1.15rem',
                          borderRadius: '10px',
                          border: '1px solid rgba(255,255,255,0.14)',
                          background: 'rgba(255,255,255,0.04)',
                          color: currentFlatIdx === 0 ? '#475569' : '#e2e8f0',
                          fontWeight: 700,
                          cursor: currentFlatIdx === 0 ? 'not-allowed' : 'pointer',
                        }}
                      >
                        <ArrowLeft size={15} /> Anterior
                      </button>

                      {activeItem.unitFormat === 'leccion' && (
                        <button
                          type="button"
                          disabled={!allActivitiesSolved && !isUnitAccredited(activeItem.unitKey)}
                          onClick={() => toggleLessonComplete(activeItem)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            padding: '0.7rem 1.35rem',
                            borderRadius: '10px',
                            border: isUnitAccredited(activeItem.unitKey)
                              ? '1px solid #10b981'
                              : '1px solid rgba(168, 85, 247, 0.5)',
                            background: isUnitAccredited(activeItem.unitKey)
                              ? 'rgba(16, 185, 129, 0.16)'
                              : !allActivitiesSolved
                                ? 'rgba(255,255,255,0.05)'
                                : 'rgba(147, 51, 234, 0.22)',
                            color: isUnitAccredited(activeItem.unitKey)
                              ? '#6ee7b7'
                              : !allActivitiesSolved
                                ? '#64748b'
                                : '#ffffff',
                            fontWeight: 700,
                            cursor:
                              !allActivitiesSolved && !isUnitAccredited(activeItem.unitKey)
                                ? 'not-allowed'
                                : 'pointer',
                          }}
                        >
                          {!allActivitiesSolved && !isUnitAccredited(activeItem.unitKey) ? (
                            <>
                              <Lock size={15} /> Completa las actividades primero
                            </>
                          ) : (
                            <>
                              <CheckCircle2 size={16} />
                              {isUnitAccredited(activeItem.unitKey)
                                ? `Acreditada (+${activeItem.pesoPuntos} pts)`
                                : `Completar Lección (+${activeItem.pesoPuntos} pts)`}
                            </>
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isNextDisabled}
                        title={
                          isNextDisabled && currentFlatIdx < flatLessons.length - 1
                            ? 'Acredita esta unidad para desbloquear la siguiente'
                            : undefined
                        }
                        onClick={async () => {
                          if (isNextDisabled) return;
                          if (
                            activeItem.unitFormat === 'leccion' &&
                            allActivitiesSolved &&
                            !isUnitAccredited(activeItem.unitKey)
                          ) {
                            await saveEvaluationRecord(activeItem, 'completado', 100);
                          }
                          setCurrentFlatIdx((i) => Math.min(flatLessons.length - 1, i + 1));
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.45rem',
                          padding: '0.65rem 1.25rem',
                          borderRadius: '10px',
                          border: 'none',
                          background: isNextDisabled ? 'rgba(255,255,255,0.06)' : '#a000ff',
                          color: isNextDisabled ? '#64748b' : '#ffffff',
                          fontWeight: 700,
                          cursor: isNextDisabled ? 'not-allowed' : 'pointer',
                          boxShadow: isNextDisabled
                            ? 'none'
                            : '0 4px 16px rgba(160, 0, 255, 0.4)',
                          fontFamily: "'Outfit', sans-serif",
                        }}
                      >
                        {isNextDisabled && currentFlatIdx < flatLessons.length - 1 ? (
                          <>
                            <Lock size={14} /> Bloqueado
                          </>
                        ) : (
                          <>
                            Siguiente <ArrowRight size={15} />
                          </>
                        )}
                      </button>
                    </div>
                  </>
                ) : (
                  <p style={{ color: '#94a3b8' }}>Este curso aún no contiene unidades.</p>
                )}
              </section>

              {/* PANEL INTERACTIVO DE COMUNIDAD: DUDAS, NOTAS PERSONALES Y RESEÑA */}
              {activeItem && (
                <section
                  style={{
                    background: '#0d061c',
                    border: '1px solid #4a21a5',
                    borderRadius: '16px',
                    padding: '1.4rem 1.5rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                      marginBottom: '1.25rem',
                      borderBottom: '1px solid rgba(74, 33, 165, 0.45)',
                      paddingBottom: '0.85rem',
                    }}
                  >
                    {[
                      {
                        id: 'comments',
                        label: `Dudas y Comentarios (${comments.length})`,
                        icon: <MessageSquare size={15} />,
                      },
                      {
                        id: 'notes',
                        label: 'Mis Notas Personales',
                        icon: <StickyNote size={15} />,
                      },
                      {
                        id: 'review',
                        label: `Calificar Curso (${reviews.length})`,
                        icon: <Star size={15} />,
                      },
                    ].map((tab) => {
                      const active = communityTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setCommunityTab(tab.id as any)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.4rem',
                            padding: '0.5rem 0.95rem',
                            borderRadius: '10px',
                            border: active ? '1px solid #a066ff' : '1px solid transparent',
                            background: active ? 'rgba(160, 0, 255, 0.22)' : 'rgba(255,255,255,0.03)',
                            color: active ? '#ffffff' : '#94a3b8',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                          }}
                        >
                          {tab.icon} {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* TAB 1: DUDAS Y COMENTARIOS */}
                  {communityTab === 'comments' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <form onSubmit={handlePostComment} style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                        <textarea
                          rows={2}
                          value={newComment}
                          onChange={(e) => setNewComment(e.target.value)}
                          placeholder={`Escribe una duda técnica o aporte sobre "${activeItem.lesson.titulo}"...`}
                          style={{
                            width: '100%',
                            background: '#080312',
                            border: '1px solid #4a21a5',
                            borderRadius: '10px',
                            padding: '0.8rem 1rem',
                            color: '#ffffff',
                            fontSize: '0.88rem',
                            outline: 'none',
                            resize: 'vertical',
                          }}
                        />
                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <button
                            type="submit"
                            disabled={postingComment || newComment.trim().length < 2}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.4rem',
                              padding: '0.55rem 1.15rem',
                              borderRadius: '9px',
                              border: 'none',
                              background: '#a000ff',
                              color: '#ffffff',
                              fontWeight: 700,
                              fontSize: '0.82rem',
                              cursor: 'pointer',
                              opacity: postingComment || newComment.trim().length < 2 ? 0.55 : 1,
                            }}
                          >
                            <Send size={14} /> {postingComment ? 'Publicando...' : 'Publicar Comentario'}
                          </button>
                        </div>
                      </form>

                      {comments.length === 0 ? (
                        <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>
                          Sin preguntas todavía en esta unidad. ¡Inicia la conversación!
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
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
                                  padding: '0.9rem 1.05rem',
                                  borderRadius: '12px',
                                  background: '#080312',
                                  border: '1px solid rgba(74, 33, 165, 0.45)',
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                                    <strong style={{ fontSize: '0.86rem', color: '#ffffff' }}>
                                      {c.usuario_nombre}
                                    </strong>
                                    {isCommentStaff && (
                                      <span
                                        style={{
                                          fontSize: '0.65rem',
                                          fontWeight: 800,
                                          padding: '0.1rem 0.45rem',
                                          borderRadius: '999px',
                                          background: 'rgba(160, 0, 255, 0.25)',
                                          border: '1px solid #a066ff',
                                          color: '#e9d5ff',
                                        }}
                                      >
                                        STAFF
                                      </span>
                                    )}
                                    <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                      {new Date(c.creado_en).toLocaleDateString('es-MX')}
                                    </span>
                                  </div>
                                  {canDelete && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteComment(c.id)}
                                      title="Eliminar comentario"
                                      style={{
                                        background: 'none',
                                        border: 'none',
                                        color: '#94a3b8',
                                        cursor: 'pointer',
                                        padding: 2,
                                      }}
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  )}
                                </div>
                                <p style={{ margin: 0, color: '#cbd5e1', fontSize: '0.88rem', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
                                  {c.contenido}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 2: MIS NOTAS PERSONALES */}
                  {communityTab === 'notes' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      <p style={{ margin: 0, fontSize: '0.82rem', color: '#94a3b8' }}>
                        Tus notas privadas para <strong>{activeItem.lesson.titulo}</strong> se guardan en tu cuenta.
                      </p>
                      <textarea
                        rows={5}
                        value={personalNote}
                        onChange={(e) => setPersonalNote(e.target.value)}
                        placeholder="Apunta comandos clave, dudas, resúmenes o enlaces de estudio..."
                        style={{
                          width: '100%',
                          background: '#080312',
                          border: '1px solid #4a21a5',
                          borderRadius: '10px',
                          padding: '0.9rem 1rem',
                          color: '#f8fafc',
                          fontSize: '0.88rem',
                          lineHeight: 1.6,
                          outline: 'none',
                        }}
                      />
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.8rem', color: '#6ee7b7' }}>
                          {noteSavedMsg ? '✔ Nota guardada en tu perfil' : ''}
                        </span>
                        <button
                          type="button"
                          disabled={savingNote}
                          onClick={handleSaveNote}
                          style={{
                            padding: '0.55rem 1.2rem',
                            borderRadius: '9px',
                            border: 'none',
                            background: '#a000ff',
                            color: '#ffffff',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                          }}
                        >
                          {savingNote ? 'Guardando...' : 'Guardar Nota'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* TAB 3: CALIFICAR Y RESEÑAR EL CURSO */}
                  {communityTab === 'review' && (
                    <form onSubmit={handleSaveReview} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.86rem', color: '#cbd5e1', fontWeight: 600 }}>
                          Tu calificación:
                        </span>
                        {[1, 2, 3, 4, 5].map((starVal) => (
                          <button
                            key={starVal}
                            type="button"
                            onClick={() => setMyRating(starVal)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}
                          >
                            <Star
                              size={22}
                              fill={starVal <= myRating ? '#fbbf24' : 'transparent'}
                              color={starVal <= myRating ? '#fbbf24' : '#64748b'}
                            />
                          </button>
                        ))}
                        <span style={{ fontSize: '0.82rem', color: '#fde68a', fontWeight: 700 }}>
                          {myRating} / 5
                        </span>
                      </div>

                      <textarea
                        rows={3}
                        value={myReviewText}
                        onChange={(e) => setMyReviewText(e.target.value)}
                        placeholder="¿Qué te pareció el contenido, los laboratorios y los proyectos del curso?"
                        style={{
                          width: '100%',
                          background: '#080312',
                          border: '1px solid #4a21a5',
                          borderRadius: '10px',
                          padding: '0.85rem 1rem',
                          color: '#ffffff',
                          fontSize: '0.88rem',
                          outline: 'none',
                        }}
                      />

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.8rem', color: '#6ee7b7' }}>
                          {reviewSavedMsg ? '✔ Reseña publicada correctamente' : ''}
                        </span>
                        <button
                          type="submit"
                          disabled={savingReview}
                          style={{
                            padding: '0.58rem 1.25rem',
                            borderRadius: '9px',
                            border: 'none',
                            background: '#a000ff',
                            color: '#ffffff',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                          }}
                        >
                          {savingReview ? 'Guardando...' : 'Publicar Reseña'}
                        </button>
                      </div>
                    </form>
                  )}
                </section>
              )}
            </div>
          </div>
        </>
      )}
    </DashboardComponent>
  );
}
