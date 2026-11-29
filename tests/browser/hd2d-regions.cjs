// Verify that the reversible HD-2D layer follows streamed region arrivals.
// The wait is on the layer snapshot itself, not only the travel status, since
// the region can become ready one frame before the presentation layer swaps.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

const game=(process.env.GAME_URL||'http://127.0.0.1:8000').replace(/\/$/,'')+'/';

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:1000,height:700},locale:'zh-CN'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>localStorage.clear());
    await page.goto(game,{waitUntil:'domcontentloaded'});
    await page.locator('[data-entry="free"]:enabled').waitFor({timeout:120000});
    await page.locator('#setBtn').click();
    await page.locator('#vMode').selectOption('hd2d');
    await page.locator('[data-entry="free"]').click();
    await page.waitForFunction(()=>__g.GS.state==='play',{timeout:120000});
    await page.waitForFunction(()=>__g.hd2dLandmarks?.().visible===true,{timeout:120000});

    await page.evaluate(()=>__g.WORLD.go('wudang'));
    await page.waitForFunction(()=>__g.WORLD.id==='wudang'&&!__g.WORLD.travelStatus().busy,{timeout:120000});
    await page.waitForFunction(()=>__g.hd2dLandmarks?.().region==='wudang',{timeout:10000});
    const w=await page.evaluate(()=>__g.hd2dLandmarks());
    assert.deepEqual(w,{visible:true,style:'hd2d',region:'wudang',profile:'forest',label:'武当',count:6},JSON.stringify(w));

    await page.evaluate(()=>__g.WORLD.go('kunlun'));
    await page.waitForFunction(()=>__g.WORLD.id==='kunlun'&&!__g.WORLD.travelStatus().busy,{timeout:120000});
    await page.waitForFunction(()=>__g.hd2dLandmarks?.().region==='kunlun',{timeout:10000});
    const k=await page.evaluate(()=>__g.hd2dLandmarks());
    assert.deepEqual(k,{visible:true,style:'hd2d',region:'kunlun',profile:'snow',label:'昆仑',count:6},JSON.stringify(k));
    assert.deepEqual(errors,[]);
    console.log('Passed: HD-2D regional profiles follow streamed arrivals for Wudang and Kunlun without page errors.',JSON.stringify({w,k}));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
