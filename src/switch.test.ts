import { describe, expect, it } from 'vitest';
import { ProviderError } from './errors.js';
import { describeAnswer } from './explain.js';
import { createHealth } from './health.js';
import { createLodestone, type SwitchEvent } from './lodestone.js';
import { mock } from './providers/mock.js';
import { openrouter } from './providers/openrouter.js';
import { memoryStore } from './store.js';
import type { ProviderRequest } from './types.js';

const FREE = ['acme/one:free', 'acme/two:free', 'openrouter/free'];
const models = { fast: FREE, strong: FREE, vision: FREE };
const fail = (status: number) => { throw new ProviderError(status, ''); };
const quick = { minSliceMs: 5, freeSliceMs: 100, freeSliceWithLaterMs: 100, freePhaseWithLaterMs: 400 };
const make = (reply: (r: ProviderRequest) => string, extra: Record<string, unknown> = {}) => createLodestone({ openrouter: { apiKey: 'k', provider: mock(reply), models }, timing: quick, ...extra });

describe('saying which model answered', () => {
  it('says nothing about a switch when the first choice answers', async () => {
    const seen: SwitchEvent[] = [];
    const r = await make(() => 'ok').complete({ prompt: 'x', onSwitch: (e) => seen.push(e) });
    expect(r).not.toHaveProperty('passedOver');
    expect(seen).toEqual([]);
    expect(describeAnswer(r)).toBe('Answered by one.');
  });
  it('reports the switch before the next model is asked, and on the answer', async () => {
    const order: string[] = [];
    const r = await make((req) => { order.push(`ask ${req.model}`); return req.model === 'acme/one:free' ? fail(429) : 'ok'; })
      .complete({ prompt: 'x', onSwitch: (e) => order.push(`switch ${e.from.model} to ${e.to.model}: ${e.from.reason}`) });
    expect(order).toEqual(['ask acme/one:free', 'switch acme/one:free to acme/two:free: busy', 'ask acme/two:free']);
    expect(r.passedOver).toEqual([{ provider: 'mock', model: 'acme/one:free', reason: 'busy' }]);
    expect(describeAnswer(r)).toBe('Answered by two. The first choice was busy.');
  });
  it('gives each kind of failure its own reason', async () => {
    for (const [status, reason] of [[404, 'withdrawn'], [503, 'unavailable'], [400, 'refused']] as const) {
      const r = await make((req) => (req.model === 'acme/one:free' ? fail(status) : 'ok')).complete({ prompt: 'x' });
      expect(r.passedOver?.[0].reason).toBe(reason);
    }
    const bad = await make((req) => (req.model === 'acme/one:free' ? 'no' : 'yes')).complete({ prompt: 'x', accept: (t) => t === 'yes' });
    expect(bad.passedOver?.[0].reason).toBe('bad_answer');
  });
  it('counts a model the breaker skipped as passed over', async () => {
    const health = createHealth({ store: memoryStore() });
    for (let i = 0; i < 3; i++) await health.record('mock', 'acme/one:free', false);
    const seen: string[] = [];
    const r = await make(() => 'ok', { health }).complete({ prompt: 'x', onSwitch: (e) => seen.push(`${e.from.reason}: ${e.to.model}`) });
    expect(r.passedOver?.[0]).toMatchObject({ model: 'acme/one:free', reason: 'down' });
    expect(seen).toEqual(['down: acme/two:free']);
  });
  it('keeps the answer when the notice itself throws', async () => {
    const r = await make((req) => (req.model === 'acme/one:free' ? fail(503) : 'ok')).complete({ prompt: 'x', onSwitch: () => { throw new Error('boom'); } });
    expect(r.text).toBe('ok');
  });
  it('a saved answer says it was saved, and carries no old switch', async () => {
    let calls = 0;
    const ai = make(() => (calls++ === 0 ? fail(503) : 'ok'));
    await ai.complete({ prompt: 'x', cacheKey: 'k1' });
    const again = await ai.complete({ prompt: 'x', cacheKey: 'k1' });
    expect(again).not.toHaveProperty('passedOver');
    expect(describeAnswer(again)).toBe('Saved answer, first written by two.');
  });
  it("names the model OpenRouter's free router really used", async () => {
    const f = (async () => new Response(JSON.stringify({ model: 'acme/surprise:free', choices: [{ message: { content: 'hi' } }] }))) as unknown as typeof fetch;
    const only = ['openrouter/free'];
    const ai = createLodestone({ openrouter: { apiKey: 'k', provider: openrouter({ fetch: f }), models: { fast: only, strong: only, vision: only } }, fetch: (async () => new Response('{}', { status: 500 })) as typeof fetch, timing: quick });
    const r = await ai.complete({ prompt: 'x' });
    expect(r).toMatchObject({ model: 'openrouter/free', answeredBy: 'acme/surprise:free' });
    expect(describeAnswer(r)).toBe('Answered by surprise.');
  });
  it('lets the app name models its own way', async () => {
    expect(describeAnswer({ model: 'acme/one:free' }, { nameOf: () => 'Model One' })).toBe('Answered by Model One.');
  });
});
