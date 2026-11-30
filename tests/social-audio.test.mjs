import test from 'node:test';
import assert from 'node:assert/strict';
import {socialSceneAudioCue} from '../world/social-audio.js';

test('social scene audio cue follows listener distance and left-right bearing',()=>{
  assert.deepEqual(socialSceneAudioCue({listener:{x:0,y:0,z:0,yaw:0},focus:[0,0,6]}),{distance:6,pan:0,gain:.676,kind:'social'});
  const left=socialSceneAudioCue({listener:{x:0,y:0,z:0,yaw:0},focus:[-6,0,0]});
  assert.equal(left.kind,'social');
  assert.equal(left.pan,-1);
  assert.equal(left.gain,.676);
});

test('social scene audio stays silent beyond the authored local radius',()=>{
  assert.equal(socialSceneAudioCue({listener:{x:0,y:0,z:0,yaw:0},focus:[0,0,25]}),null);
  assert.equal(socialSceneAudioCue({listener:{x:0,y:0,z:0,yaw:0},focus:[0,0,0]}).gain,1);
  assert.equal(socialSceneAudioCue({listener:{x:0,y:0,z:0,yaw:0},focus:[NaN,0,0]}),null);
});
