import {PLACES,ROADS,SHORTCUTS,placeById,placeForRegion,routeBetween,journalEntries,journalTrails,unfinished} from './atlas-data.js';

import {SUMMITS} from './mountain-pass.js';
import {riverJournal,riverObjective} from './river-case.js';

export function createAtlas(h){
 const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./atlas.css',import.meta.url).href;document.head.append(css);
 const dialog=document.createElement('dialog');dialog.id='journeyAtlas';dialog.setAttribute('aria-labelledby','atlasTitle');
 dialog.innerHTML=`<header class="atlas-header"><div><p class="atlas-eyebrow">山川有路 · 来去从容</p><h2 id="atlasTitle">三四行旅图</h2></div><p class="atlas-header-note">游览各地，歇一歇，学一点。</p><button class="atlas-close" aria-label="收起行旅图">×</button></header>
 <div class="atlas-tabs" role="tablist" aria-label="行旅内容"><button id="atlasMapTab" role="tab" aria-selected="true" aria-controls="atlasMap">天下图</button><button id="atlasReliefTab" role="tab" aria-selected="false" aria-controls="atlasRelief" tabindex="-1">三维山河</button><button id="atlasBookTab" role="tab" aria-selected="false" aria-controls="atlasBook" tabindex="-1">行旅簿</button></div>
 <section id="atlasMap" class="atlas-main" role="tabpanel" aria-labelledby="atlasMapTab"><div class="atlas-map-section"><div class="atlas-toolbar"><span class="atlas-map-help">拖动看图 · 点地名查看</span><button data-center>回到所在</button><button class="atlas-zoom" data-zoom="-.1" aria-label="缩小地图">−</button><button class="atlas-zoom" data-zoom=".1" aria-label="放大地图">＋</button></div><div class="atlas-viewport" aria-label="江湖地图，可向各方向滚动"><div class="atlas-canvas"></div></div></div>
 <aside class="atlas-detail" aria-label="目的地详情"><div class="atlas-detail-body"><span class="atlas-status"></span><h3 class="atlas-place-title"></h3><p class="atlas-kind"></p><dl class="atlas-facts"><div><dt>游览</dt><dd data-fact="visit"></dd></div><div><dt>歇脚</dt><dd data-fact="rest"></dd></div><div><dt>学习</dt><dd data-fact="learn"></dd></div></dl><p class="atlas-note"></p><p class="atlas-progress" hidden></p><p class="atlas-route"></p><p class="atlas-message" role="status"></p></div><button class="atlas-go"></button></aside></section>
 <section id="atlasRelief" class="atlas-relief" role="tabpanel" aria-labelledby="atlasReliefTab" hidden><div class="relief-stage" tabindex="0" aria-label="山河沙盘，拖动或使用方向键旋转"><div class="relief-labels"></div><i class="relief-player" title="你的位置" hidden></i><span role="status">正在展开青绿山河沙盘…</span><button data-relief="retry" hidden>重试</button></div><div class="relief-commands"><label>驻地 <select aria-label="查看驻地山势"></select></label><button data-relief="overview">全境</button><button data-relief="aerial">鸟瞰</button><button data-relief="top">俯视</button><button data-relief="in" aria-label="拉近">＋</button><button data-relief="out" aria-label="拉远">−</button><p class="relief-description"></p><button data-relief="walk">在天下图上查看</button><button data-relief="land" class="relief-land">落地大世界</button><button data-relief="go" class="relief-go">启程前往</button></div></section>
 <section id="atlasBook" class="atlas-journal" role="tabpanel" aria-labelledby="atlasBookTab" hidden><article class="river-journal" hidden><h3>天衡之局</h3><p class="river-next"></p><ul></ul></article><h3>路上留下的记忆</h3><p class="atlas-journal-summary"></p><div class="atlas-visits"></div><h3>七岭山志</h3><div class="summit-journal"></div><h3>主题游线</h3><div class="atlas-trails"></div><h3>学过的事情</h3><div class="atlas-learning"></div><p class="atlas-empty" hidden>还没有学习记录。去茶棚试一盏茶，或到太极坪随道人学一式云手。</p></section>
 <footer class="atlas-footer"><span class="atlas-legend"><i class="atlas-dot"></i>所在</span><span class="atlas-legend"><i class="atlas-dash"></i>途经岔口</span><span class="atlas-legend"><i class="atlas-water"></i>水路</span><span>示意图 · 行走以路碑为准</span><span class="atlas-footer-note">M / Esc 收起 · 1–9、0 查看地点</span></footer>`;
 document.body.append(dialog);
 const $=s=>dialog.querySelector(s),viewport=$('.atlas-viewport'),canvas=$('.atlas-canvas'),buttons=new Map();
 let relief=null,activeTab='map';
 let opened=false,selected='shaolin',zoom=.9,before=null,drag=null,suppressClick=false;
 const svgNS='http://www.w3.org/2000/svg',svg=document.createElementNS(svgNS,'svg');svg.setAttribute('viewBox','0 0 1000 690');svg.setAttribute('aria-hidden','true');canvas.append(svg);
 function shape(tag,attrs,parent=svg){const node=document.createElementNS(svgNS,tag);for(const [k,v]of Object.entries(attrs))node.setAttribute(k,String(v));parent.append(node);return node;}
 // Painted Qinglü-Shanshui (青绿山水舆图) hand-scroll backdrop: layered mineral ridges,
 // winding jade waterways, coastal wave ripples and drifting valley mist.
 const defs=shape('defs',{});
 const addGrad=(id,x1,y1,x2,y2,stops)=>{const g=shape('linearGradient',{id,x1,y1,x2,y2},defs);for(const [off,color,op]of stops)shape('stop',{offset:off,'stop-color':color,'stop-opacity':op},g);};
 addGrad('atlasPaper','0%','0%','100%','100%',[['0%','#efe9d4',1],['50%','#e9e3cc',1],['100%','#e0dbc4',1]]);
 addGrad('atlasHillN','0%','0%','0%','100%',[['0%','#76987c',.48],['65%','#b7c6a4',.36],['100%','#d8dcc6',.04]]);
 addGrad('atlasHillSW','0%','0%','0%','100%',[['0%','#6c8f82',.44],['70%','#b0c2a4',.32],['100%','#d9dec8',.04]]);
 addGrad('atlasSea','0%','0%','100%','25%',[['0%','#c5d7d2',.12],['42%','#9fc1bf',.58],['100%','#79a4a7',.78]]);
 addGrad('atlasMist','0%','0%','100%','0%',[['0%','#f4efe0',0],['50%','#f7f3e4',.68],['100%','#f4efe0',0]]);
 shape('rect',{x:0,y:0,width:1000,height:690,fill:'url(#atlasPaper)'});
 shape('rect',{x:10,y:10,width:980,height:670,fill:'none',stroke:'#b7ad93','stroke-width':1.2,opacity:.55});
 shape('rect',{x:16,y:16,width:968,height:658,fill:'none',stroke:'#c7bea4','stroke-width':.7,opacity:.45});
 // Layered regional landmass washes
 shape('path',{d:'M28 96 Q155 8 295 72 Q425 22 575 76 Q700 32 825 112 L845 256 Q720 312 612 248 T340 278 Q195 316 38 265 Z',fill:'url(#atlasHillN)'});
 shape('path',{d:'M42 355 Q178 272 308 338 Q396 402 332 496 L388 640 Q255 682 115 618 L72 472 Z',fill:'url(#atlasHillSW)'});
 shape('path',{d:'M395 508 Q548 452 668 532 L718 666 L402 674 Q465 596 395 508 Z',fill:'url(#atlasHillN)',opacity:.9});
 // Eastern ocean with traditional coastal wave curls (海水纹)
 shape('path',{d:'M916 0 Q872 162 924 268 T908 438 Q896 525 948 568 L1000 690 L1000 0 Z',fill:'url(#atlasSea)'});
 for(const [wx,wy]of[[945,140],[932,235],[958,315],[928,415],[956,498],[942,595]]){
  shape('path',{d:`M${wx-22} ${wy} q11 -6 22 0 t22 0 M${wx-14} ${wy+7} q11 -5 22 0`,fill:'none',stroke:'#6d979a','stroke-width':1.1,opacity:.46});
 }
 // Winding main river & mountain tributaries
 shape('path',{d:'M112 325 Q162 402 282 390 T462 460 Q652 398 784 466 T992 512',fill:'none',stroke:'#84aba8','stroke-width':13,'stroke-linecap':'round',opacity:.52});
 shape('path',{d:'M112 325 Q162 402 282 390 T462 460 Q652 398 784 466 T992 512',fill:'none',stroke:'#d7e7e0','stroke-width':4.5,'stroke-linecap':'round',opacity:.85});
 shape('path',{d:'M475 245 Q515 320 490 448 M688 228 Q720 330 745 452',fill:'none',stroke:'#91b5b2','stroke-width':4.2,'stroke-linecap':'round',opacity:.45});
 // Ink-and-mineral painted mountain clusters (青绿峰峦)
 for(const [x,y,n,snow]of[[68,94,5,true],[268,78,5,false],[352,186,4,false],[610,96,5,false],[108,522,4,false],[418,540,4,false],[708,332,3,false]]){
  for(let i=0;i<n;i++){
   const px=x+i*23,py=y+Math.sin(i*1.65)*14,h=22+((i*7)%12),w=21+((i*5)%9);
   shape('path',{d:`M${px-w} ${py+18} Q${px-w*.35} ${py-h*.45} ${px} ${py-h} Q${px+w*.38} ${py-h*.4} ${px+w} ${py+18} Z`,fill:snow?'#9cb4ac':'#8da88c',opacity:.28});
   shape('path',{d:`M${px-w} ${py+18} Q${px-w*.35} ${py-h*.45} ${px} ${py-h} Q${px+w*.38} ${py-h*.4} ${px+w} ${py+18}`,fill:'none',stroke:'#6d8068','stroke-width':1.25,opacity:.55});
   if(snow)shape('path',{d:`M${px-7} ${py-h+9} L${px} ${py-h} L${px+7} ${py-h+9} Q${px} ${py-h+6} ${px-7} ${py-h+9} Z`,fill:'#f7f6ef',opacity:.7});
  }
 }
 // Drifting valley mist bands
 for(const [mx,my,mw,mh]of[[110,162,180,22],[490,148,210,20],[715,195,170,18],[225,452,190,22],[575,492,200,20]]){
  shape('ellipse',{cx:mx,cy:my,rx:mw*.5,ry:mh*.5,fill:'url(#atlasMist)',opacity:.78});
 }
 const labels=[['西域雪山',172,42],['关陇山道',455,44],['嵩山古寺',748,68],['川江渡口',167,308],['中原市井',560,275],['江南水乡',824,282],['巴蜀云山',215,510],['江汉道山',535,510],['沿海与远洋',846,512]];
 for(const [title,x,y]of labels){const t=shape('text',{x,y,fill:'#62735c','font-size':16,'font-family':'"Kaiti SC","STKaiti","Songti SC",serif','letter-spacing':5,'text-anchor':'middle',opacity:'.72'});t.textContent=title;}
 const roads=shape('g',{}),roadNodes=[];
 for(const [a,b,kind]of ROADS){const p=placeById(a),q=placeById(b),dx=q.x-p.x,dy=q.y-p.y,bend=Math.min(45,Math.hypot(dx,dy)*.14),mx=(p.x+q.x)/2-dy/Math.max(1,Math.hypot(dx,dy))*bend,my=(p.y+q.y)/2+dx/Math.max(1,Math.hypot(dx,dy))*bend;
  const open=!!(p.region&&q.region),n=shape('path',{d:`M${p.x} ${p.y} Q${mx} ${my} ${q.x} ${q.y}`,fill:'none',stroke:kind==='water'?'#6d969d':'#9b9374','stroke-width':open?2.1:1.3,'stroke-dasharray':open?'none':kind==='water'?'7 5':'3 5',opacity:'.78'},roads);roadNodes.push({a,b,n,open,kind});}
 // Traditional vermilion scroll compass seal
 shape('rect',{x:929,y:28,width:32,height:54,rx:3,fill:'#f5efe0',stroke:'#a34937','stroke-width':1.1,opacity:.82});
 shape('path',{d:'M945 64 L945 36 M938 46 L945 36 L952 46',stroke:'#9a4433','stroke-width':1.4,fill:'none'});
 shape('text',{x:945,y:77,'text-anchor':'middle',fill:'#9a4433','font-size':12,'font-family':'"Kaiti SC","STKaiti",serif'}).textContent='北';
 for(const p of PLACES){const b=document.createElement('button');b.className='atlas-place'+(!p.region?' planned':'');b.dataset.place=p.id;b.style.left=p.x/10+'%';b.style.top=p.y/6.9+'%';const name=document.createElement('span');name.textContent=p.name;const status=document.createElement('small');b.append(name,status);canvas.append(b);buttons.set(p.id,b);
  b.addEventListener('click',()=>{if(!suppressClick)select(p.id);});b.addEventListener('focus',()=>select(p.id));
  b.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const v={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];let best=null,score=Infinity;
   for(const q of PLACES){const dx=q.x-p.x,dy=q.y-p.y,forward=dx*v[0]+dy*v[1],cross=Math.abs(dx*v[1]-dy*v[0]);if(forward<=0)continue;const cost=Math.hypot(dx,dy)+cross*2;if(cost<score){score=cost;best=q;}}
   if(best){buttons.get(best.id).focus({preventScroll:true});center(best.id);}});
 }
 function select(id){const p=placeById(id);if(!p)return;selected=id;const current=h.current(),visited=new Set(h.journey.visited||[]),isHere=p.region===current;
  for(const q of PLACES){const b=buttons.get(q.id),here=q.region===current,seen=!!q.region&&(visited.has(q.region)||here);b.classList.toggle('current',here);b.classList.toggle('visited',seen);b.setAttribute('aria-pressed',q.id===id);b.querySelector('small').textContent=here?'你在这里':seen?'已到过':q.region?'可前往':'规划中';b.setAttribute('aria-label',`${q.name}，${b.querySelector('small').textContent}`);}
  const status=$('.atlas-status');status.textContent=isHere?'你在这里':p.region?'已开放':'规划中 · 尚未开放';status.classList.toggle('planned',!p.region);
  $('.atlas-place-title').textContent=p.name;$('.atlas-kind').textContent=p.kind+' · '+p.area;for(const key of['visit','rest','learn'])$(`[data-fact="${key}"]`).textContent=p[key];
  $('.atlas-note').textContent=(p.region?'':'以下内容为驻地规划。')+(p.note||'');
  const progress=unfinished(h.journey,p.region);$('.atlas-progress').textContent=progress;$('.atlas-progress').hidden=!progress;
  const path=routeBetween(placeForRegion(h.mapAnchor())?.id,id);$('.atlas-route').textContent=isHere?'你已在此处。':p.region?h.directions(p.region):'驻地建成后再开放行旅。';
  $('.atlas-go').disabled=!p.region;$('.atlas-go').textContent=isHere?'收图 · 继续游览':!p.region?'尚未开放':h.target()===p.region?'取消步行指引':'步行去'+p.name;$('.atlas-message').textContent='';
  const edges=new Set(path.slice(1).map((id,i)=>[id,path[i]].sort().join(':')));for(const {a,b,n,open,kind}of roadNodes){const active=edges.has([a,b].sort().join(':'));n.setAttribute('stroke',active?'#a36c45':kind==='water'?'#7d9da2':'#a6aa91');n.setAttribute('stroke-width',active?3:open?2:1.3);n.setAttribute('opacity',active?1:.75);}
 }
 function size(value){const cx=(viewport.scrollLeft+viewport.clientWidth/2)/(1000*zoom),cy=(viewport.scrollTop+viewport.clientHeight/2)/(690*zoom);zoom=Math.max(.75,Math.min(1.25,value));canvas.style.width=1000*zoom+'px';canvas.style.height=690*zoom+'px';viewport.scrollLeft=cx*1000*zoom-viewport.clientWidth/2;viewport.scrollTop=cy*690*zoom-viewport.clientHeight/2;}
 function center(id){const p=placeById(id);if(!p)return;viewport.scrollTo({left:p.x*zoom-viewport.clientWidth/2,top:p.y*zoom-viewport.clientHeight/2,behavior:'instant'});}
 function book(){const entries=journalEntries(h.journey,h.current()),visits=$('.atlas-visits'),learning=$('.atlas-learning');visits.replaceChildren();learning.replaceChildren();$('.atlas-journal-summary').textContent=`已到过 ${entries.visited.length} 处开放地点 · 留下 ${entries.lessons.length} 项学习记录`;
  const entriesCase=riverJournal(h.journey.riverCase,h.journey.combat);const article=$('.river-journal');
  article.hidden=!entriesCase.length;
  if(entriesCase.length){
   $('.river-next').textContent=h.journey.riverCase.returned?'两岸已收下回条':riverObjective(h.journey.riverCase)[1];
   article.querySelector('ul').replaceChildren(...entriesCase.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
  }
  const link=(p,label)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{tab('map');select(p.id);center(p.id);$('.atlas-go').focus();};return b;};
  for(const p of entries.visited){const b=link(p,p.name),small=document.createElement('small');small.textContent=p.region===h.current()?'所在':'已到过';b.append(small);visits.append(b);}
  const stamps=new Set(h.journey.summits||[]);
  $('.summit-journal').replaceChildren(...Object.entries(SUMMITS).map(([id,summit])=>{
   const place=placeForRegion(id),done=stamps.has(id),stamp=link(place,summit.name);
   const state=document.createElement('small');state.textContent=done?'已拓印':place.name+'山道';
   stamp.classList.toggle('stamped',done);stamp.append(state);return stamp;
  }));
  $('.atlas-trails').replaceChildren(...journalTrails(h.journey,h.current()).map(({title,detail,stops,next})=>{
   const card=document.createElement('article'),heading=document.createElement('h4'),intro=document.createElement('p'),steps=document.createElement('ol');heading.textContent=title;intro.textContent=detail;
   for(const stop of stops){const item=document.createElement('li');item.textContent=`${placeById(stop.place).name} · ${stop.title}${stop.done?'（已完成）':''}`;steps.append(item);}
   card.append(heading,intro,steps);if(next){card.append(link(placeById(next.place),'在图上查看'+placeById(next.place).name));}else{const seal=document.createElement('strong');seal.textContent='全程已走完';card.append(seal);}return card;
  }));
  for(const l of entries.lessons){const row=document.createElement('article'),title=document.createElement('h4'),description=document.createElement('p'),meta=document.createElement('p');title.textContent=l.title;description.textContent=l.detail;let date='';if(l.at!==null){const d=new Date(l.at);if(Number.isFinite(d.getTime()))date=new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric'}).format(d)+' · ';}meta.textContent=date+'完成 '+l.times+' 次';row.append(title,description,meta,link(placeById(l.place),'再去看看'));learning.append(row);}
  $('.atlas-empty').hidden=entries.lessons.length>0;
 }
 const panels={map:['#atlasMap','#atlasMapTab'],relief:['#atlasRelief','#atlasReliefTab'],book:['#atlasBook','#atlasBookTab']};
 function showPlace(id){tab('map');select(id);center(id);$('.atlas-go').focus();}
 async function tab(name){
  activeTab=name;dialog.dataset.tab=name;
  for(const [key,[panel,button]] of Object.entries(panels)){
   const active=key===name;$(panel).hidden=!active;$(button).setAttribute('aria-selected',active);$(button).tabIndex=active?0:-1;
  }
  if(name!=='relief')relief?.close();
  if(name==='book')book();
  if(name==='relief'){
   try{const {reliefAtlas}=await import('./relief-atlas.js');
    if(!opened||activeTab!=='relief')return;
    relief??=reliefAtlas(h.THREE,$('#atlasRelief'),PLACES,showPlace,h.worldPosition,{
     currentRegion:()=>h.current(),
     targetRegion:()=>h.target(),
     visited:()=>h.journey?.visited||[],
     localPose:()=>h.localPose?.(),
      navigate:region=>{if(region&&region!==h.current())h.mark(region===h.target()?null:region);close();},
      directTravel:region=>{if(!region||region===h.current())return;h.mark(region);close();h.travel?.(region);},
      landInOpenWorld:region=>{if(!region)return;close();h.landInOpenWorld?.(region);}
     });relief.open(selected);
   }catch{if(activeTab==='relief')$('.relief-stage [role=status]').textContent='山河沙盘暂时无法打开';}
  }
 }
 function open(id){if(opened||!h.canOpen())return false;opened=true;h.save();before=h.begin();dialog.showModal();tab('map');select(id||placeForRegion(h.target()||h.mapAnchor())?.id||'town');size(Math.min(1,Math.max(.75,Math.min(viewport.clientWidth/1000,viewport.clientHeight/690))));center(selected);buttons.get(selected).focus({preventScroll:true});return true;}
 function close(resume=true){if(!opened)return;opened=false;relief?.close();dialog.close();const state=before;before=null;h.end(state,resume);}
 $('.atlas-go').onclick=()=>{const to=placeById(selected)?.region;if(!to)return;if(to!==h.current())h.mark(to===h.target()?null:to);close();};$('.atlas-close').onclick=()=>close();$('[data-center]').onclick=()=>{select(placeForRegion(h.mapAnchor())?.id||'town');center(selected);};for(const b of dialog.querySelectorAll('[data-zoom]'))b.onclick=()=>size(zoom+Number(b.dataset.zoom));
 for(const [key,[,button]] of Object.entries(panels))$(button).onclick=()=>tab(key);
 $('.atlas-tabs').addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();const names=Object.keys(panels),i=names.indexOf(activeTab);
  const next=e.key==='Home'?0:e.key==='End'?names.length-1:(i+(e.key==='ArrowRight'?1:-1)+names.length)%names.length;
  tab(names[next]);$(panels[names[next]][1]).focus();
 });
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 dialog.addEventListener('keydown',e=>{if(!opened)return;e.stopPropagation();
  if(e.key==='Tab'){const items=[...dialog.querySelectorAll('button:not(:disabled):not([tabindex="-1"]),[tabindex="0"]')].filter(n=>n.getClientRects().length),first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}return;}
  if(e.repeat)return;if(e.key==='Escape'||e.code==='KeyM'){e.preventDefault();close();}else if(/^Digit[0-9]$/.test(e.code)){e.preventDefault();const id=SHORTCUTS[(Number(e.code.slice(-1))+9)%10];if(activeTab==='relief')relief?.open(id);select(id);center(id);}});
 // Contain gestures in the modal: they must not turn the camera or trigger a bow.
 for(const type of['keyup','mousedown','mouseup','mousemove','wheel','touchstart','touchmove','touchend','click'])dialog.addEventListener(type,e=>{if(opened)e.stopPropagation();},{passive:true});
 viewport.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'||e.button!==0||e.target.closest('button'))return;drag={x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};suppressClick=false;viewport.setPointerCapture(e.pointerId);viewport.classList.add('dragging');});
 viewport.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>5)suppressClick=true;viewport.scrollLeft=drag.left-dx;viewport.scrollTop=drag.top-dy;});
 const endDrag=()=>{drag=null;viewport.classList.remove('dragging');setTimeout(()=>suppressClick=false,0);};viewport.addEventListener('pointerup',endDrag);viewport.addEventListener('pointercancel',endDrag);
 return{open,close,get isOpen(){return opened;},get selected(){return selected;}};
}
