import {approach,elevation,mountainGround,SUMMITS,ridgePath,ridgeMaterial} from './mountain-pass.js';
import {hash2,MOUNTAIN_PROFILES} from './landscape-field.js';
import {scatterForest} from './landscape.js';
import {skiffBedHeight} from './skiff-water.js';
import {WAYSTOPS} from './waystop-data.js';
import {routeEchoSpec,routeEchoSpecs} from './route-echo.js';
// Local coordinates are metres. All northern entrances face the same east–west road.
// The town opens north onto the junction opposite Shaolin.
export const STATIONS=[
 ['kunlun','昆仑',58],['ming','石灯院',59],['kongtong','崆峒',58],['huashan','华山',57],
 ['temple','少林寺',60.2],['wudang','武当',57],['emei','峨眉',57],['beggar','丐帮',54],['escort','平川镖局',30]
].map(([id,name,edge],index)=>({id,name,edge,x:(index-4)*200}));
export const TOWN={id:'town',name:'三四镇',edge:-62,x:0};
export const ROAD_END=-48,TOWN_END=32;
export const SOUTH_STOPS=[TOWN,...Object.entries(WAYSTOPS).map(([id,{name,x}])=>({id,name,x,edge:-36}))];
export const ALL_STOPS=[...STATIONS,...SOUTH_STOPS];
export function station(id){return ALL_STOPS.find(s=>s.id===id);}
export function origin(id){
 const s=station(id);
 return s?[s.x,(s.edge<0?TOWN_END:ROAD_END)-s.edge]:[0,0];
}
export function directions(from,to,x=0){
 const dest=station(to);if(!dest)return '';
 const originX=station(from)?.x??x;
 const fork=to==='town'?station('temple'):dest;
 const along=Math.abs(dest.x-originX)<2.98?'到十字路口':(dest.x>originX?'向东':'向西')+'沿驿道走到「'+fork.name+'」路碑';
 const exit=from==='town'?'过石桥，从北门出镇。':from==='roads'?'':station(from)?.edge<0?'沿来路出北口，走到驿道。':'沿来路出驻地南口，走到驿道。';
 return exit+along+(to==='town'?'，向南回镇。':dest.edge<0?'，向南进'+dest.name+'。':'，向北进驻地。');
}
export function nearestStation(x,stops=STATIONS){
 return stops.reduce((a,b)=>Math.abs(x-a.x)<=Math.abs(x-b.x)?a:b);
}
export function walkingHint(from,to,x,z){
 const dest=station(to);
 if(!dest||from===to)return '';
 if(from==='town')return z>0?'沿长街向北，过石桥出镇':'沿长街向北，从镇门上驿道';
 if(from!=='roads')return station(from)?.edge<0?'沿来路向北出入口，上山间驿道':'沿来路回到驻地南口，上山间驿道';
 const dx=dest.x-x;
 if(Math.abs(dx)<2.98){
  const town=dest===TOWN,end=dest.edge<0?TOWN_END:ROAD_END;
  return (town?'沿南路回三四镇':(dest.edge<0?'沿南路进':'沿北路进')+dest.name)+' · '+Math.ceil(Math.abs(z-end))+' 米';
 }
 if(Math.abs(z)>3.5)return '沿支路向'+(z>0?'北':'南')+'到驿道交叉口 · '+Math.ceil(Math.abs(z))+' 米';
 const fork=dest===TOWN?station('temple'):dest;
 return '沿驿道向'+(dx>0?'东':'西')+'到'+fork.name+'岔口 · '+Math.ceil(Math.abs(dx))+' 米';
}
export function addApproachCollision(b,id){
 const s=station(id);if(!s)return;
 const sign=s.edge<0?-1:1;
 b.at(0,0,0);b.col(5.6,.35,8,0,-.35,s.edge+sign*4);
}
// The mesh and foot queries share the same height samples and triangle diagonal.
const westEdge=STATIONS[0].x-104,eastEdge=STATIONS.at(-1).x+104;
const northEdge=-66,southEdge=66,spacing=2;
const columns=(eastEdge-westEdge)/spacing+1,rows=(southEdge-northEdge)/spacing+1;
let samples;
const riverZ=x=>18+2.5*Math.sin(x*.027)+1.5*Math.sin(x*.061);
function walkableBank(x,z){
 return Math.abs(x)<=STATIONS.at(-1).x+8&&z>ROAD_END+.3&&z<TOWN_END-.3;
}
function bankHeight(x,z){
 const s=STATIONS[Math.max(0,Math.min(STATIONS.length-1,Math.round((x-STATIONS[0].x)/200)))];
 if(z<0)return Math.max(-.24+Math.min(0,z+5)*.075+.045*Math.sin(x*.09+z*.14),mountainGround(x,z,s));
 const d=Math.abs(z-riverZ(x)),bank=Math.min(0,(d-7)*.41);
 const height=-.24+bank+.06*Math.sin(x*.067+z*.16)+.19*Math.sin(x*.037-z*.12)*Math.min(1,z/8);
 // The south bank's decorative skirt extends past the road's walking boundary.
 // Under 双溪渡, lower just that skirt beneath the surveyed bed of the waterway.
 if(z>TOWN_END&&x>WAYSTOPS.sanjiang.x+5&&x<WAYSTOPS.sanjiang.x+71){
  const [sx,sz]=origin('sanjiang');
  return Math.min(height,skiffBedHeight(x-sx,z-sz)-.6);
 }
 return height;
}
function bankSamples(){
 if(!samples){
  samples=new Float32Array(rows*columns);
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++)samples[j*columns+i]=bankHeight(westEdge+i*spacing,northEdge+j*spacing);
 }
 return samples;
}
export function roadFloorAt(x,z){
 if(!walkableBank(x,z))return -Infinity;
 if(z>5&&Math.abs(z-riverZ(x))<4.2)return -Infinity;
 return surfaceAt(x,z);
}
function surfaceAt(x,z){
 const gx=(x-westEdge)/spacing,gz=(z-northEdge)/spacing;
 const i=Math.floor(gx),j=Math.floor(gz),u=gx-i,v=gz-j,k=j*columns+i,h=bankSamples();
 return u+v<=1?h[k]+u*(h[k+1]-h[k])+v*(h[k+columns]-h[k]):
  h[k+columns+1]+(1-u)*(h[k+columns]-h[k+columns+1])+(1-v)*(h[k+1]-h[k+columns+1]);
}
function valleyFloor(b,root){
 const {THREE:T,M}=b,h=bankSamples();
 const geo=new T.PlaneGeometry(eastEdge-westEdge,southEdge-northEdge,columns-1,rows-1);
 geo.rotateX(-Math.PI/2);const pos=geo.attributes.position,palette=new Float32Array(pos.count*3);
 const grass=new T.Color(0x405334),mud=new T.Color(0x8a7e66),stone=new T.Color(),earth=new T.Color(),c=new T.Color(),trail=new T.Color(0x746349),snow=new T.Color(0xdbe2da);
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i),y=h[i],s=nearestStation(x),profile=SUMMITS[s.id];
  pos.setY(i,y);geo.attributes.uv.setXY(i,x/7,-z/7);c.copy(grass);
  if(z>=0){c.lerp(mud,Math.max(0,1-Math.abs(z-riverZ(x))/9));}
  else if(profile){
   const p=ridgePath(s.id,profile.side*(x-s.x)/profile.length);
   const rough=Math.abs((h[i+1]??y)-(h[i-1]??y))*.24+Math.abs((h[i+columns]??y)-(h[i-columns]??y))*.24;
   c.copy(earth.setHex(profile.earth)).lerp(stone.setHex(profile.rock),Math.min(.95,rough+.22));
   if(s.id==='kunlun')c.lerp(snow,Math.max(0,Math.min(.94,(y-10)/9)));
   const d=Math.hypot(x-s.x-p.x,z-p.z);
   if(d<2.7)c.lerp(trail,Math.min(.88,(2.7-d)*.6));
  }
  c.multiplyScalar(1+.04*Math.sin(x*.33+z*.8)+.04*Math.cos(z*.42-x*.26));
  c.toArray(palette,i*3);
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(palette,3));geo.computeVertexNormals();
 const mat=ridgeMaterial(T,M.cliff);
 const bank=new T.Mesh(geo,mat);bank.name='驿道山岭与河谷';bank.receiveShadow=true;root.add(bank);
 for(const station of STATIONS){
  const profile=SUMMITS[station.id];if(!profile)continue;
  const trees=[],biome=MOUNTAIN_PROFILES[station.id];
  for(let i=-19;i<=19;i++)for(let j=0;j<9;j++){
   const dx=4.3*(i+hash2(i,j,profile.seed)*.8),x=station.x+dx,z=-8-4.4*(j+hash2(i,j,profile.seed+1)*.8);
   const path=ridgePath(station.id,profile.side*dx/profile.length),distance=Math.hypot(dx-path.x,z-path.z);
   const y=surfaceAt(x,z);
   if(Math.abs(dx)<8||distance<6.3||(station.id==='kunlun'&&y>10)||
      hash2(i,j,profile.seed+2)>biome.density*.85)continue;
   trees.push({x,y:y-.1,z,size:2.8+hash2(i,j,profile.seed+3)*4,turn:hash2(i,j,profile.seed+4)*6.28,tint:.72+hash2(i,j,profile.seed+5)*.55});
  }
  scatterForest(T,root,station.id+':foothill',biome,trees);
 }
 const verts=[],indices=[],uv=[];const waterLevel=-1.72;
 for(let x=westEdge;x<=eastEdge;x+=spacing){
  const z=riverZ(x),i=verts.length/3;
  // The banks intersect this strip and determine the visible shoreline.
  verts.push(x,waterLevel,z-6,x,waterLevel,z+6);uv.push(x/5,(z-6)/3,x/5,(z+6)/3);
  if(i>0)indices.push(i-2,i-1,i,i,i-1,i+1);
 }
 const channel=new T.BufferGeometry();channel.setAttribute('position',new T.Float32BufferAttribute(verts,3));channel.setAttribute('uv',new T.Float32BufferAttribute(uv,2));channel.setIndex(indices);channel.computeVertexNormals();
 const water=new T.Mesh(channel,M.water);water.name='山麓溪流';water.receiveShadow=true;root.add(water);
}
function footbridge(b,site,road){
 const z=riverZ(site.x),start=z-7,end=z+7;
 road(site.x,(3.5+start)/2,5.6,start-3.5);road(site.x,(TOWN_END+end)/2,5.6,TOWN_END-end);
 b.at(site.x,0,z);
 for(let i=0;i<24;i++)b.B(5.7,.25,14/24-.019,0,-.25,-7+(i+.5)*14/24,b.M.crate,false);
 b.col(5.65,.25,14,0,-.25,0);
 for(const side of [-1,1]){
  const x=side*2.76;
  b.B(.19,.34,14,x,-.48,0,b.M.woodDark,false);
  b.B(.13,.11,14,x,.79,0,b.M.woodDark);b.B(.09,.09,14,x,.4,0,b.M.crate,false);
  for(let i=-6;i<=6;i+=3)b.B(.19,2.8,.19,x,-1.85,i,b.M.woodDark);
 }
}
export function buildHighroad(b,{root,on,card,survey,walkers,riverCase}){
 const {THREE:T,M,at,B,C,col,plaque}=b;
 const span=STATIONS.at(-1).x-STATIONS[0].x;
 const roadMat=M.paving;
 function road(x,z,w,d){
  at(0,0,0);B(w,.52,d,x,-.52,z,roadMat);
 }
 road(0,0,span+10,7);
 for(const s of STATIONS){
  if(!approach(b,s))road(s.x,(ROAD_END-3.5)/2,5.6,-3.5-ROAD_END);
  at(0,0,0);col(5.6,.35,7,s.x,elevation(s.id)-.35,ROAD_END-3.5);
  at(s.x+4.8,0,-5.9);B(.88,.24,.72,0,0,0,M.ashlar);B(.65,2.35,.38,0,.24,0,M.stele);
  plaque(s.name,0,1.56,.23,{h:1.48,vertical:true,bg:'#514637',fg:'#f0dfb5'});
  const west=STATIONS[STATIONS.indexOf(s)-1],east=STATIONS[STATIONS.indexOf(s)+1];
  at(s.x-4.6,0,-5.8);C(.10,.14,2.8,0,0,0,M.woodDark);
  if(west)plaque('← '+west.name,0,2.36,.13,{h:.41,bg:'#48382b'});
  if(east)plaque(east.name+' →',0,1.87,.13,{h:.41,bg:'#48382b'});
 }
 for(const echo of routeEchoSpecs('roads')){
  const [x,z]=echo.anchor,y=roadFloorAt(x,z);
  const group=b.solo(()=>{
   at(x,y,z);B(1.85,.14,.86,0,0,0,M.ashlar,false);
   C(.065,.085,1.22,-.66,.08,0,M.woodDark,false);
   C(.065,.085,1.22,.66,.08,0,M.woodDark,false);
   B(1.34,.09,.46,0,1.02,0,M.crate,false);
   plaque(echo.title,0,1.15,.25,{h:.52,bg:'#504336',fg:'#f3e4bd'});
  });
  group.name='river-route-echo:'+echo.route;
  const sync=()=>{
   const visible=routeEchoSpec('roads',riverCase?.state)?.route===echo.route;
   group.userData.routeEchoVisible=visible;
   for(const child of group.children){
    const base=child.userData.routeEchoScale||child.scale.clone();
    child.scale.copy(visible?base:new T.Vector3(0,0,0));
   }
  };
  group.userData.routeEchoRoute=echo.route;
  for(const child of group.children){child.userData.routeEchoScale=child.scale.clone();child.onBeforeRender=sync;}
  sync();
  on('river:route-echo:'+echo.route,new T.Vector3(x,y+1.15,z),2.8,
   ()=>routeEchoSpec('roads',riverCase?.state)?.route===echo.route?'查看 · '+echo.title:null,
   ()=>{if(routeEchoSpec('roads',riverCase?.state)?.route===echo.route)card(echo.title,'赈茶路线后果',echo.body);});
 }
 for(const site of SOUTH_STOPS){
  footbridge(b,site,road);
  at(0,0,0);col(5.6,.35,7,site.x,-.35,TOWN_END+3.5);
  at(site.x+4.6,0,6,2);B(.18,2,.18,0,0,0,M.woodDark);
  plaque('南 · '+site.name,0,1.76,.15,{h:.44});
 }
 valleyFloor(b,root);
 for(const s of STATIONS){
  const summit=SUMMITS[s.id];if(!summit)continue;
  const p=ridgePath(s.id,1),x=s.x+p.x,y=roadFloorAt(x,p.z);
  at(x,0,p.z);B(.86,.26,.72,0,y-.12,0,M.ashlar);B(.61,1.03,.34,0,y+.14,0,M.stele);
  plaque(summit.name,0,y+.8,.19,{h:.68,vertical:true,bg:'#504c42',fg:'#e9dbb7'});
  const start=ridgePath(s.id,0),trailX=s.x+summit.side*3.7,trailY=roadFloorAt(trailX,start.z);
  at(trailX,trailY,start.z);B(.13,1.45,.13,0,0,0,M.woodDark);
  plaque(summit.name+(summit.side===1?' →':' ←'),0,1.23,.12,{h:.30});
  const text='从'+s.name+'山道的石阶岔出，沿山脊可以一路走到这里。脚下的溪水穿过镇外，木桥通向南岸。';
  on?.('roads:summit:'+s.id,new T.Vector3(x,y+1,p.z),3,'读'+summit.name+'石刻',()=>card(summit.name,s.name+'山道 · '+survey(s.id),text));
 }
 for(let x=STATIONS[0].x+17;x<STATIONS.at(-1).x;x+=42){
  const z=(Math.sin(x*1.17)>0?1:-1)*(11+3*Math.cos(x));
  if(Math.abs(x-nearestStation(x,z>0?SOUTH_STOPS:STATIONS).x)<7)continue;
  if(Math.abs(z-riverZ(x))<5)continue;
  b.pine(x,surfaceAt(x,z)-.09,z,5.6+1.5*Math.sin(x*.13));b.shrub(x+3,bankHeight(x+3,z*.88)-.05,z*.88,1.4);
 }
 for(const s of STATIONS){
  b.pine(s.x-9,surfaceAt(s.x-9,-15)-.04,-15,6.6);b.boulder(s.x+8.7,surfaceAt(s.x+8.7,-12)-.3,-12,1.35);
  b.shrub(s.x+7.6,surfaceAt(s.x+7.6,-10)-.05,-10,1.1);
 }
 // Scenic wayside timber rest pavilions (驿道凉亭) & carved stone mileposts between stations,
 // kept strictly off the 7m road corridor so walking, riding and carriage routes stay untouched.
 for(const px of [-500,-100,100,500]){
  const pz=7.4,py=surfaceAt(px,pz);
  if(Math.abs(pz-riverZ(px))<5.5)continue;
  at(px,py,pz);
  B(4.2,.24,4.2,0,0,0,M.ashlar,false);
  for(const sx of [-1.6,1.6])for(const sz of [-1.6,1.6])C(.09,.11,2.85,sx,.24,sz,M.woodDark,false,8);
  b.roof?.(5.4,5.4,1.5,.45,0,3.15,0);
  B(2.2,.10,.48,0,.64,1.15,M.woodDark,false);
  b.lantern?.(px+2.8,py,pz-2.2);
 }
 for(let mx=STATIONS[0].x+100;mx<STATIONS.at(-1).x;mx+=200){
  const my=surfaceAt(mx,-5.2);
  at(mx,my,-5.2);
  B(.52,.18,.42,0,0,0,M.ashlar,false);
  B(.34,1.25,.22,0,.18,0,M.stele,false);
  b.boulder(mx-2.6,surfaceAt(mx-2.6,-6.8)-.25,-6.8,1.15);
  b.pine(mx+3.4,surfaceAt(mx+3.4,-9.5)-.05,-9.5,6.4);
 }
 // Keep a small stream of travellers on the shared trunk. They stay on the
 // verges so the road remains open, but make the caravan and lamp events
 // visible outside the town as well.
 walkers?.([[-700,4],[-500,-4],[-300,4],[-100,-4],[100,4],[300,-4],[500,4],[700,-4]],8);
 return {id:'roads',name:'山间驿道',spawn:{p:[0,0,22],yaw:0},guide:'北路通各派，南路通城镇、作坊和渡口',
  locate(p){return '山间驿道 · '+nearestStation(p.x,p.z>3.5?SOUTH_STOPS:p.z<-3.5?STATIONS:ALL_STOPS).name+'岔口';}};
}
