import { NextResponse } from 'next/server';
import { neonQuery } from '../../../auth/_db';

export async function GET(
  _request: Request,
  context: { params: { id: string } }
) {
  try {
    const id = context.params?.id;
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
      return NextResponse.json({ detail: 'Archivo no encontrado.' }, { status: 404 });
    }

    const { rows } = await neonQuery(
      `SELECT nombre, mime_type, url, contenido_base64
         FROM medios_cms
        WHERE id = $1::uuid
        LIMIT 1;`,
      [id]
    );

    if (rows.length === 0) {
      return NextResponse.json({ detail: 'Archivo no encontrado.' }, { status: 404 });
    }

    const row = rows[0];
    if (row.url && /^https?:\/\//i.test(row.url) && !row.contenido_base64) {
      return NextResponse.redirect(row.url);
    }

    const buf = Buffer.from(row.contenido_base64 || '', 'base64');
    const mime = row.mime_type || 'application/octet-stream';
    const isInline =
      mime.startsWith('image/') ||
      mime === 'application/pdf' ||
      mime.startsWith('video/') ||
      mime.startsWith('text/');

    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Content-Length': String(buf.length),
        'Content-Disposition': `${isInline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(
          row.nombre || 'archivo'
        )}"`,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (error: any) {
    console.error('Media serve error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al descargar archivo.' },
      { status: 500 }
    );
  }
}
