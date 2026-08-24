import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const runtime = 'nodejs';

const sourceLanding = readFile(
  path.join(process.cwd(), 'public', 'source-landing.html'),
  'utf8',
).then((html) =>
  html.replace(
    /\s*<link\b[^>]*href=["']https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>\s*/gi,
    '\n',
  ),
);

export async function GET(): Promise<Response> {
  return new Response(await sourceLanding, {
    headers: {
      'Cache-Control': 'public, max-age=3600',
      'Content-Type': 'text/html; charset=utf-8',
    },
  });
}
