// Browser-visible regression for the reversible hybrid HD-2D presentation
// profile.  It only changes the presentation layer; gameplay remains 3D.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

const game=(process.env.GAME_URL||'http://127.0.0.1:8000').replace(/\/$/,'')+'/';

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:1100,height:720},locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.clear());
  await page.goto(game,{waitUntil:'domcontentloaded'});
  await page.locator('[data-entry="free"]:enabled').waitFor({timeout:120000});
  await page.locator('#setBtn').click();
  const mode=page.locator('#vMode');
  await mode.selectOption('hd2d');
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('#styleWash')).opacity==='1',{timeout:2000});
  const enabled=await page.evaluate(()=>({body:document.body.dataset.visualStyle,html:document.documentElement.dataset.visualStyle,stored:JSON.parse(localStorage.getItem('huashan-temple-v1')).visualStyle,api:window.__g?.visualStyle||null,opacity:getComputedStyle(document.querySelector('#styleWash')).opacity,inkFrame:getComputedStyle(document.querySelector('#styleWash'),'::before').backgroundImage.includes('radial-gradient')}));
  assert.deepEqual(enabled,{body:'hd2d',html:'hd2d',stored:'hd2d',api:'hd2d',opacity:'1',inkFrame:true},JSON.stringify(enabled));
  const menuBackground=await page.evaluate(()=>getComputedStyle(document.querySelector('#ov')).backgroundImage);
  assert.match(menuBackground,/sansi-town-arrival\.webp/,menuBackground);
  await page.locator('#entryRoute').selectOption('town');
  await page.locator('[data-entry="free"]').click();
  await page.waitForFunction(()=>window.__g?.GS.state==='play',{timeout:120000});
  await page.waitForFunction(()=>window.__g?.directorKind===null,{timeout:120000});
  assert.equal(await page.evaluate(()=>__g.visualStyle),'hd2d');
  await page.waitForFunction(()=>__g.hd2dLandmarks?.().visible===true,{timeout:5000});
  assert.equal(await page.evaluate(()=>__g.hd2dLandmarks().count),6);
  const textureSizes=await page.evaluate(()=>[...__g.scene.getObjectByName('sansi-hd2d-landmarks').children]
    .map(child=>`${child.material.map.image.width}x${child.material.map.image.height}`).sort());
  assert.deepEqual(textureSizes,['1024x512','1536x768','1536x768','512x512','512x512','512x512'],JSON.stringify(textureSizes));
  await page.keyboard.press('KeyM');
  await page.locator('#journeyAtlas[open]').waitFor({timeout:10000});
  assert.equal(await page.evaluate(()=>document.querySelector('#journeyAtlas').dataset.tab),'map');
  const atlas=await page.evaluate(()=>({style:document.body.dataset.visualStyle,canvas:getComputedStyle(document.querySelector('.atlas-canvas')).backgroundColor}));
  assert.equal(atlas.style,'hd2d',JSON.stringify(atlas));
  await page.locator('.atlas-close').click();
  await page.evaluate(()=>__g.setVisualStyle('3d'));
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('#styleWash')).opacity==='0',{timeout:2000});
  await page.waitForFunction(()=>__g.hd2dLandmarks?.().visible===false,{timeout:5000});
  const disabled=await page.evaluate(()=>({body:document.body.dataset.visualStyle,html:document.documentElement.dataset.visualStyle,stored:JSON.parse(localStorage.getItem('huashan-temple-v1')).visualStyle,api:__g.visualStyle,landmarks:__g.hd2dLandmarks(),opacity:getComputedStyle(document.querySelector('#styleWash')).opacity}));
  assert.deepEqual(disabled,{body:'3d',html:'3d',stored:'3d',api:'3d',landmarks:{visible:false,style:'3d',region:'town',profile:'forest',label:'三四镇',count:6},opacity:'0'},JSON.stringify(disabled));
  assert.deepEqual(errors,[]);
  console.log('Passed: HD-2D profile toggles in settings, persists, styles the atlas and reverses without page errors.',JSON.stringify({enabled,atlas,disabled}));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
