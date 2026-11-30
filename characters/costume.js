import {contour} from './wardrobe.js';

export {travellers,travellerStyle} from './travellers.js';

export function roleOf(o){
 if(o.player)return o.style;
 const n=o.role||'';
 if(/云生|僧/.test(n))return 'monk';
 if(/温如|药|医/.test(n))return 'medic';
 if(/茶|厨|灶|粥|沈姨/.test(n))return 'kitchen';
 if(/小满|木匠|铁匠|修具|船坞/.test(n))return 'craft';
 if(/船|渡|脚夫|挑担|盐户|艄公/.test(n))return 'porter';
 if(/书|阿简|账|听证/.test(n))return 'scribe';
 if(/镖|护送|郑七|拳|护/.test(n))return 'escort';
 return o.school==='temple'?'monk':o.school||(o.bag?'porter':'traveller');
}

export function dressCostume(T,part,merge,material,f,o){
 const role=roleOf(o);if(!role||role==='lu'||role==='lin')return;
 f.costumeGeometry=[];
 if(o.player){
  const swatches={zhou:0x879886,xu:0xab8b70,cheng:0x8b9dae,song:0xa4b28b,shen:0x9e929b,gu:0x8ba8b0};
  const swatch=swatches[role];
  if(swatch){
   const tint=new T.Color(swatch);
   for(const piece of [f.upper.children[0],f.armL.children[0],f.armR.children[0],f.elbL.children[0],f.elbR.children[0]]){
    const colors=piece.geometry.attributes.color;
    for(let i=0;i<colors.count;i++)if(colors.getX(i)>.98&&colors.getY(i)>.98&&colors.getZ(i)>.98)colors.setXYZ(i,tint.r,tint.g,tint.b);
   }
  }
 }
 const chest=[],head=[],ink=0x343735,linen=0xd0bb94,rope=0x9c7c51,leather=0x644631;
 const add=(geo,c,x=0,y=0,z=0,dest=chest,scale=[1,1,1],rot=[0,0,0])=>dest.push(part(geo,c,x,y,z,...scale,...rot));
 function line(points,r,c,dest=chest){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  add(new T.TubeGeometry(path,Math.max(8,points.length*3),r,6),c,0,0,0,dest);
 }
 function panel(rows,c,from=-Math.PI,to=Math.PI,dest=chest){
  const cols=40,v=[],uv=[],ix=[];
  for(let j=0;j<rows.length;j++)for(let i=0;i<=cols;i++){
   const [y,w,d,z=0,fall=0]=rows[j],u=i/cols,a=from+(to-from)*u;
   const ripple=1+.021*Math.cos(9*a+j*.12);
   v.push(Math.sin(a)*w*ripple,y+fall*(1-Math.cos(a))*.5,z+Math.cos(a)*d*ripple);
   uv.push(u,j/(rows.length-1));
   if(j&&i){const k=j*(cols+1)+i;ix.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);}
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();dest.push(part(geo,c));
 }
 function flatStrap(points,width,c){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),v=[],uv=[],ix=[];
  for(let i=0;i<=32;i++){
   const p=path.getPoint(i/32),t=path.getTangent(i/32);
   // Project X onto the cloth plane so the leather stays flat across the shoulder.
   const lateral=new T.Vector3(1,0,0).addScaledVector(t,-t.x).normalize().multiplyScalar(width*.5);
   v.push(...p.clone().sub(lateral).toArray(),...p.clone().add(lateral).toArray());uv.push(0,i/32,1,i/32);
   if(i){const k=i*2;ix.push(k-2,k,k-1,k-1,k,k+1,k-2,k-1,k,k-1,k+1,k);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();
  // Coincident back-facing triangles cancel vertex normals. Use the body radial here.
  const normals=g.attributes.normal;for(let i=0;i<normals.count;i++){
   const n=new T.Vector3(v[3*i]*2,Math.max(0,v[i*3+1]-.45)*7,v[i*3+2]*3).normalize();normals.setXYZ(i,n.x,n.y,n.z);
  }chest.push(part(g,c));
 }
 const sling=(c=leather)=>flatStrap([[.169,.006,.065],[.107,.19,.145],[0,.32,.160],[-.108,.46,.117],[-.142,.526,.014],[-.111,.465,-.115],[0,.31,-.162],[.117,.153,-.126],[.171,.012,-.065]],.026,c);
 function mantle(c){
  panel([[.236,.288,.196,-.006,-.123],[.37,.285,.192,-.004,-.044],[.458,.279,.166],[.506,.247,.150],[.543,.17,.125],[.567,.105,.094]],c,.94,2*Math.PI-.94);
  panel([[.235,.289,.198,-.006,-.124],[.248,.290,.198,-.006,-.119]],linen,.94,2*Math.PI-.94);
 }
 function strawHat(){
  const section=[[.016,.251,.259],[.025,.255,.262],[.033,.234,.235],[.069,.159,.167],[.107,.111,.118],[.125,.082,.085],[.129,.018,.018]];
  add(contour(T,section,60),0xae925b,0,.009,-.012,head,[1,1,1],[-.075,0,.018]);
  for(const [y,w,d] of [[.028,.25,.257],[.041,.219,.222],[.065,.169,.173],[.088,.14,.145],[.111,.105,.109]]){
   add(contour(T,[[y,w,d],[y+.003,w,d]],60),y<.03?leather:0x8d7447,0,.009,-.012,head,[1,1,1],[-.075,0,.018]);
  }
  for(const s of [-1,1])line([[s*.125,.045,0],[s*.1,-.025,.034],[s*.063,-.08,.051],[0,-.105,.054]],.0027,leather,head);
 }
 function cap(c){
  const fit=o.player?1:.85;
  function cloth(rows,tone){
   const geo=contour(T,rows,40),points=geo.attributes.position;
   for(let i=0;i<points.count;i++){
    const x=points.getX(i),y=points.getY(i),z=points.getZ(i),a=Math.atan2(x,z+.010);
    // Fold the lower round of the cap inside the hair. The band dips toward
    // the ears and nape; the slightly tilted crown has a folded centre.
    const lower=1-T.MathUtils.smoothstep(y,.058,.125);
    points.setXYZ(i,x*fit+.008*T.MathUtils.smoothstep(y,.065,.15),
      y+lower*(.015*Math.cos(a)-.009)+x*.067,z);
   }
   geo.computeVertexNormals();add(geo,tone,0,0,0,head);
  }
  cloth([[.045,.064,.085,-.009],[.047,.093,.112,-.008],[.060,.098,.113,-.009],
   [.077,.097,.111,-.010],[.100,.095,.108,-.012],[.123,.085,.101,-.017],
   [.135,.061,.08,-.018],[.145,.028,.044,-.017],[.144,.001,.001,-.016]],c);
  cloth([[.046,.093,.112,-.008],[.053,.098,.114,-.009],[.06,.099,.115,-.009],[.066,.098,.114,-.009]],ink);
 }
 function pack(){
  add(new T.SphereGeometry(1,24,16),0x9f936e,0,.21,-.190,chest,[.131,.147,.083]);
  for(const s of [-1,1])line([[s*.086,.333,-.200],[s*.080,.245,-.266],[s*.075,.13,-.250],[s*.07,.075,-.20]],.006,leather);
 }
 function basket(){
  const rows=[[.032,.089,.047,-.182],[.08,.114,.069,-.213],[.19,.135,.095,-.223],[.28,.142,.10,-.222],[.293,.142,.10,-.222]];
  panel(rows,0x82603d);
  for(let i=0;i<8;i++){
   const y=.067+i*.031,t=(y-.032)/.26,w=.095+.053*t,d=.06+.047*t,z=-.204-.018*t;
   panel([[y,w,d,z],[y+.007,w,d,z]],i===7?linen:rope);
  }
  for(let i=0;i<16;i++){const a=i*Math.PI/8;line(rows.map(([y,w,d,z])=>[Math.sin(a)*(w+.001),y,z+Math.cos(a)*(d+.001)]),.0024,0xb39867);}
  // Rolled cloth keeps the contents below the reinforced lip.
  for(let i=0;i<3;i++)add(new T.SphereGeometry(1,14,9),[0x687548,0x929164,0x7d804e][i],-.063+i*.058,.282,-.215+(i%2)*.035,chest,[.054,.034,.048]);
 }
 function apron(c){
  // Fit over the moving lower robe. The top and bottom taper to the body
  // instead of cutting through it at the hips.
  panel([[-.39,.257,.220],[ -.25,.239,.207],[-.12,.223,.183],[.012,.198,.159],[.092,.173,.146]],c,-.85,.92);
  panel([[-.39,.259,.222],[-.375,.258,.222]],linen,-.85,.92);
 }
 function book(){
  add(new T.BoxGeometry(.047,.176,.112),0x5e5344,-.176,.059,.033,chest,[1,1,1],[.24,0,-.10]);
  add(new T.BoxGeometry(.049,.157,.102),linen,-.175,.057,.032,chest,[1,1,1],[.24,0,-.10]);
 }
 if(['xu','porter','song','gu','escort','craft','medic'].includes(role))sling();
 if(role==='xu'||role==='porter'){if(!o.hat)strawHat();mantle(0x766249);}
 if(role==='zhou'){
  // A flat survey-board case rides against the shoulder blades. Buckled
  // shoulder straps, a rolled sheet and nested sighting rods share the frame.
  panel([[.025,.126,.045,-.192],[.044,.151,.059,-.208],[.305,.151,.057,-.212],
   [.378,.14,.05,-.204],[.394,.122,.039,-.197]],0x77674c);
  add(new T.CylinderGeometry(.041,.043,.31,28),linen,0,.414,-.221,chest,[1,1,1],[0,0,Math.PI/2]);
  for(const side of [-1,1]){
   flatStrap([[side*.115,.027,-.218],[side*.122,.242,-.240],[side*.121,.465,-.117],
    [side*.143,.515,-.015],[side*.142,.494,.080],[side*.115,.37,.161],[side*.163,.131,.114],[side*.167,.022,-.03]],.031,leather);
   add(new T.CylinderGeometry(.043,.044,.019,18),leather,side*.105,.414,-.221,chest,[1,1,1],[0,0,Math.PI/2]);
  }
  for(let i=0;i<3;i++){
   const x=.095+.018*i,h=.64-.042*i;
   line([[x-.018,.048,-.253],[x+.012,h,-.210]],.0075,i===2?linen:leather);
   line([[x+.011,h-.049,-.214],[x+.012,h,-.21]],.008,0xc2a877);
  }
 }
 if(role==='song'||role==='medic'){basket();if(role==='song')strawHat();else mantle(0x586e61);}
 if(role==='cheng'||role==='scribe'||role==='shen'){
  if(role==='cheng'){
   // A stitched ledger lies along the inner forearm. The fingers meet its
   // bottom edge and the binding turns with the elbow when walking.
   const boards=[];
   add(new T.BoxGeometry(.042,.206,.137),linen,.027,-.179,.012,boards);
   for(const side of [-1,1])add(new T.BoxGeometry(.004,.216,.145),0x40536b,.027+side*.023,-.179,.012,boards);
   for(let i=0;i<4;i++)line([[.051,-.259+i*.049,-.049],[.054,-.255+i*.049,-.035],[.051,-.251+i*.049,-.048]],.0028,rope,boards);
   const ledger=new T.Mesh(merge(boards),material);ledger.name='程砚的线装册';ledger.castShadow=true;
   ledger.rotation.y=-.70;f.elbL.add(ledger);f.ledger=ledger;f.costumeGeometry.push(ledger.geometry);
  }else book();
  if(role==='shen'){
  for(const s of [-1,1])add(new T.TorusGeometry(.024,.0024,6,30),ink,s*.038,-.001,.096,head,[1,.82,1]);
  line([[-.013,.003,.097],[0,.009,.103],[.013,.003,.097]],.0024,ink,head);
 }else cap(ink);}
 if(role==='gu'||role==='escort'||role==='huashan'){
  mantle(role==='escort'&&o.role==='郑七'?0x6b3a2e:0x415768);
  if(o.role!=='郑七')pack();
  // Sculpted martial waist sash + brass belt buckle + hanging jade token for richer wuxia silhouette
  panel([[.015,.186,.156],[.095,.182,.152]],role==='escort'?0x7b3328:0x364752);
  add(new T.BoxGeometry(.058,.048,.024),0xc99c48,0,.056,.158,chest);
  add(new T.CylinderGeometry(.024,.024,.012,12),0x75a694,.13,.005,.122,chest,[1,1,1],[Math.PI/2,0,.18]);
  if(role==='gu')cap(0x82523e);
 }
 if(role==='monk'){
  // Left shoulder kasaya. The diagonal upper edge falls across the left
  // breast and under the right arm. Vertical stitched fields follow it.
  const cols=56,rs=8,v=[],uv=[],ix=[];
  const pos=(a,t,lift=0)=>{
   const left=-Math.sin(a),top=.32+.228*left,bottom=-.085+.027*Math.cos(a),y=bottom+(top-bottom)*t;
   const profile=[[-.09,.212,.166],[.035,.194,.154],[.13,.18,.150],[.25,.196,.162],[.39,.218,.171],[.47,.226,.160],[.55,.163,.129]];
   let j=1;while(j<profile.length-1&&profile[j][0]<y)j++;
   const [ay,aw,ad]=profile[j-1],[by,bw,bd]=profile[j],u=T.MathUtils.clamp((y-ay)/(by-ay),0,1);
   const ripple=.003*Math.sin(10*a+y*5);
   return [Math.sin(a)*(T.MathUtils.lerp(aw,bw,u)+ripple+lift),y,Math.cos(a)*(T.MathUtils.lerp(ad,bd,u)+ripple+lift)-.005];
  };
  for(let j=0;j<=rs;j++)for(let i=0;i<=cols;i++){
   v.push(...pos(2*Math.PI*i/cols,j/rs));uv.push(i/cols,j/rs);
   if(i&&j){const k=j*(cols+1)+i;ix.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();chest.push(part(g,0x874c35));
  for(const t of [.02,.48,.96])line(Array.from({length:49},(_,i)=>pos(i*Math.PI/24,t,.0025)),t>.9?.005:.0025,0xb08762);
  for(let i=0;i<10;i++)line(Array.from({length:9},(_,j)=>pos(i*Math.PI/5+(i%2)*.08,j/8,.002)),.002,0x704334);
  if(o.mala||o.role==='云生'){
   const beads=[];
   for(let i=0;i<32;i++){const a=i*2*Math.PI/32,front=(1+Math.cos(a))*.5;
    const y=.556-.208*front**2;
    const c=Math.cos(a),z=(c<0?.086:.147+.011*front)*c+.009;
    beads.push([.113*Math.sin(a),y,z]);
    add(new T.SphereGeometry(.009,8,6),i%7?0x42302a:0xa57c4d,...beads.at(-1));}
   line([...beads,beads[0]],.0023,leather);
  }
 }
 if(role==='craft'||role==='kitchen'){
  apron(role==='craft'?0x805a40:0xab987a);
  flatStrap([[.154,.016,.106],[.147,.163,.105],[.139,.315,.117],[.136,.469,.098],[.12,.53,.03],[.13,.42,-.11]],.065,role==='kitchen'?0xd1c7ac:0x6e5035);
 }
 if(o.role==='云生'){
  const shaft=contour(T,[[-.76,.011,.011],[-.73,.014,.014],[-.04,.013,.013],[.04,.014,.014],[.52,.012,.012],[.57,.015,.016],[.596,.004,.004]],14);
  const parts=[part(shaft,0x795534)];
  for(let i=0;i<9;i++)parts.push(part(new T.CylinderGeometry(.015,.015,.006,12),i%2?leather:rope,0,-.033+.009*i));
  const staff=new T.Mesh(merge(parts),material);staff.castShadow=true;staff.name='云生的行杖';f.elbR.add(staff);f.costumeGeometry.push(staff.geometry);
  staff.position.set(-.010,-.285,.015);staff.rotation.x=.44;f.staff=staff;
 }
 if(role==='kunlun')mantle(0x757d78);
 for(const [parts,parent] of [[chest,f.upper],[head,f.head]])if(parts.length){
  const m=new T.Mesh(merge(parts),material);m.name='行装 · '+role;m.castShadow=true;if(parent===f.head)m.position.y=f.head.userData.eyeHeight;parent.add(m);f.costumeGeometry.push(m.geometry);
 }
}
