import {GLTFLoader} from '../vendor/GLTFLoader.js';
import {origin,station} from './highroad.js';
import {elevation, SUMMITS} from './mountain-pass.js';
import {whiteboxAnchor, WHITEBOX_ANCHORS} from './whitebox-world-manifest.js';

const CURRENT_WHITEBOX_ASSET='../models/terrain/sansi-world-whitebox-current.glb';
const LEGACY_RELIEF_ASSET='../models/terrain/sansi-relief.glb';

// Classify every semantic node in the full-world GLB (and legacy relief GLB)
// so unnamed materials receive authentic Qinglü-Shanshui (青绿山水) shading
// while debug review stages are cleanly excluded from the player-facing atlas.
export function classifyWorldPart(ancestry='', materialName='') {
  const path=String(ancestry||'');
  const mat=String(materialName||'').toLowerCase();
  if (/角色\s*·\s*八人可选|角色三视图审查台|角色审查台|选角台/.test(path)) return 'review';
  if (/00_Topography/.test(path) || ['ground','mountain','summit'].includes(mat)) return 'terrain';
  if (/00_SiteSection/.test(path)) return 'section';
  if (/01_River|水池|静池/.test(path) || mat==='water') return 'water';
  if (/11_Forest_Massing|林相/.test(path) || mat==='tree') return 'forest';
  if (/贴地基底/.test(path)) return 'pad';
  if (/坡屋面|屋脊|瓦/.test(path) || mat==='roof') return 'roof';
  if (/column|木栈|栈桥|Yanhui_Ferry|木桩|架柱|水轮|轮架/.test(path) || mat==='timber') return 'timber';
  if (/供像|statue-|坐像|台座/.test(path)) return 'statue';
  if (/交通|vehicle-|horse-|马车|渡船|货船/.test(path)) return 'vehicle';
  if (/NPC|character-|服装轮廓|头部|发型/.test(path)) return 'figure';
  if (/foundation|台地|石阶|threshold|04_Bridges|桥|关隘|石台|广场|拳坪|演武/.test(path) || mat==='stone') return 'stone';
  if (/body|墙|殿|堂|楼|院|舍|房|铺|馆|仓/.test(path)) return 'wall';
  if (/全境连通古道|古道|商路|山路|驿路/.test(path) && !/building-/.test(path)) return 'road';
  return 'prop';
}

// Project the player's live world position into either the full-world global
// coordinate frame (whitebox anchors) or the legacy local relief frame.
export function projectPlayerToWorldMap({regionId, localPose, worldPos, usingWhitebox} = {}) {
  if (!usingWhitebox && Array.isArray(worldPos) && worldPos.length >= 3 && worldPos.every(Number.isFinite)) {
    return [worldPos[0], worldPos[1], worldPos[2]];
  }
  const id = regionId && WHITEBOX_ANCHORS[regionId] ? regionId : 'town';
  const anchor = whiteboxAnchor(id) || [0, 220];
  const lx = Number.isFinite(localPose?.[0]) ? Math.max(-45, Math.min(45, localPose[0])) : 0;
  const ly = Number.isFinite(localPose?.[1]) ? Math.max(0, Math.min(25, localPose[1])) : 0;
  const lz = Number.isFinite(localPose?.[2]) ? Math.max(-45, Math.min(45, localPose[2])) : 0;
  const baseY = SUMMITS[id] ? elevation(id) + 12 : 8;
  return [anchor[0] + lx * 0.35, baseY + ly * 0.25, anchor[1] + lz * 0.35];
}

function createCloudTexture(T) {
  const c=document.createElement('canvas');c.width=256;c.height=128;
  const g=c.getContext('2d');
  const blobs=[[68,66,56,28,.34],[118,56,74,34,.42],[168,66,62,28,.32],[128,74,94,26,.24]];
  for (const [x,y,rx,ry,a] of blobs) {
    const gr=g.createRadialGradient(x,y,4,x,y,rx);
    gr.addColorStop(0,`rgba(248,246,236,${a})`);
    gr.addColorStop(.55,`rgba(232,237,228,${a*.55})`);
    gr.addColorStop(1,'rgba(232,237,228,0)');
    g.save();g.translate(x,y);g.scale(1,ry/rx);g.translate(-x,-y);
    g.fillStyle=gr;g.fillRect(x-rx,y-rx,rx*2,rx*2);g.restore();
  }
  const tex=new T.CanvasTexture(c);
  tex.colorSpace=T.SRGBColorSpace;
  return tex;
}

