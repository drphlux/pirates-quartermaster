// World coordinates increase east and north; canvas coordinates increase east and south.
const worldWidth = 462, worldHeight = 293;
let atlasSave, terrainImage, terrainKey, atlasStamp;
const camera = {x:231, y:146, zoom:1};
let selectedSite = null;
const mapCanvas = document.getElementById('atlasCanvas');
const atlasId = id => document.getElementById(id);
const siteKinds = ['Town','Town','Town','Town','Pirate haven','Native village','Jesuit mission','Settlement'];
const flags = ['Spain','England','France','Holland','Pirates','Native peoples','Jesuits','Independent'];
const markerColors = ['#cf9a13','#ab3224','#234c90','#be6626','#402c2c','#416348','#735781','#6f5534'];
const gestures = new Map();
let dragStart, dragged=false;
function metrics(){
  const w=mapCanvas.clientWidth, h=mapCanvas.clientHeight;
  return {w,h,k:Math.min(w/worldWidth,h/worldHeight)*camera.zoom};
}
function constrain(){
  const {w,h,k}=metrics();
  if(!k)return;
  const sx=Math.min(worldWidth/2,w/(2*k)), sy=Math.min(worldHeight/2,h/(2*k));
  camera.x=Math.max(sx,Math.min(worldWidth-sx,camera.x));
  camera.y=Math.max(sy,Math.min(worldHeight-sy,camera.y));
}
function sites(){return atlasSave?.places || atlasSave?.ports || []}
function visibleSites(){return sites().filter(p=>atlasId('minorSites').checked || (p.kind??0)<4)}
function screenPoint(x,y){const {w,h,k}=metrics();return [w/2+(x-camera.x)*k,h/2-(y-camera.y)*k]}
function setAtlasSave(save){
  if(!save){
    if(atlasSave){atlasStamp=null;atlasSave=null;terrainKey=null;terrainImage=null;selectedSite=null;syncSites();atlasDetails();drawAtlas();document.body.style.removeProperty('--coast')}
    return;
  }
  const stamp=save.file+'|'+save.time;
  if(stamp===atlasStamp)return;
  atlasStamp=stamp; atlasSave=save;
  atlasId('atlasStamp').textContent='White diamond: your ship · '+sites().length+' charted locations · Saved '+new Date(save.time*1000).toLocaleString();
  const key=save.charts?.terrain;
  if(key!==terrainKey){
    terrainKey=key;terrainImage=null;
    if(key){
      const img=new Image();
      img.onload=()=>{if(key!==terrainKey)return;terrainImage=img;drawAtlas();document.body.style.setProperty('--coast','url("'+img.src+'")');lastFinderState='';renderFinder()};
      img.src='data:image/png;base64,'+key;
    }
  }
  syncSites();atlasDetails();drawAtlas();
}
function syncSites(){
  const sel=atlasId('atlasSites');sel.replaceChildren(new Option('Choose a port or settlement',''));
  const listed=visibleSites().sort((a,b)=>a.name.localeCompare(b.name));
  for(const p of listed) sel.add(new Option(p.name+' · '+(siteKinds[p.kind]||'Town'),p.id));
  if(listed.some(p=>p.id===selectedSite))sel.value=String(selectedSite);else selectedSite=null;
}
function atlasDetails(){
  const p=sites().find(s=>s.id===selectedSite), box=atlasId('atlasIntel');box.replaceChildren();
  if(!p){box.append(node('h3','Harbour information'),node('p',atlasSave?'Select a marker or choose a place from the list.':'Save your game to chart the Caribbean.'));return}
  box.append(node('h3',p.name),node('p',[siteKinds[p.kind]||'Town', flags[p.nation]||'Unknown flag',
    Number.isFinite(p.population)?p.population.toLocaleString()+' inhabitants':'',Number.isFinite(p.soldiers)?p.soldiers+' soldiers':''].filter(Boolean).join(' · ')));
  const distance=Math.hypot(p.xy[0]-atlasSave.xy[0],p.xy[1]-atlasSave.xy[1]);
  box.append(node('p',distance.toFixed(1)+' map units from your saved ship.'));
  const leads=(atlasSave.intel?.leads||[]).filter(l=>l.place===p.name);
  for(const title of new Set(leads.map(l=>l.title)))box.append(node('div',title));
  const market=atlasSave.ports.find(m=>m.id===p.id);
  if(market){
    const wrap=node('div');wrap.className='scroll';table(wrap,['Commodity','Gold','Stock'],goods.map((g,i)=>[g,market.prices[i],market.stock[i]??'Unknown']));box.append(wrap);
    const link=node('a','Open port briefing');link.href='#port';link.onclick=()=>{byId('hintOrigin').value=p.name;renderPortHints()};box.append(link);
  }
}
function drawAtlas(){
  const {w,h,k}=metrics();if(!w||!h)return;
  constrain();
  const dpr=Math.min(2,window.devicePixelRatio||1);
  if(mapCanvas.width!==Math.round(w*dpr)||mapCanvas.height!==Math.round(h*dpr)){mapCanvas.width=Math.round(w*dpr);mapCanvas.height=Math.round(h*dpr)}
  const c=mapCanvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
  const [left,top]=screenPoint(-.5,worldHeight-.5);
  if(terrainImage)c.drawImage(terrainImage,left,top,worldWidth*k,worldHeight*k);
  c.lineWidth=1;c.strokeStyle='rgba(103,80,39,.18)';c.beginPath();
  const step=camera.zoom<3?40:10;
  for(let i=0;i<worldWidth;i+=step){const [x]=screenPoint(i,0);c.moveTo(x,0);c.lineTo(x,h)}
  for(let i=0;i<worldHeight;i+=step){const [,y]=screenPoint(0,i);c.moveTo(0,y);c.lineTo(w,y)}c.stroke();
  const labels=[];
  const points=visibleSites().sort((a,b)=>Number(b.id===selectedSite)-Number(a.id===selectedSite)||(a.kind??0)-(b.kind??0));
  function marker(p){
    const [x,y]=screenPoint(...p.xy);if(x<0||x>w||y<0||y>h)return;
    const selected=p.id===selectedSite;
    c.beginPath();c.arc(x,y,selected?6:(p.kind??0)<4?4:3,0,Math.PI*2);c.fillStyle=markerColors[p.nation]||'#644d3a';c.fill();c.strokeStyle='#fff1c6';c.lineWidth=1;c.stroke();
    if((selected||camera.zoom>=2.5) && p.nation<4){
      c.beginPath();c.moveTo(x,y);c.lineTo(x,y-13);c.strokeStyle='#68492b';c.stroke();
      c.fillStyle=markerColors[p.nation];c.fillRect(x+1,y-13,9,6);
      c.fillStyle=p.nation===3?'#fff2d7':'#ffdd94';c.fillRect(x+1,y-11,9,1);
    }
    if(selected){c.beginPath();c.arc(x,y,9,0,Math.PI*2);c.strokeStyle='#942c23';c.lineWidth=2;c.stroke()}
  }
  for(const p of points.slice().reverse())marker(p);
  for(const p of points){
    if(p.id!==selectedSite && !atlasId('atlasLabels').checked)continue;
    const [px,y]=screenPoint(...p.xy);if(px<0||px>w||y<14||y>h-5)continue;
    c.font=(p.id===selectedSite?'bold ':'')+'14px Georgia,serif';const tw=c.measureText(p.name).width;
    const x=px+tw+10>w?px-tw-8:px+8;
    if(labels.some(b=>Math.abs(b.y-y)<17&&x<b.x+b.w+5&&x+tw+5>b.x))continue;
    c.strokeStyle='#f7e6be';c.lineWidth=3;c.strokeText(p.name,x,y-3);c.fillStyle='#3c2a19';c.fillText(p.name,x,y-3);labels.push({x,y,w:tw});
  }
  if(atlasSave){const [x,y]=screenPoint(...atlasSave.xy);c.beginPath();c.moveTo(x,y-8);c.lineTo(x+5,y);c.lineTo(x,y+8);c.lineTo(x-5,y);c.closePath();c.fillStyle='#fff8d9';c.fill();c.strokeStyle='#143c5d';c.lineWidth=2;c.stroke()}
  c.save();c.translate(32,h-33);c.strokeStyle='#846a43';c.lineWidth=1;
  c.beginPath();c.arc(0,0,16,0,2*Math.PI);c.stroke();
  for(let i=0;i<8;i++){
    const length=i%2?13:22;
    c.fillStyle=i===0?'#963e29':'#866f49';c.beginPath();c.moveTo(0,-length);c.lineTo(3,0);c.lineTo(0,0);c.fill();
    c.fillStyle='#f4dfb2';c.beginPath();c.moveTo(0,-length);c.lineTo(-3,0);c.lineTo(0,0);c.fill();c.rotate(Math.PI/4);
  }
  c.fillStyle='#634527';c.font='bold 12px Georgia';c.textAlign='center';c.fillText('N',0,-24);c.restore();
  atlasId('atlasZoom').textContent=camera.zoom.toFixed(1)+'×';
}
function zoomAt(factor,x,y){
  const m=metrics();if(!m.k)return;
  const wx=camera.x+(x-m.w/2)/m.k,wy=camera.y-(y-m.h/2)/m.k;
  camera.zoom=Math.max(1,Math.min(24,camera.zoom*factor));
  const {k}=metrics();camera.x=wx-(x-m.w/2)/k;camera.y=wy+(y-m.h/2)/k;drawAtlas();
}
function zoomCenter(f){zoomAt(f,mapCanvas.clientWidth/2,mapCanvas.clientHeight/2)}
function selectSite(id,center){
  const p=sites().find(s=>s.id===id);if(!p)return;
  if(p.kind>=4)atlasId('minorSites').checked=true;
  selectedSite=id;syncSites();
  if(center){camera.x=p.xy[0];camera.y=p.xy[1];camera.zoom=Math.max(4,camera.zoom)}
  atlasDetails();drawAtlas();
}
function localPoint(e){const r=mapCanvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
mapCanvas.onwheel=e=>{e.preventDefault();const {x,y}=localPoint(e);zoomAt(e.deltaY<0?1.3:1/1.3,x,y)};
mapCanvas.onpointerdown=e=>{if(e.button!==0)return;mapCanvas.setPointerCapture(e.pointerId);const pt=localPoint(e);gestures.set(e.pointerId,pt);if(gestures.size===1){dragStart=pt;dragged=false}else dragged=true};
mapCanvas.onpointermove=e=>{
  const old=gestures.get(e.pointerId);if(!old)return;
  const pt=localPoint(e);gestures.set(e.pointerId,pt);
  const other=Array.from(gestures).find(([id])=>id!==e.pointerId)?.[1];
  if(other){const before=Math.hypot(old.x-other.x,old.y-other.y),after=Math.hypot(pt.x-other.x,pt.y-other.y);if(before>2&&after>2)zoomAt(after/before,(other.x+pt.x)/2,(other.y+pt.y)/2);return}
  if(!dragged && Math.hypot(pt.x-dragStart.x,pt.y-dragStart.y)<4)return;
  dragged=true;const {k}=metrics();camera.x-=(pt.x-old.x)/k;camera.y+=(pt.y-old.y)/k;drawAtlas();
};
mapCanvas.onpointerup=e=>{
  if(!gestures.has(e.pointerId))return;
  gestures.delete(e.pointerId);if(dragged)return;
  const {x,y}=localPoint(e);let best=null,dist=13;
  for(const p of visibleSites()){const [a,b]=screenPoint(...p.xy),d=Math.hypot(a-x,b-y);if(d<dist){best=p;dist=d}}
  if(best)selectSite(best.id,false);
};
mapCanvas.onpointercancel=e=>{gestures.delete(e.pointerId);dragged=true};
atlasId('zoomIn').onclick=()=>zoomCenter(1.5);atlasId('zoomOut').onclick=()=>zoomCenter(1/1.5);
atlasId('fitWorld').onclick=()=>{Object.assign(camera,{x:231,y:146,zoom:1});drawAtlas()};
atlasId('myShip').onclick=()=>{if(atlasSave){[camera.x,camera.y]=atlasSave.xy;camera.zoom=5;drawAtlas()}};
atlasId('expandMap').hidden=!document.fullscreenEnabled;
atlasId('expandMap').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else atlasId('atlasFrame').requestFullscreen()};
document.addEventListener('fullscreenchange',()=>{atlasId('expandMap').textContent=document.fullscreenElement?'Exit full screen':'Full screen';drawAtlas()});
atlasId('atlasLabels').onchange=drawAtlas;
atlasId('minorSites').onchange=()=>{syncSites();atlasDetails();drawAtlas()};
atlasId('atlasSites').onchange=e=>{if(e.target.value!=='')selectSite(Number(e.target.value),true);else{selectedSite=null;atlasDetails();drawAtlas()}};
mapCanvas.onkeydown=e=>{
  const {k}=metrics(),step=45/k;
  switch(e.key){case '+':case '=':zoomCenter(1.5);break;case '-':zoomCenter(1/1.5);break;
  case 'ArrowLeft':camera.x-=step;break;case 'ArrowRight':camera.x+=step;break;case 'ArrowUp':camera.y+=step;break;case 'ArrowDown':camera.y-=step;break;default:return}
  e.preventDefault();drawAtlas();
};
new ResizeObserver(drawAtlas).observe(mapCanvas);
