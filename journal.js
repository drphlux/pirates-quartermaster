const viewNames = {finder:'Port Finder',market:'Merchant Ledger',status:'Status',fleet:'Fleet Status',personal:'Personal Status',
  log:"Captain's Log",treasure:'Treasure Map',world:'World Map',pirates:'Top 10 Pirates',pedia:'Pirate-O-Pedia'};
const byId = id => document.getElementById(id);
let observations = [], latestSave, renderedKey;

function node(tag, text) {
  const result = document.createElement(tag);
  if (text !== undefined) result.textContent = text;
  return result;
}

function drawBars(title, pairs) {
  const figure = node('figure'), rows = node('div');
  rows.className = 'bars';
  const max = Math.max(1, ...pairs.map(p => p[1]));
  for (const [name, value] of pairs) {
    const line = node('div'), bar = node('progress');
    line.className = 'bar'; bar.max = max; bar.value = value;
    bar.setAttribute('aria-label', name + ' ' + value);
    line.append(node('span', name),bar,node('span',value.toLocaleString()));
    rows.append(line);
  }
  figure.append(node('figcaption',title), rows);
  return figure;
}

function portChart(save) {
  const figure = node('figure'), canvas = node('canvas');
  canvas.width = 1000; canvas.height = 480; canvas.className = 'plot';
  const ctx = canvas.getContext('2d');
  const ports = save.ports, coords = [...ports.map(p=>p.xy),save.xy];
  const xs = coords.map(p=>p[0]), ys = coords.map(p=>p[1]);
  const x0=Math.min(...xs), y1=Math.max(...ys);
  const scale=Math.min(910/Math.max(1,Math.max(...xs)-x0),400/Math.max(1,y1-Math.min(...ys)));
  const project = ([x,y]) => [36+(x-x0)*scale,36+(y1-y)*scale];
  ctx.strokeStyle='#2c484e';
  for(let x=0;x<1000;x+=50){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,480);ctx.stroke()}
  for(let y=0;y<480;y+=50){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(1000,y);ctx.stroke()}
  const markers=ports.map(port=>{
    const [x,y]=project(port.xy);
    ctx.fillStyle=['#f1d781','#ef9189','#7db8fd','#efac79'][port.nation] || '#d8dfcb';
    ctx.beginPath();ctx.arc(x,y,4,0,2*Math.PI);ctx.fill();
    return {x,y,name:port.name};
  });
  const [x,y]=project(save.xy);
  ctx.strokeStyle='white';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,8,0,2*Math.PI);ctx.stroke();
  const caption=node('figcaption','Saved position (white ring) and merchant ports. Point at a port for its name.');
  function select(event){
    const rect=canvas.getBoundingClientRect(), mx=(event.clientX-rect.left)*canvas.width/rect.width, my=(event.clientY-rect.top)*canvas.height/rect.height;
    const hit=markers.find(p=>Math.hypot(mx-p.x,my-p.y)<12);
    caption.textContent=hit?hit.name:'Saved position (white ring) and merchant ports';
  }
  canvas.setAttribute('aria-label','Relative port positions and the captain’s saved position');
  canvas.addEventListener('pointermove',select); canvas.addEventListener('click',select);
  figure.append(caption,canvas);return figure;
}

function detailsFor(id,save) {
  const box = byId('saveDetails');
  box.replaceChildren();
  if(!save?.captain || !['status','fleet','personal','world','pirates'].includes(id)) return;
  const c=save.captain;
  box.append(node('p','From '+save.file+' · '+new Date(save.time*1000).toLocaleString()));
  const stats={status:[['Gold aboard',c.gold],['Crew',c.crew]],fleet:[['Ships',c.ships],['Crew',c.crew],['Cannon',c.cargo[5]]],
    personal:[['Personal wealth (gold)',c.wealth],['Relatives found',c.relatives],['Lost cities found',c.cities]]};
  if(stats[id]){
    const line=node('div');line.id='summary';
    for(const [label,value] of stats[id])line.append(node('p',label+' · '+value));
    box.append(line);
  }
  if(id==='status') box.append(drawBars('Cargo aboard (tons)', ['Food','Luxuries','Goods','Spice','Sugar'].map((s,i)=>[s,c.cargo[i]])));
  if(id==='world') box.append(portChart(save));
  if(id==='pirates' && save.leaderboard.length){
    box.append(drawBars('Gold plundered',save.leaderboard.map(p=>[p.name,p.gold])));
    const wrap=node('div');wrap.className='scroll';
    table(wrap,['Rank','Pirate','Ships','Towns','Promotions','Treasures','Items'],save.leaderboard.map(p=>[p.rank,p.name,p.ships,p.towns,p.promotions,p.treasures,p.items]));
    box.append(wrap);
  }
}

function selectPage(){
  const key=location.hash.slice(1);
  const id=Object.hasOwn(viewNames,key)?key:'finder';
  for(const b of byId('tabs').children)b.setAttribute('aria-pressed',String(b.dataset.page===id));
  byId('finder').hidden=id!=='finder';
  byId('merchants').hidden=id!=='market';
  byId('journal').hidden=id==='market'||id==='finder';
  if(id==='market'||id==='finder')return;
  const entry=observations.find(x=>x.id===id);
  const version=[id,entry?.time,latestSave?.time,latestSave?.file].join('|');
  if(renderedKey===version)return;
  renderedKey=version;
  byId('pageTitle').textContent=viewNames[id];
  const img=byId('capture'),link=byId('fullFrame');
  img.hidden=link.hidden=!entry?.time;
  byId('pageStamp').textContent=entry?.time?'Last observed on this PC · '+new Date(entry.time*1000).toLocaleString():
    'Waiting for this page. Open it in the foreground game window for at least three seconds.';
  if(entry?.time){
    const src='/page/'+id+'?v='+entry.time;
    img.alt='Latest observed '+viewNames[id]+' screen';img.src=src;link.href=src;
  } else {img.removeAttribute('src');link.removeAttribute('href')}
  detailsFor(id,latestSave);
}

for(const [key,title] of Object.entries(viewNames)){
  const button=node('button',title);
  button.type='button';button.dataset.page=key;
  button.addEventListener('click',()=>{location.hash=key});
  byId('tabs').append(button);
}
window.addEventListener('hashchange',selectPage);
selectPage();
async function refreshJournal(state){
  const response=await fetch('/pages.json');
  if(!response.ok)throw new Error('Page readings unavailable');
  observations=await response.json(); latestSave=state.save;selectPage();
}
