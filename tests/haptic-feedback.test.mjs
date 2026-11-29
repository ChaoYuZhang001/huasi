import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHapticFeedback,interactionFeedbackSpec} from '../world/haptic-feedback.js';

test('haptic specs stay short and return defensive patterns',()=>{
  const spec=interactionFeedbackSpec('confirm');
  assert.deepEqual(spec,{pattern:[8,20,8],cooldownMs:240});
  spec.pattern[0]=99;
  assert.deepEqual(interactionFeedbackSpec('confirm').pattern,[8,20,8]);
  assert.equal(interactionFeedbackSpec('unknown').pattern,10);
});

test('haptic feedback is optional and rate limited',()=>{
  let now=100,calls=[];
  const haptic=createHapticFeedback({now:()=>now,vibrate:pattern=>{calls.push(pattern);return true;}});
  assert.equal(haptic.trigger('action'),true);
  assert.deepEqual(calls,[10]);
  assert.equal(haptic.trigger('action'),false);
  now+=160;
  assert.equal(haptic.trigger('action'),true);
  assert.deepEqual(calls,[10,10]);
  haptic.reset();
  now+=1;
  assert.equal(haptic.trigger('menu'),true);
  assert.deepEqual(calls,[10,10,6]);
});

test('unsupported or throwing vibrators degrade without escaping',()=>{
  assert.equal(createHapticFeedback().trigger('action'),false);
  assert.equal(createHapticFeedback({vibrate:()=>false}).trigger('action'),false);
  const haptic=createHapticFeedback({vibrate:()=>{throw new Error('blocked');}});
  assert.equal(haptic.trigger('confirm'),false);
});

test('haptic attempt observer receives accepted and fallback reasons',()=>{
  let now=10,events=[];
  const haptic=createHapticFeedback({now:()=>now,vibrate:()=>true,onAttempt:event=>events.push(event)});
  assert.equal(haptic.trigger('menu'),true);
  assert.equal(haptic.trigger('menu'),false);
  now+=120;
  assert.equal(haptic.trigger('menu'),true);
  assert.deepEqual(events.map(event=>({kind:event.kind,pattern:event.pattern,accepted:event.accepted,reason:event.reason})),[
    {kind:'menu',pattern:6,accepted:true,reason:undefined},
    {kind:'menu',pattern:6,accepted:false,reason:'cooldown'},
    {kind:'menu',pattern:6,accepted:true,reason:undefined}
  ]);
});

test('mobile action button wires the haptic and short audio feedback path',()=>{
  const source=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.match(source,/\.\/world\/haptic-feedback\.js/);
  assert.match(source,/typeof navigator!=='undefined'&&typeof navigator\.vibrate==='function'/);
  assert.match(source,/function touchFeedback\(kind='action'\)/);
  assert.match(source,/function touchFeedback\(kind='action'\)\{\s*if\(!TOUCH\)return false;/);
  assert.match(source,/tap\(gain=1,pan=0\)/);
  assert.match(source,/btn\('tAct',[\s\S]*touchFeedback\('action'\)[\s\S]*interact\(\)/);
});
