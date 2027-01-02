import { neonQuery } from './auth/_db';

let notificationsSchemaReady = false;

export async function ensureNotificationsSchema() {
  if (notificationsSchemaReady) return;
  try {
    await neonQuery(`
      CREATE TABLE IF NOT EXISTS notificaciones_cms (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        usuario_correo VARCHAR(255) NOT NULL,
        tipo VARCHAR(40) DEFAULT 'info',
        titulo VARCHAR(200) NOT NULL,
        mensaje TEXT DEFAULT '',
        enlace VARCHAR(300) DEFAULT '',
        leida BOOLEAN DEFAULT FALSE,
        creado_en TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    await neonQuery(`
      CREATE INDEX IF NOT EXISTS idx_notificaciones_correo_fecha
      ON notificaciones_cms (LOWER(usuario_correo), creado_en DESC);
    `);
    notificationsSchemaReady = true;
  } catch (err) {
    console.warn('Notifications schema init warning:', err);
  }
}

export interface NotifyUserParams {
  toEmail: string;
  tipo: 'qa_reply' | 'lab_graded' | 'certificate' | 'enrollment' | 'info';
  titulo: string;
  mensaje: string;
  enlace?: string;
  sendEmail?: boolean;
}

export async function notifyUser(params: NotifyUserParams) {
  const email = String(params.toEmail || '').trim().toLowerCase();
  if (!email) return;

  try {
    await ensureNotificationsSchema();
    await neonQuery(
      `INSERT INTO notificaciones_cms (usuario_correo, tipo, titulo, mensaje, enlace)
       VALUES ($1, $2, $3, $4, $5);`,
      [
        email,
        params.tipo,
        params.titulo.slice(0, 200),
        params.mensaje.slice(0, 1200),
        (params.enlace || '').slice(0, 300),
      ]
    );
  } catch (err) {
    console.warn('Notification DB insert warning:', err);
  }

  if (!params.sendEmail) return;
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return;

  try {
    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '');
    const fullLink =
      params.enlace && params.enlace.startsWith('/') && appUrl
        ? `${appUrl}${params.enlace}`
        : params.enlace || '';

    const html = `
      <div style="background:#f8fafc;padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
        <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
          <div style="padding:20px 26px;border-bottom:1px solid #e2e8f0;background:#ffffff;">
            <span style="font-size:18px;font-weight:800;letter-spacing:-0.02em;color:#0f172a;">
              CODE<span style="color:#4f46e5;">PULSE</span> Academy
            </span>
          </div>
          <div style="padding:28px 26px;">
            <h2 style="margin:0 0 12px;font-size:19px;font-weight:700;color:#0f172a;">
              ${params.titulo}
            </h2>
            <p style="margin:0 0 22px;font-size:15px;line-height:1.65;color:#334155;">
              ${params.mensaje}
            </p>
            ${
              fullLink
                ? `<a href="${fullLink}" style="display:inline-block;padding:11px 20px;border-radius:8px;background:#0f172a;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;">Ver en CodePulse</a>`
                : ''
            }
          </div>
          <div style="padding:16px 26px;border-top:1px solid #e2e8f0;background:#f8fafc;font-size:12px;color:#64748b;">
            Notificación automática de CodePulse Academy.
          </div>
        </div>
      </div>
    `;

    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: 'CodePulse Academy <onboarding@resend.dev>',
        to: [email],
        subject: `${params.titulo} — CodePulse Academy`,
        html,
      }),
    });
  } catch (err) {
    console.warn('Notification email send warning:', err);
  }
}
