const canvas=document.getElementById("game"),ctx=canvas.getContext("2d"),wrap=document.getElementById("mapWrap");
let W=430,H=500,DPR=1,last=0;
const ui={
  budget:document.getElementById("budget"),population:document.getElementById("population"),traffic:document.getElementById("traffic"),happiness:document.getElementById("happiness"),
  notice:document.getElementById("notice"),card:document.getElementById("selectedCard"),modal:document.getElementById("modal"),modalContent:document.getElementById("modalContent")
};
function resize(){let r=wrap.getBoundingClientRect();W=r.width;H=r.height;DPR=devicePixelRatio||1;canvas.width=W*DPR;canvas.height=H*DPR;ctx.setTransform(DPR,0,0,DPR,0,0)} addEventListener("resize",resize);

const state={
  running:false,budget:35000,population:1250,traffic:100,happiness:100,day:1,selected:null,t:0,
  roads:[],buildings:[],cars:[],crews:[],issues:[],particles:[],
  departments:{roads:{label:"Roads",ready:true,color:"#e1a435"},grounds:{label:"Grounds",ready:true,color:"#62a957"},water:{label:"Water",ready:true,color:"#66b8da"},sewer:{label:"Sewer",ready:true,color:"#958675"}},
  upgrades:{road:0,parks:0,signals:0,water:0,sewer:0}
};

const nodes={
  farms:{x:.08,y:.36},west:{x:.20,y:.48},bridge:{x:.37,y:.50},village:{x:.52,y:.46},school:{x:.67,y:.38},east:{x:.94,y:.53},
  north:{x:.31,y:.17},market:{x:.49,y:.27},trappe:{x:.72,y:.22},industrial:{x:.80,y:.43},
  yard:{x:.50,y:.68},park:{x:.30,y:.58},river:{x:.22,y:.80},oaks:{x:.64,y:.82},hospital:{x:.86,y:.67},south:{x:.56,y:.95}
};
const roadDefs=[
  ["farms","west",1],["west","bridge",1],["bridge","village",2],["village","school",2],["school","east",1],
  ["north","market",1],["market","village",1],["market","trappe",1],["trappe","school",1],["trappe","industrial",1],["industrial","school",1],
  ["west","park",1],["park","river",1],["river","oaks",1],["oaks","south",1],["village","yard",1],["yard","park",1],["yard","oaks",1],
  ["yard","hospital",1],["hospital","east",1],["hospital","oaks",1],["village","hospital",1],["north","west",1],["north","park",1]
];
function P(k){return{x:nodes[k].x*W,y:nodes[k].y*H}}
function rid(a,b){return[a,b].sort().join("_")}
function quadPoint(A,B,t,curve=0){let mx=(A.x+B.x)/2+curve,my=(A.y+B.y)/2-curve;return{x:(1-t)*(1-t)*A.x+2*(1-t)*t*mx+t*t*B.x,y:(1-t)*(1-t)*A.y+2*(1-t)*t*my+t*t*B.y}}
function getRoad(id){return state.roads.find(r=>r.id===id)}
function toast(txt){ui.notice.textContent=txt;ui.notice.classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>ui.notice.classList.remove("show"),1500)}

