import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright';
import { createRng, type SeededRng } from './rng.js';
import type {
  BehaviorModel,
  CliOptions,
  Persona,
  Variant,
  VisitorResult,
  VisitorStatus,
} from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SIMULATOR_ROOT = path.resolve(__dirname, '..');

const DEFAULT_OPTIONS: CliOptions = {
  visitors: 400,
  concurrency: 4,
  start: 1,
  seed: 42,
  baseUrl: 'http://localhost:5173',
  headed: false,
};

const VALID_FLAGS = [
  '--visitors',
  '--concurrency',
  '--start',
  '--seed',
  '--base-url',
  '--headed',
];

function parsePositiveInt(raw: string | undefined, flag: string): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`Invalid value for ${flag}: "${raw}". Expected a positive integer.`);
  }
  return value;
}

function parseCliArgs(argv: string[]): { options: CliOptions; provided: Set<keyof CliOptions> } {
  const options: CliOptions = { ...DEFAULT_OPTIONS };
  const provided = new Set<keyof CliOptions>();

  for (let i = 0; i < argv.length; i += 1) {
    const rawArg = argv[i];
    if (!rawArg.startsWith('--')) {
      throw new Error(
        `Invalid argument "${rawArg}". Valid flags: ${VALID_FLAGS.join(', ')}`,
      );
    }

    const eqIndex = rawArg.indexOf('=');
    const flag = eqIndex === -1 ? rawArg : rawArg.slice(0, eqIndex);
    const inlineValue = eqIndex === -1 ? undefined : rawArg.slice(eqIndex + 1);

    const readValue = (): string | undefined => {
      if (inlineValue !== undefined) {
        return inlineValue;
      }
      const next = argv[i + 1];
      i += 1;
      return next;
    };

    switch (flag) {
      case '--visitors':
        options.visitors = parsePositiveInt(readValue(), '--visitors');
        provided.add('visitors');
        break;
      case '--concurrency':
        options.concurrency = parsePositiveInt(readValue(), '--concurrency');
        provided.add('concurrency');
        break;
      case '--start':
        options.start = parsePositiveInt(readValue(), '--start');
        provided.add('start');
        break;
      case '--seed': {
        const rawVal = readValue();
        const parsed = Number(rawVal);
        if (rawVal === undefined || rawVal === '' || !Number.isInteger(parsed)) {
          throw new Error(`Invalid value for --seed: "${rawVal}". Expected an integer.`);
        }
        options.seed = parsed;
        provided.add('seed');
        break;
      }
      case '--base-url': {
        const rawVal = readValue();
        if (!rawVal) {
          throw new Error('Missing value for --base-url.');
        }
        options.baseUrl = rawVal.replace(/\/+$/, '');
        provided.add('baseUrl');
        break;
      }
      case '--headed':
        if (inlineValue === undefined || inlineValue === 'true') {
          options.headed = true;
        } else if (inlineValue === 'false') {
          options.headed = false;
        } else {
          throw new Error(`Invalid value for --headed: "${inlineValue}". Expected true or false.`);
        }
        provided.add('headed');
        break;
      default:
        throw new Error(
          `Unknown CLI flag "${flag}". Valid flags: ${VALID_FLAGS.join(', ')}`,
        );
    }
  }

  return { options, provided };
}

