import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMBAT_STANCES,
  resolveExchange,
  createCombatClock,
  recordCombatConsequence,
  poseCombatFigure
} from '../world/combat.js';
import { riverJournal } from '../world/river-case.js';
import { npcCombatMemory } from '../world/npc-schedule.js';

function advance(clock, seconds, step = 0.05) {
  let ev = null;
  for (let t = 0; t < seconds; t += step) {
    const next = clock.tick(Math.min(step, seconds - t));
    if (next) ev = next;
  }
  return ev;
}

test('resolveExchange rewards exact stance counters and cushions defensive reads', () => {
  assert.equal(resolveExchange('overhead', 'dodge').quality, 'counter');
  assert.equal(resolveExchange('overhead', 'dodge').foePosture, 1);
  assert.equal(resolveExchange('sweep', 'parry').quality, 'counter');
  assert.equal(resolveExchange('feint', 'strike').quality, 'counter');

  // Defensive mismatches cushion instead of dealing full damage.
  assert.equal(resolveExchange('overhead', 'parry').quality, 'glancing');
  assert.equal(resolveExchange('overhead', 'parry').playerLoss, 0);
  assert.equal(resolveExchange('sweep', 'dodge').quality, 'glancing');

  // Offensive misreads or missed windows cost 1 composure.
  assert.equal(resolveExchange('overhead', 'strike').quality, 'hit');
  assert.equal(resolveExchange('overhead', 'strike').playerLoss, 1);
  assert.equal(resolveExchange('feint', null).playerLoss, 1);
  assert.equal(resolveExchange('overhead', 'dodge', { windowOpen: false }).quality, 'early');
});

test('combat rollout multipliers scale boss goal and incoming damage', () => {
  const clock = createCombatClock({bossHealthMultiplier: 2, bossDamageMultiplier: 2});
  assert.equal(clock.start(), true);
  assert.equal(clock.snapshot().goal, 6);
  advance(clock, 0.6);
  const before = clock.snapshot().playerComposure;
  advance(clock, 1.5);
  const after = clock.snapshot().playerComposure;
  assert.ok(after <= before - 2);
});

test('createCombatClock completes a 3-round posture break victory cleanly', () => {
  const clock = createCombatClock({ sequence: ['overhead', 'sweep', 'feint'] });
  assert.equal(clock.start(), true);
  assert.equal(clock.snapshot().phase, 'ready');

  const expected = [['overhead', 'dodge'], ['sweep', 'parry'], ['feint', 'strike']];
  for (let i = 0; i < expected.length; i++) {
    const [stance, counter] = expected[i];
    advance(clock, 0.6);
    assert.equal(clock.snapshot().phase, 'telegraph');
    assert.equal(clock.snapshot().stance, stance);
    advance(clock, 0.55); // into active counter window
    assert.equal(clock.snapshot().windowOpen, true);
    const res = clock.act(counter);
    assert.equal(res.accepted, true);
    assert.equal(res.quality, 'counter');
    if (i < 2) {
      assert.equal(clock.snapshot().phase, 'exchange');
      advance(clock, 0.7); // hitstop + exchange
    }
  }
  assert.equal(clock.snapshot().phase, 'settle');
  assert.equal(clock.snapshot().outcome, 'subdued');
  advance(clock, 1.15);
  assert.equal(clock.active, false);
  assert.equal(clock.snapshot().phase, 'done');
});

test('createCombatClock reaches non-lethal yielded state after 3 hits', () => {
  const clock = createCombatClock({ sequence: ['overhead', 'overhead', 'overhead'] });
  clock.start();
  for (let i = 0; i < 3; i++) {
    advance(clock, 0.6);
    advance(clock, 0.55);
    const res = clock.act('strike'); // wrong counter against overhead
    assert.equal(res.quality, 'hit');
    if (i < 2) advance(clock, 0.7);
  }
  assert.equal(clock.snapshot().outcome, 'yielded');
  assert.equal(clock.snapshot().playerComposure, 0);
  advance(clock, 1.15);
  assert.equal(clock.active, false);
});

test('mid-bout negotiation succeeds with evidence or posture lead, otherwise withdraws cleanly', () => {
  const c1 = createCombatClock();
  c1.start();
  const withdraw = c1.negotiate({ hasEvidence: false, paid: false });
  assert.equal(withdraw.outcome, 'withdrawn');

  const c2 = createCombatClock();
  c2.start();
  const evidenced = c2.negotiate({ hasEvidence: true });
  assert.equal(evidenced.outcome, 'negotiated');

  const c3 = createCombatClock({ sequence: ['overhead', 'sweep', 'feint'] });
  c3.start();
  advance(c3, 1.15);
  c3.act('dodge');
  const respected = c3.negotiate({ hasEvidence: false });
  assert.equal(respected.outcome, 'negotiated');
});

test('combat consequences persist into journey, riverJournal and witness memory', () => {
  const journey = {};
  const saved = recordCombatConsequence(journey, { arenaId: 'town', foe: '郑七', outcome: 'subdued' });
  assert.equal(saved.outcome, 'subdued');
  assert.equal(saved.teaIntact, true);
  assert.equal(saved.bruised, false);
  assert.equal(saved.bouts, 1);

  const journal = riverJournal({ opened: false }, journey.combat);
  assert.equal(journal.length, 1);
  assert.match(journal[0], /东桥切磋/);

  const witnessLine = npcCombatMemory(journey, '南门脚夫');
  assert.match(witnessLine, /郑七/);
  assert.equal(npcCombatMemory(journey, '无关路人'), null);
});

test('poseCombatFigure drives finite upper-body rotations for all stances', () => {
  const makeRig = () => ({
    upper: { rotation: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, position: { y: 0.95 } },
    armL: { rotation: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } },
    armR: { rotation: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } },
    elbL: { rotation: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } },
    elbR: { rotation: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } },
    head: { rotation: { y: 0 } }
  });
  for (const stance of Object.keys(COMBAT_STANCES)) {
    for (const phase of ['ready', 'telegraph', 'exchange', 'settle']) {
      for (const isPlayer of [true, false]) {
        const rig = makeRig();
        poseCombatFigure(rig, { active: true, phase, stance, u: 0.65, lastAction: 'parry', lastExchange: { quality: 'counter' }, outcome: 'subdued' }, { isPlayer });
        assert.ok(Number.isFinite(rig.armR.rotation.x));
        assert.ok(Number.isFinite(rig.upper.rotation.y));
        assert.ok(Number.isFinite(rig.upper.position.y));
      }
    }
  }
});
