// Real Chrome regression for live lower-third stage dialogue, over-the-shoulder
// framing, real-time 3D martial combat (识势 → 拆招 → 收势 → 承担后果),
// and persistent witness/journal consequences.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const path = require('path');

const game = (process.env.GAME_URL || 'http://127.0.0.1:8858').replace(/\/$/, '') + '/';
const shotDir = process.env.SHOT_DIR || '';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'zh-CN' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      localStorage.setItem('huashan-temple-v1', JSON.stringify({ tod: 1, todAt: Date.now(), visualStyle: '3d' }));
    });
    await page.goto(game, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-entry="free"]:enabled').waitFor({ timeout: 120000 });
    await page.locator('#entryRoute').selectOption('town');
    await page.locator('[data-entry="free"]').click();
    await page.waitForFunction(() => window.__g && __g.GS.state === 'play' && __g.WORLD.id === 'town', null, { timeout: 60000 });
    await page.waitForFunction(() => window.__TEX && __TEX.done + __TEX.failed.length === __TEX.total, null, { timeout: 60000 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => __g.directorKind === null, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(500);

    // 1. Live lower-third stage dialogue + over-the-shoulder two-shot with 沈姨.
    await page.evaluate(() => {
      const shen = __g.IA.find(a => a.id === 'river:shen');
      __g.P.pos.set(shen.p.x + 0.5, 0, shen.p.z + 2.1);
      __g.P.camY = 0; __g.P.view = 'third';
      shen.act();
    });
    await page.locator('#card').waitFor({ state: 'visible', timeout: 5000 });
    await page.waitForTimeout(550);
    const dialogueCheck = await page.evaluate(() => {
      const card = document.querySelector('#card');
      const cardIn = document.querySelector('#cardIn');
      const rect = cardIn.getBoundingClientRect();
      return {
        stage: card.dataset.stage,
        topRatio: +(rect.top / window.innerHeight).toFixed(2),
        stageState: __g.stageDialogue()
      };
    });
    assert.equal(dialogueCheck.stage, 'dialogue', JSON.stringify(dialogueCheck));
    assert.ok(dialogueCheck.topRatio >= 0.50, 'Stage bar should sit in the lower portion of the viewport: ' + JSON.stringify(dialogueCheck));
    assert.equal(dialogueCheck.stageState.mode, 'dialogue');
    assert.equal(dialogueCheck.stageState.hasCameraFocus, true);
    if (shotDir) await page.screenshot({ path: path.join(shotDir, '01-stage-dialogue.png') });
    await page.keyboard.press('Escape');
    await page.locator('#card').waitFor({ state: 'hidden', timeout: 3000 });

    // 2. Engage 郑七 at east bridge south approach and enter real-time 3D martial combat.
    const balanceBefore = await page.evaluate(() => __g.WORLD.journey.purse.balance);
    await page.evaluate(() => {
      const guard = __g.IA.find(a => a.id === 'river:guard');
      assertGuard = !!guard;
      __g.P.pos.set(25.2, 0, 2.2); __g.P.camY = 0; __g.P.yaw = -Math.PI / 2; __g.P.view = 'third';
      guard.act();
    });
    await page.locator('#card').waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await page.evaluate(() => document.querySelector('#card').dataset.stage), 'dialogue');
    await page.keyboard.press('Digit1'); // Pick real-time combat!
    await page.waitForFunction(() => __g.combat()?.active === true, null, { timeout: 5000 });
    await page.locator('#combatHud').waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await page.evaluate(() => __g.scene.getObjectByName('sansi-combat-arena')?.visible), true);

    // 3. Play all 3 real-time exchanges reading live telegraphs and pressing Space / Q / E.
    const keyFor = { dodge: 'Space', parry: 'KeyQ', strike: 'KeyE' };
    for (let round = 0; round < 3; round++) {
      await page.waitForFunction(r => {
        const c = __g.combat();
        return c.active && c.phase === 'telegraph' && c.windowOpen && c.foeBreaks === r;
      }, round, { timeout: 8000 });
      const snap = await page.evaluate(() => __g.combat());
      if (round === 0 && shotDir) {
        await page.screenshot({ path: path.join(shotDir, '02-combat-telegraph.png') });
      }
      await page.keyboard.press(keyFor[snap.stanceInfo.counter]);
      await page.waitForFunction(nextBreaks => {
        const c = __g.combat();
        return !c.active || c.foeBreaks >= nextBreaks;
      }, round + 1, { timeout: 4000 });
      if (round === 1 && shotDir) {
        await page.waitForTimeout(80);
        await page.screenshot({ path: path.join(shotDir, '03-combat-clash.png') });
      }
    }

    // 4. Verify clean settle, camera recovery, +6 coins, journal & witness memory.
    await page.waitForFunction(() => __g.combat()?.active === false && __g.P.mode === 'walk', null, { timeout: 6000 });
    const after = await page.evaluate(() => ({
      combat: __g.WORLD.journey.combat,
      balance: __g.WORLD.journey.purse.balance,
      mode: __g.P.mode,
      subtitle: __g.stageDialogue().lastLine
    }));
    assert.equal(after.combat?.outcome, 'subdued', JSON.stringify(after));
    assert.equal(after.balance, balanceBefore + 6, JSON.stringify(after));
    assert.equal(after.mode, 'walk');

    // Open Travel Journal and confirm the bridge bout consequence was recorded.
    await page.keyboard.press('KeyM');
    await page.locator('#atlasBookTab').click();
    const journalText = await page.locator('.river-journal').innerText();
    assert.match(journalText, /东桥切磋/, journalText);
    await page.locator('.atlas-close').click();

    // Check witness NPC (南门脚夫) remembers the bout in live lower-third stage dialogue.
    await page.evaluate(() => {
      const porter = __g.IA.find(a => a.id === 'npc:南门脚夫');
      porter.act();
    });
    await page.locator('#card').waitFor({ state: 'visible', timeout: 4000 });
    const witnessBody = await page.locator('#cBody').innerText();
    assert.match(witnessBody, /桥头风闻.*郑七/, witnessBody);
    await page.keyboard.press('Escape');

    assert.deepEqual(errors, []);
    console.log('Passed: live stage dialogue, two-shot camera, real-time 3-round combat and persistent consequences.', JSON.stringify({ dialogueCheck, after }));
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
