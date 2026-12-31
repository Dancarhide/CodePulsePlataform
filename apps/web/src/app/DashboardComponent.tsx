'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, LogIn } from 'lucide-react';
import { UserProfile } from './LoginComponent';
import './dashboard.css';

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
