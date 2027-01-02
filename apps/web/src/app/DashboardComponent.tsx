'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, LogIn, Bell, CheckCheck } from 'lucide-react';
import { UserProfile } from './LoginComponent';
import { getAuthHeaders } from './lib/authHeaders';
import './dashboard.css';

interface UserNotification {
  id: string;
  tipo: string;
  titulo: string;
  mensaje: string;
  enlace: string;
  leida: boolean;
  creado_en: string;
}

interface DashboardProps {
  user?: UserProfile;
  onLogout?: () => void;
  hideFooter?: boolean;
  allowPublic?: boolean;
  lightNavbar?: boolean;
  children?: React.ReactNode;
}

export default function DashboardComponent({
  user: propUser,
  onLogout,
  hideFooter,
  allowPublic = false,
  lightNavbar = false,
  children,
}: DashboardProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(propUser || null);
  const [mounted, setMounted] = useState(false);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(async () => {
    const headers = getAuthHeaders();
    if (!headers.Authorization) return;
    try {
      const res = await fetch('/api/v1/notifications', { cache: 'no-store', headers });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.notifications)) {
        setNotifications(data.notifications);
        setUnreadCount(Number(data.unreadCount || 0));
      }
    } catch {
      // silencioso
    }
  }, []);

  useEffect(() => {
    if (!mounted || !user) return;
    loadNotifications();
    const timer = setInterval(loadNotifications, 60000);
    return () => clearInterval(timer);
  }, [mounted, user, loadNotifications]);

  useEffect(() => {
    if (!notifOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [notifOpen]);

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, leida: true })));
    setUnreadCount(0);
    await fetch('/api/v1/notifications', {
      method: 'PATCH',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ markAll: true }),
    }).catch(() => {});
  };

  const handleOpenNotification = async (n: UserNotification) => {
    setNotifOpen(false);
    if (!n.leida) {
      setNotifications((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, leida: true } : item))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      fetch('/api/v1/notifications', {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ id: n.id }),
      }).catch(() => {});
    }
    if (n.enlace) {
      router.push(n.enlace);
    }
  };

  useEffect(() => {
    setMounted(true);
    if (propUser) {
      setUser(propUser);
      return;
    }
    const activeSession = localStorage.getItem('codepulse_active_session');
    if (activeSession) {
      try {
        const parsed: UserProfile = JSON.parse(activeSession);
        setUser(parsed);
      } catch {
        if (!allowPublic) router.replace('/');
      }
    } else if (!allowPublic) {
      router.replace('/');
    }
  }, [propUser, router, allowPublic]);

  const isAdmin =
    !!user &&
    (user.rol === 'admin' ||
      user.correo === 'admin@codepulse.com' ||
      user.username === 'admin');

  useEffect(() => {
    if (mounted && user && pathname === '/cms' && !isAdmin) {
      router.replace('/home');
    }
  }, [mounted, user, pathname, isAdmin, router]);

  const handleLogout = () => {
    localStorage.removeItem('codepulse_active_session');
    localStorage.removeItem('codepulse_access_token');
    if (onLogout) {
      onLogout();
    } else {
      router.push('/');
    }
  };

  if (!mounted || (!user && !allowPublic)) {
    return <div className="amber-shell" />;
  }

  const navItems = [
    ...(user ? [{ href: '/home', label: 'Home' }] : []),
    { href: '/cursos', label: 'Cursos' },
    ...(user ? [{ href: '/perfil', label: 'Mi Perfil' }] : []),
    ...(isAdmin ? [{ href: '/cms', label: 'CMS' }] : []),
  ];

  return (
    <div
      className={`amber-shell ${lightNavbar ? 'amber-shell-light' : ''}`}
      style={
        lightNavbar
          ? { backgroundColor: '#f8fafc', color: '#0f172a' }
          : undefined
      }
    >
      {/* Navbar */}
      <header
        className="amber-navbar"
        style={
          lightNavbar
            ? {
                background: 'rgba(255, 255, 255, 0.96)',
                borderBottom: '1px solid #e2e8f0',
                color: '#0f172a',
              }
            : undefined
        }
      >
        <Link href="/home" className="amber-brand">
          <span
            className="amber-brand-title"
            style={lightNavbar ? { color: '#0f172a' } : undefined}
          >
            CODE<span className="amber-brand-accent" style={lightNavbar ? { color: '#4f46e5' } : undefined}>PULSE</span>
          </span>
        </Link>

        <div className="amber-nav-right">
          <nav className="amber-nav-links">
            {navItems.map((item) => {
              const isActive =
                pathname === item.href || pathname?.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`amber-nav-link ${isActive ? 'active' : ''}`}
                  style={
                    lightNavbar
                      ? { color: isActive ? '#4f46e5' : '#475569' }
                      : undefined
                  }
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="amber-user-zone">
            {user ? (
              <>
                <div ref={notifRef} style={{ position: 'relative' }}>
                  <button
                    type="button"
                    aria-label="Notificaciones"
                    onClick={() => {
                      setNotifOpen((o) => !o);
                      if (!notifOpen) loadNotifications();
                    }}
                    style={{
                      position: 'relative',
                      width: 36,
                      height: 36,
                      borderRadius: '10px',
                      border: `1px solid ${lightNavbar ? '#cbd5e1' : 'rgba(255,255,255,0.14)'}`,
                      background: lightNavbar ? '#ffffff' : 'rgba(255,255,255,0.05)',
                      color: lightNavbar ? '#334155' : '#e2e8f0',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <Bell size={16} />
                    {unreadCount > 0 && (
                      <span
                        style={{
                          position: 'absolute',
                          top: -4,
                          right: -4,
                          minWidth: 17,
                          height: 17,
                          padding: '0 4px',
                          borderRadius: '999px',
                          background: '#ef4444',
                          color: '#ffffff',
                          fontSize: '0.65rem',
                          fontWeight: 800,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 44,
                        right: 0,
                        width: 340,
                        maxWidth: '90vw',
                        maxHeight: 420,
                        overflowY: 'auto',
                        borderRadius: '14px',
                        background: lightNavbar ? '#ffffff' : '#12151f',
                        border: `1px solid ${lightNavbar ? '#e2e8f0' : 'rgba(255,255,255,0.12)'}`,
                        boxShadow: lightNavbar
                          ? '0 18px 44px rgba(15, 23, 42, 0.14)'
                          : '0 18px 44px rgba(0, 0, 0, 0.55)',
                        zIndex: 1200,
                        color: lightNavbar ? '#0f172a' : '#f8fafc',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.8rem 1rem',
                          borderBottom: `1px solid ${lightNavbar ? '#e2e8f0' : 'rgba(255,255,255,0.08)'}`,
                        }}
                      >
                        <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                          Notificaciones {unreadCount > 0 ? `(${unreadCount})` : ''}
                        </span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAllRead}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.28rem',
                              background: 'none',
                              border: 'none',
                              color: lightNavbar ? '#4f46e5' : '#a78bfa',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            <CheckCheck size={13} /> Marcar leídas
                          </button>
                        )}
                      </div>

                      {notifications.length === 0 ? (
                        <div
                          style={{
                            padding: '1.6rem 1rem',
                            textAlign: 'center',
                            fontSize: '0.8rem',
                            color: lightNavbar ? '#64748b' : '#94a3b8',
                          }}
                        >
                          Sin notificaciones nuevas por ahora.
                        </div>
                      ) : (
                        <div>
                          {notifications.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => handleOpenNotification(n)}
                              style={{
                                width: '100%',
                                textAlign: 'left',
                                padding: '0.8rem 1rem',
                                border: 'none',
                                borderBottom: `1px solid ${lightNavbar ? '#f1f5f9' : 'rgba(255,255,255,0.06)'}`,
                                background: n.leida
                                  ? 'transparent'
                                  : lightNavbar
                                    ? '#f8fafc'
                                    : 'rgba(99, 102, 241, 0.08)',
                                cursor: 'pointer',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.22rem',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                                <span
                                  style={{
                                    fontSize: '0.8rem',
                                    fontWeight: n.leida ? 600 : 700,
                                    color: lightNavbar ? '#0f172a' : '#f8fafc',
                                  }}
                                >
                                  {n.titulo}
                                </span>
                                {!n.leida && (
                                  <span
                                    style={{
                                      width: 7,
                                      height: 7,
                                      borderRadius: '999px',
                                      background: '#4f46e5',
                                      flexShrink: 0,
                                    }}
                                  />
                                )}
                              </div>
                              {n.mensaje && (
                                <span
                                  style={{
                                    fontSize: '0.76rem',
                                    color: lightNavbar ? '#475569' : '#94a3b8',
                                    lineHeight: 1.45,
                                    display: '-webkit-box',
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                  }}
                                >
                                  {n.mensaje}
                                </span>
                              )}
                              <span style={{ fontSize: '0.68rem', color: lightNavbar ? '#94a3b8' : '#64748b' }}>
                                {new Date(n.creado_en).toLocaleDateString('es-MX', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <Link
                  href="/perfil"
                  className="amber-user-pill"
                  style={{
                    textDecoration: 'none',
                    ...(lightNavbar
                      ? {
                          background: '#f1f5f9',
                          borderColor: '#cbd5e1',
                          color: '#0f172a',
                        }
                      : {}),
                  }}
                  title="Ir a Mi Perfil y Certificados"
                >
                  <span>@{user.username}</span>
                  {isAdmin && <span className="amber-admin-badge">ADMIN</span>}
                </Link>
                <button
                  onClick={handleLogout}
                  className="amber-rect-btn"
                  style={
                    lightNavbar
                      ? {
                          background: '#ffffff',
                          color: '#0f172a',
                          borderColor: '#cbd5e1',
                        }
                      : undefined
                  }
                >
                  <LogOut size={15} />
                  Salir
                </button>
              </>
            ) : (
              <Link
                href="/"
                className="amber-rect-btn"
                style={
                  lightNavbar
                    ? {
                        background: '#0f172a',
                        color: '#ffffff',
                        borderColor: '#0f172a',
                      }
                    : undefined
                }
              >
                <LogIn size={15} />
                Iniciar Sesión
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Contenido Principal */}
      <main className="amber-main">{children}</main>

      {/* Pie de Página Completo estilo Amber Studio */}
      {!hideFooter && (
        <footer className="amber-footer">
        <div className="amber-footer-top">
          <div>
            <Link href="/home" className="amber-brand">
              <span className="amber-brand-title">
                CODE<span className="amber-brand-accent">PULSE</span>
              </span>
            </Link>
            <p className="amber-footer-brand-desc">
              Plataforma latinoamericana de ingeniería de software, laboratorios interactivos
              y formación tecnológica de alto impacto.
            </p>
          </div>

          <div>
            <h4 className="amber-footer-col-title">Navegación</h4>
            <ul className="amber-footer-links">
              <li>
                <Link href="/home" className="amber-footer-link">Home</Link>
              </li>
              <li>
                <Link href="/cursos" className="amber-footer-link">Cursos &amp; Tracks</Link>
              </li>
              {isAdmin && (
                <li>
                  <Link href="/cms" className="amber-footer-link">Panel CMS (Admin)</Link>
                </li>
              )}
            </ul>
          </div>

          <div>
            <h4 className="amber-footer-col-title">Áreas TI</h4>
            <ul className="amber-footer-links">
              <li><span className="amber-footer-link">Desarrollo Full-Stack</span></li>
              <li><span className="amber-footer-link">Backend &amp; Microservicios</span></li>
              <li><span className="amber-footer-link">Ciberseguridad &amp; Cloud</span></li>
              <li><span className="amber-footer-link">Inteligencia Artificial</span></li>
            </ul>
          </div>

          <div>
            <h4 className="amber-footer-col-title">Comunidad LATAM</h4>
            <ul className="amber-footer-links">
              <li><span className="amber-footer-link">Laboratorios en Vivo</span></li>
              <li><span className="amber-footer-link">Torneos &amp; Hackathons</span></li>
              <li><span className="amber-footer-link">Certificados Verificables</span></li>
              <li><span className="amber-footer-link">Foro de Ingeniería</span></li>
            </ul>
          </div>
        </div>

        <div className="amber-footer-bottom">
          <span>© 2026 CODEPULSE PLATFORM // CREADO POR OMEGA DEV &amp; DANCAR DEV</span>
          <span>LATINOAMÉRICA • TODOS LOS DERECHOS RESERVADOS</span>
        </div>
      </footer>
      )}
    </div>
  );
}