function verifyFrontendFlagsmithEnvKey(): string {
  const envPath = path.resolve(SIMULATOR_ROOT, '..', 'frontend', '.env');
  if (!fs.existsSync(envPath)) {
    throw new Error(
      `Missing frontend/.env at ${envPath}. Create it from frontend/.env.example and set VITE_FLAGSMITH_ENV_KEY before running the simulator.`,
    );
  }

  const content = fs.readFileSync(envPath, 'utf-8');
  const match = content.match(/^\s*VITE_FLAGSMITH_ENV_KEY\s*=\s*(.+?)\s*$/m);
  const rawValue = match?.[1]?.replace(/^["']|["']$/g, '').trim() ?? '';

  if (!rawValue) {
    throw new Error(
      `VITE_FLAGSMITH_ENV_KEY is missing or empty in ${envPath}. Set a valid Flagsmith client-side environment key before running the simulator.`,
    );
  }

  return rawValue;
}

function loadBehaviorModel(): BehaviorModel {
  const modelPath = path.join(SIMULATOR_ROOT, 'behavior-model.json');
  const raw = fs.readFileSync(modelPath, 'utf-8');
  return JSON.parse(raw) as BehaviorModel;
}

function formatVisitorId(index: number): string {
  return `sim_${String(index).padStart(4, '0')}`;
}

function pickPersona(rng: SeededRng, weights: Record<Persona, number>): Persona {
  const roll = rng.next();
  if (roll < weights.simple_issue) {
    return 'simple_issue';
  }
  if (roll < weights.simple_issue + weights.complex_issue) {
    return 'complex_issue';
  }
  return 'browser';
}

function expectsEvents(_persona: Persona): boolean {
  // SupportPage fires support_page_viewed for every persona once the variant resolves.
  return true;
}

function isFlagsmithEventUrl(url: string): boolean {
  return /events\.api\.flagsmith\.com/i.test(url) || (/flagsmith/i.test(url) && /(?:events|analytics)/i.test(url));
}

async function humanDelay(page: Page, rng: SeededRng, model: BehaviorModel): Promise<void> {
  const ms = rng.intBetween(model.delays.minMs, model.delays.maxMs);
  await page.waitForTimeout(ms);
}

async function waitForFlagsmithInitAndVariant(page: Page): Promise<Variant> {
  const variantLocator = page.getByTestId('debug-variant');
  await variantLocator.waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForFunction(
    () => {
      const el = document.querySelector('[data-testid="debug-variant"]');
      const text = el?.textContent ?? '';
      return text.includes('articles_first') || text.includes('form_first');
    },
    { timeout: 15000 },
  );

  // Wait for the resolved SupportLayout UI to mount (ensures Flagsmith init & identification finished).
  await page.getByTestId('ticket-subject').waitFor({ state: 'visible', timeout: 15000 });

  const text = (await variantLocator.textContent()) ?? '';
  return text.includes('articles_first') ? 'articles_first' : 'form_first';
}

async function openArticles(
  page: Page,
  rng: SeededRng,
  model: BehaviorModel,
  count: number,
  feedback: 'yes' | 'no' | null,
): Promise<{ opened: number; helpful: number; notHelpful: number }> {
  if (count <= 0) {
    return { opened: 0, helpful: 0, notHelpful: 0 };
  }

  const items = page.getByTestId('article-item');
  await items.first().waitFor({ state: 'visible', timeout: 15000 });
  const totalAvailable = await items.count();
  if (totalAvailable === 0) {
    return { opened: 0, helpful: 0, notHelpful: 0 };
  }

  const targetCount = Math.min(count, totalAvailable);
  const usedIndices = new Set<number>();
  let opened = 0;
  let helpful = 0;
  let notHelpful = 0;

  for (let i = 0; i < targetCount; i += 1) {
    let idx = rng.intBetween(0, totalAvailable - 1);
    while (usedIndices.has(idx) && usedIndices.size < totalAvailable) {
      idx = rng.intBetween(0, totalAvailable - 1);
    }
    usedIndices.add(idx);

    await items.nth(idx).click();
    await page.getByTestId('article-back-button').waitFor({ state: 'visible', timeout: 10000 });
    opened += 1;
    await humanDelay(page, rng, model);

    const isLastArticle = i === targetCount - 1;
    if (isLastArticle && feedback !== null) {
      const btnTestId = feedback === 'yes' ? 'helpful-yes' : 'helpful-no';
      await page.getByTestId(btnTestId).click();
      if (feedback === 'yes') {
        helpful += 1;
      } else {
        notHelpful += 1;
      }
      await humanDelay(page, rng, model);
    }

    if (!isLastArticle) {
      await page.getByTestId('article-back-button').click();
      await items.first().waitFor({ state: 'visible', timeout: 10000 });
      await humanDelay(page, rng, model);
    }
  }

  return { opened, helpful, notHelpful };
}

async function submitTicket(
  page: Page,
  rng: SeededRng,
  model: BehaviorModel,
): Promise<boolean> {
  const template = rng.pick(model.tickets);
  await page.getByTestId('ticket-subject').fill(template.subject);
  await humanDelay(page, rng, model);
  await page.getByTestId('ticket-message').fill(template.message);
  await humanDelay(page, rng, model);
  await page.getByTestId('ticket-submit').click();
  await page.getByTestId('ticket-success').waitFor({ state: 'visible', timeout: 15000 });
  return true;
}

async function executeVisitorBehavior(
  page: Page,
  rng: SeededRng,
  model: BehaviorModel,
  persona: Persona,
  variant: Variant,
): Promise<{
  articles_opened: number;
  helpful: number;
  not_helpful: number;
  ticket_submitted: boolean;
}> {
  let articlesOpened = 0;
  let helpful = 0;
  let notHelpful = 0;
  let ticketSubmitted = false;

  const runSimpleArticlesSplit = async () => {
    const cfg = model.behaviors.simple_issue.articles_first;
    const count = rng.intBetween(cfg.minArticles, cfg.maxArticles);
    const roll = rng.next();

    if (roll < cfg.yesAndLeaveProb) {
      const res = await openArticles(page, rng, model, count, 'yes');
      articlesOpened += res.opened;
      helpful += res.helpful;
      notHelpful += res.notHelpful;
    } else if (roll < cfg.yesAndLeaveProb + cfg.noAndTicketProb) {
      const res = await openArticles(page, rng, model, count, 'no');
      articlesOpened += res.opened;
      helpful += res.helpful;
      notHelpful += res.notHelpful;
      ticketSubmitted = await submitTicket(page, rng, model);
    } else {
      const res = await openArticles(page, rng, model, count, null);
      articlesOpened += res.opened;
      ticketSubmitted = await submitTicket(page, rng, model);
    }
  };

  if (persona === 'simple_issue') {
    if (variant === 'articles_first') {
      await runSimpleArticlesSplit();
    } else {
      if (rng.chance(model.behaviors.simple_issue.form_first.immediateTicketProb)) {
        ticketSubmitted = await submitTicket(page, rng, model);
      } else {
        await runSimpleArticlesSplit();
      }
    }
  } else if (persona === 'complex_issue') {
    const cfg = model.behaviors.complex_issue;
    if (rng.chance(cfg.openArticleProb)) {
      const feedback = rng.chance(cfg.clickNoIfOpenedProb) ? 'no' : null;
      const res = await openArticles(page, rng, model, 1, feedback);
      articlesOpened += res.opened;
      helpful += res.helpful;
      notHelpful += res.notHelpful;
    }
    if (rng.chance(cfg.submitTicketProb)) {
      ticketSubmitted = await submitTicket(page, rng, model);
    }
  } else {
    const cfg = model.behaviors.browser;
    const count = rng.intBetween(cfg.minArticles, cfg.maxArticles);
    if (count > 0) {
      const res = await openArticles(page, rng, model, count, null);
      articlesOpened += res.opened;
    }
    if (!rng.chance(cfg.leaveWithoutTicketProb)) {
      ticketSubmitted = await submitTicket(page, rng, model);
    }
  }

  return {
    articles_opened: articlesOpened,
    helpful,
    not_helpful: notHelpful,
    ticket_submitted: ticketSubmitted,
  };
}

interface DeliveryStats {
  totalRequests: number;
  okResponses: number;
  non2xxResponses: number;
}

interface AttemptOutcome {
  variant: Variant | 'unknown';
  articles_opened: number;
  helpful: number;
  not_helpful: number;
  ticket_submitted: boolean;
  flagsmith_requests: number;
  ok_responses: number;
  error?: string;
}

async function runVisitorOnce(
  browser: Browser,
  options: CliOptions,
  model: BehaviorModel,
  visitorIndex: number,
  persona: Persona,
  attempt: number,
  logDetailedDelivery: boolean,
  globalDelivery: DeliveryStats,
): Promise<AttemptOutcome> {
  const visitorId = formatVisitorId(visitorIndex);
  const rng = createRng((options.seed + visitorIndex * 2654435761) >>> 0);
  // Advance RNG past persona selection so behavior decisions stay identical to single-call RNG.
  pickPersona(rng, model.personas);

  // Always create a brand new browser context (clean localStorage & cookies) per attempt.
  const context = await browser.newContext();
  const page = await context.newPage();

  const visitorDelivery: DeliveryStats = {
    totalRequests: 0,
    okResponses: 0,
    non2xxResponses: 0,
  };

  let assignedVariant: Variant | 'unknown' = 'unknown';
  let articlesOpened = 0;
  let helpful = 0;
  let notHelpful = 0;
  let ticketSubmitted = false;

  page.on('response', (response) => {
    const url = response.url();
    if (!isFlagsmithEventUrl(url)) {
      return;
    }
    const status = response.status();
    visitorDelivery.totalRequests += 1;
    globalDelivery.totalRequests += 1;

    if (status >= 200 && status < 300) {
      visitorDelivery.okResponses += 1;
      globalDelivery.okResponses += 1;
    } else {
      visitorDelivery.non2xxResponses += 1;
      globalDelivery.non2xxResponses += 1;
    }

    if (logDetailedDelivery) {
      console.log(`[DELIVERY] ${visitorId} attempt=${attempt} response: ${status} ${url}`);
    }
  });

  page.on('requestfailed', (request) => {
    const url = request.url();
    if (!isFlagsmithEventUrl(url)) {
      return;
    }
    const reason = request.failure()?.errorText ?? 'unknown error';
    visitorDelivery.totalRequests += 1;
    globalDelivery.totalRequests += 1;

    if (logDetailedDelivery) {
      console.warn(`[DELIVERY] ${visitorId} attempt=${attempt} requestfailed: ${reason} (${url})`);
    }
  });

  try {
    const targetUrl = `${options.baseUrl}/?vid=${encodeURIComponent(visitorId)}&debug=1`;
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });

    assignedVariant = await waitForFlagsmithInitAndVariant(page);
    await humanDelay(page, rng, model);

    const behavior = await executeVisitorBehavior(page, rng, model, persona, assignedVariant);
    articlesOpened = behavior.articles_opened;
    helpful = behavior.helpful;
    notHelpful = behavior.not_helpful;
    ticketSubmitted = behavior.ticket_submitted;

    // Minimum 3.5s delay after last action, plus wait for any pending Flagsmith event request.
    await page.waitForTimeout(Math.max(model.delays.flushWaitMs, 3500));
    if (visitorDelivery.okResponses === 0 && expectsEvents(persona)) {
      await page
        .waitForResponse((res) => isFlagsmithEventUrl(res.url()), { timeout: 12000 })
        .catch(() => {});
    }
    await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});

    console.log(
      `[VISITOR] ${visitorId} attempt=${attempt} persona=${persona} variant=${assignedVariant} actions(articles=${articlesOpened}, helpful=${helpful}, not_helpful=${notHelpful}, ticket=${ticketSubmitted}) flagsmith_requests=${visitorDelivery.totalRequests} (ok=${visitorDelivery.okResponses})`,
    );

    if (expectsEvents(persona)) {
      if (visitorDelivery.totalRequests === 0) {
        return {
          variant: assignedVariant,
          articles_opened: articlesOpened,
          helpful,
          not_helpful: notHelpful,
          ticket_submitted: ticketSubmitted,
          flagsmith_requests: visitorDelivery.totalRequests,
          ok_responses: visitorDelivery.okResponses,
          error: 'Zero Flagsmith event/analytics requests observed',
        };
      }
      if (visitorDelivery.okResponses === 0) {
        return {
          variant: assignedVariant,
          articles_opened: articlesOpened,
          helpful,
          not_helpful: notHelpful,
          ticket_submitted: ticketSubmitted,
          flagsmith_requests: visitorDelivery.totalRequests,
          ok_responses: visitorDelivery.okResponses,
          error: `No 2xx Flagsmith event/analytics responses (total=${visitorDelivery.totalRequests}, non2xx=${visitorDelivery.non2xxResponses})`,
        };
      }
    }

    return {
      variant: assignedVariant,
      articles_opened: articlesOpened,
      helpful,
      not_helpful: notHelpful,
      ticket_submitted: ticketSubmitted,
      flagsmith_requests: visitorDelivery.totalRequests,
      ok_responses: visitorDelivery.okResponses,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.log(
      `[VISITOR] ${visitorId} attempt=${attempt} persona=${persona} variant=${assignedVariant} actions(articles=${articlesOpened}, helpful=${helpful}, not_helpful=${notHelpful}, ticket=${ticketSubmitted}) flagsmith_requests=${visitorDelivery.totalRequests} error="${message}"`,
    );
    return {
      variant: assignedVariant,
      articles_opened: articlesOpened,
      helpful,
      not_helpful: notHelpful,
      ticket_submitted: ticketSubmitted,
      flagsmith_requests: visitorDelivery.totalRequests,
      ok_responses: visitorDelivery.okResponses,
      error: message,
    };
  } finally {
    await context.close();
  }
}

