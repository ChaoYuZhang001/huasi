import {hash2,noise2,MOUNTAIN_PROFILES} from './landscape-field.js';
import {collisionGrid} from './collision-grid.js';
import {scatterForest} from './landscape.js';
// Elevations are relative to the valley road. Interior coordinates stay local to each court.
const passes={
 temple:[8.4,40,0x6f7863],wudang:[12.6,71,0x637b73],emei:[11.2,58,0x67836c],
 huashan:[15.4,96,0x95958d],kongtong:[13.3,65,0x8c7c66],kunlun:[16.1,104,0x909b9c],ming:[7,48,0x9a7964]
};
export const elevation=id=>passes[id]?.[0]||0;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
export function riseAt(id,z){
 const t=clamp((-z-4)/42),flights=3;
 const flight=Math.min(flights-1,Math.floor(t*flights));
 return elevation(id)*(flight+clamp((t*flights-flight)/.83))/flights;
}
export function approach(b,s){
 const height=elevation(s.id);if(!height)return false;
 const steps=Math.ceil(height/.14),depth=42/steps;
 for(let i=0;i<steps;i++){
  const z=-4-(i+.5)*depth,y=riseAt(s.id,z-depth/2);
  b.at(s.x,0,0);b.B(5.6,.42,depth,0,y-.42,z,b.M.paving);
  if(i%5===0&&i>1)for(const side of [-1,1]){
   b.B(.26,.66,.29,side*2.99,y-.10,z,b.M.ashlar,false);
   b.B(.34,.12,.37,side*2.99,y+.56,z,b.M.ashlar,false);
  }
 }
 b.at(s.x,0,0);b.B(5.6,.42,.5,0,-.42,-3.75,b.M.paving);
 b.B(5.6,.42,2,0,height-.42,-47,b.M.paving);
 return true;
}
// Each uphill fork follows a shoulder of the local massif. The branch has a
// gentle walking grade, with steeper rock and a second crag on its flanks.
export const SUMMITS={
 temple:{name:'松涛岭',side:1,length:60,lift:10,rock:0x565a47,earth:0x253e28,seed:17},
 wudang:{name:'栖霞岭',side:-1,length:57,lift:13,rock:0x58624f,earth:0x1b3928,seed:29},
 emei:{name:'听泉坡',side:1,length:55,lift:9,rock:0x4b6151,earth:0x173923,seed:41},
 huashan:{name:'削壁台',side:-1,length:62,lift:15,rock:0x697371,earth:0x294330,seed:51},
 kongtong:{name:'丹崖坪',side:1,length:52,lift:12,rock:0x8a6c4d,earth:0x49472a,seed:67},
 kunlun:{name:'雪脊',side:1,length:65,lift:16,rock:0xb4c3c3,earth:0x7a8c89,seed:83},
 ming:{name:'赤石梁',side:-1,length:60,lift:10,rock:0x916045,earth:0x61462c,seed:97}
};
export function ridgePath(id,t){
 const s=SUMMITS[id],u=clamp(t);
 return {x:s.side*s.length*u,z:-18-16*u+4*Math.sin(u*5.3),y:riseAt(id,-18)-.2+s.lift*u};
}
export function mountainGround(x,z,station){
 const s=SUMMITS[station.id];if(!s||z>-3)return -2;
 const dx=x-station.x,u=s.side*dx/s.length,p=ridgePath(station.id,u);
 const ramp=1-smooth((Math.abs(dx)-6)/50);
 let ground=-2+ramp*(2+riseAt(station.id,z)-.58);
 const dz=Math.abs(z-p.z),beyond=Math.max(0,Math.abs(dx)-s.length);
 const aboveFoot=smooth((u-.025)/.18);
 const trail=p.y-.32*Math.max(0,dz-2.1)-.6*beyond;
 const folds=noise2(dx*.084,z*.071,s.seed)*2+noise2(dx*.26,z*.23,s.seed)*.65;
 const detail=folds*smooth((dz-2.5)/11);
 const shoulder=trail+detail;
 ground+=Math.max(0,shoulder-ground)*aboveFoot*smooth((-z-4)/8);
 const spurX=dx+s.side*(28+s.seed%12),spurZ=z+35+s.seed%7;
 const fang=(elevation(station.id)+s.lift*.7)*(1-Math.hypot(spurX/22,spurZ/15))+folds;
 return Math.max(ground,fang*smooth((-z-5)/12)-1.2);
}
// Modulate the local biome colour with two scales of real rock grain. Using
// luminance keeps a snow slope white even when the underlying scan is brown.
export function ridgeMaterial(T,source){
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.97});
 material.onBeforeCompile=shader=>{
  shader.uniforms.terrainScan={get value(){return source.map;}};
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 ridgePos;varying vec3 ridgeNormal;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nridgePos=position;ridgeNormal=normal;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D terrainScan;varying vec3 ridgePos;varying vec3 ridgeNormal;')
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec3 w=pow(abs(normalize(ridgeNormal)),vec3(4.));w/=max(dot(w,vec3(1.)),.001);
    vec3 px=texture2D(terrainScan,ridgePos.yz*.14).rgb;
    vec3 py=texture2D(terrainScan,ridgePos.xz*.14).rgb;
    vec3 pz=texture2D(terrainScan,ridgePos.xy*.14).rgb;
    float fine=dot(px*w.x+py*w.y+pz*w.z,vec3(.21,.72,.07));
    float broad=texture2D(terrainScan,ridgePos.xz*.029+ridgePos.y*.011).g;
    float strata=sin(ridgePos.y*1.11+sin(ridgePos.x*.14+ridgePos.z*.08)*1.8);
    diffuseColor.rgb*=1.+.12*strata*(1.-abs(normalize(ridgeNormal).y));
    diffuseColor.rgb*=.56+sqrt(fine)*.8+sqrt(broad)*.36;`);
 };
 return material;
}
export function mountRange(T,root,id,source,courts=[],colliders=[]){
 const pass=passes[id];if(!pass)return;
 const s=SUMMITS[id],profile=MOUNTAIN_PROFILES[id],[,height]=pass;
 // Terrace builders use the same foundation boxes for the scene and collision.
 // Use these actual footprints and keep every existing lower stair and walkway clear.
 const terraces=[...courts.map(c=>({...c,y:0}))];
 for(const c of colliders){
  const width=c.x1-c.x0,depth=c.z1-c.z0;
  if(c.y0>=-3||c.y1<-.55||c.y1>18||width<6||depth<6||width>152||depth>175)continue;
  terraces.push({x:(c.x0+c.x1)*.5,z:(c.z0+c.z1)*.5,width,depth,y:c.y1});
 }
 const lowerFloors=collisionGrid(colliders.filter(c=>c.y1>=-.55&&c.y1<=18&&c.x1-c.x0>.8&&c.z1-c.z0>.4));
 const geo=new T.PlaneGeometry(288,268,144,134);geo.rotateX(-Math.PI/2);geo.translate(0,0,-67);
 const p=geo.attributes.position,colors=[],stone=new T.Color(s.rock),earth=new T.Color(s.earth),snow=new T.Color(0xe2e9e6),col=new T.Color();
 // Leave the central courts and their bridges clear. Side massifs and a rear
 // saddle meet the existing distant terrain below the outer edge of the mesh.
 function heightAt(x,z){
  const dx=Math.abs(x),jitter=noise2(x*.034,z*.030,s.seed);
  const foot= -1.2 - 3.6*(1+jitter)-2*noise2(x*.088,z*.071,s.seed+1);
  const front=smooth((z-45)/22),saddle=smooth((-z-115)/54);
  const wing=smooth((dx-(id==='kongtong'?85:64))/40);
  const crest=.35+.65*smooth((.48+.36*Math.sin(z*.038+x*.019+s.seed)+.34*jitter));
  const cut=Math.max(0,1-Math.abs(noise2(x*.055,z*.048,s.seed+5)));
  const rock=id==='huashan'||id==='kunlun'?crest**1.65*(.6+.4*cut):id==='kongtong'||id==='ming'?Math.min(1,crest*1.38)*(.89+.11*cut):crest*(.76+.24*cut);
  const fade=(1-smooth((dx-119)/25))*(1-smooth((-z-175)/26));
  const ledge=smooth((59-z)/13)*smooth((24-dx)/11)*smooth((z-20)/16);
  const surface=foot*(1-ledge)-.38*ledge;
  const folds=noise2(x*.12+z*.018,z*.077,s.seed+17)*2.3+noise2(x*.21,z*.235,s.seed+31)*.82;
  let result=surface+(height*rock+folds)*Math.max(wing,saddle)*fade*(1-front)-front*(elevation(id)+6)*smooth((dx-4)/25);
  // Feather soil around the real gate-court footprints, including their corners.
  // The terrace retains a visible stone lip while the footing meets the slope.
  for(const c of terraces){
   const outside=Math.hypot(Math.max(0,Math.abs(x-c.x)-c.width*.5),Math.max(0,Math.abs(z-c.z)-c.depth*.5));
   const apron=c.y-.38-Math.max(0,outside-.85)*(.36+jitter*.15);
   result=Math.max(result,apron);
  }
  if(result>-.4){
   for(const floor of lowerFloors(x,z,.4)){
    if(x>=floor.x0-1.7&&x<=floor.x1+1.7&&z>=floor.z0-1.7&&z<=floor.z1+1.7)
     result=Math.min(result,floor.y1-.52);
   }
  }
  // Sink the outermost ring beneath the common basin, including the front
  // edge beyond the gate courts. The player never sees a cut hillside.
  const rim=Math.max(smooth((z-57)/10),smooth((dx-129)/15),smooth((-z-184)/17));
  return result+(-32-result)*rim;
 }
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i),y=heightAt(x,z),patch=noise2(x*.045,z*.042,s.seed);
  p.setY(i,y);col.copy(earth).lerp(stone,clamp(.18+Math.abs(heightAt(x+1,z)-y)*.29+Math.abs(heightAt(x,z+1)-y)*.29+patch*.19));
  if(id==='kunlun')col.lerp(snow,.22+.76*smooth((y+4+patch*9)/34));
  col.multiplyScalar(.9+patch*.09);colors.push(col.r,col.g,col.b);
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
 const m=new T.Mesh(geo,ridgeMaterial(T,source));m.name='山门所在山脉';m.receiveShadow=true;root.add(m);
 const trees=[];
 for(let i=-24;i<24;i++)for(let j=-31;j<7;j++){
  const x=i*5+hash2(i,j,s.seed)*4,z=j*5+hash2(i,j,s.seed+1)*4;
  const courtyardEdge=courts.some(c=>{const d=Math.hypot(Math.max(0,Math.abs(x-c.x)-c.width*.5),Math.max(0,Math.abs(z-c.z)-c.depth*.5));return d>2&&d<16;});
  const gateGrove=courtyardEdge&&Math.abs(x)>22&&z>33&&z<61&&!courts.some(c=>Math.abs(x-c.x)<c.width*.5+1.7&&Math.abs(z-c.z)<c.depth*.5+1.7);
  if(!gateGrove&&Math.abs(x)<(id==='kongtong'?85:65)&&z>-133)continue;
  const y=heightAt(x,z);
  if((y< -1&&!gateGrove)||Math.abs(heightAt(x+2,z)-y)>4.1||Math.abs(heightAt(x,z+2)-y)>4.1||
   hash2(i,j,s.seed+3)>Math.min(.92,profile.density*1.55)||id==='kunlun'&&y>25)continue;
  trees.push({x,y:y-.15,z,turn:hash2(i,j,s.seed+4)*6.28,size:3+hash2(i,j,s.seed+5)*5,tint:.76+hash2(i,j,s.seed+6)*.36});
 }
 scatterForest(T,root,id+':near',profile,trees);
}
