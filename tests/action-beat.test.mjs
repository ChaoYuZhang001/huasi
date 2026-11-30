import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {ACTION_BEAT_DURATION,actionBeatEnvelope,createActionBeat,stepActionBeat} from '../world/action-beat.js';

test('action beat is bounded, serialisable, and eases through a single pulse',()=>{
  const beat=createActionBeat([1,2,3]);
  assert.deepEqual(beat.focus,[1,2,3]);
  assert.equal(beat.duration,ACTION_BEAT_DURATION);
  assert.equal(actionBeatEnvelope({...beat,time:0}),0);
  assert(actionBeatEnvelope({...beat,time:beat.duration/2})>.99);
  assert(Math.abs(actionBeatEnvelope({...beat,time:beat.duration*2}))<1e-9);
});

test('action beat advances without blocking movement and expires at its duration',()=>{
  const beat=createActionBeat([-1,0.5,2],.5);
  const next=stepActionBeat(beat,.2);
  assert.equal(next.time,.2);
  assert.deepEqual(next.focus,[-1,.5,2]);
  assert.equal(stepActionBeat(next,.3),null);
  assert.equal(stepActionBeat(beat,-1).time,0);
});

test('invalid focus is ignored while duration is clamped',()=>{
  assert.equal(createActionBeat([1,2]),null);
  assert.equal(createActionBeat([1,2,3],0).duration,.18);
  assert.equal(createActionBeat([1,2,3],9).duration,1.4);
});

test('runtime wires the beat after the existing camera director and allows look input to cancel',()=>{
  const source=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.match(source,/from ['\"]\.\/world\/action-beat\.js['\"]/);
  assert.match(source,/startActionBeat\(curIA\);curIA\.act\(\)/);
  assert.match(source,/applyActionBeat\(dt\);camera\.updateProjectionMatrix\(\)/);
  assert.match(source,/function addLook\(dx,dy,k\)\{cancelActionBeat\(\)/);
});
