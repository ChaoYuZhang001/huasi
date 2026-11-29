import test from 'node:test';
import assert from 'node:assert/strict';
import {travelVeilFor} from '../world/travel-veil.js';

test('cold streamed travel keeps the departure scene readable until handoff',()=>{
  assert.deepEqual(
    ['preparing','loading','building','activating','ready'].map(phase=>travelVeilFor({phase})),
    [.16,.2,.24,.46,.08]
  );
  assert.ok(travelVeilFor({phase:'activating'})>travelVeilFor({phase:'building'}));
  assert.ok(travelVeilFor({phase:'loading'})<.9);
});

test('cached travel uses a lighter warm handoff',()=>{
  assert.equal(travelVeilFor({phase:'preparing',cached:true}),.08);
  assert.equal(travelVeilFor({phase:'activating',cached:true}),.28);
  assert.ok(travelVeilFor({phase:'activating',cached:true})<travelVeilFor({phase:'activating'}));
});

test('idle and failed states leave the veil ownership to the caller',()=>{
  assert.equal(travelVeilFor({phase:'idle'}),null);
  assert.equal(travelVeilFor({phase:'failed'}),null);
});
