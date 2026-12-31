'use client';

export interface StoredSessionUser {
  id?: string;
  nombre?: string;
  nombres?: string;
  apellido1?: string;
  correo: string;
  username: string;
  rol?: string;
}

export function getAuthToken(): string {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem('codepulse_access_token') || '';
}

export function getAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = getAuthToken();
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export function getActiveSessionUser(): StoredSessionUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('codepulse_active_session');
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      ...parsed,
      correo: parsed.correo || `${parsed.username || 'alumno'}@codepulse.local`,
      nombre: parsed.nombre || parsed.nombres || parsed.username || 'Estudiante',
      username: parsed.username || 'usuario',
      rol: parsed.rol || 'estudiante',
    };
  } catch {
    return null;
  }
}

export function isSessionStaff(user: StoredSessionUser | null): boolean {
  if (!user) return false;
  return (
    user.rol === 'admin' ||
    user.rol === 'instructor' ||
    user.correo === 'admin@codepulse.com' ||
    user.username === 'admin'
  );
}
