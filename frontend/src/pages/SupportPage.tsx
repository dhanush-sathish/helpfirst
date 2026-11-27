import { useEffect, useMemo, useRef } from 'react';
import {
  useExperiment,
  useFlagsmith,
  useFlagsmithLoading,
} from '@flagsmith/flagsmith/react';
import { ContactForm } from '../components/ContactForm';
import { SuggestedArticles } from '../components/SuggestedArticles';
import { SupportLayout } from '../components/SupportLayout';
import { getVisitorId } from '../lib/visitorId';
import type { InteractionEvent, SupportVariant } from '../types/support';

const EXPERIMENT_FLAG_NAME = 'helpfirst_layout';

interface SupportPageProps {
  visitorId?: string;
}

function resolveVariant(value: unknown): SupportVariant {
  return value === 'articles_first' ? 'articles_first' : 'form_first';
}

export function SupportPage({ visitorId: propVisitorId }: SupportPageProps) {
  const visitorId = useMemo(
    () => propVisitorId ?? getVisitorId(),
    [propVisitorId],
  );
  const flagsmith = useFlagsmith();
  const experimentFlag = useExperiment(EXPERIMENT_FLAG_NAME);
  const loadingState = useFlagsmithLoading();

  const hasTrackedPageViewRef = useRef(false);
  const hasWarnedErrorRef = useRef(false);

  const isFlagLoading =
    experimentFlag === null &&
    !loadingState?.error &&
    Boolean(loadingState?.isLoading || loadingState?.isFetching);

  useEffect(() => {
    if (loadingState?.error && !hasWarnedErrorRef.current) {
      hasWarnedErrorRef.current = true;
      console.warn(
        '[HelpFirst] Unable to load experiment flags; falling back to form_first.',
        loadingState.error,
      );
    }
  }, [loadingState?.error]);

  const variant: SupportVariant | null = isFlagLoading
    ? null
    : resolveVariant(experimentFlag?.value);

  useEffect(() => {
    if (variant === null || hasTrackedPageViewRef.current) {
      return;
    }
    hasTrackedPageViewRef.current = true;
    flagsmith.trackEvent('support_page_viewed');
  }, [variant, flagsmith]);

  const showDebugBadge = useMemo(() => {
    if (!import.meta.env.DEV || typeof window === 'undefined') {
      return false;
    }
    return new URLSearchParams(window.location.search).get('debug') === '1';
  }, []);

  const handleInteract = (event: InteractionEvent) => {
    if (event.component === 'suggested_articles' && event.action === 'open_article') {
      const articleId = event.metadata?.articleId;
      if (articleId !== undefined) {
        flagsmith.trackEvent('article_opened', {
          traits: { article_id: articleId },
        });
      }
      return;
    }

    if (event.component === 'article_detail' && event.action === 'helpful_feedback') {
      const articleId = event.metadata?.articleId;
      const helpful = event.metadata?.helpful;
      if (articleId !== undefined && typeof helpful === 'boolean') {
        flagsmith.trackEvent(
          helpful ? 'article_helpful' : 'article_not_helpful',
          { traits: { article_id: articleId } },
        );
      }
      return;
    }

    if (event.component === 'contact_form' && event.action === 'submit_success') {
      flagsmith.trackEvent('ticket_submitted');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-col gap-2 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              HelpFirst Support
            </h1>
            <p className="text-sm text-slate-600">
              Find quick answers or reach out to our customer support team.
            </p>
          </div>
          {showDebugBadge && (
            <div
              data-testid="debug-badge"
              className="inline-flex flex-wrap items-center gap-2 self-start rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-mono text-amber-900 sm:self-auto"
            >
              <span>visitor: {visitorId}</span>
              <span aria-hidden="true">|</span>
              <span data-testid="debug-variant">variant: {variant ?? 'loading'}</span>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        {variant === null ? (
          <div
            role="status"
            aria-live="polite"
            aria-label="Loading support page"
            className="space-y-6"
          >
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="h-5 w-48 animate-pulse rounded bg-slate-200" />
              <div className="mt-2 h-4 w-72 animate-pulse rounded bg-slate-100" />
              <div className="mt-5 h-10 w-full animate-pulse rounded-lg bg-slate-100" />
              <div className="mt-4 space-y-3">
                <div className="h-14 w-full animate-pulse rounded-lg bg-slate-100" />
                <div className="h-14 w-full animate-pulse rounded-lg bg-slate-100" />
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="h-5 w-40 animate-pulse rounded bg-slate-200" />
              <div className="mt-4 h-10 w-full animate-pulse rounded-lg bg-slate-100" />
              <div className="mt-4 h-28 w-full animate-pulse rounded-lg bg-slate-100" />
            </div>
          </div>
        ) : (
          <SupportLayout
            variant={variant}
            articlesSection={<SuggestedArticles onInteract={handleInteract} />}
            contactFormSection={
              <ContactForm visitorId={visitorId} onInteract={handleInteract} />
            }
          />
        )}
      </main>
    </div>
  );
}
