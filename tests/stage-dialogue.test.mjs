import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isDialogueCard,
  computeDialogueCamera,
  poseSpeakingNpc,
  createStageDialogue
} from '../world/stage-dialogue.js';

test('isDialogueCard distinguishes live NPC dialogue from scroll notices', () => {
  assert.equal(isDialogueCard({ title: '沈姨', speaker: '沈姨', portrait: 'shen' }), true);
  assert.equal(isDialogueCard({ title: '郑七', stage: 'dialogue' }), true);
  assert.equal(isDialogueCard({ title: '山川行记', body: '<p>游记</p>' }), false);
  assert.equal(isDialogueCard({ title: '沈姨', speaker: '沈姨', stage: 'scroll' }), false);
});

test('computeDialogueCamera builds a readable over-the-shoulder two-shot frame', () => {
  const frame = computeDialogueCamera({ x: 0, y: 0, z: 44 }, { x: -2.65, y: 0, z: 41 });
  assert.ok(frame);
  assert.equal(frame.fov, 56);
  // Camera stands behind player relative to speaker and elevated at shoulder height.
  assert.ok(frame.cam.y > 1.2 && frame.cam.y < 2.2);
  assert.ok(frame.cam.z > 44);
  // Look target sits between player and speaker, biased toward speaker's head.
  assert.ok(frame.look.x < -1 && frame.look.y > 1.0);
  assert.equal(computeDialogueCamera(null, { x: 0, y: 0, z: 0 }), null);
});

test('poseSpeakingNpc animates finite upper-body talking gestures', () => {
  const f = {
    upper: { rotation: { x: 0, y: 0, z: 0 } },
    armR: { rotation: { x: 0, y: 0, z: 0 } },
    elbR: { rotation: { x: 0, y: 0, z: 0 } },
    head: { rotation: { x: 0 } }
  };
  poseSpeakingNpc(f, 1.2);
  assert.ok(Number.isFinite(f.armR.rotation.x) && f.armR.rotation.x < 0);
  assert.ok(Number.isFinite(f.elbR.rotation.x) && f.elbR.rotation.x < 0);
  assert.ok(Number.isFinite(f.head.rotation.x));
});

test('createStageDialogue tracks dialogue lifecycle and non-blocking subtitle expiry', () => {
  const stage = createStageDialogue();
  assert.equal(stage.open({ title: '山川行记' }), 'scroll');
  assert.equal(stage.snapshot().mode, 'idle');

  const mode = stage.open({ title: '郑七', speaker: '郑七', focus: { x: 27.5, y: 0, z: 2.2 } });
  assert.equal(mode, 'dialogue');
  assert.equal(stage.snapshot().mode, 'dialogue');
  assert.equal(stage.snapshot().hasCameraFocus, true);

  stage.showLine({ speaker: '郑七', text: '先接我三招！', duration: 2.0 });
  assert.equal(stage.snapshot().subtitleVisible, true);
  for (let i = 0; i < 25; i++) stage.tick(0.1);
  assert.equal(stage.snapshot().subtitleVisible, false);

  assert.equal(stage.close(), true);
  assert.equal(stage.snapshot().mode, 'idle');
});
