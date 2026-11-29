// World coordinates increase east and north; canvas coordinates increase east and south.
const worldWidth = 462, worldHeight = 293;
let atlasSave, terrainImage, terrainKey, atlasStamp;
const camera = {x:231, y:146, zoom:1};
// Registration of the save's coastline grid on the original 6144 by 3870 chart.
// Origin is in image pixels. A northward step moves upward in the bitmap.
const registration = {originX:624, originY:3845, scaleX:10.30, scaleY:13.00};
let paintedChart, requestedArt=false;
const mapFlags=[];
let marketsById=new Map();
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
  const bounds=chartBounds();
  const ratio=paintedChart?registration.scaleY/registration.scaleX:1;
  const k=Math.min(w/bounds.width,h/(bounds.height*ratio))*camera.zoom;
  return {w,h,k,ky:k*ratio};
}
function chartBounds(){
  if(!paintedChart)return {left:0,bottom:0,width:worldWidth,height:worldHeight};
  const {originX,originY,scaleX,scaleY}=registration;
  return {left:-originX/scaleX,bottom:(originY-paintedChart.height)/scaleY,
    width:paintedChart.width/scaleX,height:paintedChart.height/scaleY};
}
function constrain(){
  const {w,h,k,ky}=metrics(), b=chartBounds();
  if(!k)return;
  const sx=Math.min(b.width/2,w/(2*k)), sy=Math.min(b.height/2,h/(2*ky));
  camera.x=b.left+Math.max(sx,Math.min(b.width-sx,camera.x-b.left));
  camera.y=b.bottom+Math.max(sy,Math.min(b.height-sy,camera.y-b.bottom));
}
function sites(){return atlasSave?.places || atlasSave?.ports || []}
function visibleSites(){return sites().filter(p=>atlasId('minorSites').checked || (p.kind??0)<4)}
function screenPoint(x,y){const {w,h,k,ky}=metrics();return [w/2+(x-camera.x)*k,h/2-(y-camera.y)*ky]}
function loadChartArt(state){
  if(requestedArt)return;
  const source=atlasId('chartSource');
  if(!state.chart_art){
    source.textContent=state.version==='atlas-2'?'Save terrain ·':'Save terrain · Restart Quartermaster to load the installed chart.';
    return;
  }
  requestedArt=true;
  const chart=new Image();
  chart.onload=()=>{paintedChart=chart;source.textContent='Original game chart ·';drawAtlas()};
  chart.onerror=()=>{source.textContent='Save terrain · Original chart unavailable.'};chart.src='/art/caribbean.bmp';
  for(const [i,name] of (state.map_flags||[]).entries()){
    if(!name)continue;
    const flag=new Image();flag.onload=()=>{mapFlags[i]=flag;drawAtlas()};flag.src='/art/'+name+'.png';
  }
}
function setAtlasSave(save){
  if(!save){
    if(atlasSave){atlasStamp=null;atlasSave=null;terrainKey=null;terrainImage=null;selectedSite=null;marketsById.clear();syncSites();atlasDetails();showNearby();drawAtlas();atlasId('atlasStamp').textContent='Waiting for a game save.';document.body.style.removeProperty('--coast')}
    return;
  }
  const stamp=save.file+'|'+save.time;
  if(stamp===atlasStamp)return;
  atlasStamp=stamp; atlasSave=save;marketsById=new Map(save.ports.map(p=>[p.id,p]));
  atlasId('atlasStamp').textContent='Red X marks your saved position · '+sites().length+' locations · '+save.ports.length+' markets · Saved '+new Date(save.time*1000).toLocaleString();
  const key=save.charts?.terrain;
  if(key!==terrainKey){
    terrainKey=key;terrainImage=null;
    if(key){
      const img=new Image();
      img.onload=()=>{if(key!==terrainKey)return;terrainImage=img;drawAtlas();document.body.style.setProperty('--coast','url("'+img.src+'")');lastFinderState='';renderFinder()};
      img.src='data:image/png;base64,'+key;
    }
  }
  if(selectedSite===null)selectedSite=save.ports.find(p=>p.name===save.current)?.id??null;
  syncSites();atlasDetails();showNearby();drawAtlas();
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
  if(p.shipwright)box.append(node('p','Shipwright upgrade: '+p.shipwright));
  const leads=(atlasSave.intel?.leads||[]).filter(l=>l.place===p.name && l.xy[0]===p.xy[0] && l.xy[1]===p.xy[1]);
  const market=marketsById.get(p.id);
  if(market){
    box.append(node('h4','Merchant'),node('p','Purse: '+market.gold.toLocaleString()+' gold'));
    const wrap=node('div');wrap.className='scroll';table(wrap,['Commodity','Unit price','Stock'],goods.map((g,i)=>[g,market.prices[i]+' gold',stockLabel(market,i)]));box.append(wrap);
    const trade=nearbyBuyer(market,layerGood());
    if(trade){
      box.append(node('h4','Nearby trade'));
      const destination=node('button',trade.buyer.name);destination.className='portlink';destination.type='button';
      destination.onclick=()=>selectSite(trade.buyer.id,true);
      const tip=node('p','Buy '+goods[trade.i].toLowerCase()+' here for '+market.prices[trade.i]+' gold/t. ');
      tip.append('Sell at ',destination,' for '+trade.buyer.prices[trade.i]+' gold/t.');box.append(tip,
        node('small','Gain '+trade.margin+' gold/t · '+trade.distance.toFixed(1)+' map units away'));
    }
    const link=node('a','Open port briefing');link.href='#port';link.onclick=()=>{byId('hintOrigin').value=p.name;renderPortHints()};box.append(link);
  }else box.append(node('p','No merchant quotes recorded here.'));
  if(leads.length){
    box.append(node('h4','Local reports'));
    const seen=new Set();
    for(const lead of leads.slice().sort((a,b)=>(b.stamp??-1)-(a.stamp??-1))){
      const key=lead.title+'|'+lead.source;if(seen.has(key))continue;seen.add(key);
      box.append(node('div',lead.title+' · '+lead.source));
    }
  }
}
function nearbyBuyer(origin,good){
  let best;
  for(const buyer of atlasSave.ports){
    const distance=Math.hypot(buyer.xy[0]-origin.xy[0],buyer.xy[1]-origin.xy[1]);
    if(!distance||distance>25)continue;
    for(let i=0;i<5;i++){
      if(good!==null&&good!==i)continue;
      const buy=origin.prices[i],sell=buyer.prices[i],margin=sell-buy;
      if(!origin.stock[i]||buy<=0||buy>atlasSave.captain?.gold||sell>buyer.gold||margin<=0)continue;
      if(!best||margin>best.margin||(margin===best.margin&&distance<best.distance))best={buyer,i,margin,distance};
    }
  }
  return best;
}
function layerGood(){const value=atlasId('mapGood').value;return value===''?null:Number(value)}
function stockLabel(port,i){
  const n=port.stock[i];return n==null?'Unknown':n+(i===5?(n===1?' gun':' guns'):(n===1?' ton':' tons'));
}
function showNearby(){
  const i=layerGood(), box=atlasId('nearMarkets');box.replaceChildren();box.hidden=i===null||!atlasSave;
  if(box.hidden)return;
  box.append(node('h3',goods[i]+' near your ship'));
  const listed=new Set(sites().map(p=>p.id));
  const rows=atlasSave.ports.filter(p=>listed.has(p.id)&&p.stock[i]>0)
    .map(p=>({p,d:Math.hypot(p.xy[0]-atlasSave.xy[0],p.xy[1]-atlasSave.xy[1])}))
    .sort((a,b)=>a.d-b.d||a.p.prices[i]-b.p.prices[i]).slice(0,5);
  if(!rows.length){box.append(node('p',atlasSave.ports.some(p=>p.stock[i]!=null)?'No recorded stock.':'Stock quantities are unknown. Select a port for its quoted price.'));return}
  for(const {p,d} of rows){
    const button=node('button',p.name);button.type='button';button.className='portlink';button.onclick=()=>selectSite(p.id,true);
    const entry=node('div');entry.className='near-quote';entry.append(button,node('small',d.toFixed(1)+' map units · '+p.prices[i]+' gold · '+stockLabel(p,i)));box.append(entry);
  }
}
let labelHits=[];
function drawAtlas(){
  const {w,h,k,ky}=metrics();if(!w||!h)return;
  constrain();
  const dpr=Math.min(2,window.devicePixelRatio||1);
  if(mapCanvas.width!==Math.round(w*dpr)||mapCanvas.height!==Math.round(h*dpr)){mapCanvas.width=Math.round(w*dpr);mapCanvas.height=Math.round(h*dpr)}
  const c=mapCanvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
  if(paintedChart){
    const b=chartBounds(), [left,top]=screenPoint(b.left,b.bottom+b.height);
    c.drawImage(paintedChart,left,top,b.width*k,b.height*ky);
  }else{
    const [left,top]=screenPoint(-.5,worldHeight-.5);
    if(terrainImage)c.drawImage(terrainImage,left,top,worldWidth*k,worldHeight*ky);
    c.lineWidth=1;c.strokeStyle='rgba(103,80,39,.18)';c.beginPath();
    const step=camera.zoom<3?40:10;
    for(let i=0;i<worldWidth;i+=step){const [x]=screenPoint(i,0);c.moveTo(x,0);c.lineTo(x,h)}
    for(let i=0;i<worldHeight;i+=step){const [,y]=screenPoint(0,i);c.moveTo(0,y);c.lineTo(w,y)}c.stroke();
  }
  labelHits=[];
  const i=layerGood(), priceMode=atlasId('mapMeasure').value==='price';
  const points=visibleSites().map(p=>{
    const [x,y]=screenPoint(...p.xy), market=marketsById.get(p.id);
    return {p,x,y,market,selected:p.id===selectedSite};
  }).filter(s=>s.x>=0 && s.x<=w && s.y>=0 && s.y<=h);
  points.sort((a,b)=>Number(b.selected)-Number(a.selected)||Number(!!b.market)-Number(!!a.market)||(a.p.kind??0)-(b.p.kind??0));
  for(const {p,x,y,market,selected} of points.slice().reverse()){
    c.beginPath();c.arc(x,y,selected?5:market?3.8:2.7,0,2*Math.PI);
    c.fillStyle=market?'#b31e13':markerColors[p.nation]||'#655039';c.fill();
    c.strokeStyle='#f3dca0';c.lineWidth=1;c.stroke();
    if(selected){c.beginPath();c.arc(x,y,8,0,2*Math.PI);c.strokeStyle='#462b14';c.lineWidth=2;c.stroke()}
  }
  for(const {p,x,y,market,selected} of points){
    const showName=atlasId('atlasLabels').checked||selected;
    if(i!==null && !market && !selected)continue;
    if(!selected && !showName && i===null)continue;
    const quote=market&&i!==null?(priceMode?market.prices[i]+' g':market.stock[i]==null?'?':market.stock[i]+(i===5?' guns':' t')):'';
    const name=showName?p.name:'';
    const title=[name,quote].filter(Boolean).join(' · ');
    if(!title)continue;
    c.font=(selected?'bold ':'')+'15px Georgia, serif';
    const flag=mapFlags[p.nation], flagSize=flag&&showName?18:0;
    const width=c.measureText(title).width+flagSize+6;
    const options=[[x+7,y-18],[x-width-7,y-18],[x+7,y+2],[x-width-7,y+2]];
    const pos=options.find(([left,top])=>left>=0&&left+width<=w&&top>=0&&top+18<=h&&
      !labelHits.some(b=>left<b.x+b.w+2&&left+width+2>b.x&&top<b.y+19&&top+19>b.y));
    if(!pos)continue;
    const [left,top]=pos;
    if(i!==null){c.fillStyle='#ffebc9eb';c.fillRect(left,top,width,18)}
    c.lineJoin='round';c.strokeStyle='#f5dfb4';c.lineWidth=3;
    c.strokeText(title,left+2,top+14);c.fillStyle=selected?'#7d1b0e':'#42290b';c.fillText(title,left+2,top+14);
    if(flagSize)c.drawImage(flag,left+width-flagSize,top,flagSize,flagSize);
    labelHits.push({id:p.id,x:left,y:top,w:width});
  }
  if(atlasSave){
    const [x,y]=screenPoint(...atlasSave.xy);
    c.beginPath();c.moveTo(x-5,y-6);c.lineTo(x+5,y+6);c.moveTo(x-5,y+6);c.lineTo(x+5,y-6);
    c.strokeStyle='#fff1cc';c.lineWidth=6;c.stroke();c.strokeStyle='#ab1713';c.lineWidth=3;c.stroke();
  }
  atlasId('atlasZoom').textContent=camera.zoom.toFixed(1)+'×';
}
function zoomAt(factor,x,y){
  const m=metrics();if(!m.k)return;
  const wx=camera.x+(x-m.w/2)/m.k,wy=camera.y-(y-m.h/2)/m.ky;
  camera.zoom=Math.max(1,Math.min(24,camera.zoom*factor));
  const {k,ky}=metrics();camera.x=wx-(x-m.w/2)/k;camera.y=wy+(y-m.h/2)/ky;drawAtlas();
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
  dragged=true;const {k,ky}=metrics();camera.x-=(pt.x-old.x)/k;camera.y+=(pt.y-old.y)/ky;drawAtlas();
};
mapCanvas.onpointerup=e=>{
  if(!gestures.has(e.pointerId))return;
  gestures.delete(e.pointerId);if(dragged)return;
  const {x,y}=localPoint(e);let best=null,dist=7;
  for(const p of visibleSites()){const [a,b]=screenPoint(...p.xy),d=Math.hypot(a-x,b-y);if(d<dist){best=p;dist=d}}
  const label=labelHits.find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+18);
  if(best||label)selectSite(best?.id??label.id,false);
};
mapCanvas.onpointercancel=e=>{gestures.delete(e.pointerId);dragged=true};
atlasId('zoomIn').onclick=()=>zoomCenter(1.5);atlasId('zoomOut').onclick=()=>zoomCenter(1/1.5);
atlasId('fitWorld').onclick=()=>{Object.assign(camera,{x:231,y:146,zoom:1});drawAtlas()};
atlasId('myShip').onclick=()=>{if(atlasSave){[camera.x,camera.y]=atlasSave.xy;camera.zoom=5;drawAtlas()}};
atlasId('expandMap').hidden=!document.fullscreenEnabled;
atlasId('expandMap').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else atlasId('atlasFrame').requestFullscreen()};
document.addEventListener('fullscreenchange',()=>{atlasId('expandMap').textContent=document.fullscreenElement?'Exit full screen':'Full screen';drawAtlas()});
atlasId('atlasLabels').onchange=drawAtlas;
atlasId('mapGood').onchange=()=>{atlasId('mapMeasure').disabled=layerGood()===null;showNearby();atlasDetails();drawAtlas()};
atlasId('mapMeasure').onchange=drawAtlas;
atlasId('minorSites').onchange=()=>{syncSites();atlasDetails();drawAtlas()};
atlasId('atlasSites').onchange=e=>{if(e.target.value!=='')selectSite(Number(e.target.value),true);else{selectedSite=null;atlasDetails();drawAtlas()}};
mapCanvas.onkeydown=e=>{
  const {k}=metrics(),step=45/k;
  switch(e.key){case '+':case '=':zoomCenter(1.5);break;case '-':zoomCenter(1/1.5);break;
  case 'ArrowLeft':camera.x-=step;break;case 'ArrowRight':camera.x+=step;break;case 'ArrowUp':camera.y+=step;break;case 'ArrowDown':camera.y-=step;break;default:return}
  e.preventDefault();drawAtlas();
};
new ResizeObserver(drawAtlas).observe(mapCanvas);
