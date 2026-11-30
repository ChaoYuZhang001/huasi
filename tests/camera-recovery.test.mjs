import test from 'node:test';
import assert from 'node:assert/strict';
import {CAMERA_RECOVERY_DURATION,cameraRecoveryEnvelope,createCameraRecovery,stepCameraRecovery} from '../world/camera-recovery.js';

test('camera recovery eases from a director frame and expires in a bounded span',()=>{
  const state=createCameraRecovery({position:[1,2,3],quaternion:[0,0,0,1],fov:61});
  assert.equal(state.duration,CAMERA_RECOVERY_DURATION);
  assert.equal(cameraRecoveryEnvelope(state),0);
  const mid=stepCameraRecovery(state,state.duration/2);
  assert(mid&&cameraRecoveryEnvelope(mid)>.49&&cameraRecoveryEnvelope(mid)<.51);
  assert.equal(stepCameraRecovery(mid,state.duration),null);
});

test('camera recovery rejects malformed transforms and clamps duration',()=>{
  assert.equal(createCameraRecovery({position:[1,2],quaternion:[0,0,0,1],fov:60}),null);
  assert.equal(createCameraRecovery({position:[1,2,3],quaternion:[0,0,0,1],fov:60},0).duration,.08);
  assert.equal(createCameraRecovery({position:[1,2,3],quaternion:[0,0,0,1],fov:60},9).duration,.6);
});
