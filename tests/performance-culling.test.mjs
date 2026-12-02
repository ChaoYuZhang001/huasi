import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');

test('open-world life culls distant entities without removing simulation state', () => {
  const source = read('world/openworld-life.js');
  assert.match(source, /ENTITY_CULL_DISTANCE\s*=\s*155/);
  assert.match(source, /holder\.visible\s*=\s*dx\s*\*\s*dx\s*\+\s*dz\s*\*\s*dz\s*<=\s*ENTITY_CULL_DISTANCE_SQ/);
  assert.match(source, /for \(const actor of residents\)/);
  assert.match(source, /for \(const actor of enforcers\)/);
  assert.match(source, /for \(const actor of crowdActors\)/);
});

test('landmarks and reflection use bounded mobile and desktop render budgets', () => {
  const landmarks = read('world/openworld-landmarks.js');
  const index = read('index.html');
  assert.match(landmarks, /const cullRadius = narrowViewport \? 380 : 580/);
  assert.match(landmarks, /placement\.holder\.visible = Boolean\(loaded && distance <= cullRadius\)/);
  assert.match(index, /WORLD\.id==='openworld'&&!TOUCH&&QL>=1&&WORLD\.active\?\.waterReflectionHidden/);
});

