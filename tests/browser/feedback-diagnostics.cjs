// Mobile Chrome regression for the browser-visible feedback diagnostics.
// The vibration method is stubbed to make the call path observable; this is
// simulated touch evidence and does not certify a real phone actuator.
const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');

const game = (process.env.GAME_URL || 'http://127.0.0.1:8000').replace(/\/$/,'') + '/';

(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const context = await browser.newContext({
      viewport:{width:390,height:844},
      isMobile:true,
      hasTouch:true,
      locale:'zh-CN'
    });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror',error => errors.push(error.message));
      await page.addInitScript(() => {
        window.__feedbackVibrationCalls = [];
        try {
          Object.defineProperty(navigator, 'vibrate', {
            configurable:true,
            value: pattern => {
              window.__feedbackVibrationCalls.push(Array.isArray(pattern) ? [...pattern] : pattern);
              return true;
            }
          });
        } catch (_) {}
        localStorage.clear();
      });
      await page.goto(game,{waitUntil:'domcontentloaded'});
      await page.locator('[data-entry="free"]:enabled').tap({timeout:120000});
      await page.waitForFunction(() => window.__g?.GS.state === 'play' && window.__g?.feedbackDiagnostics, null, {timeout:120000});
      await page.waitForFunction(() => window.__g?.directorKind === null, null, {timeout:120000});

      const before = await page.evaluate(() => __g.feedbackDiagnostics());
      assert.equal(before.touchEnabled,true,JSON.stringify(before));
      assert.equal(typeof before.audio.state,'string');
      assert.equal(typeof before.audio.available,'boolean');
      assert.equal(typeof before.haptic.supported,'boolean');

      const menu = page.locator('#tTod:visible');
      await menu.tap();
      await page.waitForFunction(() => __g.feedbackDiagnostics().audio.cueCount >= 1 && __g.feedbackDiagnostics().haptic.attempts >= 1, null, {timeout:10000});
      const after = await page.evaluate(() => ({diagnostics:__g.feedbackDiagnostics(),vibrations:window.__feedbackVibrationCalls}));
      assert(after.diagnostics.audio.cueCount >= 1,JSON.stringify(after));
      assert(after.diagnostics.haptic.attempts >= 1,JSON.stringify(after));
      assert(after.diagnostics.audio.recentCues.some(cue => cue.name === 'tap' && cue.source === 'touchFeedback'),JSON.stringify(after));
      assert.deepEqual(after.vibrations,[6],JSON.stringify(after));
      assert.equal(after.diagnostics.haptic.accepted,1,JSON.stringify(after));
      assert.match(after.diagnostics.note,/真机/);
      assert.deepEqual(errors,[]);
      console.log('Passed: simulated touch records AudioContext state, tap audio cue, menu haptic [6], layers and fallback note.',JSON.stringify({audio:after.diagnostics.audio.state,haptic:after.diagnostics.haptic,falls:after.diagnostics.fallbacks.length}));
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

