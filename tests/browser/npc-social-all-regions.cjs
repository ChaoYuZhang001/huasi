// Walk every authored major-region NPC pair through the real streamed runtime.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

const regions=[
  ['town','tea-handoff'],
  ['sanjiang','water-check'],
  ['wudang','cloud-hands'],
  ['emei','tea-bud-check'],
  ['huashan','sword-yard-reset'],
  ['kunlun','qin-window'],
  ['kongtong','punch-yard'],
  ['ming','wheel-workshop'],
  ['beggar','gruel-line'],
  ['escort','cargo-ledger']
];

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:900,height:540},locale:'zh-CN'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>localStorage.clear());
    await page.goto((process.env.GAME_URL||'http://127.0.0.1:8000').replace(/\/$/,'')+'/');
    await page.locator('[data-entry="free"]:enabled').click({timeout:120000});
    await page.waitForFunction(()=>__g.GS.state==='play'&&__g.WORLD.id==='town',{timeout:120000});
    await page.waitForFunction(()=>__g.directorKind===null,{timeout:10000});
    await page.evaluate(()=>{__g.tod.i=0;__g.tod.k=0;});
    const snapshots=[];
    for(const [id,scene] of regions){
      if(await page.evaluate(target=>__g.WORLD.id!==target,id)){
        const ok=await page.evaluate(target=>__g.WORLD.go(target),id);
        assert.equal(ok,true,`could not start travel to ${id}`);
      }
      await page.waitForFunction(({id,scene})=>__g.WORLD.id===id&&__g.npcSocial?.().scene===scene,{id,scene},{timeout:120000});
      snapshots.push(await page.evaluate(()=>__g.npcSocial()));
    }
    assert.equal(snapshots.length,regions.length);
    assert.ok(snapshots.every(snapshot=>snapshot.people.length===2),JSON.stringify(snapshots));
    assert.deepEqual(errors,[]);
    console.log('Passed: all authored major-region NPC pair scenes fired in the streamed runtime.',JSON.stringify(snapshots.map(({regionId,scene,phase,people})=>({regionId,scene,phase,people}))));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
