// Verify non-town departures receive the same contextual entry handoff.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const results=[];
  for(const [route,region,title,task] of [['ridge','roads','华山关前','登岭起步'],['air','roads','驿道风口','木鸢巡山'],['coast','whale','海门船行','货帆出港'],['skiff','sanjiang','双溪渡','掌舵出发']]){
   const page=await browser.newPage({viewport:{width:900,height:540},locale:'zh-CN'});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(new URL(`?route=${route}`,process.env.GAME_URL||'http://127.0.0.1:8000/').href);
   await page.evaluate(()=>localStorage.clear());await page.reload();
   await page.locator('[data-entry=free]:enabled').click({timeout:120000});
   await page.waitForFunction((region)=>__g.GS.state==='play'&&__g.WORLD.id===region,region,{timeout:120000});
   await page.waitForFunction(()=>__g.directorKind==='entry',{timeout:120000});
   const beat=await page.evaluate(()=>({banner:document.querySelector('#banner')?.innerText||'',director:__g.directorKind,mode:__g.P.mode,region:__g.WORLD.id}));
   assert.match(beat.banner,new RegExp(title));
   assert.equal(beat.director,'entry');assert.equal(beat.mode,'walk');assert.equal(beat.region,region);
   await page.waitForFunction(()=>__g.directorKind===null,{timeout:10000});
   assert.match(await page.locator('#msg').innerText(),new RegExp(task));
   assert.deepEqual(errors,[]);results.push({route,...beat});await page.close();
  }
  console.log('Passed: all four non-town departures received contextual entry handoffs.',JSON.stringify(results));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
