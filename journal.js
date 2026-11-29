const viewNames = {finder:'Port Finder',port:'In Port',market:'Merchant Ledger',status:'Status',fleet:'Fleet Status',personal:'Personal Status',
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
  byId('inPort').hidden=id!=='port';
  byId('merchants').hidden=id!=='market';
  const isJournal=!['finder','port','market'].includes(id);
  byId('journal').hidden=!isJournal;
  if(!isJournal)return;
  const entry=observations.find(x=>x.id===id);
  const version=[id,entry?.time,latestSave?.time,latestSave?.file].join('|');
  if(renderedKey===version)return;
  renderedKey=version;
  byId('pageTitle').textContent=viewNames[id];
  const savedLog=byId('savedLog');
  savedLog.hidden=id!=='log';
  if(id==='log'){
    savedLog.replaceChildren();
    const entries=latestSave?.intel?.log;
    if(Array.isArray(entries)){
      savedLog.append(node('p',entries.length+' saved events · '+latestSave.file+' · '+new Date(latestSave.time*1000).toLocaleString()));
      if(entries.length){
        const wrap=node('div');wrap.className='scroll';
        table(wrap,['Game month','Event','Place'],entries.slice().reverse().map(row=>[row.date,row.title,row.place||'—']));
        savedLog.append(wrap);
      }
    }else savedLog.append(node('p',latestSave?'Restart Quartermaster to load the saved log.':'Waiting for a game save.'));
  }
  const img=byId('capture'),link=byId('fullFrame');
  img.hidden=link.hidden=!entry?.time;
  byId('pageStamp').textContent=entry?.time?'Last observed on this PC · '+new Date(entry.time*1000).toLocaleString():
    'Waiting for this page. Open it in the foreground game window for at least three seconds.';
  byId('pageStamp').hidden=id==='log'&&!entry?.time;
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
  latestSave=state.save;selectPage();
  const response=await fetch('/pages.json');
  if(!response.ok)throw new Error('Page readings unavailable');
  observations=await response.json();selectPage();
}

const countryNames = ['Spain','England','France','Holland'];

function nearbyTradeRuns(save, origin, radius, capacity, live) {
  if (!Number.isSafeInteger(capacity) || capacity <= 0) return [];
  const counterMatches = live?.match === origin.name && live.time >= save.time &&
    live.prices.every((price, i) => price === origin.prices[i]);
  const stock = counterMatches ? live.stock : origin.stock;
  const routes = [];
  for (const port of save.ports) {
    const distance = Math.hypot(port.xy[0]-origin.xy[0], port.xy[1]-origin.xy[1]);
    if (port.id === origin.id || distance > radius) continue;
    // Plan cargo by margin per ton, with a shared purchase budget and a single buyer's purse.
    const quotes = origin.prices.slice(0,5).map((buy,i) => ({i,buy,sell:port.prices[i],margin:port.prices[i]-buy}))
      .filter(q => q.buy > 0 && q.margin > 0 && stock[q.i] > 0)
      .sort((a,b) => b.margin-a.margin || a.buy-b.buy);
    let cost=0, revenue=0, tons=0;
    const cargo=[];
    for (const q of quotes) {
      const n=Math.min(capacity-tons,stock[q.i],Math.floor((save.captain.gold-cost)/q.buy),
        Math.floor((port.gold-revenue)/q.sell));
      if (n>0) {
        cargo.push({...q,n});tons+=n;cost+=n*q.buy;revenue+=n*q.sell;
      }
    }
    if (tons) routes.push({name:port.name,distance,cargo,cost,revenue,profit:revenue-cost});
  }
  return routes.sort((a,b)=>b.profit-a.profit || a.distance-b.distance || a.name.localeCompare(b.name));
}

function showLocalLeads(save,origin,radius) {
  const box=byId('hintLeads');box.replaceChildren();
  if(!save?.intel){box.append(node('p',save?'Restart Quartermaster to read the mission and log records in this save.':'Waiting for a save.'));return}
  if(!origin){box.append(node('p','Select a departure port to look for leads.'));return}
  const nearby=save.intel.leads.map(l=>({...l,distance:Math.hypot(l.xy[0]-origin.xy[0],l.xy[1]-origin.xy[1])}))
    .filter(l=>l.distance<=radius).sort((a,b)=>a.distance-b.distance || (b.stamp??-1)-(a.stamp??-1));
  const seen=new Set(), rows=[];
  for(const lead of nearby){
    const key=JSON.stringify([lead.place,lead.title,lead.source]);
    if(seen.has(key))continue;
    seen.add(key);
    let source=lead.source;
    if(lead.stamp!=null && save.intel.ticks>=lead.stamp){
      const days=Math.floor((save.intel.ticks-lead.stamp)/197.2);
      source+=days?' · about '+days+' game days ago':' · same game day';
    }
    let action='Watch the approaches to the port.';
    if(lead.title.includes('criminal')||lead.title.endsWith('sighted'))action='Ask the bartender for a newer lead.';
    if(lead.title==='Criminal captured')action='Recorded outcome.';
    if(lead.title.includes('governor'))action='Look for the governor’s ship offshore.';
    rows.push([lead.title,lead.place,lead.distance?lead.distance.toFixed(1)+' units':'Here',action,source]);
  }
  if(rows.length){box.className='scroll';table(box,['Lead','Port','Distance','What to do','Source'],rows)}
  else box.append(node('p','No recorded leads in this radius. Try a wider search or visit the tavern.'));
}

