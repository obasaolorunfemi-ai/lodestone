import type { KeyValueStore } from './types.js';
import { createMutex, isNonNegative, isRecord } from './util.js';

/** What worked, what did not and why: a count for each model and each day, kept in the app's own store. Counts and
 *  times only, never a prompt, an answer or who asked, so the report can be published as it is.
 *
 *  Each call adds its attempts to the store when it finishes: one read and one write. With a plain get/set store two
 *  calls finishing at the same moment can lose a count, so treat the figures as close, not exact. */

/** Why an attempt did not answer. */
export type UsageReason = 'busy' | 'slow' | 'withdrawn' | 'unavailable' | 'bad_answer' | 'refused';
const REASONS: UsageReason[] = ['busy', 'slow', 'withdrawn', 'unavailable', 'bad_answer', 'refused'];

export interface UsageModel {
  provider: string;
  model: string;
  answered: number;
  failed: number;
  /** How many failures had each reason. */
  why: Partial<Record<UsageReason, number>>;
  /** The average time of the answers that came, in milliseconds. */
  avgMs: number | null;
}

export interface UsageReport {
  schema: 'lodestone-usage/1';
  generatedAt: string;
  /** How many days, today included, the figures cover. */
  days: number;
  models: UsageModel[];
}

interface Tally { a: number; f: number; ms: number; why: Partial<Record<UsageReason, number>> }
type Days = Record<string, Record<string, Tally>>;

const KEEP_DAYS = 14;
const MAX_MODELS = 400;
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** What a store returned, checked: a count somebody else wrote is not trusted to be the right shape or size. */
function clean(raw: unknown): Days {
  const out: Days = {};
  if (!isRecord(raw) || !isRecord(raw.days)) return out;
  for (const [day, models] of Object.entries(raw.days)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !isRecord(models)) continue;
    out[day] = {};
    for (const [k, t] of Object.entries(models).slice(0, MAX_MODELS)) {
      if (k.length > 300 || !isRecord(t) || !isNonNegative(t.a) || !isNonNegative(t.f) || !isNonNegative(t.ms)) continue;
      const why: Tally['why'] = {};
      if (isRecord(t.why)) for (const r of REASONS) if (isNonNegative(t.why[r])) why[r] = t.why[r] as number;
      out[day][k] = { a: t.a, f: t.f, ms: t.ms, why };
    }
  }
  return out;
}

function addInto(into: Days, from: Days): void {
  for (const [day, models] of Object.entries(from)) {
    const d = (into[day] ??= {});
    for (const [k, t] of Object.entries(models)) {
      if (!d[k] && Object.keys(d).length >= MAX_MODELS) continue;
      const x = (d[k] ??= { a: 0, f: 0, ms: 0, why: {} });
      x.a += t.a; x.f += t.f; x.ms += t.ms;
      for (const r of REASONS) if (t.why[r]) x.why[r] = (x.why[r] ?? 0) + t.why[r]!;
    }
  }
}

export interface UsageCounter {
  /** One attempt: it answered (`reason` left out) or it did not. */
  add(provider: string, model: string, ms: number, reason?: UsageReason): void;
  /** Saves what has been added. Never throws. */
  flush(): Promise<void>;
  report(days?: number): Promise<UsageReport>;
}

export function createUsage(store: KeyValueStore, now: () => number = Date.now, key = 'lodestone:usage'): UsageCounter {
  let pending: Days = {};
  const exclusive = createMutex();
  return {
    add(provider, model, ms, reason) {
      addInto(pending, { [dayOf(now())]: { [`${provider}\u0000${model}`]: { a: reason ? 0 : 1, f: reason ? 1 : 0, ms: reason ? 0 : Math.max(0, ms), why: reason ? { [reason]: 1 } : {} } } });
    },
    flush: () => exclusive(async () => {
      if (!Object.keys(pending).length) return;
      const mine = pending;
      pending = {};
      try {
        const days = clean(await store.get(key));
        addInto(days, mine);
        const oldest = dayOf(now() - (KEEP_DAYS - 1) * 86_400_000);
        for (const day of Object.keys(days)) if (day < oldest) delete days[day];
        await store.set(key, { days }, { ttlMs: KEEP_DAYS * 86_400_000 });
      } catch { addInto(pending, mine); /* kept for the next call to save */ }
    }),
    async report(days = 7) {
      const span = Math.min(KEEP_DAYS, Math.max(1, Math.floor(days)));
      let saved: Days = {};
      try { saved = clean(await store.get(key)); } catch { /* an unreadable store is the same as an empty one */ }
      addInto(saved, pending);
      const since = dayOf(now() - (span - 1) * 86_400_000);
      const total: Days = {};
      for (const [day, models] of Object.entries(saved)) if (day >= since) addInto(total, { all: models });
      const models = Object.entries(total.all ?? {}).map(([k, t]): UsageModel => {
        const [provider, model] = k.split('\u0000');
        return { provider, model, answered: t.a, failed: t.f, why: t.why, avgMs: t.a ? Math.round(t.ms / t.a) : null };
      }).sort((x, y) => y.answered + y.failed - (x.answered + x.failed) || x.model.localeCompare(y.model));
      return { schema: 'lodestone-usage/1', generatedAt: new Date(now()).toISOString(), days: span, models };
    },
  };
}
