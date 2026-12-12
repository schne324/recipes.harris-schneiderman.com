/**
 * Local-only admin API, mounted as Vite dev-server middleware (admin/vite.config.ts).
 * Reads/writes recipe files on disk and runs git. Never part of the site build.
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { recipeFileSchema, SLUG_RE, type RecipeData } from '../../src/content/schema';
import {
  listSlugs,
  readRecipeFile,
  recipePath,
  RECIPES_DIR,
  ROOT,
  serializeRecipe,
  validateRecipe,
} from '../../src/lib/recipe-files';

const run = promisify(execFile);
export const ADMIN_PORT = 4322;
const ALLOWED_HOSTS = new Set([`127.0.0.1:${ADMIN_PORT}`, `localhost:${ADMIN_PORT}`]);
const PREFIX = '/__admin/api';

type Handler = (req: IncomingMessage, params: string[]) => Promise<unknown>;

class HttpError extends Error {
  constructor(public status: number, message: string, public body?: unknown) {
    super(message);
  }
}

async function readBody(req: IncomingMessage, limit = 25 * 1024 * 1024): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, 'Upload too large (25 MB max).');
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

async function readJson<T>(req: IncomingMessage): Promise<T> {
  try {
    return JSON.parse((await readBody(req, 2 * 1024 * 1024)).toString('utf8')) as T;
  } catch {
    throw new HttpError(400, 'Invalid JSON body.');
  }
}

function assertSlug(slug: string) {
  if (!SLUG_RE.test(slug)) throw new HttpError(400, `"${slug}" isn't a valid slug.`);
}


function heroFile(slug: string): string | undefined {
  const dir = path.join(RECIPES_DIR, slug);
  if (!existsSync(dir)) return undefined;
  return readdirSync(dir).find((f) => /^hero\.(jpe?g|png|webp|avif)$/i.test(f));
}

async function git(args: string[]) {
  const { stdout } = await run('git', args, { cwd: ROOT });
  return stdout.trim();
}

async function isTracked(rel: string) {
  try {
    return (await git(['ls-files', rel])).length > 0;
  } catch {
    return false;
  }
}

/** Save after validating; returns problems (empty when written). */
function save(slug: string, data: RecipeData, body: string) {
  const parsed = recipeFileSchema.safeParse(data);
  const problems = validateRecipe(slug, data, [...new Set([...listSlugs(), slug])]);
  if (!parsed.success || problems.length) throw new HttpError(422, 'Recipe has problems.', { problems });
  mkdirSync(path.dirname(recipePath(slug)), { recursive: true });
  writeFileSync(recipePath(slug), serializeRecipe(parsed.data, body));
  // Photo removed in the form: delete the file too.
  if (!parsed.data.image) {
    const dir = path.dirname(recipePath(slug));
    for (const f of readdirSync(dir)) if (/^hero\./.test(f)) rmSync(path.join(dir, f));
  }
}

