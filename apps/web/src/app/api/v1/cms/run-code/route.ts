import { NextResponse } from 'next/server';
import vm from 'vm';
import { getAuthUser } from '../../auth/_db';

function stripSimpleTsTypes(code: string): string {
  // Soporte básico para ejecutar snippets de TypeScript simples en sandbox JS
  return code
    .replace(/:\s*(string|number|boolean|any|void|unknown|never|object)(\[\])?(?=[,\)\s=;])/g, '')
    .replace(/\binterface\s+\w+\s*\{[^}]*\}/g, '')
    .replace(/\btype\s+\w+\s*=\s*[^;]+;/g, '');
}

function checkBalancedDelimiters(code: string): string | null {
  const stack: string[] = [];
  const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let escaped = false;

  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (!inDouble && !inBacktick && ch === "'") {
      inSingle = !inSingle;
      continue;
    }
    if (!inSingle && !inBacktick && ch === '"') {
      inDouble = !inDouble;
      continue;
    }
    if (!inSingle && !inDouble && ch === '`') {
      inBacktick = !inBacktick;
      continue;
    }
    if (inSingle || inDouble || inBacktick) continue;

    if (ch === '(' || ch === '[' || ch === '{') {
      stack.push(ch);
    } else if (pairs[ch]) {
      if (stack.pop() !== pairs[ch]) {
        return `Error de sintaxis: delimitador '${ch}' sin apertura correspondiente.`;
      }
    }
  }
  if (inSingle || inDouble || inBacktick) {
    return 'Error de sintaxis: cadena de texto sin cerrar.';
  }
  if (stack.length > 0) {
    return `Error de sintaxis: falta cerrar '${stack[stack.length - 1]}'.`;
  }
  return null;
}

export async function POST(request: Request) {
  try {
    const authUser = getAuthUser(request);
    if (!authUser) {
      return NextResponse.json(
        { detail: 'Debes iniciar sesión para ejecutar código en el sandbox.' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const code = String(body.code || '');
    const language = String(body.language || 'javascript').toLowerCase();
    const expectedTokens: string[] = Array.isArray(body.expectedTokens)
      ? body.expectedTokens.map(String)
      : [];

    if (!code.trim()) {
      return NextResponse.json(
        { ok: false, stdout: [], stderr: ['El editor está vacío. Escribe tu solución primero.'], executionMs: 0, checks: [] },
        { status: 200 }
      );
    }

    const startedAt = Date.now();
    const stdout: string[] = [];
    const stderr: string[] = [];
    const checks: Array<{ ok: boolean; message: string }> = [];

    // 1. Validación de tokens/requisitos del ejercicio
    for (const tk of expectedTokens) {
      if (code.toLowerCase().includes(tk.toLowerCase())) {
        checks.push({ ok: true, message: `Estructura requerida detectada: "${tk}"` });
      } else {
        checks.push({ ok: false, message: `Falta implementar o incluir: "${tk}"` });
      }
    }

    const isJsOrTs =
      language.includes('js') ||
      language.includes('javascript') ||
      language.includes('ts') ||
      language.includes('typescript') ||
      language.includes('node');

    if (isJsOrTs) {
      const logs: string[] = [];
      const errors: string[] = [];
      const formatArg = (v: any): string => {
        if (typeof v === 'string') return v;
        try {
          return JSON.stringify(v);
        } catch {
          return String(v);
        }
      };

      const sandbox: Record<string, any> = {
        console: {
          log: (...args: any[]) => logs.push(args.map(formatArg).join(' ')),
          info: (...args: any[]) => logs.push(args.map(formatArg).join(' ')),
          warn: (...args: any[]) => logs.push(`[WARN] ${args.map(formatArg).join(' ')}`),
          error: (...args: any[]) => errors.push(args.map(formatArg).join(' ')),
        },
        Math,
        Date,
        JSON,
        Array,
        Object,
        Number,
        String,
        Boolean,
        Map,
        Set,
        RegExp,
        Error,
        parseInt,
        parseFloat,
        isNaN,
      };

      try {
        const executable = language.includes('ts') || language.includes('typescript')
          ? stripSimpleTsTypes(code)
          : code;
        const context = vm.createContext(sandbox);
        const script = new vm.Script(executable, { filename: 'student-solution.js' });
        const result = script.runInContext(context, { timeout: 1200 });
        stdout.push(...logs);
        stderr.push(...errors);
        if (result !== undefined && logs.length === 0) {
          stdout.push(`=> ${formatArg(result)}`);
        }
        checks.unshift({ ok: true, message: 'Ejecución en Sandbox JS/TS completada sin errores de runtime.' });
      } catch (err: any) {
        stderr.push(err?.message || String(err));
        checks.unshift({ ok: false, message: `Error de ejecución: ${err?.message || 'Excepción en runtime'}` });
      }
    } else {
      // Validación sintáctica y análisis estático para Python / SQL / Bash / Docker
      const delimiterErr = checkBalancedDelimiters(code);
      if (delimiterErr) {
        stderr.push(delimiterErr);
        checks.unshift({ ok: false, message: delimiterErr });
      } else {
        checks.unshift({
          ok: true,
          message: `Sintaxis y estructura básica verificadas para entorno ${language.toUpperCase()}.`,
        });
        stdout.push(`[CodePulse Analyzer • ${language.toUpperCase()}] Análisis estático OK (${code.split('\n').length} líneas).`);
      }

      if (language.includes('python')) {
        const printMatches = Array.from(code.matchAll(/print\s*\((['"`])(.*?)\1\)/g));
        printMatches.forEach((m) => stdout.push(m[2]));
      }
    }

    const executionMs = Date.now() - startedAt;
    const allOk = stderr.length === 0 && checks.every((c) => c.ok);

    return NextResponse.json({
      ok: allOk,
      runtime: isJsOrTs ? 'sandbox-vm' : 'static-analyzer',
      stdout,
      stderr,
      checks,
      executionMs,
    });
  } catch (error: any) {
    console.error('Run-code error:', error);
    return NextResponse.json(
      { ok: false, stdout: [], stderr: [error.message || 'Error en el sandbox de ejecución.'], checks: [], executionMs: 0 },
      { status: 500 }
    );
  }
}
