import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('mobile stage subtitles clear the radar and action controls', () => {
  const css = fs.readFileSync(path.join(ROOT, 'world/stage-dialogue.css'), 'utf8');
  assert.match(css, /\.sansi-stage-line[\s\S]*max-width:\s*62vw/);
  assert.match(css, /\.sansi-stage-line[\s\S]*bottom:\s*max\(214px/);
});

