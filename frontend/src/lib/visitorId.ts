const STORAGE_KEY = 'helpfirst_visitor_id';

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

/**
 * Returns a stable visitor ID for the current browser session.
 * If `?vid=...` is present in the URL query string, that value overrides
 * localStorage so simulated visitors can be injected in later phases.
 */
export function getVisitorId(): string {
  if (typeof window === 'undefined') {
    return 'server-render';
  }

  const params = new URLSearchParams(window.location.search);
  const queryOverride = params.get('vid')?.trim();
  if (queryOverride) {
    return queryOverride;
  }

  try {
    const existing = window.localStorage.getItem(STORAGE_KEY)?.trim();
    if (existing) {
      return existing;
    }
    const created = generateUuid();
    window.localStorage.setItem(STORAGE_KEY, created);
    return created;
  } catch {
    return generateUuid();
  }
}
