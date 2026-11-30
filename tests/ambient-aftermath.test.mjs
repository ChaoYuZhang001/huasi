import test from 'node:test';
import assert from 'node:assert/strict';
import {ambientAftermathKinds,ambientAftermathSpec} from '../world/ambient-aftermath.js';

test('helping the market or water event produces a deterministic physical aftermath',()=>{
  assert.deepEqual(ambientAftermathKinds(),{
    'town-market':'handoff-crate',
    'sanjiang-water-mark':'mooring-board',
    'town-lanterns':'river-lantern',
    'road-caravan':'hitching-bundle'
  });
  assert.equal(ambientAftermathSpec({id:'town-market',regionId:'town',phase:'day'},{resolution:'observed'}),null);
  assert.deepEqual(ambientAftermathSpec({id:'town-market',regionId:'town',phase:'day'},{resolution:'helped'}),{
    kind:'handoff-crate',label:'南门搬货绳',detail:'脚夫把新绳和木箱留在南门交接处，下一批茶货可以直接接上。',eventId:'town-market',regionId:'town',phase:'day'
  });
  assert.deepEqual(ambientAftermathSpec({id:'sanjiang-water-mark',regionId:'sanjiang',phase:'day'},{resolution:'helped'}).kind,'mooring-board');
  assert.equal(ambientAftermathSpec({id:'town-lanterns',regionId:'town',phase:'evening'},{resolution:'helped'}).label,'河灯留盏');
  assert.equal(ambientAftermathSpec({id:'road-caravan',regionId:'roads',phase:'day'},{resolution:'helped'}).kind,'hitching-bundle');
});
