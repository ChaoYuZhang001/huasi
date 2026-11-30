import {GLTFLoader} from '../vendor/GLTFLoader.js';
import {origin,station} from './highroad.js';
import {elevation, SUMMITS} from './mountain-pass.js';
import {whiteboxAnchor} from './whitebox-world-manifest.js';

const CURRENT_WHITEBOX_ASSET='../models/terrain/sansi-world-whitebox-current.glb';
const LEGACY_RELIEF_ASSET='../models/terrain/sansi-relief.glb';

// The survey mesh was baked in the same metre-based coordinate frame as the
// playable trailheads. This renderer draws on demand while the main game rests.
export function reliefAtlas(T, panel, places, choose, playerPosition) {
  const stage=panel.querySelector('.relief-stage'), labels=stage.querySelector('.relief-labels');
  const status=stage.querySelector('[role=status]'), select=panel.querySelector('select');
  const note=panel.querySelector('.relief-description'), walk=panel.querySelector('[data-relief=walk]');
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,1,6200);
  const focus=new T.Vector3(), point=new T.Vector3(), bg=new T.Color(0xe5e5d9);
  scene.background=bg;scene.add(new T.HemisphereLight(0xf2f6fa,0x8e9180,1.35));
  const sun=new T.DirectionalLight(0xfff4da,1.55);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00035;
  sun.shadow.camera.near=1;sun.shadow.camera.far=1950;scene.add(sun,sun.target);
  let renderer,model,bounds,loading,visible=false,frame=0,selected,overview,drag=null,half=1,yaw=0,pitch=.72,usingWhitebox=false;
  const pins=[];
  function request(){if(visible&&!frame)frame=requestAnimationFrame(draw);}
  function draw(){
    frame=0;if(!visible||!renderer||!model)return;
    const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
    renderer.setSize(w,h,false);
    const r=w/h;camera.left=-half*r;camera.right=half*r;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();
    const arm=2600,flat=arm*Math.cos(pitch);
    camera.position.set(focus.x+flat*Math.sin(yaw),focus.y+arm*Math.sin(pitch),focus.z+flat*Math.cos(yaw));
    camera.lookAt(focus);camera.updateMatrixWorld();
    sun.target.position.copy(focus);sun.position.copy(focus).add(new T.Vector3(-520,660,280));
    const coverage=overview?980:175,sc=sun.shadow.camera;
    sc.left=sc.bottom=-coverage;sc.right=sc.top=coverage;sc.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate=true;renderer.render(scene,camera);
    // Reserve the empty space above the projected model in a narrow overview.
    // Project all corners so orbiting and zooming use the current silhouette bound.
    let calloutBottom;
    if(overview&&w<=640&&bounds){
      let skyline=h;
      for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
        point.set(x,y,z).project(camera);
        skyline=Math.min(skyline,(1-point.y)*h/2);
      }
      if(skyline>92)calloutBottom=skyline-10;
    }
    const shelf=new Map();
    if(calloutBottom!==undefined){
      const gates=pins.filter(p=>p.school).map(pin=>{
        point.copy(pin.at).project(camera);
        return {pin,x:(point.x+1)*w/2,y:(1-point.y)*h/2};
      }).filter(p=>p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h).sort((a,b)=>a.x-b.x);
      // A short fan in screen order allows two rows even on 320px screens.
      // It also keeps the leaders from crossing when the map is turned around.
      gates.forEach(({pin,x},i)=>{
        const slot=30+(w-60)*i/Math.max(1,gates.length-1);
        shelf.set(pin,gates.length>3?x*.35+slot*.65:x);
      });
    }
    labels.classList.toggle('has-callouts',calloutBottom!==undefined);
    const shown=[];
    const priority=pin=>pin.school?2:Number(pin.id===selected);
    for(const pin of [...pins].sort((a,b)=>priority(b)-priority(a)||a.at.x-b.at.x)){
      pin.el.hidden=true;pin.stem.hidden=true;
      if(!overview&&pin.id!==selected)continue;
      point.copy(pin.at).project(camera);
      const x=(point.x+1)*w/2,y=(1-point.y)*h/2;
      if(x<0||x>w||y<0||y>h)continue;
      pin.el.hidden=false;
      const width=pin.el.offsetWidth,height=pin.el.offsetHeight;
      const center=Math.max(width/2+3,Math.min(w-width/2-3,shelf.get(pin)??x));
      // Move competing gate labels into nearby rows while keeping each leader
      // attached to its original point. Ordinary landmarks yield in a tight view.
      const rows=pin.school?[0,-1,1,-2,2,-3,3,-4]:(pin.id===selected?[0,1,2,-1]:[0]);
      const positions=[];
      if(pin.school&&calloutBottom!==undefined){
        for(let row=0;row<3;row++)positions.push(calloutBottom-row*(height+6));
      }
      for(const row of rows)positions.push(y-5+row*(height+5));
      let box;
      for(const bottom of positions){
        const next={left:center-width/2,right:center+width/2,top:bottom-height,bottom};
        if(next.top<3||next.bottom>h-3)continue;
        if(shown.every(p=>next.right+3<=p.left||next.left>=p.right+3||next.bottom+3<=p.top||next.top>=p.bottom+3)){
          box=next;break;
        }
      }
      if(!box){pin.el.hidden=true;continue;}
      shown.push(box);pin.el.style.left=center+'px';pin.el.style.top=box.bottom+'px';
      if(pin.school){
        const edge=y<box.top?box.top:box.bottom;
        const dx=center-x,dy=edge-y;
        pin.stem.style.left=x+'px';pin.stem.style.top=y+'px';
        pin.stem.style.width=Math.hypot(dx,dy)+'px';
        pin.stem.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';pin.stem.hidden=false;
      }
    }
    const player=playerPosition();point.set(...player).project(camera);
    const marker=stage.querySelector('.relief-player'),px=(point.x+1)*w/2,py=(1-point.y)*h/2;
    marker.hidden=usingWhitebox||px<10||px>w-10||py<10||py>h-10;marker.style.left=px+'px';marker.style.top=py+'px';
  }
  function see(id,wide=false){
    const p=places.find(p=>p.id===id)||places.find(p=>p.id==='town');
    if(!p)return;
    selected=p.id;select.value=p.id;overview=wide;
    for(const pin of pins)pin.el.classList.toggle('selected',pin.id===selected);
    const anchor=usingWhitebox&&whiteboxAnchor(p.region);
    const [x,z]=anchor||origin(p.region);
    if(wide){
      yaw=-.07;pitch=.85;
      if(bounds){
        bounds.getCenter(focus);
        const d=bounds.getSize(new T.Vector3()),r=stage.clientWidth/Math.max(1,stage.clientHeight);
        const width=d.x*Math.abs(Math.cos(yaw))+d.z*Math.abs(Math.sin(yaw));
        const height=(d.z*Math.abs(Math.cos(yaw))+d.x*Math.abs(Math.sin(yaw)))*Math.sin(pitch)+d.y*Math.cos(pitch);
        half=Math.max(width/Math.max(.2,r),height)*.53;
      }else{focus.set(0,18,-125);half=540;}
    }
    else if(usingWhitebox){focus.set(x,10,z);yaw=-.30;pitch=.67;half=p.region==='temple'?128:108;}
    else {focus.set(x,elevation(p.region)+9,z+(p.region==='temple'?-33:-5));yaw=-.30;pitch=.67;half=p.region==='temple'?128:108;}
    note.textContent=wide?'北岸山门的高度以驿道为 0 米。点地名可近看山路。':SUMMITS[p.region]?p.name+'山门高出驿道 '+elevation(p.region)+' 米。沿石阶岔路可登'+SUMMITS[p.region].name+'。':p.visit;
    walk.textContent='在天下图上查看'+p.name;request();
  }
  for(const p of places.filter(p=>p.region)){
    select.add(new Option(p.name,p.id));const [x,z]=origin(p.region);
    const pin=document.createElement('button');pin.className='relief-pin';pin.type='button';pin.hidden=true;pin.textContent=p.name;
    const school=Boolean(SUMMITS[p.region]),height=elevation(p.region);
    if(school){
      const value=document.createElement('small');value.textContent='+'+height+' 米';pin.append(value);
      pin.setAttribute('aria-label',p.name+'，山门高出驿道 '+height+' 米');pin.classList.add('gate-pin');
    }else pin.setAttribute('aria-label',p.name+'，'+p.kind+'，'+p.area);
    const stem=document.createElement('i');stem.className='relief-leader';stem.hidden=true;
    stem.setAttribute('aria-hidden','true');
    pin.addEventListener('click',()=>see(p.id));labels.append(stem,pin);
    const anchorZ=school?z+station(p.region).edge:z-4;
    pins.push({id:p.id,region:p.region,el:pin,stem,school,at:new T.Vector3(x,height+(school?0.4:10),anchorZ)});

  }
  select.onchange=()=>see(select.value);
  walk.onclick=()=>choose(selected);
  const buttons=panel.querySelectorAll('button[data-relief]');
  for(const button of buttons){
    const key=button.dataset.relief;
    if(key==='walk')continue;
    button.onclick=()=>{
      if(key==='overview')see(selected,true);
      if(key==='aerial'){pitch=.69;yaw=-.30;}
      if(key==='top'){pitch=Math.PI*.499;yaw=0;}
      if(key==='in'||key==='out')half=Math.max(25,Math.min(1800,half*(key==='in'?.75:1.33)));
      if(key==='retry')load();
      request();
    };
  }
  function spin(dx,dy){yaw-=dx*.008;pitch=Math.max(.17,Math.min(Math.PI*.495,pitch+dy*.006));request();}
  stage.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};stage.setPointerCapture(e.pointerId);});
  stage.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;spin(e.clientX-drag.x,e.clientY-drag.y);drag.x=e.clientX;drag.y=e.clientY;});
  const stop=e=>{if(drag?.id===e.pointerId)drag=null;};
  stage.addEventListener('pointerup',stop);stage.addEventListener('pointercancel',stop);stage.addEventListener('lostpointercapture',stop);
  stage.addEventListener('wheel',e=>{e.preventDefault();half=Math.max(25,Math.min(1800,half*Math.exp(Math.max(-150,Math.min(150,e.deltaY))*.002)));request();},{passive:false});
  stage.addEventListener('keydown',e=>{const turn={ArrowLeft:[15,0],ArrowRight:[-15,0],ArrowDown:[0,-12],ArrowUp:[0,12]}[e.key];if(turn){e.preventDefault();spin(...turn);}});
  const observer=new ResizeObserver(request);observer.observe(stage);
  async function load(){
    if(model||loading)return;const retry=panel.querySelector('[data-relief=retry]');
    retry.hidden=true;status.hidden=false;status.textContent='正在展开山河白模…';
    loading=true;
    try{
      if(!renderer){renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=T.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;stage.prepend(renderer.domElement);}
      const requested=new URLSearchParams(location.search).get('terrain');
      const assets=requested==='legacy'
        ? [LEGACY_RELIEF_ASSET,CURRENT_WHITEBOX_ASSET]
        : [CURRENT_WHITEBOX_ASSET,LEGACY_RELIEF_ASSET];
      const loader=new GLTFLoader();
      let gltf,lastError,loadedAsset;
      for(const asset of assets){
        try{
          gltf=await loader.loadAsync(new URL(asset,import.meta.url).href);
          loadedAsset=asset;
          break;
        }catch(error){lastError=error;}
      }
      if(!gltf)throw lastError||new Error('山河白模资源不可用');
      model=gltf.scene;
      usingWhitebox=loadedAsset===CURRENT_WHITEBOX_ASSET;
      for(const pin of pins){
        const anchor=usingWhitebox&&whiteboxAnchor(pin.region);
        if(anchor)pin.at.set(anchor[0],pin.school?elevation(pin.region)+.4:10,anchor[1]);
      }
      const palette={ground:0xaeb09b,mountain:0xb8bdab,summit:0xe4e4d8,roof:0x75857d,timber:0xb4a78b,stone:0xd4cbb4,water:0x76a4a3,tree:0x839379};
      const materials=new Set();
      model.traverse(o=>{if(!o.isMesh)return;o.castShadow=o.receiveShadow=true;
        for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);
      });
      for(const m of materials){
        if(palette[m.name])m.color.setHex(palette[m.name]);
        if(['ground','mountain','summit'].includes(m.name))m.onBeforeCompile=shader=>{
          shader.vertexShader='varying float reliefElevation;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n reliefElevation=(modelMatrix*vec4(transformed,1.)).y;');
          shader.fragmentShader='varying float reliefElevation;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
            float level=reliefElevation/8.0;
            float line=1.0-smoothstep(0.0,max(fwidth(level)*1.1,0.012),abs(fract(level+0.5)-0.5));
            diffuseColor.rgb*=1.0-0.13*line*smoothstep(0.003,0.035,fwidth(level));`);
        };
      }
      scene.add(model);bounds=new T.Box3().setFromObject(model);status.hidden=true;if(overview)see(selected,true);request();
    }catch{status.textContent='山河白模载入失败';retry.hidden=false;}
    finally{loading=false;}
  }
  return {open(id){visible=true;see(id);load();request();},close(){visible=false;drag=null;if(frame)cancelAnimationFrame(frame);frame=0;}};
}