function initTown(){
  state.roads=roadDefs.map(([a,b,l],i)=>({id:rid(a,b),a,b,level:l,curve:Math.sin(i*1.7)*18,condition:100}));
  state.buildings=[
    {type:"farm",x:.10,y:.29},{type:"farm",x:.15,y:.38},{type:"home",x:.25,y:.43},{type:"home",x:.30,y:.53},{type:"home",x:.34,y:.18},{type:"home",x:.77,y:.25},
    {type:"shop",x:.50,y:.40},{type:"shop",x:.57,y:.49},{type:"school",x:.69,y:.34},{type:"industrial",x:.83,y:.42},{type:"yard",x:.49,y:.63},
    {type:"park",x:.30,y:.64},{type:"home",x:.21,y:.86},{type:"home",x:.67,y:.88},{type:"hospital",x:.89,y:.66},{type:"water",x:.58,y:.72}
  ];
  for(let i=0;i<44;i++)spawnCar();
}
function neighbors(n){return state.roads.filter(r=>r.a===n||r.b===n).map(r=>r.a===n?r.b:r.a)}
function chooseNext(from,to){
  if(state.roads.some(r=>r.id===rid(from,to)))return to;
  let ns=neighbors(from); if(!ns.length)return to;
  let best=ns[Math.floor(Math.random()*ns.length)],bd=1e9;
  ns.forEach(n=>{let A=P(n),B=P(to),d=Math.hypot(A.x-B.x,A.y-B.y);if(d<bd&&Math.random()>.18){bd=d;best=n}});
  return best;
}
function spawnCar(){
  let keys=Object.keys(nodes),from=keys[Math.floor(Math.random()*keys.length)],to=keys[Math.floor(Math.random()*keys.length)];
  while(to===from)to=keys[Math.floor(Math.random()*keys.length)];
  state.cars.push({from,to,next:chooseNext(from,to),t:Math.random(),speed:.045+Math.random()*.04,color:["#ffffff","#4d8fd8","#e9564d","#f3c849","#697574","#dfe4e7"][Math.floor(Math.random()*6)]});
}
function drawBackground(){
  let grd=ctx.createLinearGradient(0,0,0,H);grd.addColorStop(0,"#a9d98f");grd.addColorStop(1,"#74b964");ctx.fillStyle=grd;ctx.fillRect(0,0,W,H);
  // river / creek
  ctx.strokeStyle="#62b9e8";ctx.lineWidth=24;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(W*.04,H*.88);ctx.bezierCurveTo(W*.24,H*.76,W*.20,H*.62,W*.38,H*.53);ctx.bezierCurveTo(W*.55,H*.45,W*.66,H*.35,W*.92,H*.18);ctx.stroke();
  ctx.strokeStyle="rgba(255,255,255,.25)";ctx.lineWidth=5;ctx.stroke();
  // open space blobs
  blob(W*.24,H*.65,85,55,"rgba(90,185,85,.55)");
  blob(W*.78,H*.18,75,45,"rgba(221,237,207,.55)");
}
function blob(x,y,rx,ry,c){ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,rx,ry,.25,0,Math.PI*2);ctx.fill()}
function drawRoad(r){
  let A=P(r.a),B=P(r.b),issue=state.issues.find(i=>i.roadId===r.id&&!i.repairing);
  let w=12+r.level*5+state.upgrades.road*1.5;
  line(A,B,w+7,"rgba(255,255,255,.34)",.85,r.curve);
  line(A,B,w,issue?"#a83a31":"#5e6d66",issue?.92:.92,r.curve);
  line(A,B,Math.max(3,w-8),issue?"#f1bf43":"rgba(246,244,224,.55)",.85,r.curve);
}
function line(A,B,w,c,a,curve){ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineCap="round";ctx.lineJoin="round";ctx.beginPath();ctx.moveTo(A.x,A.y);ctx.quadraticCurveTo((A.x+B.x)/2+curve,(A.y+B.y)/2-curve,B.x,B.y);ctx.stroke();ctx.restore()}
function isoBuilding(b){
  let x=b.x*W,y=b.y*H;
  ctx.save();ctx.translate(x,y);
  ctx.shadowColor="rgba(0,0,0,.20)";ctx.shadowBlur=10;ctx.shadowOffsetY=6;
  if(b.type==="home"){box("#e9c46a","#b65b46",28,22,18)}
  if(b.type==="farm"){box("#e7d796","#96663c",34,20,14);ctx.fillStyle="#d7bf73";ctx.fillRect(-24,15,48,18)}
  if(b.type==="shop"){box("#86c7e5","#4f7a9a",40,26,22);windows(4)}
  if(b.type==="school"){box("#f0d38a","#9d5c45",46,30,24);windows(5)}
  if(b.type==="industrial"){box("#cfc9c0","#777",52,28,24);ctx.fillStyle="#777";ctx.fillRect(10,-38,8,18)}
  if(b.type==="yard"){box("#c9b99c","#4d5b56",48,28,20);ctx.fillStyle="#4d5b56";ctx.fillRect(-18,-12,12,14);ctx.fillRect(6,-12,12,14)}
  if(b.type==="park"){tree(-12,-8);tree(10,-12);ctx.fillStyle="#a97943";ctx.fillRect(-20,8,40,5)}
  if(b.type==="hospital"){box("#ffdfe2","#bf515d",46,30,24);ctx.fillStyle="#bf515d";ctx.fillRect(-4,-25,8,22);ctx.fillRect(-11,-18,22,8)}
  if(b.type==="water"){ctx.fillStyle="#8ecae6";ctx.beginPath();ctx.ellipse(0,-18,18,8,0,0,Math.PI*2);ctx.fill();ctx.fillRect(-18,-18,36,28);ctx.beginPath();ctx.ellipse(0,10,18,8,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle="rgba(0,0,0,.25)";ctx.stroke()}
  ctx.restore();
}
function box(body,roof,w,h,z){ctx.fillStyle=body;ctx.fillRect(-w/2,-h,w,h);ctx.fillStyle="rgba(0,0,0,.18)";ctx.fillRect(-w/2,0,w,z);ctx.strokeStyle="rgba(0,0,0,.25)";ctx.strokeRect(-w/2,-h,w,h+z);ctx.fillStyle=roof;ctx.beginPath();ctx.moveTo(-w/2-4,-h);ctx.lineTo(0,-h-18);ctx.lineTo(w/2+4,-h);ctx.closePath();ctx.fill()}
function windows(n){ctx.fillStyle="rgba(255,255,255,.75)";for(let i=0;i<n;i++)ctx.fillRect(-17+i*8,-18,5,6)}
function tree(x,y){ctx.fillStyle="#75451f";ctx.fillRect(x-2,y,4,16);ctx.fillStyle="#4c9c48";ctx.beginPath();ctx.arc(x,y-5,12,0,7);ctx.fill()}
function drawVehicle(car){
  let r=getRoad(rid(car.from,car.next)); if(!r)return;
  let A=P(car.from),B=P(car.next),p=quadPoint(A,B,car.t,r.curve),p2=quadPoint(A,B,Math.min(1,car.t+.02),r.curve),ang=Math.atan2(p2.y-p.y,p2.x-p.x);
  let blocked=state.issues.some(i=>i.roadId===r.id&&!i.repairing);
  ctx.save();ctx.translate(p.x,p.y-3);ctx.rotate(ang);ctx.fillStyle=blocked?(car.t>.42?"#c2352f":"#e2574c"):car.color;ctx.strokeStyle="rgba(0,0,0,.26)";ctx.lineWidth=1;roundRect(-7,-4,14,8,3,true,true);ctx.fillStyle="rgba(255,255,255,.65)";roundRect(-2,-3,5,6,2,true,false);ctx.restore();
}
function drawTruck(c){
  let dx=c.tx-c.x,dy=c.ty-c.y,ang=Math.atan2(dy,dx);
  ctx.save();ctx.translate(c.x,c.y);ctx.rotate(ang);truckArt(c.type,c.phase);ctx.restore();
  if(c.arrived){ctx.strokeStyle="#f4c542";ctx.lineWidth=4;ctx.beginPath();ctx.arc(c.tx,c.ty,24,-Math.PI/2,-Math.PI/2+Math.PI*2*(1-c.work/c.total));ctx.stroke()}
}
function truckArt(type,phase){
  let colors={roads:"#e1a435",grounds:"#62a957",water:"#66b8da",sewer:"#958675"};ctx.shadowColor="rgba(0,0,0,.22)";ctx.shadowBlur=8;ctx.shadowOffsetY=3;ctx.fillStyle=colors[type];ctx.strokeStyle="rgba(0,0,0,.35)";ctx.lineWidth=1.3;roundRect(-17,-9,34,18,5,true,true);ctx.fillStyle="#f8f3df";roundRect(-14,-7,11,14,3,true,true);ctx.shadowColor="transparent";ctx.fillStyle="#202824";ctx.beginPath();ctx.arc(-10,10,4,0,7);ctx.arc(10,10,4,0,7);ctx.fill();ctx.fillStyle=`rgba(255,195,40,${.45+Math.sin(phase*8)*.35})`;ctx.beginPath();ctx.arc(-2,-11,4,0,7);ctx.fill();if(type==="grounds"){ctx.strokeStyle="#e6ebe6";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(2,-9);ctx.lineTo(22,-18+Math.sin(phase)*2);ctx.stroke();ctx.fillStyle="#7bc063";ctx.beginPath();ctx.arc(24,-18,6,0,7);ctx.fill()}if(type==="roads"){ctx.fillStyle="#404540";ctx.fillRect(2,-6,13,11)}if(type==="water"){ctx.fillStyle="#e4f7ff";ctx.beginPath();ctx.arc(7,0,7,0,7);ctx.fill()}if(type==="sewer"){ctx.fillStyle="#c7c8bf";ctx.beginPath();ctx.arc(7,0,8,0,7);ctx.fill()}}
function drawIssue(i){
  ctx.save();ctx.shadowColor="rgba(0,0,0,.28)";ctx.shadowBlur=9;ctx.shadowOffsetY=4;ctx.fillStyle=state.selected?.id===i.id?"#fff3bc":"#fff";ctx.strokeStyle=state.selected?.id===i.id?"#f0c53d":"#263b31";ctx.lineWidth=state.selected?.id===i.id?4:2;ctx.beginPath();ctx.arc(i.x,i.y,18,0,7);ctx.fill();ctx.stroke();ctx.shadowColor="transparent";issueIcon(i.kind,i.x,i.y);ctx.fillStyle="#9b362f";ctx.font="900 9px Arial";ctx.textAlign="center";ctx.fillText(Math.ceil(i.timer),i.x,i.y+29);ctx.restore()
}
function issueIcon(kind,x,y){ctx.save();ctx.translate(x,y);if(kind==="pothole"||kind==="sinkhole"){ctx.fillStyle=kind==="sinkhole"?"#241f1d":"#494039";ctx.beginPath();ctx.ellipse(0,2,10,6,0,0,7);ctx.fill()}else if(kind==="tree"||kind==="limbs"){ctx.strokeStyle="#6d3c1e";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-10,6);ctx.lineTo(9,-5);ctx.stroke();ctx.fillStyle="#438e40";ctx.beginPath();ctx.arc(-5,-5,7,0,7);ctx.arc(7,-9,6,0,7);ctx.arc(8,2,6,0,7);ctx.fill()}else if(kind==="water"||kind==="hydrant"){ctx.fillStyle="#4db4eb";ctx.beginPath();ctx.moveTo(0,-11);ctx.bezierCurveTo(10,0,7,11,0,11);ctx.bezierCurveTo(-7,11,-10,0,0,-11);ctx.fill()}else if(kind==="sewer"){ctx.fillStyle="#555";ctx.beginPath();ctx.arc(0,0,9,0,7);ctx.fill();ctx.strokeStyle="#222";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-7,0);ctx.lineTo(7,0);ctx.moveTo(0,-7);ctx.lineTo(0,7);ctx.stroke()}else if(kind==="signal"){ctx.fillStyle="#2d302e";roundRect(-5,-10,10,20,2,true,true);["#d83b34","#f1c33d","#44a957"].forEach((col,j)=>{ctx.fillStyle=col;ctx.beginPath();ctx.arc(0,-5+j*5,2.8,0,7);ctx.fill()})}else{ctx.strokeStyle="#555";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-11,4);ctx.lineTo(11,4);ctx.stroke();ctx.strokeStyle="#bd3a31";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-7,-5);ctx.lineTo(7,8);ctx.moveTo(7,-5);ctx.lineTo(-7,8);ctx.stroke()}ctx.restore()}
function roundRect(x,y,w,h,r,fill,stroke){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();if(fill)ctx.fill();if(stroke)ctx.stroke()}

