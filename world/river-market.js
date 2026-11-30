import {riverStations,riverAftercareGoods} from './river-case.js';
import {recordCombatConsequence} from './combat.js';

// Both existing crossings stay usable for free travel. The west crossing has a
// physical timber barrier only while the local water dispute closes the bridge.
export function buildRiverMarket(b, a) {
  const {THREE:T,M}=b, {state,interact,aftercare,aftercareLabel,bridgeClosed}=a.riverCase;
  const root=a.root;
  const V=(x,y,z)=>new T.Vector3(x,y,z);
  function timber(group, material, dims, pos, angle=0){
    const mesh=new T.Mesh(new T.BoxGeometry(...dims),material);
    mesh.position.fromArray(pos);mesh.rotation.z=angle;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
    return mesh;
  }
  function notice(x,z,name){
    b.at(x,0,z);b.B(.10,1.75,.12,0,0,0,M.woodDark);
    b.plaque(name,0,1.48,.09,{h:.36,bg:'#28483f',fg:'#f1e2bb'});
  }
  function basket(group,x,y,z) {
    const tub=new T.Mesh(new T.CylinderGeometry(.37,.29,.51,16),M.sack);
    tub.position.set(x,y+.26,z);tub.castShadow=true;group.add(tub);
    for(const h of [.08,.40,.52]){
      const hoop=new T.Mesh(new T.TorusGeometry(.292+h*.152,.014,5,20),M.woodDark);
      hoop.position.set(x,y+h,z);hoop.rotation.x=Math.PI/2;group.add(hoop);
    }
    timber(group,M.paper,[.16,.018,.50],[x,y+.53,z],0);
  }
  const looks={shen:{robe:3,bun:true},yun:{robe:1,hat:true},clerk:{robe:2,bun:true},ferry:{robe:4,hat:true,beard:true}};
  for(const [id,s] of Object.entries(riverStations)){
    if(looks[id])a.npc(s.name,[s.x,0,s.z],id==='ferry'?Math.PI/2:.35,looks[id]);
    a.on('river:'+id,V(s.x,id==='archive'?1.45:1.25,s.z),3.2,()=>id==='shen'&&state.opened?'沈姨 · 对茶账':s.name+' · '+s.action,()=>interact(id));
  }
  // East-bank martial encounter: sits clear of the carriage detour lane (z=0.5)
  // and the ferry/clerk walking path, offering all four resolution paths
  // (combat / evidence negotiation / commercial settle / walk away).
  const guardNpc=a.npc('郑七',[27.5,0,2.2],-Math.PI*.46,{robe:5,hat:true,beard:true});
  const staffGeo=new T.CylinderGeometry(.021,.025,1.56,8);
  const guardStaff=new T.Mesh(staffGeo,M.woodDark);
  // Mount on right forearm so overhead cleaves and sweeps swing the staff live in 3D.
  guardStaff.position.set(0,-.26,.22);guardStaff.rotation.x=Math.PI*.42;guardStaff.castShadow=true;
  (guardNpc.f.elbR||guardNpc.f.g).add(guardStaff);guardNpc.f.staff=guardStaff;
  const finishBridgeEncounter=(outcome,note)=>{
    const prevRewarded=a.journey?.combat?.rewarded===true;
    const saved=recordCombatConsequence(a.journey,{arenaId:'town',foe:'郑七',outcome,teaIntact:outcome!=='yielded'});
    let gain=0;
    if(outcome==='subdued'&&!prevRewarded&&a.ledger){gain=a.ledger.earn('东桥护茶切磋',6,6);}
    a.checkpoint?.();
    if(outcome==='subdued'){
      a.message(`收势服气 · ${saved.impression}${gain?` · +${gain} 文`:''}`);
      a.stageLine?.({speaker:'郑七',text:'好身手！你这几手卸力稳当，东渡这趟茶我替你照看着。',duration:4});
    }else if(outcome==='negotiated'){
      a.message(`讲理收势 · ${saved.impression}`);
      a.stageLine?.({speaker:'郑七',text:'话说到这份上，我也不难为跑腿的。过桥顺风。',duration:4});
    }else if(outcome==='yielded'){
      a.message(`稳步退让 · ${saved.impression}`);
      a.stageLine?.({speaker:'郑七',text:'力道还差半寸，先歇口气。想讲理或再试三招，我就在桥南。',duration:4});
    }else{
      a.message(note||'你收势退开一步，东桥仍可通行。');
    }
  };
  a.on('river:guard',V(27.5,1.25,2.2),3.2,()=>{
    const done=a.journey?.combat?.outcome;
    return done==='subdued'||done==='negotiated'?'郑七 · 桥头复盘切磋':'郑七 · 东桥拦路问茶';
  },()=>{
    const prior=a.journey?.combat?.outcome;
    const hasEvidence=state.opened||state.water||state.paper;
    const body=prior==='subdued'
      ?'<p>郑七抱拳让出半步：“刚才三招见了真章。要再活动筋骨，随时起势。”</p>'
      :prior==='negotiated'
      ?'<p>郑七把齐眉棍斜靠身旁：“账目和凭据都清清楚楚，我不拦你的茶。若想讨教几招，也能点到为止。”</p>'
      :'<p>郑七横杖立在东桥南岸，打量你手里的路引：“西桥封了，走东渡的茶客都得先过我这关。要么接我三招识势拆招，要么亮出实凭说个明白。”</p>';
    const opts=[
      '起手拆招 · 实时切磋（武斗）',
      hasEvidence?'亮赈茶单 / 水尺凭据讲理（智斗）':'先打听赈茶单与水尺（智斗）',
      '分 2 文茶钱息事（商议）',
      '绕步离开'
    ];
    a.card({
      title:'郑七 · 东桥护茶',
      sub:'天衡之局 · 武斗 / 智斗 / 商议',
      speaker:'郑七',
      npc:guardNpc,
      stage:'dialogue',
      focus:{x:guardNpc.p.x,y:guardNpc.p.y,z:guardNpc.p.z},
      body,
      opts,
      onPick:i=>{
        if(i===0){
          if(!a.combat?.start({foeNpc:guardNpc,foeName:'郑七',arenaId:'town',hasEvidence,sequence:['overhead','sweep','feint'],onDone:r=>finishBridgeEncounter(r.outcome,r.note)})){
            a.message('此刻不便起手，先收起手头杂务再来。');
          }
          return;
        }
        if(i===1){
          if(!hasEvidence){
            a.stageLine?.({speaker:'郑七',text:'空口无凭可说不动我。先去南门沈姨那儿接单，或看清东渡水尺再来。',duration:4});
            a.message('尚未拿到赈茶单或水尺证据');
            return;
          }
          a.sound('greet');
          finishBridgeEncounter('negotiated');
          return;
        }
        if(i===2){
          if(!a.ledger?.pay(2,'东桥茶钱和解')){
            a.stageLine?.({speaker:'郑七',text:'你钱袋里连两文茶钱都凑不齐？要么靠身手，要么拿凭据说话。',duration:3.8});
            a.message('还差 2 枚四方钱');
            return;
          }
          a.sound('take');
          finishBridgeEncounter('negotiated');
        }
      }
    });
  });
  // This board is the physical follow-up to the hearing. Its route-specific
  // face changes with the saved case state, so the world itself records what
  // the player's chosen transport route changed.
  const aftermathMarker=new T.Group();aftermathMarker.name='river-aftermath-marker';aftermathMarker.position.set(-6.2,0,40.5);root.add(aftermathMarker);
  timber(aftermathMarker,M.woodDark,[.12,1.55,.12],[-.78,.78,0]);
  timber(aftermathMarker,M.woodDark,[.12,1.55,.12],[.78,.78,0]);
  timber(aftermathMarker,M.wood,[1.82,.14,.14],[0,1.47,0]);
  const aftermathSigns={};
  for(const [key,text] of [['ferry','东渡回条'],['detour','北门路牌'],['negotiated','空舱牌']]){
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=78;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#355248';ctx.fillRect(0,0,256,78);ctx.strokeStyle='#d4b56b';ctx.lineWidth=7;ctx.strokeRect(6,6,244,66);
    ctx.fillStyle='#f0dfb2';ctx.font='bold 32px serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,128,39);
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    const sign=new T.Mesh(new T.BoxGeometry(1.64,.50,.08),new T.MeshStandardMaterial({map:texture,roughness:.55}));
    sign.position.set(0,1.12,0);sign.castShadow=true;aftermathMarker.add(sign);aftermathSigns[key]=sign;
  }
  a.on('river:aftercare',V(-6.2,1.25,40.5),3.2,aftercareLabel,aftercare);
  const routeGoods=new T.Group();routeGoods.name='river-route-goods';routeGoods.position.set(-8.2,.84,40.5);root.add(routeGoods);
  const goodsMeshes={};
  for(const [key,material] of [['ferry',M.lantern],['detour',M.wood],['negotiated',M.sack]]){
    const group=new T.Group();group.name='river-route-goods:'+key;routeGoods.add(group);
    const crate=new T.Mesh(new T.BoxGeometry(.72,.42,.52),material);crate.position.y=.22;crate.castShadow=true;crate.receiveShadow=true;group.add(crate);
    for(const x of [-.31,.31])timber(group,M.woodDark,[.055,.48,.055],[x,.22,0]);
    const tag=new T.Mesh(new T.BoxGeometry(.46,.14,.018),M.paper);tag.position.set(0,.52,.27);tag.castShadow=true;group.add(tag);
    goodsMeshes[key]=group;
  }
  a.on('river:route-goods',V(-8.2,1.25,40.5),2.8,()=>{
    const goods=riverAftercareGoods(state);return goods?'查看 · '+goods.title:null;
  },()=>{
    const goods=riverAftercareGoods(state);if(goods)a.card(goods.title,'南门台账 · 路线交接',goods.description);
  });
  notice(-3.95,39.7,'两岸赈茶');notice(32.9,-1.1,'东渡');notice(36.6,-14.2,'北岸收茶');notice(-5.1,-37.8,'两岸公案');
  b.at(-4.45,0,40.5);b.B(1.55,.09,.7,0,.77,0,M.wood);for(const x of [-.62,.62])for(const z of [-.26,.26])b.B(.075,.77,.075,x,0,z,M.woodDark);
  const stock=new T.Group();stock.position.set(-4.45,.86,40.5);root.add(stock);basket(stock,0,0,0);

  // A varnished measuring staff, with a mud stain above the high-water mark.
  b.at(35.2,-1.15,-4.85);b.B(.22,2.7,.19,0,0,0,M.woodDark,false);
  for(let i=0;i<12;i++)b.B(i%3===0?.18:.11,.035,.03,0,.15+i*.19,.105,i===8?M.red:M.paper,false);
  b.at(17.1,.51,-23.4);b.B(1.12,.085,.64,0,.76,0,M.wood);
  for(const x of [-.43,.43])for(const z of [-.22,.22])b.B(.08,.76,.08,x,0,z,M.woodDark);
  for(let i=0;i<4;i++)b.B(.27,.018,.31,-.33+i*.21,.852+.012*i,0,M.paper,false);
  b.at(-3.7,0,-38.75);b.B(2,.11,.82,0,.79,0,M.wood);for(const x of [-.8,.8])for(const z of [-.29,.29])b.B(.095,.79,.095,x,0,z,M.woodDark);
  b.B(.62,.025,.44,0,.91,0,M.paper,false);b.B(.1,.09,.11,.39,.91,.04,M.cinn||M.red,false);

  const barrier=new T.Group();barrier.name='西桥封桥横木';barrier.position.set(0,.47,-6.6);root.add(barrier);
  for(const x of [-3.4,0,3.4]){
    timber(barrier,M.woodDark,[.16,1.38,.17],[x,.69,0]);
    timber(barrier,M.wood,[.57,.15,.7],[x,.07,0]);
  }
  for(const y of [.49,1.12])timber(barrier,M.wood,[7.65,.15,.13],[0,y,.03]);
  for(const x of [-2.7,-1.15,1.15,2.7])timber(barrier,M.red,[.18,.34,.17],[x,.98,.05],-.18);
  const closedBox={x0:-3.83,x1:3.83,z0:-6.86,z1:-6.34,y0:.4,y1:2.15};
  a.obstacle(closedBox);
  let closed;
  const rainGeometry=new T.BufferGeometry(),drops=[];
  for(let i=0;i<240;i++){
    const x=(i*47.37)%102-51,z=(i*13.69)%20-17,y=(i*3.17)%9;
    drops.push(x,y,z,x-.08,y+.56,z+.02);
  }
  rainGeometry.setAttribute('position',new T.Float32BufferAttribute(drops,3));
  const rainMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,
    uniforms:{time:{value:0}},vertexShader:`attribute float seed;uniform float time;
      void main(){vec3 p=position;float shift=mod(time*9.0+seed*.321,9.0);p.y-=shift-4.5;p.x+=shift*.13;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`,
    fragmentShader:'void main(){gl_FragColor=vec4(.66,.78,.79,.37);}'});
  rainGeometry.setAttribute('seed',new T.Float32BufferAttribute(Array.from({length:drops.length/3},(_,i)=>Math.floor(i/2)),1));
  const rain=new T.LineSegments(rainGeometry,rainMaterial);rain.name='西桥过雨';rain.frustumCulled=false;root.add(rain);
  const verdictSigns={};
  for(const [key,word] of [['rotate','午通 · 暮闭'],['protect','修桥 · 东渡'],['market','晴市 · 赔付']]){
    const c=document.createElement('canvas');c.width=256;c.height=80;
    const ctx=c.getContext('2d');ctx.fillStyle='#304c42';ctx.fillRect(0,0,256,80);
    ctx.fillStyle='#ebd8a2';ctx.font='bold 33px serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(word,128,40);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
    const sign=new T.Mesh(new T.PlaneGeometry(1.85,.57),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));
    sign.position.set(-4.6,1.58,-.8);root.add(sign);verdictSigns[key]=sign;
  }
  b.at(-4.6,0,-.82);b.B(.13,1.6,.13,0,0,0,M.woodDark);
  function gate(rebuild){
    const next=bridgeClosed();if(next===closed)return;
    const visitor=a.visitor().pos;
    if(rebuild && next && Math.abs(visitor.x)<4.35 && Math.abs(visitor.z+6.60)<.98)return;
    closed=next;barrier.visible=closed;closedBox.y0=closed?.4:-8;closedBox.y1=closed?2.15:-7;
    if(rebuild)a.refreshNavigation();
  }
  gate(false);

  // A shallow tea lighter fits between the south quay and the central piers.
  const boat=new T.Group();boat.name='赈茶摆渡';root.add(boat);
  const wood=M.woodDark, rows=[[-1.8,.06,.35],[-1.27,.43,.24],[0,.56,.2],[1.26,.4,.26],[1.77,.04,.43]];
  const positions=[],indices=[];
  for(const [z,w,y] of rows)for(const [x,h] of [[-w,y],[-w*.64,0],[w*.64,0],[w,y]])positions.push(x,h,z);
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<3;i++){const k=4*j+i;indices.push(k,k+4,k+1,k+1,k+4,k+5);}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setIndex(indices);geo.computeVertexNormals();
  const hullMat=wood.clone();hullMat.side=T.DoubleSide;
  const hull=new T.Mesh(geo,hullMat);hull.castShadow=true;boat.add(hull);
  for(const z of [-1,-.4,.45,1])timber(boat,M.wood,[.72,.07,.21],[0,.19,z]);
  const cargo=new T.Group();boat.add(cargo);basket(cargo,0,.23,-.3);
  const docked=state.order==='shipped'||state.order==='delivered';
  let progress=docked?1:0;
  function update(dt){
    gate(true);
    rain.visible=state.opened && state.day===1 && state.order!=='offered';
    if(rain.visible)rainMaterial.uniforms.time.value=(rainMaterial.uniforms.time.value+dt)%600;
    for(const [key,sign] of Object.entries(verdictSigns))sign.visible=key===state.end;
    aftermathMarker.visible=!!state.end;
    for(const [key,sign] of Object.entries(aftermathSigns))sign.visible=state.end && key===state.route;
    const goods=riverAftercareGoods(state);routeGoods.visible=!!goods;
    for(const [key,group] of Object.entries(goodsMeshes))group.visible=!!goods&&key===state.route;
    const leaving=state.order==='shipped'||state.order==='delivered';
    progress=leaving?Math.min(1,progress+dt*.24):0;
    const t=progress*progress*(3-2*progress);
    boat.position.set(33.4-1.9*t,-.93,-5.47-3.04*t);boat.rotation.y=1.38+t*.38;
    cargo.visible=state.order==='shipped';stock.visible=state.order==='offered';
  }
  update(0);
  return update;
}
