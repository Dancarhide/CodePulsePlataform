import { NextResponse } from 'next/server';
import { neonQuery, getAuthUser, isStaffUser } from '../../auth/_db';

let mediaSchemaReady = false;

async function ensureMediaSchema() {
  if (mediaSchemaReady) return;
  try {
    await neonQuery(`
      CREATE TABLE IF NOT EXISTS medios_cms (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        nombre VARCHAR(240) NOT NULL,
        mime_type VARCHAR(120) NOT NULL,
        tamano_bytes INT DEFAULT 0,
        url TEXT DEFAULT '',
        contenido_base64 TEXT DEFAULT '',
        subido_por VARCHAR(255) DEFAULT '',
        creado_en TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    mediaSchemaReady = true;
  } catch (err) {
    console.warn('Media schema warning:', err);
  }
}

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB

export async function GET(request: Request) {
  try {
    await ensureMediaSchema();
    const authUser = getAuthUser(request);
    if (!isStaffUser(authUser)) {
      return NextResponse.json(
        { detail: 'Requiere permisos de instructor o administrador.' },
        { status: authUser ? 403 : 401 }
      );
    }

    const { rows } = await neonQuery(
      `SELECT id, nombre, mime_type, tamano_bytes, url, subido_por, creado_en
         FROM medios_cms
        ORDER BY creado_en DESC
        LIMIT 80;`
    );

    const files = rows.map((r) => ({
      ...r,
      url: r.url || `/api/v1/cms/media/${r.id}`,
    }));

    return NextResponse.json({ files });
  } catch (error: any) {
    console.error('Media GET error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al cargar la biblioteca de medios.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    await ensureMediaSchema();
    const authUser = getAuthUser(request);
    if (!isStaffUser(authUser)) {
      return NextResponse.json(
        { detail: 'Requiere permisos de instructor o administrador para subir archivos.' },
        { status: authUser ? 403 : 401 }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ detail: 'No se recibió ningún archivo.' }, { status: 400 });
    }

    if (file.size === 0) {
      return NextResponse.json({ detail: 'El archivo está vacío.' }, { status: 400 });
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { detail: 'El archivo excede el límite de 8 MB por subida directa.' },
        { status: 413 }
      );
    }

    const safeName = String(file.name || 'archivo')
      .replace(/[^\w.\- ()áéíóúÁÉÍÓÚñÑ]/g, '_')
      .slice(0, 220);
    const mimeType = file.type || 'application/octet-stream';
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let externalUrl = '';
    const blobToken = (process.env.BLOB_READ_WRITE_TOKEN || '').trim();

    if (blobToken) {
      try {
        const blobKey = `cms/${Date.now()}-${safeName.replace(/\s+/g, '-')}`;
        const blobRes = await fetch(
          `https://blob.vercel-storage.com/${encodeURIComponent(blobKey)}`,
          {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${blobToken}`,
              'Content-Type': mimeType,
              'x-api-version': '7',
              'x-add-random-suffix': '1',
            },
            body: buffer,
          }
        );
        if (blobRes.ok) {
          const blobJson = await blobRes.json();
          if (blobJson?.url) externalUrl = String(blobJson.url);
        }
      } catch (err) {
        console.warn('Vercel Blob fallback to DB:', err);
      }
    }

    const base64Body = externalUrl ? '' : buffer.toString('base64');
    const { rows } = await neonQuery(
      `INSERT INTO medios_cms (nombre, mime_type, tamano_bytes, url, contenido_base64, subido_por)
       VALUES ($1, $2, $3, $4, $5, LOWER($6))
       RETURNING id, nombre, mime_type, tamano_bytes, url, creado_en;`,
      [safeName, mimeType, file.size, externalUrl, base64Body, authUser!.email]
    );

    const record = rows[0];
    const resolvedUrl = record.url || `/api/v1/cms/media/${record.id}`;

    if (!record.url) {
      await neonQuery(`UPDATE medios_cms SET url = $1 WHERE id = $2::uuid;`, [
        resolvedUrl,
        record.id,
      ]).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      file: {
        ...record,
        url: resolvedUrl,
      },
    });
  } catch (error: any) {
    console.error('Media POST error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al subir archivo.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    await ensureMediaSchema();
    const authUser = getAuthUser(request);
    if (!isStaffUser(authUser)) {
      return NextResponse.json({ detail: 'Sin permisos.' }, { status: authUser ? 403 : 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ detail: 'ID requerido.' }, { status: 400 });
    }

    await neonQuery(`DELETE FROM medios_cms WHERE id = $1::uuid;`, [id]);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Media DELETE error:', error);
    return NextResponse.json(
      { detail: error.message || 'Error al eliminar archivo.' },
      { status: 500 }
    );
  }
}
