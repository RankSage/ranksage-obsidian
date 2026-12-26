/**
 * WHAT: The daily note's line for each website names the score the way the brief and the email do.
 * HOW:  Bundles src/digest.ts in memory with esbuild, with a stand-in for the `obsidian` module (it
 *       exists only inside the app), and reads the formatted note.
 * WHY:  The number is the mean of four lab scores, not an SEO grade; one number must have one name.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const obsidianStub = {
  name: 'obsidian-stub',
  setup(b) {
    b.onResolve({ filter: /^obsidian$/ }, () => ({ path: 'obsidian', namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const requestUrl = () => { throw new Error("no network in tests"); };' }));
  },
};
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../src/digest.ts', import.meta.url))],
  bundle: true, write: false, format: 'esm', plugins: [obsidianStub],
});
const { formatDigestBlock } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);

const HEALTHY = {
  dashboardUrl: 'https://app.example.com/',
  traffic: { visitors: 25, visitorsDelta: 5, trend: 'up' },
  keywords: { tracked: 3, improved: 1, declined: 0, topMover: null },
  aiVisibility: { mentionScore: 50, mentionDelta: null, aiModelsTracked: 1 },
  seoScore: 90, seoScoreDelta: null, alerts: [],
};
const FETCHED_AT = '2026-07-30T06:00:00.000Z';
const note = (seoScore, seoScoreDelta, over = {}) => formatDigestBlock({
  generatedAt: FETCHED_AT,
  websites: [{
    domain: 'example.com', dashboardUrl: 'https://app.example.com/',
    traffic: { visitors: 10, visitorsDelta: null, trend: 'stable' },
    keywords: { tracked: 0, improved: 0, declined: 0, topMover: null },
    aiVisibility: { mentionScore: 40, mentionDelta: null, aiModelsTracked: 1 },
    seoScore, seoScoreDelta, alerts: [], ...over,
  }, { ...HEALTHY, domain: 'second.example' }],
}, FETCHED_AT);

for (const [name, score, delta, expected] of [
  ['a rise', 74, 6, 'Overall lab score 74 (+6)'],
  ['a fall', 68, -6, 'Overall lab score 68 (-6)'],
  ['no change', 68, 0, 'Overall lab score 68 (0)'],
  ['no earlier score', 31, null, 'Overall lab score 31'],
  ['a score of zero', 0, null, 'Overall lab score 0'],
  ['no score yet', null, null, 'Overall lab score not measured yet'],
]) {
  test(`names the score: ${name}`, () => {
    const line = note(score, delta).split('\n').find((text) => text.startsWith('**example.com**'));
    assert.equal(line.split(' · ').at(-1), expected);
  });
}

for (const [name, over, expected] of [
  ['traffic, with the reason', { traffic: { visitors: null, visitorsDelta: null, trend: null, trafficStateReason: 'Google Analytics is not connected' } }, 'Traffic not measured (Google Analytics is not connected)'],
  ['traffic, no reason given', { traffic: { visitors: null, visitorsDelta: null, trend: null } }, 'Traffic not measured'],
  ['AI visibility', { aiVisibility: { mentionScore: null, mentionDelta: null, aiModelsTracked: 0 } }, 'AI Visibility not measured yet'],
  ['keyword movement, with the reason', { keywords: { tracked: 4, improved: null, declined: null, topMover: null, stateReason: 'only one check so far' } }, 'Keywords: 4 tracked · movement: only one check so far'],
  ['keyword movement, no reason given', { keywords: { tracked: 4, improved: null, declined: null, topMover: null } }, 'Keywords: 4 tracked · movement: not comparable yet'],
  ['a change whose direction is unknown', { traffic: { visitors: 10, visitorsDelta: 4, trend: null } }, 'Traffic 10 ·'],
]) {
  test(`an empty value is stated, and the next website still prints: ${name}`, () => {
    const text = note(74, null, over);
    assert.ok(text.includes(expected), text);
    assert.doesNotMatch(text, /null|undefined|NaN/);
    assert.match(text, /\*\*second\.example\*\* · Traffic 25 ▲ 5% · AI Visibility 50\/100/);
  });
}

test('a real zero stays a zero', () => {
  const text = note(74, null, { traffic: { visitors: 0, visitorsDelta: null, trend: null }, aiVisibility: { mentionScore: 0, mentionDelta: null, aiModelsTracked: 1 }, keywords: { tracked: 2, improved: 0, declined: 0, topMover: null } });
  assert.ok(text.includes('Traffic 0 · AI Visibility 0/100'), text);
  assert.ok(text.includes('0 improved · 0 declined'), text);
});

test('never calls it an SEO score', () => {
  for (const args of [[74, 6], [0, null], [null, null]]) assert.doesNotMatch(note(...args), /seo\s*score/i);
});
