import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('transport boarding emits one dedicated short board cue',()=>{
  const carrier=fs.readFileSync(new URL('../world/carriers.js',import.meta.url),'utf8');
  const page=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.equal((carrier.match(/h\.sound\('board'\)/g)||[]).length,2);
  assert.match(page,/board\(gain=1\)\{tone\(/);
  assert.doesNotMatch(page,/routeSound\([^)]*board/);
});

test('transport endpoints emit one arrival cue without touching route layers',()=>{
  const carrier=fs.readFileSync(new URL('../world/carriers.js',import.meta.url),'utf8');
  const skiff=fs.readFileSync(new URL('../world/skiff-helm.js',import.meta.url),'utf8');
  const kite=fs.readFileSync(new URL('../world/survey-kite.js',import.meta.url),'utf8');
  const page=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.equal((carrier.match(/h\.sound\('arrive'\)/g)||[]).length,1);
  assert.equal((skiff.match(/h\.sound\('arrive'\)/g)||[]).length,1);
  assert.match(skiff,/ashore\(target,before\.view,true\)/);
  assert.equal((kite.match(/h\.sound\('arrive'\)/g)||[]).length,1);
  assert.match(page,/arrive\(gain=1\)\{tone\(/);
  assert.doesNotMatch(page,/routeSound\([^)]*arrive/);
});
