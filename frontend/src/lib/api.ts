import type { Article, TicketCreatePayload, TicketResponse } from '../types/support';

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
).replace(/\/+$/, '');

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    let detail = `Request failed with status ${response.status}`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (typeof body.detail === 'string' && body.detail.trim()) {
        detail = body.detail;
      }
    } catch {
      // Keep default status message when body is not JSON.
    }
    throw new Error(detail);
  }

  return (await response.json()) as T;
}

export function fetchArticles(query?: string, signal?: AbortSignal): Promise<Article[]> {
  const trimmed = query?.trim();
  const qs = trimmed ? `?q=${encodeURIComponent(trimmed)}` : '';
  return requestJson<Article[]>(`/api/articles${qs}`, { signal });
}

export function fetchArticleById(articleId: number, signal?: AbortSignal): Promise<Article> {
  return requestJson<Article>(`/api/articles/${articleId}`, { signal });
}

export function createTicket(payload: TicketCreatePayload): Promise<TicketResponse> {
  return requestJson<TicketResponse>('/api/tickets', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
