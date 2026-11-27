import { useState } from 'react';
import type { Article, OnInteractCallback } from '../types/support';

interface ArticleDetailProps {
  article: Article;
  loading?: boolean;
  error?: string | null;
  onBack: () => void;
  onInteract?: OnInteractCallback;
}

export function ArticleDetail({
  article,
  loading = false,
  error = null,
  onBack,
  onInteract,
}: ArticleDetailProps) {
  const [feedback, setFeedback] = useState<'yes' | 'no' | null>(null);

  const handleHelpfulClick = (helpful: boolean) => {
    const choice = helpful ? 'yes' : 'no';
    if (feedback === choice) {
      return;
    }
    setFeedback(choice);
    onInteract?.({
      component: 'article_detail',
      action: 'helpful_feedback',
      metadata: { articleId: article.id, helpful },
    });
  };

  return (
    <article
      aria-labelledby="article-detail-title"
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <button
        type="button"
        data-testid="article-back-button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 rounded"
      >
        <span aria-hidden="true">&larr;</span> Back to suggested articles
      </button>

      {loading ? (
        <div className="space-y-3 py-4" role="status" aria-live="polite">
          <div className="h-6 w-2/3 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
          <div className="h-4 w-5/6 animate-pulse rounded bg-slate-100" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      ) : (
        <>
          <div className="mb-2">
            <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
              {article.category}
            </span>
          </div>
          <h3 id="article-detail-title" className="text-xl font-semibold text-slate-900">
            {article.title}
          </h3>
          <p className="mt-2 text-sm text-slate-600">{article.summary}</p>

          <div className="mt-5 whitespace-pre-line border-t border-slate-100 pt-5 text-sm leading-relaxed text-slate-800">
            {article.body}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <span className="text-sm font-medium text-slate-700">Was this helpful?</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="helpful-yes"
                onClick={() => handleHelpfulClick(true)}
                aria-pressed={feedback === 'yes'}
                className={`rounded-lg border px-3.5 py-1.5 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
                  feedback === 'yes'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Yes
              </button>
              <button
                type="button"
                data-testid="helpful-no"
                onClick={() => handleHelpfulClick(false)}
                aria-pressed={feedback === 'no'}
                className={`rounded-lg border px-3.5 py-1.5 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
                  feedback === 'no'
                    ? 'border-rose-600 bg-rose-50 text-rose-700'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                No
              </button>
            </div>
          </div>
          {feedback !== null && (
            <p className="mt-2 text-xs text-slate-500" role="status">
              Thanks for your feedback!
            </p>
          )}
        </>
      )}
    </article>
  );
}
