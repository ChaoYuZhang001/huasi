// Long browser integration for every region-specific HD-2D profile.
// This follows the real streaming entry point so a profile cannot pass by
// merely existing in the palette; the layer must follow each arrival.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

const game=(process.env.GAME_URL||'http://127.0.0.1:8000').replace(/\/$/,'')+'/';
const expected={
 town:['forest','三四镇'],temple:['forest','少林'],roads:['forest','驿道'],
 huashan:['forest','华山'],kunlun:['snow','昆仑'],kongtong:['mesa','崆峒'],
 ming:['mesa','石灯院'],wudang:['forest','武当'],emei:['forest','峨眉'],
 beggar:['water','丐帮'],sanjiang:['water','双溪渡'],whale:['water','海门'],
 islands:['water','海岛']
};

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
    const snapshots={};
    for(const id of Object.keys(expected)){
      if(id!=='town'){
        await page.evaluate(id=>__g.WORLD.go(id),id);
        await page.waitForFunction(id=>__g.WORLD.id===id&&!__g.WORLD.travelStatus().busy,id,{timeout:120000});
        await page.waitForFunction(id=>__g.hd2dLandmarks?.().region===id,id,{timeout:10000});
      }
      const snapshot=await page.evaluate(()=>__g.hd2dLandmarks());
      assert.deepEqual([snapshot.profile,snapshot.label],expected[id],id+': '+JSON.stringify(snapshot));
      assert.equal(snapshot.count,6,id+': unexpected landmark count');
      snapshots[id]=snapshot;
    }
    assert.deepEqual(errors,[]);
    console.log('Passed: all 13 streamed regions select the expected HD-2D profile and label without page errors.',JSON.stringify(snapshots));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
