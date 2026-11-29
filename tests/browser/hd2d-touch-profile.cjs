// Mobile Chromium regression for the reversible HD-2D presentation profile.
// This verifies the simulated touch path; it does not certify a physical
// phone's GPU, thermals, haptics, or long-session battery behaviour.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

const game=(process.env.GAME_URL||'http://127.0.0.1:8000').replace(/\/$/,'')+'/';

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const context=await browser.newContext({
      viewport:{width:390,height:844},
      isMobile:true,
      hasTouch:true,
      locale:'zh-CN',
      timezoneId:'Asia/Shanghai'
    });
    try{
      const page=await context.newPage();
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(()=>localStorage.clear());
      await page.goto(game,{waitUntil:'domcontentloaded'});
      await page.locator('[data-entry="free"]:enabled').waitFor({timeout:120000});
      await page.locator('#setBtn').tap();
      await page.locator('#vMode').selectOption('hd2d');
      await page.waitForFunction(()=>getComputedStyle(document.querySelector('#styleWash')).opacity==='1',{timeout:3000});
      assert.equal(await page.evaluate(()=>navigator.maxTouchPoints>0),true);
      assert.equal(await page.evaluate(()=>__g.visualStyle),'hd2d');
      await page.locator('[data-entry="free"]').tap();
      await page.waitForFunction(()=>__g.GS.state==='play',{timeout:120000});
      await page.waitForFunction(()=>__g.directorKind===null,{timeout:120000});
      await page.waitForFunction(()=>__g.hd2dLandmarks?.().visible===true,{timeout:5000});
      assert.equal(await page.locator('#touch').evaluate(el=>getComputedStyle(el).display),'block');
      const enabled=await page.evaluate(()=>({visualStyle:__g.visualStyle,landmarks:__g.hd2dLandmarks(),touch:document.body.classList.contains('touch')}));
      assert.deepEqual(enabled,{visualStyle:'hd2d',landmarks:{visible:true,style:'hd2d',region:'town',profile:'forest',label:'三四镇',count:6},touch:true},JSON.stringify(enabled));

      await page.locator('#tPause:visible').tap();
      await page.waitForFunction(()=>__g.GS.state==='pause',{timeout:5000});
      await page.locator('#go:visible').tap();
      await page.waitForFunction(()=>__g.GS.state==='play',{timeout:10000});
      await page.waitForFunction(()=>__g.hd2dLandmarks?.().visible===true,{timeout:5000});

      await page.evaluate(()=>__g.setVisualStyle('3d'));
      await page.waitForFunction(()=>__g.visualStyle==='3d'&&__g.hd2dLandmarks?.().visible===false,{timeout:5000});
      assert.deepEqual(errors,[]);
      console.log('Passed: simulated mobile touch toggles HD-2D, enters play, pauses/resumes and reverses without page errors.',JSON.stringify({enabled,disabled:await page.evaluate(()=>({visualStyle:__g.visualStyle,landmarks:__g.hd2dLandmarks()}))}));
    }finally{await context.close();}
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
