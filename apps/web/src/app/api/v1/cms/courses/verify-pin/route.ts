import { NextResponse } from 'next/server';
import { neonQuery } from '../../../auth/_db';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const slug = String(body.slug || '').trim();
    const pin = String(body.pin || '').trim();

    if (!slug || !pin) {
      return NextResponse.json({ valid: false, detail: 'Slug y código son obligatorios.' }, { status: 400 });
    }

    const { rows } = await neonQuery(
      `SELECT configuracion_curso FROM cursos WHERE slug = $1 AND eliminado_en IS NULL LIMIT 1;`,
      [slug]
    );

    if (rows.length === 0) {
      return NextResponse.json({ valid: false, detail: 'Curso no encontrado.' }, { status: 404 });
    }

    const cfg =
      rows[0].configuracion_curso && typeof rows[0].configuracion_curso === 'object'
        ? rows[0].configuracion_curso
        : {};
    const expectedPin = String(cfg.codigo_acceso || '').trim();

    if (!expectedPin || pin === expectedPin) {
      return NextResponse.json({ valid: true });
    }

    return NextResponse.json({ valid: false, detail: 'Código de acceso incorrecto.' }, { status: 403 });
  } catch (error: any) {
    console.error('Verify PIN error:', error);
    return NextResponse.json({ valid: false, detail: 'Error al verificar código.' }, { status: 500 });
  }
}
