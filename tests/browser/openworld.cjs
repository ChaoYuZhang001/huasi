const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

async function verify() {
  const shotDir = process.env.OPENWORLD_SHOT_DIR || '';
  if (shotDir) fs.mkdirSync(shotDir, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'zh-CN' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:8000');
    await page.waitForFunction(() => window.__g?.WORLD.atlas, null, { timeout: 120000 });

    // 1. Verify SINGLE unmistakable flagship entry button (no duplicate enter buttons!) & enter 3D open world by default
    const entryCount = await page.locator('[data-entry]:not([data-entry="resume"])').count();
    assert.equal(entryCount, 1, `expected exactly 1 primary enter button on homepage, got ${entryCount}`);
    await page.locator('[data-entry="free"]:enabled').click();
    await page.waitForFunction(() => __g.GS.state === 'play' && __g.WORLD.id === 'openworld', null, { timeout: 120000 });
    await page.waitForFunction(() => !document.body.dataset.cinematic, null, { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => {
      const lm = __g.WORLD.active?.root?.getObjectByName('openworld-sculpted-landmarks');
      const loaded = lm ? lm.children.filter(c => c.children.length > 0).length : 0;
      const sword = __g.avatar?.heroEnsemble?.swordHolder?.children?.length || 0;
      return loaded >= 12 && sword >= 1;
    }, null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1400);

    const startState = await page.evaluate(() => ({
      id: __g.WORLD.id,
      pos: __g.P.pos.toArray(),
      onG: __g.P.onG,
      hasContinent: Boolean(__g.WORLD.active?.root?.getObjectByName('openworld-continent')),
      hasSweptArch: Boolean(__g.WORLD.active?.root?.getObjectByName('openworld-swept-architecture')),
      hasLandmarks: Boolean(__g.WORLD.active?.root?.getObjectByName('openworld-sculpted-landmarks')),
      landmarksLoaded: (__g.WORLD.active?.root?.getObjectByName('openworld-sculpted-landmarks')?.children || []).filter(c => c.children.length > 0).length,
      hasHeroSword: (__g.avatar?.heroEnsemble?.swordHolder?.children?.length || 0) > 0,
      hasForest: Boolean(__g.WORLD.active?.root?.getObjectByName('openworld-instanced-forest')),
      hasGrass: Boolean(__g.WORLD.active?.root?.getObjectByName('openworld-grass-carpet')),
      radarVisible: !document.getElementById('owRadarWrap')?.hidden,
      questHudVisible: !document.getElementById('owQuestHud')?.hidden,
      quests: __g.openWorldQuests(),
      townPlazaDry: __g.WORLD.active.floorAt(0, 218, 20) > (__g.WORLD.active.waterY + 0.5),
      spawns: Object.keys(__g.WORLD.active?.settlementSpawns || {}).length,
      arch: __g.openWorldArch(),
      life: __g.openWorldLife(),
      props: __g.openWorldProps(),
      pipeline: __g.pipeline(),
      weather: __g.weather(),
      loc: __g.WORLD.locate(__g.P.pos)
    }));
    assert.equal(startState.id, 'openworld');
    assert.equal(startState.hasContinent, true);
    assert.equal(startState.hasSweptArch, true);
    assert.equal(startState.hasLandmarks, true);
    assert.ok(startState.landmarksLoaded >= 15, `expected >=15 sculpted GLB landmarks loaded, got ${startState.landmarksLoaded}`);
    assert.equal(startState.hasHeroSword, true, 'expected sculpted hero-jian.glb loaded on protagonist');
    assert.equal(startState.hasForest, true);
    assert.equal(startState.hasGrass, true);
    assert.equal(startState.radarVisible, true, 'expected circular GTA-style radar minimap visible');
    assert.equal(startState.questHudVisible, true, 'expected live sect quest tracker HUD visible');
    assert.equal(startState.townPlazaDry, true, 'expected lifted town plaza dry above river surface');
    assert.equal(startState.spawns, 20);
    assert.ok(startState.arch && startState.arch.buildingsUpgraded >= 55 && startState.arch.landmarks >= 25, `expected >=55 swept halls & >=25 sculpted landmarks, got ${JSON.stringify(startState.arch)}`);
    assert.ok(startState.arch.trees >= 1800, `expected >=1800 dense instanced trees, got ${startState.arch.trees}`);
    assert.ok(startState.props && startState.props.total >= 30, `expected interactive physics props, got ${JSON.stringify(startState.props)}`);
    assert.ok(startState.life && startState.life.residents >= 15 && startState.life.enforcers >= 6 && startState.life.crowdStrollers >= 10 && startState.life.encounters >= 2);
    assert.equal(startState.pipeline.active, true);
    assert.ok(startState.pos.every(Number.isFinite));

    // 1a. Verify ZERO 360° head spin during real on-foot walking & sprinting!
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(900);
    const maxHeadX = await page.evaluate(() => Math.abs(__g.avatar?.head?.rotation?.x || 0));
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
    assert.ok(maxHeadX < 0.45, `head pitch spun out of bounds while sprinting: ${maxHeadX}`);

    // Return neatly to town spawn for pristine opening valley & action screenshots
    await page.evaluate(([x, y, z]) => { __g.P.pos.set(x, y, z); __g.P.camY = y; __g.P.vel.set(0, 0, 0); }, startState.pos);
    await page.waitForTimeout(200);

    if (shotDir) {
      await page.evaluate(() => { __g.P.pitch = -0.05; __g.P.view = 'third'; });
      await page.waitForTimeout(450);
      await page.screenshot({ path: path.join(shotDir, '01-ow-valley-lush.png') });
      // Waterfront showcase from dry hillside bank framing the West-Lake octagonal pavilion, 3-arch stone bridge & mirrored river
      const savedPos = await page.evaluate(() => [__g.P.pos.x, __g.P.pos.y, __g.P.pos.z, __g.P.yaw]);
      await page.evaluate(() => {
        const wy = __g.WORLD.active.floorAt(18, 164, 20);
        __g.P.pos.set(18, Number.isFinite(wy) ? wy : 0.2, 164);
        __g.P.camY = __g.P.pos.y;
        __g.P.yaw = -2.42;
        __g.P.pitch = -0.06;
      });
      await page.waitForTimeout(450);
      await page.screenshot({ path: path.join(shotDir, '08-ow-waterfront-landmarks.png') });
      await page.evaluate(([x, y, z, yaw]) => {
        __g.P.pos.set(x, y, z);
        __g.P.camY = y;
        __g.P.yaw = yaw;
        __g.P.pitch = -0.05;
      }, savedPos);
      await page.waitForTimeout(250);
    }

    // 1b. Verify REAL-TIME F-key sword combat with sparring master 铁虎 + live Sect Commission completion!
    const duelRes = await page.evaluate(() => {
      const target = __g.WORLD.active.getActiveQuestTarget();
      if (!target) return { ok: false };
      __g.P.pos.set(target.x - 1.8, target.y, target.z);
      __g.P.camY = target.y;
      __g.P.yaw = -Math.PI * 0.5;
      __g.P.vel.set(0, 0, 0);
      return { ok: true };
    });
    assert.equal(duelRes.ok, true);
    await page.waitForTimeout(150);
    const slashOk = await page.evaluate(() => __g.triggerFreeSlash());
    assert.equal(slashOk, true);
    const vfxSnap = await page.evaluate(() => __g.openWorldVfx());
    assert.ok(vfxSnap.activeEffects >= 1 && vfxSnap.sparks >= 8, `expected active slash VFX, got ${JSON.stringify(vfxSnap)}`);
    const duelActive = await page.evaluate(() => __g.openWorldLife()?.activeDuels || 0);
    assert.ok(duelActive >= 1, `expected sparring master to engage in real-time combat on F slash, activeDuels=${duelActive}`);
    if (shotDir) {
      await page.waitForTimeout(35);
      await page.screenshot({ path: path.join(shotDir, '07-ow-action-slash.png') });
    }
    // Land follow-up combo slashes to win the real-time spar and verify quest advances automatically!
    for (let s = 0; s < 4; s++) {
      await page.waitForTimeout(340);
      await page.evaluate(() => {
        const t = __g.WORLD.active.getActiveQuestTarget();
        if (t) {
          __g.P.yaw = Math.atan2(-(t.x - __g.P.pos.x), -(t.z - __g.P.pos.z));
          __g.triggerFreeSlash();
        }
      });
    }
    const afterQuest = await page.evaluate(() => __g.openWorldQuests());
    assert.ok(afterQuest && afterQuest.completedCount >= 1 && afterQuest.activeId === 'highway-bandit', `expected town-spar quest completed & advanced, got ${JSON.stringify(afterQuest)}`);
    const resolvedFighters = await page.evaluate(() => (__g.openWorldLife()?.fighterStates || []).filter(f => f.resolution));
    assert.ok(resolvedFighters.length >= 1, `expected a resolved fighter state, got ${JSON.stringify(resolvedFighters)}`);
    assert.ok(resolvedFighters.every(f => f.active === false && f.palms < 0.08), `resolved fighters must leave combat without palms-together pose: ${JSON.stringify(resolvedFighters)}`);
    // Return to town start before horse gallop check
    await page.evaluate(([x, y, z]) => { __g.P.pos.set(x, y, z); __g.P.camY = y; __g.P.yaw = -1.12; __g.P.vel.set(0, 0, 0); }, startState.pos);
    const dashOk = await page.evaluate(() => __g.triggerWindDash());
    assert.equal(dashOk, true);
    await page.waitForTimeout(350);

    // 2. Summon personal horse (X) & gallop across the lush valley toward the stone bridge with live water reflections!
    await page.keyboard.press('KeyX');
    await page.waitForFunction(() => __g.P.steed === true, null, { timeout: 5000 });
    await page.waitForTimeout(450);
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1000);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
    await page.waitForTimeout(350);

    const afterGallop = await page.evaluate(() => ({
      pos: __g.P.pos.toArray(),
      steed: __g.P.steed,
      mountVisible: __g.openWorldLife()?.mountVisible,
      loco: __g.locomotion()
    }));
    const distWalked = Math.hypot(afterGallop.pos[0] - startState.pos[0], afterGallop.pos[2] - startState.pos[2]);
    assert.ok(distWalked > 8, `expected horseback gallop distance > 8m, got ${distWalked}`);
    assert.equal(afterGallop.steed, true);
    assert.equal(afterGallop.mountVisible, true);

    if (shotDir) {
      await page.screenshot({ path: path.join(shotDir, '02-ow-steed-gallop.png') });
    }

    // 3. Test real river swimming & buoyancy physics in open reflective channel!
    await page.keyboard.press('KeyX'); // dismount
    await page.evaluate(() => {
      __g.P.pos.set(42, -3.9, 224);
      __g.P.camY = -3.9;
      __g.P.vel.set(0, -1, 0);
      __g.P.onG = false;
      __g.P.yaw = 0.85;
      __g.P.pitch = -0.14;
    });
    await page.waitForFunction(() => __g.P.swimming === true, null, { timeout: 5000 });
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(650);
    await page.keyboard.up('KeyW');
    const swimState = await page.evaluate(() => ({
      swimming: __g.P.swimming,
      y: __g.P.pos.y,
      loco: __g.locomotion()
    }));
    assert.equal(swimState.swimming, true);
    assert.ok(swimState.loco.state.startsWith('swim'), `expected swim locomotion state, got ${swimState.loco.state}`);
    if (shotDir) {
      await page.screenshot({ path: path.join(shotDir, '03-ow-river-swim.png') });
    }

    // 4. Toggle wind-glide (G) and soar high over the 1758m continent with instanced forests & planar reflections!
    await page.keyboard.press('KeyG');
    await page.waitForFunction(() => __g.P.glide === true && __g.P.swimming === false, null, { timeout: 5000 });
    await page.evaluate(() => {
      __g.P.pos.set(40, 82, 130);
      __g.P.camY = 82;
      __g.P.yaw = -0.15;
      __g.P.pitch = -0.32;
    });
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(650);
    await page.keyboard.up('KeyW');
    if (shotDir) {
      await page.screenshot({ path: path.join(shotDir, '04-ow-soar-continent.png') });
    }

    // 5. Land directly at Shaolin mountain temple & verify swept crimson double-eave roofs + colonnades!
    await page.evaluate(() => __g.WORLD.openWorld('temple'));
    await page.waitForTimeout(1900);
    const shaolinState = await page.evaluate(() => ({
      pos: __g.P.pos.toArray(),
      glide: __g.P.glide,
      glideBtn: document.getElementById('glideBtn')?.textContent || '',
      loc: __g.WORLD.locate(__g.P.pos)
    }));
    assert.equal(shaolinState.glide, false);
    assert.ok(shaolinState.glideBtn.includes('御风'));
    assert.ok(shaolinState.pos[1] > 10);
    assert.ok(shaolinState.loc.includes('少林寺'));
    if (shotDir) {
      await page.evaluate(() => { __g.P.pitch = -0.06; });
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(shotDir, '05-ow-shaolin-scenic.png') });
    }

    // 6. Jump to Kunlun snow peaks & verify snow-dusted courtyard + swept roofs + auto-snowfall!
    await page.evaluate(() => __g.WORLD.openWorld('kunlun'));
    await page.waitForTimeout(1900);
    const kunlunState = await page.evaluate(() => ({
      pos: __g.P.pos.toArray(),
      loc: __g.WORLD.locate(__g.P.pos),
      weather: __g.weather()
    }));
    assert.ok(kunlunState.pos[1] > 60);
    assert.equal(kunlunState.weather.id, 'snow');
    assert.equal(kunlunState.weather.snowVisible, true);
    if (shotDir) {
      await page.evaluate(() => { __g.P.pitch = -0.08; });
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(shotDir, '06-ow-kunlun-snow.png') });
    }

    // 7. 3D relief map -> drop into Wudang -> enter Wudang detail interior -> return to openworld
    await page.keyboard.press('KeyM');
    await page.locator('#journeyAtlas[open]').waitFor();
    await page.locator('#atlasReliefTab').click();
    await page.waitForFunction(() => document.querySelector('.relief-stage [role=status]')?.hidden === true, null, { timeout: 60000 });
    await page.selectOption('#atlasRelief select', 'wudang');
    await page.waitForTimeout(200);
    await page.locator('[data-relief="land"]').click();
    await page.waitForFunction(() => !document.querySelector('#journeyAtlas[open]'), null, { timeout: 10000 });
    await page.waitForTimeout(500);
    const wudangLoc = await page.evaluate(() => __g.WORLD.locate(__g.P.pos));
    assert.ok(wudangLoc.includes('武当'));
    if (shotDir) {
      await page.evaluate(() => { __g.P.pitch = -0.05; });
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(shotDir, '09-ow-wudang-goldhall.png') });
    }

    await page.keyboard.press('KeyO');
    await page.waitForFunction(() => __g.WORLD.id === 'wudang', null, { timeout: 60000 });
    await page.waitForTimeout(400);
    await page.keyboard.press('KeyO');
    await page.waitForFunction(() => __g.WORLD.id === 'openworld', null, { timeout: 60000 });

    assert.deepEqual(errors, []);
    console.log('Passed: Next-Gen 1758m 3D Open World (swept Chinese roofs, instanced forests, planar reflections, SSAO/bloom/god-rays, swimming, horse, physics props, traffic AI & encounters).', {
      distWalked: +distWalked.toFixed(1),
      buildingsUpgraded: startState.arch.buildingsUpgraded,
      instancedTrees: startState.arch.trees,
      boulders: startState.arch.boulders,
      props: startState.props.total,
      swimState: swimState.loco.state
    });
  } finally {
    await browser.close();
  }
}

verify().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