let originOptionsKey='', renderedBriefing='';
function renderPortHints(){
  const save=snapshot?.save, select=byId('hintOrigin'), ports=save?.ports||[];
  const names=ports.map(p=>p.name).sort((a,b)=>a.localeCompare(b));
  const optionsKey=JSON.stringify(names);
  if(optionsKey!==originOptionsKey){
    const old=select.value;select.replaceChildren(new Option('Follow saved port',''));
    for(const name of names)select.add(new Option(name,name));
    if(names.includes(old))select.value=old;
    originOptionsKey=optionsKey;
  }
  const origin=ports.find(p=>p.name===(select.value||save?.current));
  const radius=Number(byId('hintRadius').value), capacity=byId('hintHold').valueAsNumber;
  const live=snapshot?.live;
  const key=JSON.stringify([save?.file,save?.time,Boolean(save?.intel),select.value,radius,capacity,live?.match,live?.stock,live?.prices,live?.time>=save?.time]);
  if(key===renderedBriefing)return;
  renderedBriefing=key;
  byId('portTitle').textContent=origin?origin.name+' briefing':'In port';
  byId('portStamp').textContent=save?(select.value?'Selected port':'Last saved port')+' · '+clock(save.time):'Waiting for a game save.';
  showLocalLeads(save,origin,radius);
  const nation=countryNames[origin?.nation];
  const town=origin?[nation,Number.isFinite(origin.population)?origin.population.toLocaleString()+' inhabitants':'',
    Number.isFinite(origin.soldiers)?origin.soldiers.toLocaleString()+' soldiers':''].filter(Boolean):[];
  byId('hintTown').textContent=town.join(' · ');
  const relations=(save?.intel?.relations||[]).filter(r=>r.nations.includes(origin?.nation));
  const diplomacy=['war','peace'].map(state=>{
    const others=relations.filter(r=>r.state===state).map(r=>countryNames[r.nations.find(n=>n!==origin.nation)]);
    return others.length?'At '+state+' with '+others.join(' and ')+'.':'';
  }).filter(Boolean);
  byId('hintRelations').textContent=diplomacy.join(' ');
  const me=save?.leaderboard?.find(r=>r.name===save.header.split('|')[0]), rival=save?.leaderboard?.find(r=>r.rank===me?.rank-1);
  byId('hintRival').textContent=me?'Your piracy rank is #'+me.rank+'.'+(rival?' Next on the leaderboard: '+rival.name+' (#'+rival.rank+').':''):'Pirate rankings appear after a compatible save.';
  byId('hintProgress').textContent=save?.captain?'Campaign progress: '+save.captain.relatives+' relatives found · '+save.captain.cities+' lost cities found.':'';
  byId('hintFood').textContent=origin&&save.captain?'Provisions: '+save.captain.cargo[0]+' tons of food aboard for '+save.captain.crew+' crew. '+origin.name+' quotes '+origin.prices[0]+' gold per ton.':'';
  const routes=origin&&save?.captain?nearbyTradeRuns(save,origin,radius,capacity,live):[];
  const best=routes[0], manifest=byId('hintManifest'), others=byId('hintAlternatives');
  manifest.replaceChildren();others.replaceChildren();
  byId('hintRoute').textContent=best?'Sail to '+best.name:!origin?'Select a priced port':!Number.isSafeInteger(capacity)||capacity<=0?'Enter your free cargo space':'No profitable run in range';
  byId('hintDeal').textContent=best?'Spend '+best.cost+' gold here and sell for an estimated '+best.revenue+' gold, a gain of '+best.profit+' over '+best.distance.toFixed(1)+' map units.':'';
  if(best)table(manifest,['Buy here','Tons','Buy / ton','Sell / ton','Gain'],best.cargo.map(q=>[goods[q.i],q.n,q.buy,q.sell,q.margin*q.n]));
  if(routes.length>1)table(others,['Buyer','Buy here','Distance','Est. gain'],routes.slice(1).map(r=>[r.name,r.cargo.map(q=>q.n+' '+goods[q.i]).join(', '),r.distance.toFixed(1),r.profit+' gold']));
  else others.textContent='No other qualifying buyer in range.';
}
for(const id of ['hintOrigin','hintRadius','hintHold'])byId(id).addEventListener('input',renderPortHints);
