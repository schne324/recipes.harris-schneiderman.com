import type { RecipeData } from '../../src/content/schema';

export interface RecipeSummary {
  slug: string;
  title: string;
  course?: string;
  added?: string;
  hasImage: boolean;
}

export class ApiError extends Error {
  constructor(message: string, public status: number, public body?: Record<string, unknown>) {
    super(message);
  }
}

async function call<T>(method: string, path: string, body?: unknown, raw?: Blob): Promise<T> {
  const res = await fetch(`/__admin/api${path}`, {
    method,
    headers: {
      'x-recipe-admin': '1',
      ...(raw ? { 'Content-Type': raw.type || 'application/octet-stream' } : body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(json.error ?? res.statusText, res.status, json);
  return json as T;
}

export const api = {
  list: () => call<RecipeSummary[]>('GET', '/recipes'),
  get: (slug: string) => call<{ slug: string; data: RecipeData; body: string }>('GET', `/recipes/${slug}`),
  create: (slug: string, data: RecipeData, body: string) => call('POST', '/recipes', { slug, data, body }),
  update: (slug: string, data: RecipeData, body: string) => call('PUT', `/recipes/${slug}`, { data, body }),
  remove: (slug: string) => call('DELETE', `/recipes/${slug}`),
  uploadImage: (slug: string, file: File) => call<{ src: string }>('POST', `/recipes/${slug}/image`, undefined, file),
  commit: (message: string, paths: string[]) => call<{ hash: string }>('POST', '/commit', { message, paths }),
};
