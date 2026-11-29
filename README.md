![HelpFirst — A/B testing support page layouts with feature flags](docs/screenshots/banner.jpg)

# HelpFirst

**HelpFirst** is a customer-support web application built to run an A/B experiment comparing two support page layouts:
- **`form_first` (control):** Contact form first, suggested help articles below.
- **`articles_first` (variant):** Suggested help articles first, contact form below.

**Problem & Hypothesis:** Many support tickets ask questions already answered in the knowledge base. Showing `<SuggestedArticles />` above `<ContactForm />` (`articles_first`) will help visitors self-serve and reduce `ticket_submitted` conversions compared to `form_first`.

---

## Architecture

| Component | Directory | Stack | Local URL / Port |
| :--- | :--- | :--- | :--- |
| **Frontend** | `frontend/` | React 19 + TypeScript + Vite + Tailwind CSS + `@flagsmith/flagsmith` | `http://localhost:5173` |
| **Backend** | `backend/` | Python FastAPI + SQLAlchemy + SQLite | `http://127.0.0.1:8000` |
| **Simulator** | `simulator/` | Node.js + TypeScript (`tsx`) + Playwright | Drives `http://localhost:5173` |
| **Docs** | `docs/` | Decision log & sample simulator CSV output | — |

### Visit-to-Flagsmith Event Flow

```text
Visitor opens http://localhost:5173/?vid=<id>
  │
  ├─► FlagsmithProvider initializes with environmentID (VITE_FLAGSMITH_ENV_KEY),
  │   identity = getVisitorId(), enableEvents = true
  │
  ├─► SupportPage calls useExperiment('helpfirst_layout')
  │     ├─ While loading: renders skeleton (prevents layout flash & false exposure)
  │     └─ Resolved: emits $flag_exposure and renders SupportLayout(variant)
  │          └─ On layout render: flagsmith.trackEvent('support_page_viewed')
  │
  ├─► User interactions trigger flagsmith.trackEvent(...)
  │     ├─ Click article        ─► article_opened      { traits: { article_id } }
  │     ├─ Click "Yes"          ─► article_helpful     { traits: { article_id } }
  │     ├─ Click "No"           ─► article_not_helpful { traits: { article_id } }
  │     └─ POST /api/tickets 201─► ticket_submitted
  │
  └─► Flagsmith EventProcessor batches & POSTs to https://events.api.flagsmith.com/v1/events
```

---

## Prerequisites

- **Node.js** 20+ (and **npm**)
- **Python** 3.11+
- **Git**

---

## Flagsmith Setup (From Scratch)

1. **Create a free Flagsmith account** and create a project (e.g., `HelpFirst`).
2. **Create a Multivariate Flag:**
   - Name: `helpfirst_layout` (exact, case-sensitive)
   - Control / default value: `form_first`
   - Variant value: `articles_first`
3. **Enable Flagsmith's Managed Warehouse** in your project/experimentation settings so Flagsmith stores exposure and conversion events.
4. **Create Metrics** using the exact lowercase event names sent by `frontend/src/pages/SupportPage.tsx`:
   - `ticket_submitted` (Occurrence / conversion)
   - `support_page_viewed`
   - `article_opened`
   - `article_helpful`
   - `article_not_helpful`
5. **Create the Experiment:**
   - Flag: `helpfirst_layout`
   - Rollout: **100%**
   - Traffic split: **50% `form_first` / 50% `articles_first`**
   - Primary metric: **`ticket_submitted`** (**lower is better**)
6. **Copy your Client-side Environment Key:**
   - In Flagsmith: **Project → Environment (e.g., Development) → SDK Keys → Client-side Environment Key**.
   - Never use a Server-side (`ser.`) key in `frontend/.env`.

---

## Setup & Run (Windows PowerShell)

### 1. Backend (`/backend`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python seed.py
```

Start the FastAPI server (keep this terminal running):

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- Health check: `http://127.0.0.1:8000/api/health`
- Swagger docs: `http://127.0.0.1:8000/docs`
- Run backend tests: `pytest`

### 2. Frontend (`/frontend`)

Open a second PowerShell terminal:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
```

Edit `frontend/.env` and paste your Flagsmith Client-side Environment Key into `VITE_FLAGSMITH_ENV_KEY=`.

Start the Vite dev server (keep this terminal running):

```powershell
npm run dev
```

- App URL: `http://localhost:5173`
- Debug badge (dev-only): `http://localhost:5173/?debug=1`
- Custom visitor ID override: `http://localhost:5173/?vid=test-1&debug=1`
- Production build check: `npm run build`

### 3. Simulator (`/simulator`)

> **Note:** The simulator does not have its own `.env` file. It reads `VITE_FLAGSMITH_ENV_KEY` directly from `frontend/.env` and accepts `--base-url` via CLI (default `http://localhost:5173`).

Open a third PowerShell terminal (with both backend and frontend running):

```powershell
cd simulator
npm ci
npx playwright install chromium
```

Run the **5-visitor headed smoke test** (`--visitors=5 --concurrency=1 --start=2001 --seed=42 --headed`):

```powershell
npm.cmd run sim:smoke
```

