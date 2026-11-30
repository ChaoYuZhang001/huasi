// Region-owned surfaces. No temple material or source texture is mutated.
const canvases=new Map();

function valueNoise2D(x,y,period,seed){
  const xi=((Math.floor(x)%period)+period)%period, yi=((Math.floor(y)%period)+period)%period;
  const x1=(xi+1)%period, y1=(yi+1)%period;
  const fx=x-Math.floor(x), fy=y-Math.floor(y);
  const ux=fx*fx*(3-2*fx), uy=fy*fy*(3-2*fy);
  const h=(a,b)=>{
    let n=Math.imul(a,374761393)+Math.imul(b,668265263)+Math.imul(seed,1442695041);
    n=(n^(n>>>13))*1274126177;
    return ((n^(n>>>16))>>>0)/4294967296;
  };
  const a=h(xi,yi), b=h(x1,yi), c=h(xi,y1), d=h(x1,y1);
  return (a+(b-a)*ux)+((c+(d-c)*ux)-(a+(b-a)*ux))*uy;
}

function buildSurfaceTextures(kind){
  if(canvases.has(kind))return canvases.get(kind);
  const size=256;
  const c=document.createElement('canvas');c.width=c.height=size;
  const g=c.getContext('2d'),im=g.createImageData(size,size);
  const nCanvas=document.createElement('canvas');nCanvas.width=nCanvas.height=size;
  const ng=nCanvas.getContext('2d'),nIm=ng.createImageData(size,size);
  const height=new Float32Array(size*size);

  let seed=kind==='wood'?4917:8231;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return(seed>>>0)/4294967296;};
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const idx=y*size+x, p=idx*4, n=random()-.5;
    if(kind==='wood'){
      const warp=valueNoise2D(x/32,y/64,8,19)*2.4;
      const grain=Math.sin(x*.62+warp)+Math.sin(x*1.55+y*.02)*.55;
      const v=grain*3.5+n*9;
      height[idx]=.5+grain*.16+n*.14;
      im.data[p]=Math.max(0,Math.min(255,104+v));
      im.data[p+1]=Math.max(0,Math.min(255,81+v*.88));
      im.data[p+2]=Math.max(0,Math.min(255,58+v*.65));
      im.data[p+3]=255;
    }else{
      // Seamless multi-octave isotropic Chinese meadow/moss earth (zero horizontal striping).
      const f1=valueNoise2D(x/64,y/64,4,101);
      const f2=valueNoise2D(x/32,y/32,8,211);
      const f3=valueNoise2D(x/16,y/16,16,307);
      const f4=valueNoise2D(x/8,y/8,32,409);
      const fbm=f1*.42+f2*.28+f3*.18+f4*.12;
      const clover=Math.max(0,f3-.58)*2.2;
      const earth=Math.max(0,.42-f1)*1.7;
      const blade=(f4-.5)*20+n*16;
      const r=72+fbm*22+earth*32-clover*10+blade*.75;
      const gr=88+fbm*28-earth*6+clover*16+blade*.95;
      const b=52+fbm*14+earth*10-clover*8+blade*.5;
      height[idx]=.5+(f3-.5)*.28+(f4-.5)*.32+n*.22;
      im.data[p]=Math.max(0,Math.min(255,r));
      im.data[p+1]=Math.max(0,Math.min(255,gr));
      im.data[p+2]=Math.max(0,Math.min(255,b));
      im.data[p+3]=255;
    }
  }
  g.putImageData(im,0,0);

  const strength=kind==='wood'?1.4:2.4;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const xm=(x+size-1)%size, xp=(x+1)%size, ym=(y+size-1)%size, yp=(y+1)%size;
    const gx=(height[y*size+xp]-height[y*size+xm])*strength;
    const gy=(height[yp*size+x]-height[ym*size+x])*strength;
    const inv=1/Math.hypot(gx,gy,1);
    const p=(y*size+x)*4;
    nIm.data[p]=Math.round((-gx*inv*.5+.5)*255);
    nIm.data[p+1]=Math.round((gy*inv*.5+.5)*255);
    nIm.data[p+2]=Math.round((inv*.5+.5)*255);
    nIm.data[p+3]=255;
  }
  ng.putImageData(nIm,0,0);

  const pair={color:c,normal:nCanvas};
  canvases.set(kind,pair);
  return pair;
}

export function townSurfaces(THREE,M) {
  function makePair(kind){
    const {color,normal}=buildSurfaceTextures(kind);
    const map=new THREE.CanvasTexture(color);map.colorSpace=THREE.SRGBColorSpace;
    map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=8;
    const normalMap=new THREE.CanvasTexture(normal);normalMap.colorSpace=THREE.NoColorSpace;
    normalMap.wrapS=normalMap.wrapT=THREE.RepeatWrapping;normalMap.anisotropy=4;
    return {map,normalMap};
  }
  const wTex=makePair('wood'), sTex=makePair('soil');
  const wood=new THREE.MeshStandardMaterial({map:wTex.map,normalMap:wTex.normalMap,normalScale:new THREE.Vector2(.45,.45),roughness:.92});
  wood.userData.s=1.8;
  const soil=new THREE.MeshStandardMaterial({map:sTex.map,normalMap:sTex.normalMap,normalScale:new THREE.Vector2(.62,.62),roughness:.98});
  soil.userData.s=6.5;
  // Break large-area repetition with subtle world-space botanical macro color modulation.
  soil.onBeforeCompile=shader=>{
    shader.vertexShader=`varying vec3 vSoilWp;\n`+shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>\nvSoilWp=(modelMatrix*vec4(transformed,1.0)).xyz;`);
    shader.fragmentShader=`varying vec3 vSoilWp;
      float sHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float sNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(sHash(i),sHash(i+vec2(1.,0.)),f.x),mix(sHash(i+vec2(0.,1.)),sHash(i+vec2(1.,1.)),f.x),f.y);}\n`+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float m1=sNoise(vSoilWp.xz*0.065);
        float m2=sNoise(vSoilWp.xz*0.21+vec2(5.3,2.7));
        float dry=smoothstep(0.55,0.88,m1);
        vec3 warmHerb=diffuseColor.rgb*vec3(1.12,1.04,0.86);
        vec3 lushMoss=diffuseColor.rgb*vec3(0.86,0.98,0.84);
        diffuseColor.rgb=mix(lushMoss,warmHerb,dry)*(0.90+0.18*m2);`);
  };
  soil.customProgramCacheKey=()=>'sansi-meadow-soil-v2';

  const stone=M.paving.clone();stone.color.setHex(0xb3b1a5);stone.roughness=1;
  const cloth=M.sack.clone();cloth.side=THREE.DoubleSide;
  return{wood,soil,stone,cloth,
    // Real stone scans load asynchronously after the first frame. Travelling
    // early must receive the same final maps as travelling after they load.
    sync(){let changed=false;for(const key of ['map','normalMap','roughnessMap'])if(stone[key]!==M.paving[key]){stone[key]=M.paving[key];changed=true;}
      if(changed){stone.normalScale.copy(M.paving.normalScale);stone.needsUpdate=true;}}
  };
}