async function runVisitorWithRetry(
  browser: Browser,
  options: CliOptions,
  model: BehaviorModel,
  visitorIndex: number,
  logDetailedDelivery: boolean,
  globalDelivery: DeliveryStats,
): Promise<VisitorResult> {
  const visitorId = formatVisitorId(visitorIndex);
  const seedRng = createRng((options.seed + visitorIndex * 2654435761) >>> 0);
  const persona = pickPersona(seedRng, model.personas);

  let lastOutcome: AttemptOutcome | null = null;
  let attempts = 0;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    attempts = attempt;
    const outcome = await runVisitorOnce(
      browser,
      options,
      model,
      visitorIndex,
      persona,
      attempt,
      logDetailedDelivery,
      globalDelivery,
    );
    lastOutcome = outcome;

    if (!outcome.error) {
      const status: VisitorStatus = expectsEvents(persona) ? 'ok' : 'no_events_expected';
      return {
        visitor_id: visitorId,
        persona,
        variant: outcome.variant,
        articles_opened: outcome.articles_opened,
        helpful: outcome.helpful,
        not_helpful: outcome.not_helpful,
        ticket_submitted: outcome.ticket_submitted,
        status,
        flagsmith_requests: outcome.flagsmith_requests,
        attempts,
        failure_reason: '',
      };
    }

    if (attempt === 1) {
      console.warn(`[WARN] ${visitorId} attempt 1 failed (${outcome.error}); retrying with fresh context...`);
    } else {
      console.error(`[ERROR] ${visitorId} failed after retry: ${outcome.error}`);
    }
  }

  return {
    visitor_id: visitorId,
    persona,
    variant: lastOutcome?.variant ?? 'unknown',
    articles_opened: lastOutcome?.articles_opened ?? 0,
    helpful: lastOutcome?.helpful ?? 0,
    not_helpful: lastOutcome?.not_helpful ?? 0,
    ticket_submitted: lastOutcome?.ticket_submitted ?? false,
    status: 'failed',
    flagsmith_requests: lastOutcome?.flagsmith_requests ?? 0,
    attempts,
    failure_reason: lastOutcome?.error ?? 'Unknown error',
  };
}