Run the **400-visitor full simulation** (`--visitors=400 --concurrency=4 --start=3001 --seed=42`):

```powershell
npm.cmd run sim:full
```

Or pass custom flags directly with `npx tsx` (recommended in PowerShell because `npm` without `.cmd` or `tsx` can drop `--` arguments):

```powershell
npx tsx src/runner.ts --visitors=20 --concurrency=2 --start=2101 --seed=42
```

---

## How I Used Flagsmith

- **Feature Flag (`helpfirst_layout`):** Evaluated once per page load via `useExperiment('helpfirst_layout')` in `frontend/src/pages/SupportPage.tsx`. Any value equal to `'articles_first'` renders `<SuggestedArticles />` first; anything else falls back to `'form_first'`. If `VITE_FLAGSMITH_ENV_KEY` is missing or flags fail to load, the UI falls back to `'form_first'` and logs a console error/warning.
- **Tracked Events (`flagsmith.trackEvent`):**
  - `support_page_viewed` — fired once per page load after the resolved layout renders.
  - `article_opened` — fired when an article is clicked (`{ traits: { article_id } }`).
  - `article_helpful` — fired when **Yes** is clicked (`{ traits: { article_id } }`).
  - `article_not_helpful` — fired when **No** is clicked (`{ traits: { article_id } }`).
  - `ticket_submitted` — fired only after `POST /api/tickets` returns `201`.
- **Experiment & Reading Results:** With `enableEvents: true` and `identity: getVisitorId()`, `useExperiment` records `$flag_exposure` per visitor. In Flagsmith's Experiment Results view, compare `ticket_submitted` conversion rate (lower is better) and secondary engagement metrics (`article_opened`, `article_helpful`) across `form_first` vs. `articles_first`.

---

## Simulator Notes

> **Important:** All visitors, clicks, article ratings, and support tickets generated by `/simulator` are **SIMULATED**.

- **Personas (`simulator/behavior-model.json`):**
  - `simple_issue` (55%): Self-serviceable if articles are seen first; splits across reading articles, rating Yes/No, or submitting a ticket.
  - `complex_issue` (30%): Needs human support; opens an article 50% of the time (clicking No 70% of those) and submits a ticket 85% of the time.
  - `browser` (15%): Browsing only; opens 0–1 articles and leaves without a ticket 90% of the time.
- **Deterministic Seed (`--seed 42`):** Each visitor's PRNG is seeded from `--seed` and its visitor index so runs are reproducible regardless of `--concurrency`.
- **Do Not Reuse `--start` IDs:** Re-running the same `sim_XXXX` visitor IDs duplicates events for those identities in Flagsmith. Always advance `--start` (e.g., `sim:smoke` uses `2001`, `sim:full` uses `3001`).

---

## Troubleshooting

- **Events not appearing in Flagsmith:**
  - **Warehouse delay:** Flagsmith's managed warehouse can take a few minutes to aggregate newly ingested events.
  - **Wrong key:** Verify `VITE_FLAGSMITH_ENV_KEY` in `frontend/.env` is the **Client-side** key (not a `ser.` server-side key).
  - **Events not flushed:** In manual browser testing, Flagsmith's `EventProcessor` batches events before posting to `https://events.api.flagsmith.com/v1/events`. Wait a few seconds before closing the tab; the simulator waits at least 3.5s plus up to 12s for `events.api.flagsmith.com`.
- **Flags ignored / always `form_first`:**
  - Confirm `VITE_FLAGSMITH_ENV_KEY` is set in `frontend/.env`, the Vite dev server was restarted after editing `.env`, and the flag name in Flagsmith is `helpfirst_layout` (enabled in the matching environment).
- **Duplicate visitor IDs:**
  - In manual browser testing, clear `localStorage` (`helpfirst_visitor_id`) or use `?vid=new-id`. In the simulator, pass a new `--start` offset.

---

## Results & Demo

> **Simulated data.** These numbers come from 400 simulated visitors (seeded personas, `--seed=42 --start=3001`), not real users. They show that the experiment pipeline works end to end. The size of the effect comes from the simulator's behavior model, not from real-world behavior.

| Variant | Exposures | Ticket submitted | Delta vs control | 95% credible interval | Win probability |
|---|---|---|---|---|---|
| Control (`form_first`) | 191 | 67.0% | baseline | baseline | < 1% |
| `articles_first` | 209 | 45.5% | -32.2% | [-44.3%, -20.0%] | > 99% |

Secondary signal: 66.4% of rated articles were marked helpful with articles first, versus 51.0% with form first. Zero visitors failed and Flagsmith returned no non-2xx responses.

![Experiment results summary](docs/screenshots/results-summary.png)
![Variant table](docs/screenshots/results-table.png)
![Exposures](docs/screenshots/exposures.png)

**Demo video:** [Watch the HelpFirst Demo on YouTube](https://youtu.be/F33hFTIm0Go?si=V2d0T99mKSv-tmJB)

---

## Additional Documentation

- [Simulator Guide & Behavior Model](simulator/README.md)
- [Architecture & Decision Log](docs/decision-log.md)
- [Sample Simulator Output CSV](docs/sample-output/sample-run.csv)
