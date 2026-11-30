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

    // 1. Enter seamless 3D open world via flagship button
    await page.locator('[data-entry="openworld"]').click();
    await page.waitForFunction(() => __g.GS.state === 'play' && __g.WORLD.id === 'openworld', null, { timeout: 120000 });
    await page.waitForFunction(() => !document.body.dataset.cinematic, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(700);

    const startState = await page.evaluate(() => ({
      id: __g.WORLD.id,
      pos: __g.P.pos.toArray(),
      onG: __g.P.onG,
      hasContinent: Boolean(__g.WORLD.active?.root?.getObjectByName('openworld-continent')),
      hasGrass: Boolean(__g.WORLD.active?.root?.getObjectByName('openworld-grass-carpet')),
      spawns: Object.keys(__g.WORLD.active?.settlementSpawns || {}).length,
      life: __g.openWorldLife(),
      weather: __g.weather(),
      loc: __g.WORLD.locate(__g.P.pos)
    }));
    assert.equal(startState.id, 'openworld');
    assert.equal(startState.hasContinent, true);
    assert.equal(startState.hasGrass, true);
    assert.equal(startState.spawns, 20);
    assert.ok(startState.life && startState.life.residents >= 15, `expected living residents, got ${JSON.stringify(startState.life)}`);
    assert.ok(startState.life.boats >= 3 && startState.life.caravans >= 3 && startState.life.craneFlocks >= 3);
    assert.ok(startState.pos.every(Number.isFinite));

    if (shotDir) {
      await page.evaluate(() => { __g.P.pitch = -0.09; __g.P.view = 'third'; });
      await page.waitForTimeout(450);
      await page.screenshot({ path: path.join(shotDir, '01-ow-valley-lush.png') });
    }

    // 2. Summon personal horse (X) & gallop across the lush valley meadow!
    await page.keyboard.press('KeyX');
    await page.waitForFunction(() => __g.P.steed === true, null, { timeout: 5000 });
    await page.waitForTimeout(500);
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
      soundscape: __g.soundscape()
    }));
    const distWalked = Math.hypot(afterGallop.pos[0] - startState.pos[0], afterGallop.pos[2] - startState.pos[2]);
    assert.ok(distWalked > 8, `expected horseback gallop distance > 8m, got ${distWalked}`);
    assert.equal(afterGallop.steed, true);
    assert.equal(afterGallop.mountVisible, true);

    if (shotDir) {
      await page.screenshot({ path: path.join(shotDir, '02-ow-steed-gallop.png') });
    }

    // 3. Cycle dynamic weather to Jiangnan Rain (烟雨) and verify 3D rain + ground wetness
    await page.evaluate(() => __g.setWeather('rain'));
    await page.waitForTimeout(1400);
    const rainState = await page.evaluate(() => __g.weather());
    assert.equal(rainState.id, 'rain');
    assert.equal(rainState.rainVisible, true);
    assert.ok(rainState.wetness > 0.35);
    if (shotDir) {
      await page.screenshot({ path: path.join(shotDir, '03-ow-rain-weather.png') });
    }
    // Restore auto biome weather before soaring
    await page.evaluate(() => __g.setWeather('auto'));
    await page.waitForTimeout(1100);

    // 4. Toggle wind-glide (G) and soar high over the 1758m continent
    await page.keyboard.press('KeyG');
    await page.waitForFunction(() => __g.P.glide === true && __g.P.steed === false, null, { timeout: 5000 });
    await page.evaluate(() => {
      __g.P.pos.set(40, 82, 130);
      __g.P.camY = 82;
      __g.P.yaw = -0.15;
      __g.P.pitch = -0.34;
    });
    await page.waitForTimeout(550);
    if (shotDir) {
      await page.screenshot({ path: path.join(shotDir, '04-ow-soar-continent.png') });
    }

    // 5. Land directly at Shaolin mountain temple & verify scenic elevation + HUD button reset
    await page.evaluate(() => __g.WORLD.openWorld('temple'));
    await page.waitForTimeout(650);
    const shaolinState = await page.evaluate(() => ({
      pos: __g.P.pos.toArray(),
      glide: __g.P.glide,
      glideBtn: document.getElementById('glideBtn')?.textContent || '',
      loc: __g.WORLD.locate(__g.P.pos)
    }));
    assert.equal(shaolinState.glide, false);
    assert.ok(shaolinState.glideBtn.includes('御风'), `expected glideBtn reset to 御风, got ${shaolinState.glideBtn}`);
    assert.ok(shaolinState.pos[1] > 10, `expected Shaolin altitude > 10m, got ${shaolinState.pos[1]}`);
    assert.ok(shaolinState.loc.includes('少林寺'), `unexpected location ${shaolinState.loc}`);
    if (shotDir) {
      await page.evaluate(() => { __g.P.pitch = -0.06; });
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(shotDir, '05-ow-shaolin-scenic.png') });
    }

    // 6. Jump to Kunlun snow peaks & verify alpine elevation + automatic alpine snow weather
    await page.evaluate(() => __g.WORLD.openWorld('kunlun'));
    await page.waitForTimeout(1300);
    const kunlunState = await page.evaluate(() => ({
      pos: __g.P.pos.toArray(),
      loc: __g.WORLD.locate(__g.P.pos),
      weather: __g.weather()
    }));
    assert.ok(kunlunState.pos[1] > 60, `expected Kunlun alpine altitude > 60m, got ${kunlunState.pos[1]}`);
    assert.equal(kunlunState.weather.id, 'snow');
    assert.equal(kunlunState.weather.snowVisible, true);
    if (shotDir) {
      await page.evaluate(() => { __g.P.pitch = -0.08; });
      await page.waitForTimeout(350);
      await page.screenshot({ path: path.join(shotDir, '06-ow-kunlun-snow.png') });
    }

    // 7. Open 3D relief map -> click "落地大世界" for Wudang -> enter detail interior -> return to openworld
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
    assert.ok(wudangLoc.includes('武当'), `expected Wudang landing, got ${wudangLoc}`);

    // Step seamlessly into handcrafted Wudang detail interior via O key, then back out to openworld
    await page.keyboard.press('KeyO');
    await page.waitForFunction(() => __g.WORLD.id === 'wudang', null, { timeout: 60000 });
    await page.waitForTimeout(400);
    await page.keyboard.press('KeyO');
    await page.waitForFunction(() => __g.WORLD.id === 'openworld', null, { timeout: 60000 });

    assert.deepEqual(errors, []);
    console.log('Passed: 1758m seamless 3D open world + living NPCs/traffic + summonable horse + dynamic rain/snow weather + wind-glide + atlas drop-in + detail interior handoff.', {
      distWalked: +distWalked.toFixed(1),
      shaolinY: +shaolinState.pos[1].toFixed(1),
      kunlunY: +kunlunState.pos[1].toFixed(1),
      residents: startState.life.residents,
      sparringMasters: startState.life.sparringMasters
    });
  } finally {
    await browser.close();
  }
}

verify().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
