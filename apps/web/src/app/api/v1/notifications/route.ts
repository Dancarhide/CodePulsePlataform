import { NextResponse } from 'next/server';
import { neonQuery, getAuthUser } from '../auth/_db';
import { ensureNotificationsSchema } from '../_notify';

export async function GET(request: Request) {
  try {
    await ensureNotificationsSchema();
    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json({ notifications: [], unreadCount: 0 }, { status: 200 });
    }

    const { rows } = await neonQuery(
      `SELECT id, tipo, titulo, mensaje, enlace, leida, creado_en
         FROM notificaciones_cms
        WHERE LOWER(usuario_correo) = LOWER($1)
        ORDER BY creado_en DESC
        LIMIT 30;`,
      [authUser.email]
    );

    const unreadCount = rows.filter((n) => !n.leida).length;
    return NextResponse.json({ notifications: rows, unreadCount });
  } catch (error: any) {
    console.error('Notifications GET error:', error);
    return NextResponse.json(
      { notifications: [], unreadCount: 0, detail: error.message },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    await ensureNotificationsSchema();
    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json({ detail: 'Debes iniciar sesión.' }, { status: 401 });
    }

    const body = await request.json();
    if (body.markAll) {
      await neonQuery(
        `UPDATE notificaciones_cms
            SET leida = TRUE
          WHERE LOWER(usuario_correo) = LOWER($1) AND leida = FALSE;`,
        [authUser.email]
      );
      return NextResponse.json({ success: true });
    }

    if (body.id) {
      await neonQuery(
        `UPDATE notificaciones_cms
            SET leida = TRUE
          WHERE id = $1::uuid AND LOWER(usuario_correo) = LOWER($2);`,
        [body.id, authUser.email]
      );
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ detail: 'Indica id o markAll.' }, { status: 400 });
  } catch (error: any) {
    console.error('Notifications PATCH error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al actualizar notificaciones.' },
      { status: 500 }
    );
  }
}
