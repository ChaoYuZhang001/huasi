// A reversible atmospheric layer for the hybrid HD-2D presentation profile.
// These sprites are scenery only: they never enter collision, interaction or
// region roots, and the real 3D scene remains in front of them through depth
// testing.

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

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

function ridgeTexture(T){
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
    ridge(310,110,1.2,'#718272','#435b4e',.42);
    ridge(370,145,3.5,'#4f6955','#314c40',.57);
    ridge(445,95,5.8,'#2e493d','#213a31',.7);
    // A few hand-painted roof silhouettes make the far skyline readable as
    // inhabited mountain country without pretending to be an interactable
    // landmark.
    g.globalAlpha=.55;g.fillStyle='#1d3028';g.strokeStyle='#17271f';g.lineWidth=3;
    for(const [x,y,s] of [[116,356,1],[275,327,.8],[458,361,1.15],[702,334,.9],[864,366,.72]]){
      g.fillRect(x,y,s*38,s*22);g.beginPath();g.moveTo(x-8*s,y);g.lineTo(x+19*s,y-18*s);g.lineTo(x+46*s,y);g.closePath();g.fill();g.stroke();
    }
    g.globalAlpha=1;
  });
}

function gateTexture(T){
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
    g.globalAlpha=.8;g.fillStyle='#f0d58a';g.font='bold 28px serif';g.textAlign='center';g.fillText('山门',512,286);g.globalAlpha=1;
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
  town:{ridge:0xf3e4b9,gate:0xffe8ae,lantern:0xffc477},
  roads:{ridge:0xe4d4a3,gate:0xffd994,lantern:0xffb96c},
  huashan:{ridge:0xd6e0d6,gate:0xffd2a0,lantern:0xffb46e},
  kunlun:{ridge:0xc4d7df,gate:0xc7e0e2,lantern:0xb7d9da},
  kongtong:{ridge:0xe0c595,gate:0xffd293,lantern:0xffb85f},
  ming:{ridge:0xe2bd86,gate:0xffd08e,lantern:0xffb25b},
  wudang:{ridge:0xc8d8c0,gate:0xf5d3a2,lantern:0xffbf71},
  emei:{ridge:0xcadbbd,gate:0xffd4a0,lantern:0xffbd70}
};

export function createHd2dLandmarks(T,scene,camera,{style=()=> '3d',state=()=> 'menu',region=()=> 'town'}={}){
  const root=new T.Group();root.name='sansi-hd2d-landmarks';root.visible=false;scene.add(root);
  const ridge=new T.Sprite(new T.SpriteMaterial({map:ridgeTexture(T),transparent:true,opacity:.78,depthWrite:false,depthTest:true,fog:false}));
  const gate=new T.Sprite(new T.SpriteMaterial({map:gateTexture(T),transparent:true,opacity:.42,depthWrite:false,depthTest:true,fog:false}));
  const lanterns=[-1,0,1].map(()=>new T.Sprite(new T.SpriteMaterial({map:lanternTexture(T),transparent:true,opacity:.34,depthWrite:false,depthTest:true,fog:false})));
  ridge.renderOrder=-12;gate.renderOrder=-11;lanterns.forEach(sprite=>{sprite.renderOrder=-10;root.add(sprite);});root.add(ridge,gate);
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
    const colors=palette[currentRegion]||palette.town;
    ridge.position.set(horizontal.x*520,42,horizontal.z*520);ridge.scale.set(900,270,1);ridge.material.color.setHex(colors.ridge);
    gate.position.set(horizontal.x*270,3,horizontal.z*270);gate.scale.set(170,108,1);gate.material.color.setHex(colors.gate);
    const offsets=[-94,0,94];for(let i=0;i<lanterns.length;i++){const sprite=lanterns[i],side=new T.Vector3(-horizontal.z,0,horizontal.x);sprite.position.set(horizontal.x*218+side.x*offsets[i],15,horizontal.z*218+side.z*offsets[i]);sprite.scale.set(34,52,1);sprite.material.color.setHex(colors.lantern);}
  }
  function snapshot(){return {visible:root.visible,style:lastStyle,region:lastRegion,count:5};}
  function dispose(){root.removeFromParent();for(const sprite of [ridge,gate,...lanterns]){sprite.material.map?.dispose?.();sprite.material.dispose();}}
  return{root,update,snapshot,dispose};
}
