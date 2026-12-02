import test from 'node:test';
import assert from 'node:assert/strict';
import {TITLE_CAMERA_KEYFRAMES, createTitleCameraTrack} from '../world/title-atmosphere.js';

test('title camera rail visits the four arrival beats', () => {
  const track = createTitleCameraTrack({duration: 10});
  assert.ok(TITLE_CAMERA_KEYFRAMES.length >= 4);
  assert.equal(track.sample(0).label, 'wudang-cloud-sea');
  assert.equal(track.sample(2.8).label, 'mist-bridge-waterfall');
  assert.equal(track.sample(6.2).label, 'sansi-town-lanterns');
  assert.equal(track.sample(8.4).label, 'hero-handoff');
});

test('title camera rail interpolates finite vectors and loops', () => {
  const track = createTitleCameraTrack({duration: 12});
  const first = track.sample(0);
  const looped = track.sample(12);
  assert.deepEqual(looped.position, first.position);
  assert.deepEqual(looped.target, first.target);
  assert.ok(first.position.every(Number.isFinite));
  assert.ok(first.target.every(Number.isFinite));
});

