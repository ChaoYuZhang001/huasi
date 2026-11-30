// GTA-style character select regression: selecting a traveller updates a
// focused preview, preserves keyboard navigation, and hands the same style
// to the playable avatar.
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
  const initial=await page.evaluate(()=>window.entryCharacterSnapshot());
  assert.ok(['lu','lin'].includes(initial.style),JSON.stringify(initial));
  assert.ok(initial.name&&initial.role,JSON.stringify(initial));
  assert.equal(initial.selected,1);
  await page.locator('#entryCharacter input[value="zhou"]').check();
  await page.waitForFunction(()=>window.entryCharacterSnapshot().style==='zhou');
  const selected=await page.evaluate(()=>window.entryCharacterSnapshot());
  assert.deepEqual({style:selected.style,name:selected.name,role:selected.role,line:selected.line,selected:selected.selected},
    {style:'zhou',name:'周衡',role:'勘水员',line:'读水尺、认河湾，适合观察路线变化。',selected:1});
  assert.match(selected.portrait,/characters\/cast\/zhou\.webp$/);
  await page.locator('#entryCharacter input[value="zhou"]').focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(()=>window.entryCharacterSnapshot().style==='xu');
  await page.locator('[data-entry="free"]').click();
  await page.waitForFunction(()=>__g.GS.state==='play',{timeout:120000});
  await page.waitForFunction(()=>__g.P.style==='xu',{timeout:120000});
  assert.deepEqual(errors,[]);
  console.log('Passed: traveller spotlight updates, keyboard selection advances, and the chosen style enters play.',JSON.stringify({initial,selected,final:await page.evaluate(()=>({style:__g.P.style,spotlight:window.entryCharacterSnapshot()}))}));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
