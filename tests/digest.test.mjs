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

const FETCHED_AT = '2026-07-30T06:00:00.000Z';
const note = (seoScore, seoScoreDelta) => formatDigestBlock({
  generatedAt: FETCHED_AT,
  websites: [{
    domain: 'example.com', dashboardUrl: 'https://app.example.com/',
    traffic: { visitors: 10, visitorsDelta: null, trend: 'stable' },
    keywords: { tracked: 0, improved: 0, declined: 0, topMover: null },
    aiVisibility: { mentionScore: 40, mentionDelta: null, aiModelsTracked: 1 },
    seoScore, seoScoreDelta, alerts: [],
  }],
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

test('never calls it an SEO score', () => {
  for (const args of [[74, 6], [0, null], [null, null]]) assert.doesNotMatch(note(...args), /seo\s*score/i);
});
