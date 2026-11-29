const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

async function verify(){
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:1080,height:720},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.GAME_URL||'http://127.0.0.1:8000');
  await page.waitForFunction(()=>window.__g?.WORLD.atlas,null,{timeout:120000});
  await page.locator('[data-entry="free"]').click();
  await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town');
  await page.waitForTimeout(3500);
  await page.keyboard.press('KeyM');
  await page.locator('#journeyAtlas[open]').waitFor();
  await page.locator('#atlasReliefTab').click();
  await page.locator('.relief-stage canvas').waitFor({timeout:120000});
  await page.waitForFunction(()=>{
   const status=document.querySelector('.relief-stage [role=status]');
   return status?.hidden===true;
  },null,{timeout:120000});
  const before=await page.evaluate(()=>({
   pins:[...document.querySelectorAll('.relief-pin')].map(p=>({id:p.textContent.trim(),label:p.getAttribute('aria-label')})),
   canvas:[document.querySelector('.relief-stage canvas').width,document.querySelector('.relief-stage canvas').height],
   retry:document.querySelector('[data-relief=retry]').hidden
  }));
  assert.equal(before.pins.length,20);
  assert.equal(before.retry,true);
  assert.ok(before.canvas[0]>0&&before.canvas[1]>0);
  assert.ok(before.pins.every(pin=>pin.label));
  await page.locator('[data-relief=overview]').click();
  await page.waitForTimeout(100);
  const overview=await page.evaluate(()=>({
   visible:[...document.querySelectorAll('.relief-pin')].filter(p=>!p.hidden).length,
   selected:document.querySelector('.relief-pin.selected')?.textContent.trim()||null,
   note:document.querySelector('.relief-description').textContent
  }));
  assert.ok(overview.visible>=1);
  assert.ok(overview.note.includes('北岸山门'));
  await page.locator('[data-relief=in]').click();
  await page.locator('[data-relief=out]').click();
  await page.locator('[data-relief=top]').click();
  await page.locator('[data-relief=aerial]').click();
  assert.deepEqual(errors,[]);
  console.log('Passed: full whitebox relief map loaded with 20 anchors, overview and orbit/zoom controls.');
 }finally{await browser.close();}
}
verify().catch(error=>{console.error(error);process.exitCode=1;});
