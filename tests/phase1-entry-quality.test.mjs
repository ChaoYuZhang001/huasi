import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');

test('entry screen uses one world-entry CTA without a route selector or static arrival art', () => {
  const index = read('index.html');
  const css = read('world/entry.css');
  assert.match(index, /data-entry="free"><strong>入世<\/strong>/);
  assert.doesNotMatch(index, /id=["']entryRoute["']/);
  assert.doesNotMatch(index, /const departures\s*=/);
  assert.doesNotMatch(css, /sansi-town-arrival\.webp/);
});

test('runtime consumes cinematic rollout and registers distance-streamed landmarks', () => {
  const index = read('index.html');
  const landmarks = read('world/openworld-landmarks.js');
  assert.match(index, /remoteConfigStore\.enabled\(['"]openWorldCinematic/);
  assert.match(landmarks, /createDistanceStreamScheduler/);
  assert.match(landmarks, /streamScheduler\.register/);
  assert.match(landmarks, /streamSnapshot/);
});

test('remote rollout reaches seams and combat tuning', () => {
  const index = read('index.html');
  const openworld = read('world/openworld.js');
  const combat = read('world/combat.js');
  assert.match(index, /createRemoteConfigStore/);
  assert.match(openworld, /seamBiomesEnabled/);
  assert.match(combat, /bossDamageMultiplier/);
});

