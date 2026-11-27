import { useEffect, useState } from 'react';
import { fetchArticleById, fetchArticles } from '../lib/api';
import type { Article, OnInteractCallback } from '../types/support';
import { ArticleDetail } from './ArticleDetail';

interface SuggestedArticlesProps {
  onInteract?: OnInteractCallback;
}

export function SuggestedArticles({ onInteract }: SuggestedArticlesProps) {
  const [query, setQuery] = useState('');
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const results = await fetchArticles(query, controller.signal);
        setArticles(results);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setError(err instanceof Error ? err.message : 'Unable to load help articles.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 150);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleSearchChange = (nextQuery: string) => {
    setQuery(nextQuery);
    onInteract?.({
      component: 'suggested_articles',
      action: 'search',
      metadata: { queryLength: nextQuery.trim().length },
    });
  };

  const handleOpenArticle = async (article: Article) => {
    onInteract?.({
      component: 'suggested_articles',
      action: 'open_article',
      metadata: { articleId: article.id, category: article.category },
    });

    setSelectedArticle(article);
    setDetailLoading(true);
    setDetailError(null);
    try {
      const fresh = await fetchArticleById(article.id);
      setSelectedArticle(fresh);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Unable to load article details.');
    } finally {
      setDetailLoading(false);
    }
  };

  if (selectedArticle) {
    return (
      <section aria-label="Help article details">
        <ArticleDetail
          article={selectedArticle}
          loading={detailLoading}
          error={detailError}
          onBack={() => setSelectedArticle(null)}
          onInteract={onInteract}
        />
      </section>
    );
  }

  return (
    <section
      aria-labelledby="suggested-articles-heading"
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="mb-4">
        <h2 id="suggested-articles-heading" className="text-lg font-semibold text-slate-900">
          Suggested Help Articles
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Search our knowledge base for instant answers before opening a ticket.
        </p>
      </div>

      <div className="mb-5">
        <label htmlFor="article-search" className="sr-only">
          Search help articles
        </label>
        <input
          id="article-search"
          type="search"
          value={query}
          onChange={(e) => handleSearchChange(e.target.value)}
          placeholder="Search billing, password, shipping, returns..."
          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
        />
      </div>

      {loading ? (
        <div className="space-y-3" role="status" aria-live="polite">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="rounded-lg border border-slate-100 p-4"
            >
              <div className="h-4 w-1/2 animate-pulse rounded bg-slate-200" />
              <div className="mt-2 h-3 w-5/6 animate-pulse rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      ) : articles.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
          No articles matched &ldquo;{query}&rdquo;. Try another keyword or send us a message.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {articles.map((article) => (
            <li key={article.id}>
              <button
                type="button"
                data-testid="article-item"
                onClick={() => void handleOpenArticle(article)}
                className="group flex w-full flex-col items-start rounded-lg px-3 py-3.5 text-left transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 group-hover:text-indigo-600">
                    {article.title}
                  </span>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                    {article.category}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600">{article.summary}</p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
