const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:900,height:540},locale:'zh-CN'});
    const url=(process.env.GAME_URL||'http://127.0.0.1:8000').replace(/\/$/,'')+'/';
    await page.goto(url);await page.locator('[data-entry="free"]:enabled').waitFor({timeout:120000});
    await page.locator('[data-entry="free"]').click();
    await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town');
    await page.waitForFunction(()=>__g.directorKind===null,{timeout:10000});
    await page.evaluate(()=>{__g.tod.i=0;__g.tod.from=0;__g.tod.k=1;});
    const messages=await page.evaluate(()=>{const out=[];for(let i=0;i<4;i++){__g.tod.k=1;__g.nextTod();__g.WORLD.tick(.016);out.push({tod:__g.tod.i,msg:document.querySelector('#msg')?.textContent||''});}return out;});
    const msg=messages.map(item=>item.msg).join(' · '); console.log('ambient messages',messages);
    assert.match(msg,/南门|河灯|午市|暮色/);
    const townVisual=await page.evaluate(()=>{
      const event=__g.WORLD.ambientEvent(),marker=__g.WORLD.active.root.getObjectByName('ambient-event:'+event.id),action=__g.IA.find(a=>a.id==='ambient:'+event.id);
      action?.act();
      return {id:event.id,marker:marker?.name,label:action?.label?.()||''};
    });
    assert.equal(townVisual.marker,'ambient-event:'+townVisual.id,JSON.stringify(townVisual));
    assert.match(townVisual.label,/查看/);
    assert.equal(await page.locator('#card').isVisible(),true);
    assert.equal(await page.locator('#cOpts button').count(),2);
    await page.locator('#cOpts button').first().evaluate(button=>button.click());
    const consequence=await page.evaluate(()=>({event:__g.WORLD.ambientEvent(),saved:__g.WORLD.journey.worldEvents,all:__g.WORLD.ambientConsequences?.()}));
    assert.equal(consequence.event.resolution,'helped',JSON.stringify(consequence));
    // Evening events use a more specific lantern hand-off line; the daytime
    // branch keeps the shorter helping wording.  Both are authored
    // consequences of choosing the help option.
    assert.match(consequence.event.consequence,/搭手|援手|收妥|回程/);
    assert.equal(consequence.saved.resolution,'helped',JSON.stringify(consequence));
    assert.equal(consequence.all[consequence.event.id]?.resolution,'helped',JSON.stringify(consequence));
    await page.waitForFunction(()=>__g.WORLD.active.root.getObjectByName('ambient-aftermath:town-market')?.name==='ambient-aftermath:town-market',{timeout:3000});
    const followup=await page.evaluate(()=>{
      __g.WORLD.tick(.016);
      const event=__g.WORLD.ambientEvent(),marker=__g.WORLD.active.root.getObjectByName('ambient-followup:'+event.id),action=__g.IA.find(a=>a.id==='ambient-followup:'+event.id);
      action?.act();
      const prop=__g.WORLD.active.root.getObjectByName('ambient-aftermath:'+event.id);
      return {id:event.id,marker:marker?.name,prop:prop?.name,parts:prop?.children.map(child=>child.name)||[],label:action?.label?.()||'',body:document.querySelector('#cBody')?.textContent||''};
    });
    assert.equal(followup.marker,'ambient-followup:'+followup.id,JSON.stringify(followup));
    assert.equal(followup.prop,'ambient-aftermath:town-market',JSON.stringify(followup));
    assert.deepEqual(followup.parts,['crate','handoff-rope'],JSON.stringify(followup));
    assert.match(followup.label,/南门搬货绳/);
    assert.match(followup.body,/搬货绳|搭手|援手|收妥|回程/);
    await page.keyboard.press('Escape');
    const npcEcho=await page.evaluate(()=>{const npc=__g.IA.find(a=>a.id==='npc:南门脚夫');npc?.act();return document.querySelector('#cBody')?.textContent||'';});
    assert.match(npcEcho,/事件回声/);
    const relationship=await page.evaluate(()=>{__g.WORLD.tick(.016);const raw=localStorage.getItem('huashan-temple-v1');return {live:__g.WORLD.npcRelationships?.()||{},saved:raw?JSON.parse(raw).journey?.npcRelationships||{}:{}};});
    assert.equal(relationship.live['南门脚夫']?.partner,'理缆水手',JSON.stringify(relationship));
    assert.match(relationship.live['南门脚夫']?.eventEcho||'',/渡头/);
    assert.equal(relationship.saved['南门脚夫']?.partner,'理缆水手',JSON.stringify(relationship));
    await page.keyboard.press('Escape');
    const saved=await page.evaluate(()=>{
      const raw=localStorage.getItem('huashan-temple-v1');
      return raw?JSON.parse(raw).journey?.worldEvents:null;
    });
    assert.match(saved?.lastId||'',/^town-/);
    assert.match(saved?.key||'',/^town:(day|evening)$/);
    assert.equal(await page.evaluate(()=>__g.WORLD.go('sanjiang')),true);
    await page.waitForFunction(()=>__g.WORLD.id==='sanjiang'&&__g.P.mode==='walk',{timeout:120000});
    assert.equal(await page.evaluate(()=>[...__g.WORLD.active.root.children].some(node=>String(node.name||'').startsWith('ambient-followup:town-'))),false);
    const waterMessage=await page.evaluate(()=>{__g.tod.i=0;__g.tod.k=1;__g.WORLD.tick(.016);return document.querySelector('#msg')?.textContent||'';});
    assert.match(waterMessage,/双溪水尺/);
    const waterVisual=await page.evaluate(()=>{const event=__g.WORLD.ambientEvent(),marker=__g.WORLD.active.root.getObjectByName('ambient-event:'+event.id);return {id:event.id,marker:marker?.name};});
    assert.equal(waterVisual.marker,'ambient-event:'+waterVisual.id,JSON.stringify(waterVisual));
    await page.waitForFunction(()=>__g.npcs.some(q=>q.reactionKey==='sanjiang:day:sanjiang-water-mark'),{timeout:3000});
    const waterReactions=await page.evaluate(()=>Object.fromEntries(__g.npcs.filter(q=>q.reactionKey==='sanjiang:day:sanjiang-water-mark').map(q=>[q.schedule?.name||q.f.g.name,q.reactionDelay])));
    assert.equal(waterReactions['理缆水手'],0,JSON.stringify(waterReactions));
    assert.equal(waterReactions['双溪船娘'],.28,JSON.stringify(waterReactions));
    await page.evaluate(()=>__g.WORLD.go('town'));
    await page.waitForFunction(()=>__g.WORLD.id==='town'&&__g.P.mode==='walk',{timeout:120000});
    await page.waitForFunction(()=>__g.WORLD.active.root.getObjectByName('ambient-aftermath:town-market')?.name==='ambient-aftermath:town-market',{timeout:3000});
    const rebuilt=await page.evaluate(()=>({prop:__g.WORLD.active.root.getObjectByName('ambient-aftermath:town-market')?.name,label:__g.IA.find(a=>a.id==='ambient-followup:town-market')?.label?.()}));
    assert.deepEqual(rebuilt,{prop:'ambient-aftermath:town-market',label:'查看 · 南门搬货绳'},JSON.stringify(rebuilt));
    await page.evaluate(()=>{__g.tod.i=2;__g.tod.k=1;__g.WORLD.tick(.016);});
    await page.waitForFunction(()=>__g.WORLD.ambientEvent()?.id==='town-lanterns',{timeout:3000});
    await page.evaluate(()=>__g.IA.find(a=>a.id==='ambient:town-lanterns')?.act());
    await page.locator('#cOpts button').first().evaluate(button=>button.click());
    await page.waitForFunction(()=>__g.WORLD.active.root.getObjectByName('ambient-aftermath:town-lanterns')?.name==='ambient-aftermath:town-lanterns',{timeout:3000});
    const nightProp=await page.evaluate(()=>({prop:__g.WORLD.active.root.getObjectByName('ambient-aftermath:town-lanterns')?.name,parts:__g.WORLD.active.root.getObjectByName('ambient-aftermath:town-lanterns')?.children.map(child=>child.name)||[],market:__g.WORLD.active.root.getObjectByName('ambient-aftermath:town-market')?.name,label:__g.IA.find(a=>a.id==='ambient-followup:town-lanterns')?.label?.()}));
    assert.deepEqual(nightProp,{prop:'ambient-aftermath:town-lanterns',parts:['lantern-post','river-lantern','lantern-cap'],market:'ambient-aftermath:town-market',label:'查看 · 河灯留盏'},JSON.stringify(nightProp));
    assert.equal(await page.evaluate(()=>__g.WORLD.go('wudang')),true);
    await page.waitForFunction(()=>__g.WORLD.id==='wudang'&&__g.P.mode==='walk',{timeout:120000});
    const schoolMessage=await page.evaluate(()=>{__g.WORLD.tick(.016);return document.querySelector('#msg')?.textContent||'';});
    assert.match(schoolMessage,/紫霄放晴|东廊收灯/);
    console.log('Passed: town ambient event surfaced and persisted across the saved journey',saved);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