function makeQingluTerrainMaterial(T) {
  const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:.92,metalness:.02});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=`varying vec3 qWPos;varying vec3 qWNrm;\n`+shader.vertexShader
      .replace('#include <project_vertex>',`#include <project_vertex>
        qWPos=(modelMatrix*vec4(transformed,1.0)).xyz;
        qWNrm=normalize(mat3(modelMatrix)*objectNormal);`);
    shader.fragmentShader=`varying vec3 qWPos;varying vec3 qWNrm;
      float qHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float qNoise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
        return mix(mix(qHash(i),qHash(i+vec2(1.,0.)),f.x),mix(qHash(i+vec2(0.,1.)),qHash(i+vec2(1.,1.)),f.x),f.y);
      }\n`+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float h=qWPos.y;
        float up=clamp(abs(qWNrm.y),0.0,1.0);
        float slope=1.0-smoothstep(0.62,0.92,up);
        float n1=qNoise(qWPos.xz*0.012);
        float n2=qNoise(qWPos.xz*0.045+vec2(4.2,1.7));
        float brush=n1*0.65+n2*0.35;

        // Qinglü-Shanshui (青绿山水 · 千里江山图) mineral pigment elevation bands
        vec3 shore=vec3(0.66,0.62,0.47);
        vec3 plain=vec3(0.45,0.58,0.40);
        vec3 foothill=vec3(0.24,0.46,0.34);
        vec3 highland=vec3(0.18,0.38,0.40);
        vec3 ridge=vec3(0.36,0.49,0.45);
        vec3 cliff=vec3(0.55,0.48,0.36);
        vec3 snow=vec3(0.92,0.95,0.94);

        vec3 col=mix(shore,plain,smoothstep(-3.2,4.5,h));
        col=mix(col,foothill,smoothstep(8.0,36.0,h));
        col=mix(col,highland,smoothstep(34.0,78.0,h));
        col=mix(col,ridge,smoothstep(74.0,118.0,h));

        // Exposed ochre-stone cliff strata on steeper inclines
        float strata=0.88+0.12*sin(h*0.72+n1*4.5);
        col=mix(col,cliff*strata,slope*0.72);

        // Western Kunlun snow ridges and highest alpine peaks
        float westSnow=smoothstep(-340.0,-640.0,qWPos.x)*smoothstep(44.0,86.0,h+brush*16.0);
        float highSnow=smoothstep(106.0,142.0,h+brush*14.0);
        col=mix(col,snow,clamp(max(westSnow,highSnow)*smoothstep(0.42,0.82,up),0.0,0.92));

        // Painterly mineral pigment variation & valley ink depth
        col*=0.88+0.22*brush;
        float valleyAo=smoothstep(-4.0,20.0,h);
        col=mix(col*vec3(0.84,0.88,0.86),col,0.35+0.65*valleyAo);

        // Crisp Song-scroll topographic contour ink lines every 10m
        float level=h/10.0;
        float fw=fwidth(level);
        float contour=1.0-smoothstep(0.0,max(fw*1.15,0.014),abs(fract(level+0.5)-0.5));
        float contourVis=contour*smoothstep(0.002,0.032,fw)*(1.0-0.65*westSnow);
        col*=1.0-0.14*contourVis;

        diffuseColor.rgb=col;`);
  };
  mat.customProgramCacheKey=()=>'sansi-qinglu-terrain-v2';
  return mat;
}

function makeRiverMaterial(T, timeUniform) {
  const mat=new T.MeshStandardMaterial({
    color:0x3f7d82,roughness:.24,metalness:.22,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  });
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uMapTime=timeUniform;
    shader.vertexShader=`varying vec3 rWPos;\n`+shader.vertexShader
      .replace('#include <project_vertex>',`#include <project_vertex>\n rWPos=(modelMatrix*vec4(transformed,1.0)).xyz;`);
    shader.fragmentShader=`uniform float uMapTime;varying vec3 rWPos;\n`+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float waveA=sin(rWPos.z*0.09-uMapTime*1.4+sin(rWPos.x*0.06)*1.6);
        float waveB=cos(rWPos.x*0.11+rWPos.z*0.05-uMapTime*0.9);
        float glint=smoothstep(0.55,0.98,0.5+0.25*waveA+0.25*waveB);
        vec3 deepWater=vec3(0.18,0.44,0.48);
        vec3 jadeWater=vec3(0.32,0.60,0.59);
        vec3 crest=vec3(0.76,0.88,0.84);
        diffuseColor.rgb=mix(deepWater,jadeWater,0.5+0.3*waveA+0.2*waveB);
        diffuseColor.rgb=mix(diffuseColor.rgb,crest,glint*0.26);`);
  };
  mat.customProgramCacheKey=()=>'sansi-qinglu-river-v2';
  return mat;
}

function makeForestMaterial(T, baseHex) {
  const mat=new T.MeshStandardMaterial({color:baseHex,roughness:.92,metalness:.0});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=`varying vec3 fWPos;\n`+shader.vertexShader
      .replace('#include <project_vertex>',`#include <project_vertex>\n fWPos=(modelMatrix*vec4(transformed,1.0)).xyz;`);
    shader.fragmentShader=`varying vec3 fWPos;\n`+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float patchVar=0.84+0.30*fract(sin(dot(floor(fWPos.xz*0.08),vec2(12.9898,78.233)))*43758.5453);
        float heightTint=smoothstep(-2.0,95.0,fWPos.y);
        vec3 pineDeep=diffuseColor.rgb*patchVar;
        vec3 alpineTeal=vec3(0.18,0.34,0.31);
        diffuseColor.rgb=mix(pineDeep,alpineTeal,heightTint*0.35);`);
  };
  mat.customProgramCacheKey=()=>'sansi-qinglu-forest-v2';
  return mat;
}

// The survey mesh was baked in the same metre-based coordinate frame as the
// playable trailheads. This renderer upgrades the full-world relief into an
// interactive Qinglü-Shanshui (青绿山水) 3D atlas wired to live player state.
export function reliefAtlas(T, panel, places, choose, playerPosition, hooks={}) {
  const stage=panel.querySelector('.relief-stage'), labels=stage.querySelector('.relief-labels');
  const status=stage.querySelector('[role=status]'), select=panel.querySelector('select');
  const note=panel.querySelector('.relief-description'), walk=panel.querySelector('[data-relief=walk]');
  const goBtn=panel.querySelector('[data-relief=go]');
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,1,6600);
  const focus=new T.Vector3(), targetFocus=new T.Vector3(), point=new T.Vector3();
  const bg=new T.Color(0xdfe3d6);
  scene.background=bg;
  scene.fog=new T.FogExp2(0xdfe3d6,0.00014);
  scene.add(new T.HemisphereLight(0xf6f7ee,0x677564,1.35));
  const sun=new T.DirectionalLight(0xfff1d2,1.65);
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00032;
  sun.shadow.camera.near=1;sun.shadow.camera.far=2400;
  scene.add(sun,sun.target);
  const rimLight=new T.DirectionalLight(0xc2dcd8,0.48);
  rimLight.position.set(580,320,-540);
  scene.add(rimLight);

  const uMapTime={value:0};
  const clouds=[];
  let playerBeacon=null, routeMesh=null, routeSourceKey='';
  let renderer,model,bounds,loading,visible=false,frame=0,selected,overview,drag=null;
  let half=1,targetHalf=1,yaw=0,targetYaw=0,pitch=.72,targetPitch=.72,usingWhitebox=false,lastTs=0;
  const pins=[];

  function buildPlayerBeacon() {
    const g=new T.Group();g.name='relief-player-beacon';
    const ringMat=new T.MeshBasicMaterial({color:0xd84f36,transparent:true,opacity:.86,side:T.DoubleSide,depthWrite:false});
    const pulse=new T.Mesh(new T.RingGeometry(9,16,32).rotateX(-Math.PI/2),ringMat);
    pulse.position.y=3;
    const beamMat=new T.MeshBasicMaterial({color:0xf6d78a,transparent:true,opacity:.48,depthWrite:false});
    const beam=new T.Mesh(new T.CylinderGeometry(1.4,4.2,46,12,1,true),beamMat);
    beam.position.y=24;
    const gem=new T.Mesh(new T.OctahedronGeometry(7.5,0),new T.MeshStandardMaterial({color:0xd4462c,emissive:0x8c2414,emissiveIntensity:.5,roughness:.32,metalness:.2}));
    gem.position.y=34;
    g.add(pulse,beam,gem);
    g.userData={pulse,gem};
    scene.add(g);
    return g;
  }

  function buildClouds() {
    const tex=createCloudTexture(T);
    const placements=[
      [-520,126,-330,290,115,0.42],[-160,118,-360,320,120,0.36],[260,124,-340,300,112,0.38],
      [620,112,-210,270,105,0.32],[-340,104,40,260,100,0.26],[410,98,170,280,108,0.24]
    ];
    for (const [x,y,z,sx,sz,op] of placements) {
      const m=new T.Mesh(
        new T.PlaneGeometry(sx,sz).rotateX(-Math.PI/2),
        new T.MeshBasicMaterial({map:tex,transparent:true,opacity:op,depthWrite:false})
      );
      m.position.set(x,y,z);
      m.userData={baseX:x,speed:3.2+Math.abs(x%17)*0.18,span:140};
      scene.add(m);
      clouds.push(m);
    }
  }

  function anchorOfRegion(regionId) {
    if (!regionId) return null;
    if (usingWhitebox) {
      const a=whiteboxAnchor(regionId);
      if (a) return [a[0], SUMMITS[regionId]?elevation(regionId)+18:14, a[1]];
    }
    const [x,z]=origin(regionId);
    return [x, elevation(regionId)+12, z];
  }

  function syncRouteRibbon() {
    if (!model) return;
    const cur=hooks.currentRegion?.()||'town';
    const selPlace=places.find(p=>p.id===selected);
    const dest=hooks.targetRegion?.()||(selPlace?.region && selPlace.region!==cur ? selPlace.region : null);
    const key=`${usingWhitebox?'wb':'lg'}:${cur}->${dest||''}`;
    if (key===routeSourceKey) return;
    routeSourceKey=key;
    if (routeMesh) {
      scene.remove(routeMesh);
      routeMesh.geometry.dispose();
      routeMesh.material.dispose();
      routeMesh=null;
    }
    if (!dest || dest===cur) return;
    const a=anchorOfRegion(cur), b=anchorOfRegion(dest);
    if (!a || !b) return;
    const dist=Math.hypot(b[0]-a[0],b[2]-a[2]);
    if (dist<8) return;
    const lift=Math.min(115,Math.max(32,dist*0.14));
    const mid=[(a[0]+b[0])*0.5, Math.max(a[1],b[1])+lift, (a[2]+b[2])*0.5];
    const curve=new T.QuadraticBezierCurve3(new T.Vector3(...a),new T.Vector3(...mid),new T.Vector3(...b));
    const geo=new T.TubeGeometry(curve,40,Math.max(2.6,Math.min(5.2,dist*0.008)),8,false);
    const mat=new T.MeshStandardMaterial({
      color:0xe0a548,emissive:0xc7692c,emissiveIntensity:.45,
      roughness:.42,metalness:.18,transparent:true,opacity:.88
    });
    routeMesh=new T.Mesh(geo,mat);
    routeMesh.name='relief-route-arc';
    scene.add(routeMesh);
  }

  function syncActionButtons() {
    const p=places.find(item=>item.id===selected);
    if (!goBtn || !p) return;
    const cur=hooks.currentRegion?.();
    const isHere=p.region && p.region===cur;
    goBtn.disabled=!p.region;
    if (!p.region) goBtn.textContent='规划中 · 尚未开放';
    else if (isHere) goBtn.textContent='你正身处此地';
    else goBtn.textContent=`启程前往${p.name}`;
  }

  function request(){if(visible&&!frame)frame=requestAnimationFrame(draw);}

  function draw(now=performance.now()){
    frame=0;if(!visible||!renderer||!model)return;
    const dt=lastTs?Math.min(0.05,Math.max(0.001,(now-lastTs)/1000)):0.016;
    lastTs=now;
    uMapTime.value+=dt;

    // Smooth camera fly-to easing when jumping between regions
    const ease=Math.min(1,dt*8.5);
    focus.lerp(targetFocus,ease);
    half+=(targetHalf-half)*ease;
    yaw+=(targetYaw-yaw)*ease;
    pitch+=(targetPitch-pitch)*ease;

    // Gentle drift on ink-wash mountain clouds
    for (const cloud of clouds) {
      cloud.position.x=cloud.userData.baseX+Math.sin(uMapTime.value*0.09+cloud.userData.baseX*0.01)*cloud.userData.span*0.45;
    }

    const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
    renderer.setSize(w,h,false);
    const r=w/h;camera.left=-half*r;camera.right=half*r;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();
    const arm=2800,flat=arm*Math.cos(pitch);
    camera.position.set(focus.x+flat*Math.sin(yaw),focus.y+arm*Math.sin(pitch),focus.z+flat*Math.cos(yaw));
    camera.lookAt(focus);camera.updateMatrixWorld();
    sun.target.position.copy(focus);sun.position.copy(focus).add(new T.Vector3(-560,720,340));
    const coverage=overview?1050:220,sc=sun.shadow.camera;
    sc.left=sc.bottom=-coverage;sc.right=sc.top=coverage;sc.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate=true;

    // Sync live 3D player beacon & route ribbon
    const livePos=projectPlayerToWorldMap({
      regionId:hooks.currentRegion?.(),
      localPose:hooks.localPose?.(),
      worldPos:playerPosition?.(),
      usingWhitebox
    });
    if (playerBeacon) {
      playerBeacon.position.set(livePos[0],livePos[1],livePos[2]);
      const scale=overview?1.15:0.55;
      playerBeacon.scale.setScalar(scale);
      const pulsePhase=(uMapTime.value*1.35)%1;
      playerBeacon.userData.pulse.scale.setScalar(0.65+pulsePhase*1.35);
      playerBeacon.userData.pulse.material.opacity=0.85*(1-pulsePhase);
      playerBeacon.userData.gem.rotation.y=uMapTime.value*1.8;
      playerBeacon.userData.gem.position.y=30+Math.sin(uMapTime.value*2.8)*3.2;
    }
    syncRouteRibbon();

    renderer.render(scene,camera);

    // Project pins and callouts cleanly onto screen
    const currentRegion=hooks.currentRegion?.();
    const visitedSet=new Set(hooks.visited?.()||[]);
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
      gates.forEach(({pin,x},i)=>{
        const slot=30+(w-60)*i/Math.max(1,gates.length-1);
        shelf.set(pin,gates.length>3?x*.35+slot*.65:x);
      });
    }
    labels.classList.toggle('has-callouts',calloutBottom!==undefined);
    const shown=[];
    const priority=pin=>(pin.region===currentRegion?3:pin.school?2:Number(pin.id===selected));
    for(const pin of [...pins].sort((a,b)=>priority(b)-priority(a)||a.at.x-b.at.x)){
      pin.el.classList.toggle('current',pin.region===currentRegion);
      pin.el.classList.toggle('visited',visitedSet.has(pin.region)||pin.region===currentRegion);
      pin.el.hidden=true;pin.stem.hidden=true;
      if(!overview&&pin.id!==selected&&pin.region!==currentRegion)continue;
      point.copy(pin.at).project(camera);
      const x=(point.x+1)*w/2,y=(1-point.y)*h/2;
      if(x<0||x>w||y<0||y>h)continue;
      pin.el.hidden=false;
      const width=pin.el.offsetWidth,height=pin.el.offsetHeight;
      const center=Math.max(width/2+3,Math.min(w-width/2-3,shelf.get(pin)??x));
      const rows=pin.school?[0,-1,1,-2,2,-3,3,-4]:(pin.id===selected?[0,1,2,-1]:[0,-1,1]);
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
    point.set(...livePos).project(camera);
    const marker=stage.querySelector('.relief-player'),px=(point.x+1)*w/2,py=(1-point.y)*h/2;
    marker.hidden=px<10||px>w-10||py<10||py>h-10;marker.style.left=px+'px';marker.style.top=py+'px';

    if (visible) frame=requestAnimationFrame(draw);
  }

  function see(id,wide=false,instant=false){
    const p=places.find(item=>item.id===id)||places.find(item=>item.id==='town');
    if(!p)return;
    selected=p.id;select.value=p.id;overview=wide;
    for(const pin of pins)pin.el.classList.toggle('selected',pin.id===selected);
    const anchor=usingWhitebox&&whiteboxAnchor(p.region);
    const [x,z]=anchor||origin(p.region);
    if(wide){
      targetYaw=-.07;targetPitch=.82;
      if(bounds){
        bounds.getCenter(targetFocus);
        const d=bounds.getSize(new T.Vector3()),r=stage.clientWidth/Math.max(1,stage.clientHeight);
        const width=d.x*Math.abs(Math.cos(targetYaw))+d.z*Math.abs(Math.sin(targetYaw));
        const height=(d.z*Math.abs(Math.cos(targetYaw))+d.x*Math.abs(Math.sin(targetYaw)))*Math.sin(targetPitch)+d.y*Math.cos(targetPitch);
        targetHalf=Math.max(width/Math.max(.2,r),height)*.51;
      }else{targetFocus.set(0,22,-45);targetHalf=540;}
    }
    else if(usingWhitebox){targetFocus.set(x,SUMMITS[p.region]?elevation(p.region)+14:10,z);targetYaw=-.32;targetPitch=.64;targetHalf=p.region==='temple'?135:118;}
    else {targetFocus.set(x,elevation(p.region)+9,z+(p.region==='temple'?-33:-5));targetYaw=-.30;targetPitch=.67;targetHalf=p.region==='temple'?128:108;}
    if (instant || !model) {
      focus.copy(targetFocus);half=targetHalf;yaw=targetYaw;pitch=targetPitch;
    }
    note.textContent=wide?'北岸山门的高度以驿道为 0 米。点地名可近看山路，或直接启程前往。':SUMMITS[p.region]?p.name+'山门高出驿道 '+elevation(p.region)+' 米。沿石阶岔路可登'+SUMMITS[p.region].name+'。':p.visit;
    walk.textContent='在天下图上查看'+p.name;
    syncActionButtons();
    syncRouteRibbon();
    request();
  }

  for(const p of places.filter(item=>item.region)){
    select.add(new Option(p.name,p.id));const [x,z]=origin(p.region);
    const pin=document.createElement('button');pin.className='relief-pin';pin.type='button';pin.hidden=true;pin.textContent=p.name;
    const school=Boolean(SUMMITS[p.region]),height=elevation(p.region);
    if(school){
      const value=document.createElement('small');value.textContent='+'+height+' 米';pin.append(value);
      pin.setAttribute('aria-label',p.name+'，山门高出驿道 '+height+' 米');pin.classList.add('gate-pin');
    }else pin.setAttribute('aria-label',p.name+'，'+p.kind+'，'+p.area);
    const stem=document.createElement('i');stem.className='relief-leader';stem.hidden=true;
    stem.setAttribute('aria-hidden','true');
    pin.addEventListener('click',()=>see(p.id,false,false));labels.append(stem,pin);
    const anchorZ=school?z+station(p.region).edge:z-4;
    pins.push({id:p.id,region:p.region,el:pin,stem,school,at:new T.Vector3(x,height+(school?0.4:10),anchorZ)});
  }
  select.onchange=()=>see(select.value);
  walk.onclick=()=>choose(selected);
  if (goBtn) {
    goBtn.onclick=()=>{
      const p=places.find(item=>item.id===selected);
      if (!p?.region) return;
      if (hooks.directTravel && p.region!==hooks.currentRegion?.()) hooks.directTravel(p.region);
      else if (hooks.navigate) hooks.navigate(p.region);
      else choose(selected);
    };
  }
  const buttons=panel.querySelectorAll('button[data-relief]');
  for(const button of buttons){
    const key=button.dataset.relief;
    if(key==='walk'||key==='go')continue;
    button.onclick=()=>{
      if(key==='overview')see(selected,true);
      if(key==='aerial'){targetPitch=.66;targetYaw=-.30;}
      if(key==='top'){targetPitch=Math.PI*.499;targetYaw=0;}
      if(key==='in'||key==='out')targetHalf=Math.max(28,Math.min(1800,targetHalf*(key==='in'?.75:1.33)));
      if(key==='retry')load();
      request();
    };
  }
  function spin(dx,dy){targetYaw-=dx*.008;targetPitch=Math.max(.18,Math.min(Math.PI*.495,targetPitch+dy*.006));yaw=targetYaw;pitch=targetPitch;request();}
  stage.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};stage.setPointerCapture(e.pointerId);});
  stage.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;spin(e.clientX-drag.x,e.clientY-drag.y);drag.x=e.clientX;drag.y=e.clientY;});
  const stop=e=>{if(drag?.id===e.pointerId)drag=null;};
  stage.addEventListener('pointerup',stop);stage.addEventListener('pointercancel',stop);stage.addEventListener('lostpointercapture',stop);
  stage.addEventListener('wheel',e=>{e.preventDefault();targetHalf=Math.max(28,Math.min(1800,targetHalf*Math.exp(Math.max(-150,Math.min(150,e.deltaY))*.002)));half=targetHalf;request();},{passive:false});
  stage.addEventListener('keydown',e=>{const turn={ArrowLeft:[15,0],ArrowRight:[-15,0],ArrowDown:[0,-12],ArrowUp:[0,12]}[e.key];if(turn){e.preventDefault();spin(...turn);}});
  const observer=new ResizeObserver(request);observer.observe(stage);

  function ancestryOf(node) {
    const names=[];
    let cur=node;
    while (cur) {
      if (cur.name) names.push(cur.name);
      cur=cur.parent;
    }
    return names.join('/');
  }

  function applyQingluMaterials(root) {
    const matTerrain=makeQingluTerrainMaterial(T);
    const matSection=new T.MeshStandardMaterial({color:0x605b4e,roughness:.95,metalness:.03});
    const matRiver=makeRiverMaterial(T,uMapTime);
    const matForestTiers=[
      makeForestMaterial(T,0x2e583b),
      makeForestMaterial(T,0x3c6844),
      makeForestMaterial(T,0x4d7447)
    ];
    const matRoad=new T.MeshStandardMaterial({
      color:0xc9964f,roughness:.88,metalness:.04,
      polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2
    });
    const matPad=new T.MeshStandardMaterial({color:0x8c987c,roughness:.94,metalness:.0});
    const matRoofSlate=new T.MeshStandardMaterial({color:0x32484d,roughness:.68,metalness:.10});
    const matRoofVermilion=new T.MeshStandardMaterial({color:0x8f392c,roughness:.66,metalness:.10});
    const matRoofRidge=new T.MeshStandardMaterial({color:0xc79a4a,roughness:.48,metalness:.36});
    const matTimber=new T.MeshStandardMaterial({color:0x6d4a31,roughness:.82,metalness:.04});
    const matWallPlaster=new T.MeshStandardMaterial({color:0xded4be,roughness:.88,metalness:.0});
    const matWallTemple=new T.MeshStandardMaterial({color:0x9b3e30,roughness:.84,metalness:.02});
    const matStone=new T.MeshStandardMaterial({color:0xc7beaa,roughness:.86,metalness:.02});
    const matStatue=new T.MeshStandardMaterial({color:0xcfa14b,roughness:.38,metalness:.62});
    const matVehicle=new T.MeshStandardMaterial({color:0x6a4932,roughness:.76,metalness:.08});
    const matFigure=new T.MeshStandardMaterial({color:0x4b5c64,roughness:.84,metalness:.0});
    const matProp=new T.MeshStandardMaterial({color:0x8f7958,roughness:.82,metalness:.06});

    let forestIdx=0, riverIdx=0;
    root.traverse(o=>{
      const path=ancestryOf(o);
      if (/角色\s*·\s*八人可选|角色三视图审查台/.test(path)) {
        o.visible=false;
        return;
      }
      if (!o.isMesh) return;
      const matName=Array.isArray(o.material)?(o.material[0]?.name||''):(o.material?.name||'');
      const role=classifyWorldPart(path,matName);
      if (role==='review') { o.visible=false; return; }
      o.castShadow=role!=='water'&&role!=='road'&&role!=='pad';
      o.receiveShadow=true;

      if (role==='terrain') o.material=matTerrain;
      else if (role==='section') o.material=matSection;
      else if (role==='water') {
        o.material=matRiver;
        if (riverIdx++>0) o.position.y+=0.08;
      }
      else if (role==='forest') o.material=matForestTiers[(forestIdx++)%matForestTiers.length];
      else if (role==='road') { o.material=matRoad; o.position.y+=0.26; }
      else if (role==='pad') o.material=matPad;
      else if (role==='roof') {
        if (/屋脊/.test(path)) o.material=matRoofRidge;
        else if (/少林|武当|峨眉|石灯院/.test(path)) o.material=matRoofVermilion;
        else o.material=matRoofSlate;
      }
      else if (role==='timber') o.material=matTimber;
      else if (role==='wall') o.material=/少林|峨眉|财神/.test(path)?matWallTemple:matWallPlaster;
      else if (role==='stone') o.material=matStone;
      else if (role==='statue') o.material=matStatue;
      else if (role==='vehicle') o.material=matVehicle;
      else if (role==='figure') o.material=matFigure;
      else o.material=matProp;
    });
    // Add serene coastal eastern sea beneath the offshore island anchor (海岛远行)
    const sea=new T.Mesh(new T.PlaneGeometry(340,340).rotateX(-Math.PI/2),matRiver);
    sea.name='relief-eastern-sea';
    sea.position.set(950,-4.2,445);
    sea.receiveShadow=true;
    root.add(sea);
  }

  async function load(){
    if(model||loading)return;const retry=panel.querySelector('[data-relief=retry]');
    retry.hidden=true;status.hidden=false;status.textContent='正在展开青绿山河沙盘…';
    loading=true;
    try{
      if(!renderer){
        renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
        renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
        renderer.outputColorSpace=T.SRGBColorSpace;
        renderer.toneMapping=T.ACESFilmicToneMapping;
        renderer.toneMappingExposure=1.06;
        renderer.shadowMap.enabled=true;
        renderer.shadowMap.type=T.PCFSoftShadowMap;
        renderer.shadowMap.autoUpdate=false;
        stage.prepend(renderer.domElement);
      }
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
      if(!gltf)throw lastError||new Error('山河沙盘资源不可用');
      model=gltf.scene;
      usingWhitebox=loadedAsset===CURRENT_WHITEBOX_ASSET;
      applyQingluMaterials(model);
      for(const pin of pins){
        const anchor=usingWhitebox&&whiteboxAnchor(pin.region);
        if(anchor)pin.at.set(anchor[0],pin.school?elevation(pin.region)+18:14,anchor[1]);
      }
      scene.add(model);
      // Compute tight bounds across visible continent meshes only (excluding hidden review yard)
      bounds=new T.Box3();
      model.updateMatrixWorld(true);
      model.traverse(o=>{
        if(o.isMesh&&o.visible){
          let vis=true,p=o.parent;while(p){if(!p.visible){vis=false;break;}p=p.parent;}
          if(vis)bounds.expandByObject(o);
        }
      });
      if(bounds.isEmpty())bounds.setFromObject(model);
      if(!playerBeacon)playerBeacon=buildPlayerBeacon();
      if(!clouds.length)buildClouds();
      status.hidden=true;
      see(selected,overview,true);
      request();
    }catch{status.textContent='山河沙盘载入失败';retry.hidden=false;}
    finally{loading=false;}
  }

  return {
    open(id){visible=true;lastTs=0;routeSourceKey='';see(id,true,true);load();request();},
    close(){visible=false;drag=null;if(frame)cancelAnimationFrame(frame);frame=0;}
  };
}