const routes: [string, RegExp, Handler][] = [
  [
    'GET',
    /^\/recipes$/,
    async () =>
      listSlugs().map((slug) => {
        const { data } = readRecipeFile(slug);
        const d = data as Partial<RecipeData>;
        return { slug, title: d.title ?? slug, course: d.course, added: d.added, hasImage: !!d.image };
      }),
  ],
  [
    'GET',
    /^\/recipes\/([^/]+)$/,
    async (_req, [slug]) => {
      assertSlug(slug);
      if (!existsSync(recipePath(slug))) throw new HttpError(404, `No recipe "${slug}".`);
      return readRecipeFile(slug);
    },
  ],
  [
    'POST',
    /^\/recipes$/,
    async (req) => {
      const { slug, data, body } = await readJson<{ slug: string; data: RecipeData; body: string }>(req);
      assertSlug(slug);
      if (existsSync(recipePath(slug))) throw new HttpError(409, `A recipe with the slug "${slug}" already exists.`);
      save(slug, data, body ?? '');
      return { slug };
    },
  ],
  [
    'PUT',
    /^\/recipes\/([^/]+)$/,
    async (req, [slug]) => {
      assertSlug(slug);
      if (!existsSync(recipePath(slug))) throw new HttpError(404, `No recipe "${slug}".`);
      const { data, body } = await readJson<{ data: RecipeData; body: string }>(req);
      save(slug, data, body ?? '');
      return { slug };
    },
  ],
  [
    'DELETE',
    /^\/recipes\/([^/]+)$/,
    async (_req, [slug]) => {
      assertSlug(slug);
      const dir = path.join(RECIPES_DIR, slug);
      if (!existsSync(dir)) throw new HttpError(404, `No recipe "${slug}".`);
      const others = listSlugs().filter((s) => s !== slug);
      const linkedFrom = others.filter((s) => readFileSync(recipePath(s), 'utf8').includes(`recipe: ${slug}`));
      if (linkedFrom.length)
        throw new HttpError(409, `Can't delete: linked from ${linkedFrom.join(', ')}. Remove those links first.`);
      const rel = path.relative(ROOT, dir);
      if (await isTracked(rel)) await git(['rm', '-r', '-q', '--', rel]);
      rmSync(dir, { recursive: true, force: true });
      return { slug, deleted: true };
    },
  ],
  [
    'POST',
    /^\/recipes\/([^/]+)\/image$/,
    async (req, [slug]) => {
      assertSlug(slug);
      const buf = await readBody(req);
      if (!buf.length) throw new HttpError(400, 'No image received.');
      let out: Buffer;
      try {
        out = await sharp(buf).rotate().resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
      } catch {
        throw new HttpError(415, "That file isn't an image sharp can read (try JPEG, PNG, WebP, AVIF or HEIC).");
      }
      const dir = path.join(RECIPES_DIR, slug);
      mkdirSync(dir, { recursive: true });
      for (const f of readdirSync(dir)) if (/^hero\./.test(f)) rmSync(path.join(dir, f));
      writeFileSync(path.join(dir, 'hero.jpg'), out);
      return { src: './hero.jpg' };
    },
  ],
  [
    'POST',
    /^\/commit$/,
    async (req) => {
      const { message, paths } = await readJson<{ message: string; paths: string[] }>(req);
      if (!message?.trim()) throw new HttpError(400, 'Commit message is required.');
      const allowed = paths.filter((p) => /^src\/content\/recipes\/[a-z0-9-]+$/.test(p));
      const existing = allowed.filter((p) => existsSync(path.join(ROOT, p)));
      if (existing.length) await git(['add', '-A', '--', ...existing]);
      // Deleted recipes were already staged by `git rm`.
      const staged = await git(['diff', '--cached', '--name-only', '--', ...allowed]);
      if (!staged) throw new HttpError(409, 'Nothing to commit: the files match the last commit.');
      await git(['commit', '-q', '-m', message, '--', ...allowed]);
      return { hash: await git(['rev-parse', '--short', 'HEAD']), message };
    },
  ],
];

export function adminApi() {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = new URL(req.url ?? '/', 'http://x');
    // Serve recipe hero images for the live preview.
    const img = url.pathname.match(/^\/__admin\/image\/([a-z0-9-]+)$/);
    if (img) {
      const f = heroFile(img[1]);
      if (!f) return void ((res.statusCode = 404), res.end());
      res.setHeader('Content-Type', f.endsWith('png') ? 'image/png' : f.endsWith('webp') ? 'image/webp' : 'image/jpeg');
      res.setHeader('Cache-Control', 'no-store');
      return void res.end(readFileSync(path.join(RECIPES_DIR, img[1], f)));
    }
    if (!url.pathname.startsWith(PREFIX)) return next();

    const send = (status: number, body: unknown) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(body));
    };

    // DNS-rebinding / cross-site guard: only our own origin may call the API.
    const host = req.headers.host ?? '';
    const origin = req.headers.origin;
    if (!ALLOWED_HOSTS.has(host) || (origin && !ALLOWED_HOSTS.has(origin.replace(/^https?:\/\//, ''))))
      return send(403, { error: 'Forbidden: the admin API only answers its own localhost origin.' });
    if (req.method !== 'GET' && req.headers['x-recipe-admin'] !== '1')
      return send(403, { error: 'Forbidden: missing admin header.' });

    const route = url.pathname.slice(PREFIX.length);
    for (const [method, re, handler] of routes) {
      const m = route.match(re);
      if (!m || method !== req.method) continue;
      try {
        return send(200, await handler(req, m.slice(1).map(decodeURIComponent)));
      } catch (e) {
        if (e instanceof HttpError) return send(e.status, { error: e.message, ...(e.body as object) });
        console.error(e);
        return send(500, { error: (e as Error).message });
      }
    }
    send(404, { error: 'Not found' });
  };
}