const issueSpecs={roads:[["Pothole Cluster","pothole",350,7,7],["Signal Failure","signal",650,9,11],["Bridge Repair","bridge",1400,14,19]],grounds:[["Tree Blocking Road","tree",450,8,12],["Storm Limb Cleanup","limbs",300,6,7]],water:[["Water Main Break","water",1200,15,20],["Hydrant Leak","hydrant",500,8,8]],sewer:[["Sewer Backup","sewer",850,12,13],["Sinkhole","sinkhole",1550,16,22]]};
function spawnIssue(){
  if(!state.running||state.issues.length>7)return;
  let crews=Object.keys(issueSpecs),crew=crews[Math.floor(Math.random()*crews.length)],spec=issueSpecs[crew][Math.floor(Math.random()*issueSpecs[crew].length)],r=state.roads[Math.floor(Math.random()*state.roads.length)];
  let A=P(r.a),B=P(r.b),t=.32+Math.random()*.36,p=quadPoint(A,B,t,r.curve);
  state.issues.push({id:Date.now()+Math.random(),roadId:r.id,crew,name:spec[0],kind:spec[1],cost:spec[2],repair:spec[3],impact:spec[4],x:p.x+(Math.random()*14-7),y:p.y+(Math.random()*14-7),timer:40,repairing:false});
  toast("New work order: "+spec[0]);
}
function select(x,y){let found=null;for(let i of state.issues)if(Math.hypot(i.x-x,i.y-y)<30)found=i;state.selected=found;renderCard()}
function renderCard(){document.querySelectorAll(".crew").forEach(b=>b.classList.remove("recommended"));if(!state.selected){ui.card.innerHTML='<div class="empty"><b>No work order selected</b><span>Tap an issue marker on a road.</span></div>';return}let i=state.selected;ui.card.innerHTML=`<div class="orderTitle">${i.name}<small>${state.departments[i.crew].label}</small></div><div class="orderMeta"><div>Cost<b>$${i.cost}</b></div><div>Repair<b>${i.repair}s</b></div><div>Traffic<b>-${i.impact}</b></div></div>`;document.querySelector(`[data-crew="${i.crew}"]`).classList.add("recommended")}
function dispatch(type){
  let i=state.selected;if(!i)return toast("Select a work order first");
  if(i.crew!==type)return toast("Wrong department");
  let d=state.departments[type];if(!d.ready)return toast(d.label+" crew is busy");
  if(state.budget<i.cost)return toast("Not enough budget");
  d.ready=false;i.repairing=true;state.budget-=i.cost;let y=P("yard");
  state.crews.push({type,issueId:i.id,x:y.x,y:y.y,tx:i.x,ty:i.y,phase:0,work:i.repair,total:i.repair,arrived:false});
  state.selected=null;renderCard();updateUI();
}
function update(dt){
  if(!state.running)return;
  state.t+=dt;
  while(state.cars.length<Math.min(75,38+state.population/85))spawnCar();
  if(Math.random()<dt*.18)spawnIssue();
  for(let c of state.cars){let r=getRoad(rid(c.from,c.next));if(!r){c.next=chooseNext(c.from,c.to);continue}let blocked=state.issues.some(i=>i.roadId===r.id&&!i.repairing);let speed=c.speed*(blocked?.08:1)*(1+(r.level-1)*.32+state.upgrades.road*.08);c.t+=speed*dt;if(blocked)state.traffic-=dt*.07;if(c.t>=1){c.from=c.next;c.t=0;if(c.from===c.to){let ks=Object.keys(nodes);c.to=ks[Math.floor(Math.random()*ks.length)]}c.next=chooseNext(c.from,c.to)}}
  for(let n=state.crews.length-1;n>=0;n--){let c=state.crews[n],dx=c.tx-c.x,dy=c.ty-c.y,dist=Math.hypot(dx,dy);if(dist>4){c.x+=dx*Math.min(1,dt*1.7);c.y+=dy*Math.min(1,dt*1.7)}else{c.arrived=true;c.work-=dt;if(Math.random()<dt*8)state.particles.push({x:c.tx+(Math.random()*16-8),y:c.ty+(Math.random()*16-8),life:1})}c.phase+=dt;if(c.work<=0){let idx=state.issues.findIndex(i=>i.id===c.issueId);if(idx>=0){let fixed=state.issues[idx];state.issues.splice(idx,1);state.traffic=Math.min(100,state.traffic+8);state.happiness=Math.min(100,state.happiness+2);toast(fixed.name+" repaired")}state.departments[c.type].ready=true;state.crews.splice(n,1)}}
  for(let i of state.issues){if(!i.repairing){i.timer-=dt;state.traffic-=i.impact*dt*.012;if(i.timer<=0){i.timer=28;state.happiness-=4;state.traffic-=i.impact*.12}}}
  if(state.t>20){state.t=0;if(state.traffic>72&&state.happiness>68){state.population+=Math.floor(35+Math.random()*40);state.budget+=Math.floor(900+state.population*.15);toast("Township grew")}}
  state.traffic=Math.max(0,Math.min(100,state.traffic));state.happiness=Math.max(0,Math.min(100,state.happiness));
}
function draw(){ctx.clearRect(0,0,W,H);drawBackground();state.roads.forEach(drawRoad);state.buildings.forEach(isoBuilding);state.cars.forEach(drawVehicle);state.issues.forEach(drawIssue);state.crews.forEach(drawTruck);drawParticles()}
function drawParticles(){for(let n=state.particles.length-1;n>=0;n--){let p=state.particles[n];p.life-=.025;p.y-=.25;ctx.save();ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle="#f4c542";ctx.beginPath();ctx.arc(p.x,p.y,3,0,7);ctx.fill();ctx.restore();if(p.life<=0)state.particles.splice(n,1)}}
function updateUI(){ui.budget.textContent=Math.round(state.budget);ui.population.textContent=Math.round(state.population);ui.traffic.textContent=Math.round(state.traffic);ui.happiness.textContent=Math.round(state.happiness);Object.entries(state.departments).forEach(([k,d])=>{document.getElementById(k+"Status").textContent=d.ready?"Ready":"Dispatched";document.querySelector(`[data-crew="${k}"]`).classList.toggle("busy",!d.ready)})}
function loop(ts){let dt=Math.min(.05,(ts-last)/1000||0);last=ts;update(dt);draw();updateUI();requestAnimationFrame(loop)}
function showModal(title,html){ui.modalContent.innerHTML=`<h2>${title}</h2>${html}`;ui.modal.classList.remove("hidden")}
function buy(type,cost){if(state.budget<cost)return toast("Not enough budget");state.budget-=cost;if(type==="road"){state.upgrades.road++;state.roads.forEach(r=>{if(Math.random()<.28)r.level=Math.min(4,r.level+1)});toast("Road program upgraded")}if(type==="parks"){state.upgrades.parks++;state.happiness=Math.min(100,state.happiness+8);state.buildings.push({type:"park",x:.40+Math.random()*.25,y:.62+Math.random()*.18});toast("Park upgraded")}if(type==="water"){state.upgrades.water++;state.happiness=Math.min(100,state.happiness+4);toast("Water system upgraded")}if(type==="sewer"){state.upgrades.sewer++;state.happiness=Math.min(100,state.happiness+4);toast("Sewer capacity upgraded")}ui.modal.classList.add("hidden")}
document.getElementById("startGame").onclick=()=>{document.getElementById("splash").classList.remove("active");document.getElementById("gameScreen").classList.add("active");resize();state.running=true;setTimeout(spawnIssue,500);setTimeout(spawnIssue,1200);};
document.getElementById("howToPlay").onclick=()=>showModal("How to Play",`<div class="menuList"><div class="menuItem"><b>Watch the roads</b><span>Cars follow curved roads through the township. Red/yellow roads mean problems are slowing traffic.</span></div><div class="menuItem"><b>Tap work orders</b><span>Select potholes, tree calls, water breaks, sewer issues, and signal failures.</span></div><div class="menuItem"><b>Dispatch crews</b><span>Send Roads, Grounds, Water, or Sewer. Correct crews repair faster and restore traffic.</span></div><div class="menuItem"><b>Upgrade the town</b><span>Use Build and Upgrades to improve roads, parks, water, and sewer systems.</span></div></div>`);
document.getElementById("pauseBtn").onclick=()=>{state.running=!state.running;document.getElementById("pauseBtn").textContent=state.running?"Pause":"Resume"};
document.getElementById("closeModal").onclick=()=>ui.modal.classList.add("hidden");
document.getElementById("buildOpen").onclick=()=>showModal("Build Menu",`<div class="menuList"><div class="menuItem"><b>Community Park</b><span>Add trails, playgrounds, and fields to improve happiness.</span><button onclick="buy('parks',2800)">Build - $2,800</button></div><div class="menuItem"><b>Water Extension</b><span>Extend water mains for future growth.</span><button onclick="buy('water',4200)">Build - $4,200</button></div></div>`);
document.getElementById("upgradeOpen").onclick=()=>showModal("Infrastructure Upgrades",`<div class="menuList"><div class="menuItem"><b>Road Widening Program</b><span>Upgrade key rural roads and improve traffic capacity.</span><button onclick="buy('road',5500)">Upgrade - $5,500</button></div><div class="menuItem"><b>Sewer Capacity Project</b><span>Reduce sewer complaints and support population growth.</span><button onclick="buy('sewer',4800)">Upgrade - $4,800</button></div></div>`);
document.querySelectorAll(".crew").forEach(b=>b.onclick=()=>dispatch(b.dataset.crew));
canvas.addEventListener("click",e=>{let r=canvas.getBoundingClientRect();select(e.clientX-r.left,e.clientY-r.top)});
canvas.addEventListener("touchstart",e=>{let t=e.touches[0],r=canvas.getBoundingClientRect();select(t.clientX-r.left,t.clientY-r.top)},{passive:true});
resize();initTown();updateUI();requestAnimationFrame(loop);
