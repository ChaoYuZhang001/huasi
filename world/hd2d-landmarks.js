// A reversible atmospheric layer for the hybrid HD-2D presentation profile.
// These sprites are scenery only: they never enter collision, interaction or
// region roots, and the real 3D scene remains in front of them through depth
// testing.

function texture(T,paint){
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=512;
  const g=canvas.getContext('2d');
  paint(g,canvas.width,canvas.height);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function ridgeTexture(T,profile='forest'){
  return texture(T,(g,w,h)=>{
    const haze=g.createLinearGradient(0,0,0,h);
    haze.addColorStop(0,'rgba(246,238,208,0)');
    haze.addColorStop(.52,'rgba(246,238,208,.08)');
    haze.addColorStop(1,'rgba(29,55,45,.28)');
    g.fillStyle=haze;g.fillRect(0,0,w,h);
    const ridge=(base,amp,phase,fill,stroke,alpha)=>{
      g.beginPath();g.moveTo(0,h);
      for(let x=0;x<=w;x+=16){
        const u=x/w;
        const y=base-amp*(.5+.5*Math.sin(u*8.2+phase))
          -amp*.38*(.5+.5*Math.sin(u*19.7-phase*.7))
          -amp*.15*(.5+.5*Math.sin(u*43+phase*1.3));
        g.lineTo(x,y);
      }
      g.lineTo(w,h);g.closePath();
      g.globalAlpha=alpha;g.fillStyle=fill;g.fill();
      g.globalAlpha=Math.min(1,alpha+.12);g.strokeStyle=stroke;g.lineWidth=2;g.stroke();
      g.globalAlpha=1;
    };
    const shape=profile==='mesa'?'mesa':profile==='water'?'water':profile==='snow'?'snow':'forest';
    if(shape==='mesa'){
      ridge(312,92,1.2,'#a68259','#66563e',.45);ridge(372,118,3.5,'#876b4e','#594936',.58);ridge(448,82,5.8,'#624d3d','#44372d',.72);
      g.globalAlpha=.4;g.fillStyle='#d4c29d';for(const [x,y,ww] of [[120,305,105],[410,327,142],[748,292,118]]){g.fillRect(x,y,ww,5);g.fillRect(x+10,y+8,ww-20,3);}g.globalAlpha=1;
    }else if(shape==='water'){
      ridge(334,72,1.2,'#739296','#4e7072',.4);ridge(386,85,3.5,'#55787b','#3c5e62',.52);ridge(458,54,5.8,'#3e6267','#2d4c52',.68);
      const water=g.createLinearGradient(0,380,0,h);water.addColorStop(0,'rgba(154,197,192,.24)');water.addColorStop(1,'rgba(45,94,99,.45)');g.fillStyle=water;g.fillRect(0,390,w,h-390);g.globalAlpha=.35;g.strokeStyle='#c1ded6';g.lineWidth=3;for(let y=407;y<485;y+=22){g.beginPath();g.moveTo(0,y);g.quadraticCurveTo(w*.25,y-8,w*.5,y);g.quadraticCurveTo(w*.75,y+8,w,y);g.stroke();}g.globalAlpha=1;
    }else{
      ridge(310,110,1.2,profile==='snow'?'#8196a0':'#718272',profile==='snow'?'#586d78':'#435b4e',.42);
      ridge(370,145,3.5,profile==='snow'?'#647b86':'#4f6955',profile==='snow'?'#435a67':'#314c40',.57);
      ridge(445,95,5.8,profile==='snow'?'#46606e':'#2e493d',profile==='snow'?'#304c5b':'#213a31',.7);
    }
    if(shape==='snow'){
      g.globalAlpha=.85;g.strokeStyle='#edf0e5';g.lineWidth=8;g.lineCap='round';for(const [x,y,ww] of [[115,287,110],[410,303,145],[730,279,120]]){g.beginPath();g.moveTo(x,y);g.lineTo(x+ww*.45,y-10);g.lineTo(x+ww,y+1);g.stroke();}g.globalAlpha=1;
    }
    // A few hand-painted roof silhouettes make the far skyline readable as
    // inhabited mountain country without pretending to be an interactable
    // landmark.
    g.globalAlpha=.55;g.fillStyle='#1d3028';g.strokeStyle='#17271f';g.lineWidth=3;
    const roofs=shape==='water'?[[116,383,1],[275,370,.8],[458,386,1.15],[702,374,.9],[864,389,.72]]:[[116,356,1],[275,327,.8],[458,361,1.15],[702,334,.9],[864,366,.72]];
    for(const [x,y,s] of roofs){
      g.fillRect(x,y,s*38,s*22);g.beginPath();g.moveTo(x-8*s,y);g.lineTo(x+19*s,y-18*s);g.lineTo(x+46*s,y);g.closePath();g.fill();g.stroke();
    }
    g.globalAlpha=1;
  });
}

function gateTexture(T,label='山门'){
  return texture(T,(g,w,h)=>{
    const glow=g.createRadialGradient(w*.5,h*.62,2,w*.5,h*.62,150);
    glow.addColorStop(0,'rgba(246,191,91,.32)');glow.addColorStop(1,'rgba(246,191,91,0)');
    g.fillStyle=glow;g.fillRect(0,0,w,h);
    g.fillStyle='#1d2d26';g.strokeStyle='#17231e';g.lineWidth=5;
    g.fillRect(170,210,684,148);g.fillRect(225,166,82,192);g.fillRect(717,166,82,192);
    g.beginPath();g.moveTo(110,210);g.lineTo(240,120);g.lineTo(784,120);g.lineTo(914,210);g.closePath();g.fill();g.stroke();
    g.beginPath();g.moveTo(160,170);g.lineTo(272,96);g.lineTo(752,96);g.lineTo(864,170);g.closePath();g.fill();g.stroke();
    g.fillStyle='rgba(231,174,71,.82)';g.fillRect(280,222,464,8);g.fillRect(310,250,404,5);
    for(const x of [246,778]){g.fillStyle='rgba(246,165,64,.96)';g.beginPath();g.arc(x,236,15,0,Math.PI*2);g.fill();g.fillStyle='rgba(255,226,146,.55)';g.beginPath();g.arc(x-4,231,6,0,Math.PI*2);g.fill();}
    g.globalAlpha=.8;g.fillStyle='#f0d58a';g.font='bold 28px serif';g.textAlign='center';g.fillText(label,512,286);g.globalAlpha=1;
  });
}

function lanternTexture(T){
  return texture(T,(g,w,h)=>{
    const glow=g.createRadialGradient(w/2,h/2,4,w/2,h/2,190);
    glow.addColorStop(0,'rgba(255,218,130,.8)');glow.addColorStop(.25,'rgba(237,133,52,.38)');glow.addColorStop(1,'rgba(237,133,52,0)');
    g.fillStyle=glow;g.fillRect(0,0,w,h);
    g.fillStyle='#b53b24';g.fillRect(94,92,68,98);g.fillStyle='#f8c76b';g.fillRect(102,104,52,74);
    g.strokeStyle='#7d291e';g.lineWidth=5;g.strokeRect(94,92,68,98);g.beginPath();g.moveTo(128,60);g.lineTo(128,92);g.moveTo(128,190);g.lineTo(128,228);g.stroke();
  });
}

const palette={
  town:{profile:'forest',label:'三四镇',ridge:0xf3e4b9,gate:0xffe8ae,lantern:0xffc477},
  temple:{profile:'forest',label:'少林',ridge:0xd0d8be,gate:0xffd596,lantern:0xffb86a},
  roads:{profile:'forest',label:'驿道',ridge:0xe4d4a3,gate:0xffd994,lantern:0xffb96c},
  huashan:{profile:'forest',label:'华山',ridge:0xd6e0d6,gate:0xffd2a0,lantern:0xffb46e},
  kunlun:{profile:'snow',label:'昆仑',ridge:0xc4d7df,gate:0xc7e0e2,lantern:0xb7d9da},
  kongtong:{profile:'mesa',label:'崆峒',ridge:0xe0c595,gate:0xffd293,lantern:0xffb85f},
  ming:{profile:'mesa',label:'石灯院',ridge:0xe2bd86,gate:0xffd08e,lantern:0xffb25b},
  wudang:{profile:'forest',label:'武当',ridge:0xc8d8c0,gate:0xf5d3a2,lantern:0xffbf71},
  emei:{profile:'forest',label:'峨眉',ridge:0xcadbbd,gate:0xffd4a0,lantern:0xffbd70},
  beggar:{profile:'water',label:'丐帮',ridge:0xb7d0c5,gate:0xffc48c,lantern:0xffad63},
  sanjiang:{profile:'water',label:'双溪渡',ridge:0xaed0cc,gate:0xffcf86,lantern:0xffb56c},
  whale:{profile:'water',label:'海门',ridge:0x9fc8cf,gate:0xffd28f,lantern:0xffb870},
  islands:{profile:'water',label:'海岛',ridge:0x9fc8cf,gate:0xffd28f,lantern:0xffb870}
};

export function createHd2dLandmarks(T,scene,camera,{style=()=> '3d',state=()=> 'menu',region=()=> 'town'}={}){
  const root=new T.Group();root.name='sansi-hd2d-landmarks';root.visible=false;scene.add(root);
  const cache=new Map();
  const assets=id=>{
    const key=palette[id]?id:'town';if(cache.has(key))return cache.get(key);
    const p=palette[key]||palette.town,a={ridge:ridgeTexture(T,p.profile),gate:gateTexture(T,p.label),lantern:lanternTexture(T)};cache.set(key,a);return a;
  };
  const initial=assets('town');
  const farRidge=new T.Sprite(new T.SpriteMaterial({map:initial.ridge,transparent:true,opacity:.28,depthWrite:false,depthTest:true,fog:false}));
  const ridge=new T.Sprite(new T.SpriteMaterial({map:initial.ridge,transparent:true,opacity:.78,depthWrite:false,depthTest:true,fog:false}));
  const gate=new T.Sprite(new T.SpriteMaterial({map:initial.gate,transparent:true,opacity:.42,depthWrite:false,depthTest:true,fog:false}));
  const lanterns=[-1,0,1].map(()=>new T.Sprite(new T.SpriteMaterial({map:initial.lantern,transparent:true,opacity:.34,depthWrite:false,depthTest:true,fog:false})));
  farRidge.renderOrder=-13;ridge.renderOrder=-12;gate.renderOrder=-11;lanterns.forEach(sprite=>{sprite.renderOrder=-10;root.add(sprite);});root.add(farRidge,ridge,gate);
  const forward=new T.Vector3(),horizontal=new T.Vector3();
  let lastStyle='3d',lastRegion='town',lastVisible=false;
  function update(){
    const currentStyle=style()==='hd2d'?'hd2d':'3d',currentState=state(),currentRegion=String(region()||'town');
    const visible=currentStyle==='hd2d'&&currentState==='play';
    lastStyle=currentStyle;lastRegion=currentRegion;
    if(visible!==lastVisible){root.visible=visible;lastVisible=visible;}
    if(!visible)return;
    camera.getWorldDirection(forward);horizontal.set(forward.x,0,forward.z);
    if(horizontal.lengthSq()<.001)horizontal.set(0,0,-1);else horizontal.normalize();
    root.position.copy(camera.position);
    const colors=palette[currentRegion]||palette.town,art=assets(currentRegion);
    if(farRidge.material.map!==art.ridge)farRidge.material.map=art.ridge,farRidge.material.needsUpdate=true;
    if(ridge.material.map!==art.ridge)ridge.material.map=art.ridge,ridge.material.needsUpdate=true;
    if(gate.material.map!==art.gate)gate.material.map=art.gate,gate.material.needsUpdate=true;
    for(const sprite of lanterns)if(sprite.material.map!==art.lantern)sprite.material.map=art.lantern,sprite.material.needsUpdate=true;
    farRidge.position.set(horizontal.x*730,58,horizontal.z*730);farRidge.scale.set(1160,330,1);farRidge.material.color.setHex(colors.ridge);
    ridge.position.set(horizontal.x*520,42,horizontal.z*520);ridge.scale.set(900,270,1);ridge.material.color.setHex(colors.ridge);
    gate.position.set(horizontal.x*270,3,horizontal.z*270);gate.scale.set(170,108,1);gate.material.color.setHex(colors.gate);
    const offsets=[-94,0,94];for(let i=0;i<lanterns.length;i++){const sprite=lanterns[i],side=new T.Vector3(-horizontal.z,0,horizontal.x);sprite.position.set(horizontal.x*218+side.x*offsets[i],15,horizontal.z*218+side.z*offsets[i]);sprite.scale.set(34,52,1);sprite.material.color.setHex(colors.lantern);}
  }
  function snapshot(){const p=palette[lastRegion]||palette.town;return {visible:root.visible,style:lastStyle,region:lastRegion,profile:p.profile,label:p.label,count:6};}
  function dispose(){root.removeFromParent();const maps=new Set();for(const a of cache.values())for(const map of Object.values(a))maps.add(map);for(const map of maps)map.dispose?.();for(const sprite of [farRidge,ridge,gate,...lanterns])sprite.material.dispose();}
  return{root,update,snapshot,dispose};
}
