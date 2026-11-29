// Verify eight scheduled town NPCs and their stock changes in a mobile-sized browser.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href;
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:'zh-CN'});
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);
  await page.locator('[data-entry=free]:enabled').click({timeout:120000});
  await page.waitForFunction(()=>__g.GS.state==='play');
  await page.waitForFunction(()=>__g.WORLD.id==='town'&&(!__g.WORLD.travelStatus||!__g.WORLD.travelStatus().busy),{timeout:120000});
  await page.waitForTimeout(3500);
  const day=await page.evaluate(()=>__g.npcs.filter(q=>q.schedule).map(q=>({name:q.schedule.name,phase:q.schedule.phase,stock:q.schedule.stock,target:[q.schedule.target[0],q.schedule.target[2]]})));
  assert.equal(day.length,8,JSON.stringify(day));
  assert.deepEqual(new Set(day.map(item=>item.name)),new Set(['客栈掌柜','煮茶人','抄书人','押镖师傅','行旅货郎','热汤摊主','结伴行路人','南门脚夫']));
  assert.ok(day.every(item=>item.phase==='day'&&item.stock),JSON.stringify(day));
  await page.waitForTimeout(25000);
  const evening=await page.evaluate(()=>__g.npcs.filter(q=>q.schedule).map(q=>({name:q.schedule.name,phase:q.schedule.phase,stock:q.schedule.stock,target:[q.schedule.target[0],q.schedule.target[2]]})));
  assert.ok(evening.every(item=>item.phase==='evening'&&item.stock),JSON.stringify(evening));
  assert.ok(evening.some((item,index)=>item.stock!==day[index].stock),JSON.stringify({day,evening}));
  assert.deepEqual(errors,[]);
  console.log('Passed: eight scheduled NPCs and evening stock transition.',JSON.stringify({day,evening}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
