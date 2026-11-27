# Decision Log

## 2026-11-27 — Phase 1: Initial Stack & Architecture Choices

### Context
HelpFirst is a customer-support web application designed to run an A/B experiment comparing two support page layouts:
1. `articles_first`: Suggested help articles above the contact form.
2. `form_first`: Contact form above suggested help articles.

Phase 1 establishes a clean, free/open-source monorepo scaffold without any feature-flag or analytics SDKs yet.

### Decisions

1. **Monorepo layout (`/frontend`, `/backend`, `/docs`)**
   - Keeps the React client, FastAPI service, and project documentation versioned together while maintaining clear runtime and dependency boundaries.

2. **Frontend: React + TypeScript + Vite + Tailwind CSS**
   - **React + TypeScript** provides strict static typing for component contracts (`SupportLayout`, `SuggestedArticles`, `ContactForm`) and future experiment/event payloads.
   - **Vite** offers fast local HMR and minimal build configuration.
   - **Tailwind CSS** enables rapid, accessible, responsive UI styling without introducing a heavy component library.

3. **Backend: Python FastAPI + SQLAlchemy + SQLite**
   - **FastAPI** gives automatic request/response validation via Pydantic, OpenAPI docs out of the box, and clean dependency injection.
   - **SQLAlchemy 2.x + SQLite** requires zero external database setup in local development while keeping the ORM layer portable to PostgreSQL later via `DATABASE_URL`.
   - **Environment-driven configuration (`pydantic-settings` + `.env.example`)** keeps CORS origins, database URL, and server settings out of source code.

4. **Experiment-ready UI boundaries (without premature coupling)**
   - `<SupportLayout />` accepts a single `variant: 'articles_first' | 'form_first'` prop, currently hardcoded in `SupportPage.tsx` (`DEFAULT_VARIANT`), so Phase 2 can swap in dynamic assignment in one place.
   - Both `<SuggestedArticles />` and `<ContactForm />` accept an optional `onInteract` callback prop so event tracking can be wired later without refactoring component internals.
   - `visitorId.ts` persists a UUID in `localStorage` and honors a `?vid=...` URL query override to support deterministic/simulated visitors in later phases.

## 2026-11-27 — Phase 3: Flagsmith Experiment & Event Tracking

### Context
Phase 3 connects the React frontend to Flagsmith's native Experimentation SDK (`@flagsmith/flagsmith` `12.6.0`) to dynamically assign the support layout variant and track exposure and conversion/engagement events.

### Decisions

1. **Experiment Flag & Variant Mapping**
   - **Flag name:** `helpfirst_layout` (evaluated via `useExperiment('helpfirst_layout')` inside `SupportPage.tsx`).
   - **Variant mapping:** `'articles_first'` maps to `'articles_first'`; any other value (including disabled/missing/unknown) maps to `'form_first'`.

2. **Loading & Fallback Behavior**
   - While `experimentFlag === null` and Flagsmith is actively loading (`isLoading` or `isFetching`), `SupportPage` renders a loading skeleton rather than a default layout. This prevents both a visible layout flash and recording a false exposure.
   - If `VITE_FLAGSMITH_ENV_KEY` is missing, `App.tsx` logs a `console.error`, disables remote fetching (`preventFetch: true`, `enableEvents: false`), and falls back to `'form_first'`.
   - If Flagsmith fails to fetch flags (`loadingState.error` or `onError`), a `console.warn` is logged and the layout falls back to `'form_first'`.

3. **Tracked Events (`flagsmith.trackEvent`)**
   - `support_page_viewed`: fired once per page load via `useEffect` + `useRef` guard after the resolved layout renders (protecting against React `StrictMode` double-invocation).
   - `article_opened`: fired when a user clicks an article in `<SuggestedArticles />`, with `{ traits: { article_id } }`.
   - `article_helpful` / `article_not_helpful`: fired when **Yes** or **No** is clicked in `<ArticleDetail />`, with `{ traits: { article_id } }`, guarded against duplicate clicks on the same choice.
   - `ticket_submitted`: fired only after `POST /api/tickets` succeeds (`ContactForm` `submit_success`), never on button click or validation/server errors.

## 2026-11-27 — Phase 4: Simulated Visitor Runner

### Context
To validate the end-to-end experiment pipeline before real user traffic, Phase 4 adds a Playwright-based simulator (`/simulator`) that drives the live frontend UI with realistic, reproducible visitor personas.

### Decisions

1. **Real browser automation over direct SDK calls**
   - The simulator opens `/?vid=<id>&debug=1` in a fresh Playwright browser context per visitor and performs real clicks and form submissions. This ensures Flagsmith's `$flag_exposure` and `trackEvent` calls exercise the exact production code paths.

2. **Deterministic seeded RNG (`Mulberry32`) + externalized `behavior-model.json`**
   - Each visitor's PRNG is seeded from `--seed` and its visitor index so runs are reproducible regardless of `--concurrency`.
   - Persona weights, branching probabilities, delays (`300–1500 ms`), and sample ticket payloads live in `simulator/behavior-model.json` for easy tuning without code changes.

3. **Minimal `data-testid` selectors & event flush safety**
   - Added `data-testid` attributes to `SupportPage`, `SuggestedArticles`, `ArticleDetail`, and `ContactForm` without altering experiment logic, flag names, or event names.
   - Each visitor waits for `networkidle` (capped at 5s for Vite HMR compatibility) plus `1500 ms` before closing its browser context so queued Flagsmith events flush reliably.
