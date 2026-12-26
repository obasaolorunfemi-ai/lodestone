import { describe, expect, it } from 'vitest';
import { ProviderError } from './errors.js';
import { createLodestone } from './lodestone.js';
import { mock } from './providers/mock.js';
import { memoryStore } from './store.js';
import { createUsage } from './usage.js';
import type { KeyValueStore, ProviderRequest } from './types.js';

const FREE = ['acme/one:free', 'acme/two:free', 'openrouter/free'];
const models = { fast: FREE, strong: FREE, vision: FREE };
const fail = (status: number, body = '') => { throw new ProviderError(status, body); };
const quick = { minSliceMs: 5, freeSliceMs: 100, freeSliceWithLaterMs: 100, freePhaseWithLaterMs: 400 };
const make = (reply: (r: ProviderRequest) => string, extra: Record<string, unknown> = {}) => createLodestone({ openrouter: { apiKey: 'k', provider: mock(reply), models }, timing: quick, ...extra });
const NOW = Date.parse('2026-12-26T12:00:00Z');

describe('usage figures', () => {
  it('are on by default: what answered, what did not and why', async () => {
    const ai = make((req) => (req.model === 'acme/one:free' ? fail(429) : 'ok'));
    await ai.complete({ prompt: 'x' });
    await ai.complete({ prompt: 'x' });
    const u = await ai.usage();
    expect(u.schema).toBe('lodestone-usage/1');
    expect(u.models.find((m) => m.model === 'acme/one:free')).toMatchObject({ answered: 0, failed: 2, why: { busy: 2 } });
    expect(u.models.find((m) => m.model === 'acme/two:free')).toMatchObject({ answered: 2, failed: 0 });
  });
  it('are kept in the store, so another copy of the app sees them, even when every model failed', async () => {
    const store = memoryStore();
    await make(() => fail(503), { store }).complete({ prompt: 'x' }).catch(() => {});
    const u = await make(() => 'ok', { store }).usage();
    expect(u.models.reduce((n, m) => n + m.failed, 0)).toBe(3);
    expect(u.models[0].why).toEqual({ unavailable: 1 });
  });
  it('hold counts only: no prompt, answer or caller', async () => {
    const store = memoryStore();
    await make(() => 'SECRET ANSWER', { store }).complete({ prompt: 'SECRET PROMPT', caller: 'someone@example.test' });
    const saved = JSON.stringify(await store.get('lodestone:usage'));
    for (const s of ['SECRET', 'someone']) expect(saved).not.toContain(s);
  });
  it('leave out private calls, key problems and the account\'s own limit', async () => {
    const ai = make(() => 'ok');
    await ai.complete({ prompt: 'x', private: true });
    expect((await ai.usage()).models).toEqual([]);
    for (const reply of [() => fail(401), () => fail(429, '{"error":{"message":"Rate limit exceeded: free-models-per-day"}}')]) {
      const b = make(reply);
      await b.complete({ prompt: 'x' }).catch(() => {});
      expect((await b.usage()).models).toEqual([]);
    }
  });
  it('can be switched off', async () => {
    const store = memoryStore();
    const ai = make(() => 'ok', { store, usage: false });
    await ai.complete({ prompt: 'x' });
    expect(await store.get('lodestone:usage')).toBeNull();
    expect((await ai.usage()).models).toEqual([]);
  });
  it('never fail an answer when the store fails', async () => {
    const broken: KeyValueStore = { get: async () => { throw new Error('down'); }, set: async () => { throw new Error('down'); } };
    expect((await make(() => 'ok', { store: broken }).complete({ prompt: 'x' })).text).toBe('ok');
  });
  it('cover the days asked for and forget old ones', async () => {
    let t = NOW;
    const store = memoryStore(() => t);
    const u = createUsage(store, () => t);
    u.add('p', 'm', 100); await u.flush();
    t += 10 * 86_400_000; u.add('p', 'm', 300); await u.flush();
    expect((await u.report(7)).models[0]).toMatchObject({ answered: 1, avgMs: 300 });
    expect((await u.report(14)).models[0]).toMatchObject({ answered: 2, avgMs: 200 });
    t += 14 * 86_400_000; u.add('p', 'm', 500); await u.flush();
    expect((await u.report(14)).models[0].answered).toBe(1);
  });
  it('ignore a saved value of the wrong shape', async () => {
    const store = memoryStore();
    await store.set('lodestone:usage', { days: { '2026-12-26': { 'p\u0000m': { a: 'lots', f: 0, ms: 0 } }, junk: 1 } });
    expect((await createUsage(store, () => NOW).report()).models).toEqual([]);
  });
});