function csvCell(value: string | number | boolean): string {
  const text = String(value).replace(/\r?\n/g, ' ');
  if (text.includes(',') || text.includes('"')) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function writeCsv(results: VisitorResult[]): string {
  const outputDir = path.join(SIMULATOR_ROOT, 'output');
  fs.mkdirSync(outputDir, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filePath = path.join(outputDir, `run_${timestamp}.csv`);

  const header =
    'visitor_id,persona,variant,articles_opened,helpful,not_helpful,ticket_submitted,status,flagsmith_requests,attempts,failure_reason';
  const rows = results.map((r) =>
    [
      csvCell(r.visitor_id),
      csvCell(r.persona),
      csvCell(r.variant),
      csvCell(r.articles_opened),
      csvCell(r.helpful),
      csvCell(r.not_helpful),
      csvCell(r.ticket_submitted),
      csvCell(r.status),
      csvCell(r.flagsmith_requests),
      csvCell(r.attempts),
      csvCell(r.failure_reason),
    ].join(','),
  );

  fs.writeFileSync(filePath, [header, ...rows].join('\n') + '\n', 'utf-8');
  return filePath;
}

function printSummary(
  results: VisitorResult[],
  globalDelivery: DeliveryStats,
  csvPath: string,
): void {
  const okCount = results.filter((r) => r.status === 'ok').length;
  const noEventsCount = results.filter((r) => r.status === 'no_events_expected').length;
  const failedCount = results.filter((r) => r.status === 'failed').length;

  console.log('\n=== Simulation Summary (SIMULATED DATA) ===');
  console.log(`Visitors run: ${results.length}`);
  console.log(`Visitors with confirmed Flagsmith events (ok): ${okCount}`);
  console.log(`Visitors with no_events_expected: ${noEventsCount}`);
  console.log(`Visitors failed: ${failedCount}`);
  console.log(`Total Flagsmith requests: ${globalDelivery.totalRequests}`);
  console.log(`Non-2xx Flagsmith responses: ${globalDelivery.non2xxResponses}`);
  console.log(`CSV written: ${csvPath}\n`);

  const variants: Array<Variant | 'unknown'> = ['articles_first', 'form_first', 'unknown'];
  console.log('Per-variant metrics:');
  for (const variant of variants) {
    const group = results.filter((r) => r.variant === variant);
    if (group.length === 0 && variant === 'unknown') {
      continue;
    }
    const total = group.length;
    const failed = group.filter((r) => r.status === 'failed').length;
    const failureRate = total > 0 ? ((failed / total) * 100).toFixed(1) : '0.0';
    const tickets = group.filter((r) => r.ticket_submitted).length;
    const helpful = group.reduce((sum, r) => sum + r.helpful, 0);
    const notHelpful = group.reduce((sum, r) => sum + r.not_helpful, 0);
    const rated = helpful + notHelpful;

    const ticketRate = total > 0 ? ((tickets / total) * 100).toFixed(1) : '0.0';
    const helpfulOfRated = rated > 0 ? ((helpful / rated) * 100).toFixed(1) : 'N/A';
    const helpfulOfVisitors = total > 0 ? ((helpful / total) * 100).toFixed(1) : '0.0';

    console.log(
      `  [${variant}] visitors=${total} | failed=${failed} (${failureRate}%) | tickets=${tickets} (${ticketRate}%) | helpful=${helpful}, not_helpful=${notHelpful} (helpful/rated=${helpfulOfRated}%, helpful/visitors=${helpfulOfVisitors}%)`,
    );
  }

  const personas: Persona[] = ['simple_issue', 'complex_issue', 'browser'];
  console.log('\nPer-persona failure rate:');
  for (const persona of personas) {
    const group = results.filter((r) => r.persona === persona);
    const total = group.length;
    const failed = group.filter((r) => r.status === 'failed').length;
    const noEvents = group.filter((r) => r.status === 'no_events_expected').length;
    const failureRate = total > 0 ? ((failed / total) * 100).toFixed(1) : '0.0';
    console.log(
      `  [${persona}] visitors=${total} | failed=${failed} (${failureRate}%) | no_events_expected=${noEvents}`,
    );
  }
}

async function main(): Promise<void> {
  const { options, provided } = parseCliArgs(process.argv.slice(2));
  const flagsmithKey = verifyFrontendFlagsmithEnvKey();
  const model = loadBehaviorModel();

  console.log('Parsed CLI options:', options);
  const defaulted = (Object.keys(DEFAULT_OPTIONS) as Array<keyof CliOptions>).filter(
    (key) => !provided.has(key),
  );
  if (defaulted.length > 0) {
    console.warn(`[WARNING] Using default values for: ${defaulted.join(', ')}`);
  }
  console.log(`Frontend Flagsmith environment key: ${flagsmithKey.slice(0, 6)}...`);

  const endIndex = options.start + options.visitors - 1;
  console.warn(
    `[WARNING] Re-running the same visitor IDs (${formatVisitorId(options.start)}..${formatVisitorId(endIndex)}) will duplicate events in Flagsmith. Use --start ${endIndex + 1} for your next run.`,
  );

  const browser = await chromium.launch({ headless: !options.headed });
  const results: VisitorResult[] = [];
  const globalDelivery: DeliveryStats = {
    totalRequests: 0,
    okResponses: 0,
    non2xxResponses: 0,
  };
  let nextIndex = options.start;
  let completedCount = 0;

  try {
    const worker = async () => {
      while (true) {
        const currentIndex = nextIndex;
        if (currentIndex > endIndex) {
          return;
        }
        nextIndex += 1;

        const logDetailedDelivery = currentIndex - options.start < 3;
        const result = await runVisitorWithRetry(
          browser,
          options,
          model,
          currentIndex,
          logDetailedDelivery,
          globalDelivery,
        );
        results.push(result);
        completedCount += 1;

        if (completedCount % 10 === 0 || completedCount === options.visitors) {
          const okSoFar = results.filter((r) => r.status === 'ok').length;
          const failedSoFar = results.filter((r) => r.status === 'failed').length;
          console.log(
            `Progress: ${completedCount}/${options.visitors} processed (ok=${okSoFar}, failed=${failedSoFar})`,
          );
        }
      }
    };

    const workers = Array.from(
      { length: Math.min(options.concurrency, options.visitors) },
      () => worker(),
    );
    await Promise.all(workers);
  } finally {
    await browser.close();
  }

  results.sort((a, b) => a.visitor_id.localeCompare(b.visitor_id));
  const csvPath = writeCsv(results);
  printSummary(results, globalDelivery, csvPath);
}

main().catch((err) => {
  console.error('Fatal simulator error:', err);
  process.exitCode = 1;
});
