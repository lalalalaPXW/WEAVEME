function spoolShow(canvas){
const c=canvas.getContext('2d'),{sin,cos,PI,abs,min,max}=Math,T=2*PI
canvas.width=2160;canvas.height=1170;c.scale(1.5,1.5)
const clamp=t=>max(0,min(t,1)),S=t=>clamp(t)**2*(3-2*clamp(t))
function ellipse(x,y,a,b,col){c.beginPath();c.ellipse(x,y,a,b,0,0,T);c.fillStyle=col;c.fill()}
function silk(path,w=2.65,col='#292329'){
 c.strokeStyle=col;c.lineWidth=w;c.lineCap='round';c.lineJoin='round';c.stroke(path)
 if(w>1.9){c.save();c.translate(0,-.55);c.lineWidth=.55;c.strokeStyle='#e9d2b16b';c.stroke(path);c.restore()}
}
function curve(a,b,d,e,f,g,h,j,w){const p=new Path2D();p.moveTo(a,b);p.bezierCurveTo(d,e,f,g,h,j);silk(p,w)}
function grad(w,colors){let g=c.createLinearGradient(-w,0,w,0);colors.forEach((k,i)=>g.addColorStop(i/(colors.length-1),k));return g}
function bob(t,spin,arm,kick,blink){
 const ivory=grad(29,['#a58b70','#eedbc2','#fff9e9','#e5ceb0','#b69c80'])
 for(const sign of [-1,1]){
 let a=arm[sign===1?1:0]
 curve(sign*20,7,sign*44,9+a*1.3,sign*32,19+a,sign*21,10,4)
 ellipse(sign*10,30+sign*kick,5.4,8,'#292329')
 }
 c.fillStyle=grad(24,['#0d0a0d','#30292f','#41383d','#19161d','#0f0c0e']);c.fillRect(-24,-23,48,44)
 for(let j=0;j<33;j++){let y=-22+j*1.29;curve(-23,y,0,y+sin(j+spin)*2,12,y-1,23,y+.6,.65);let x=sin(spin+j*.32)*12;c.fillStyle='#ede5e326';c.fillRect(x-7,y,15,.48)}
 for(let y of [-24,21]){c.fillStyle=ivory;c.beginPath();c.roundRect(-29,y-5,58,11,5);c.fill();ellipse(0,y-3,28,3.6,ivory);ellipse(-7,y-3,12,.7,'#fff9eab0')}
 ellipse(0,-28,8,1.9,'#605143')
 let q=sin(t*19)*4
 curve(-1,-28,-6,-50,25+q,-57,11,-42,1.65);curve(11,-42,6,-37,-3,-34,20+q,-39,1.35)
 for(const s of [-1,1]){let th=spin+s*.46;if(cos(th)>0){let x=23*sin(th);ellipse(x,-4,3.15*cos(th),blink?1:6.6,'#fff3d9');if(!blink)ellipse(x-.5,-6,.95,2,'white')}}
}
return function draw(mode,u,bx,by,demo=false){
 c.clearRect(0,0,1440,780)
 let dir=bx>720?-1:1,A=demo?1.85:1,env=S(u/.15)*S((1-u)/.16),t=T*u
 let x=bx,y=by,r=0,spin=0,sx=1,sy=1,kick=0,arm=[0,0],front=()=>{},back=()=>{}
 const base=demo?548:min(699,max(310,by)),px=demo?720:max(206,min(1234,bx))
 x+=(px-bx)*env;y+=(base-by)*env
 if(mode===0){
  let a=t*4.2,rot=cos(a),power=S(u/.26)*S((1-u)/.2)
  x+=env*21*rot*A;r=env*(.32*sin(a-.7)-.14);y-=env*A*(8+10*sin(2*a))
  arm=[-26*env,-9*env];kick=4*rot*env;spin=env*.26*rot
  let ax=x+A*(-30*cos(r)-(12-20*env)*sin(r)),ay=y+A*(-30*sin(r)+(12-20*env)*cos(r))
  let cx=ax+power*(30*A+52*rot),cy=ay-power*(108*A+16*sin(a))
  let radius=power*(123+32*A+12*sin(a)),depth=radius*(.22+.09*cos(a))
  let knot=[cx+radius*cos(a),cy+depth*sin(a)+radius*.13*sin(a)*cos(a)]
  back=()=>{
   curve(ax,ay,ax-20*power,ay-45*power*A,knot[0]-power*25*sin(a),knot[1]+34*power,...knot,2.6*A)
   let loop=new Path2D()
   for(let j=0;j<=120;j++){
    let v=a+j*T/120,xx=cx+radius*cos(v),yy=cy+depth*sin(v)+radius*.13*sin(v)*cos(a)+power*9*sin(2*(v-a))
    if(!j)loop.moveTo(xx,yy);else loop.lineTo(xx,yy)
   }
   silk(loop,A*2.6);ellipse(...knot,4*power*A,3.2*power*A,'#312830')
  }
 }else if(mode===1){
  let rope=S(u/.13)*S((1-u)/.1),lift=S((u-.11)/.12)*S((.9-u)/.12),theta=lift*.66*sin(4*PI*(u-.17)/.65)
  const pivot=demo?720:bx+dir*min(315,abs(720-bx)),height=demo?4:3
  const L=demo?436:Math.min(436,base-100)
  x=(1-lift)*x+lift*pivot+L*sin(theta);y=y*(1-lift)+L*lift-L*(1-cos(theta))
  r=-theta+.15*lift*sin(t*6);kick=7*lift*cos(t*5);arm=[-10*lift,-10*lift]
  back=()=>{let X=x+28*A*sin(r),Y=y-28*A*cos(r),h=X+(pivot-X)*rope,k=Y+(height-Y)*rope
    curve(X,Y,X+(h-X)*.33,Y+(k-Y)*.33+35*(1-lift)*rope,h+(X-h)*.33,k+(Y-k)*.33,h,k,2.7*A)
    ellipse(h,k,6*rope,4*rope,'#322932')}
 }else if(mode===2){
  const fall=S((u-.05)/.1)*S((1-u-.06)/.1),d=S((u-.16)/.31)-S((u-.5)/.33)
  const start=demo?1060:bx,finish=demo?350:(dir<0?86:1354)
  x=bx+(start-bx)*env+(finish-start)*d
  y=by+(base-by)*env+8*A*fall-abs(sin(PI*d*8))*4-26*A*sin(PI*fall)
  r=(demo?-1:dir)*(fall*PI/2+.18*sin(PI*fall))
  spin=(finish-start)*d/(A*29);kick=4*sin(spin);arm=[-9*fall,-9*fall]
 }else if(mode===3){
  const phase=t*5,hop=env*Math.pow(max(0,cos(phase)),.75)
  y-=hop*85*A;r=env*.18*sin(phase);kick=hop*6
  let off=cos(phase)*104*env*A
  arm=[-4,-4]
  let rope=()=>curve(x-31*A,y+9*A,x-118*env*A,y+off,x+118*env*A,y+off,x+31*A,y+9*A,2.6*A)
  if(sin(phase)>0)front=rope;else back=rope
 }else if(mode===4){
  let fly=S((u-.17)/.62),rise=sin(PI*fly),slack=sin(PI*S((u-.06)/.14))+sin(PI*S((u-.76)/.15))
  y+=slack*34*A-rise*min(185*A,base-108)
  r=T*fly;kick=5*rise;arm=[-23*rise,-23*rise];sx=1+slack*.2;sy=1-slack*.22
  back=()=>{let width=175*env*A,h=base+38*A,low=slack*30*A+env*3*sin(t*15)
    curve(x-width,h,x-width*.43,h+low*1.33,x+width*.43,h+low*1.33,x+width,h,2.9*A)
    for(let s of [-1,1])ellipse(x+s*width,h,5*env,5*env,'#252225')}
 }else{
  const n=S((u-.09)/.63),fade=S((1-u)/.23),size=env*min(1.45,A)*6.6
  function heart(v){let a=T*v;return [px+size*16*sin(a)**3,base-125*A-size*(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a))]}
  let end=heart(n)
  x+=(end[0]-px)*env*.62;y-=env*(27+18*sin(t*3))*A;r=.28*sin(t*2);arm=[-19*env,-18*env]
  back=()=>{c.save();c.globalAlpha=fade*env;let path=new Path2D();path.moveTo(...heart(0));for(let j=1;j<=180*n;j++)path.lineTo(...heart(j/180));silk(path,3.2*A);curve(...end,end[0],end[1]+14,x+24*A,y-42*A,x+23*A,y-4*A,2*A);c.restore()}
 }
 if(demo){c.save();c.globalAlpha=.16*max(.15,1-abs(y-base)/400);ellipse(x,base+39*A,53,6,'#392e28');c.restore()}
 back();c.save();c.translate(x,y);c.rotate(r);c.scale(A*sx,A*sy);bob(t,spin,arm,kick,abs(u-.22)<.014||abs(u-.77)<.013);c.restore();front();return [x,y]
}
}


let savedSpot
try{savedSpot=JSON.parse(localStorage.getItem('weaveme.shuttle.v1'))}catch{}
export function companion(el,i){
 const img=el.querySelector('img'), tip=el.querySelector('span')
 img.draggable=false
 el.setAttribute('aria-label','小梭设计助手，点击打开，拖动或用方向键移动，Home 键复位')
 const clip=(x,min,max)=>Math.max(min,Math.min(max,x))
 let drag,blocked=false,spot
 function place(x,y){
  spot=[clip(x,6,1330),clip(y,70,660)]
  el.style.left=spot[0]+'px';el.style.top=spot[1]+'px'
  tip.style.right=spot[0]<255?'auto':'14px'
  tip.style.left=spot[0]<255?'14px':'auto'
  tip.style.bottom=spot[1]<130?'auto':'97%'
  tip.style.top=spot[1]<130?'98%':'auto'
 }
 function remember(){
  savedSpot=spot
  try{localStorage.setItem('weaveme.shuttle.v1',JSON.stringify(spot))}catch{}
 }
 const home=()=>place(i===0?1327:el.classList.contains('studioPet')?988:1310,648)
 if(Array.isArray(savedSpot)&&savedSpot.every(Number.isFinite)&&savedSpot.length===2)place(...savedSpot);else home()
const surface=document.createElement('canvas')
 surface.style.cssText='position:absolute;inset:0;width:1440px;height:780px;z-index:12;pointer-events:none'
 document.body.append(surface)
 const draw=spoolShow(surface)
 let frame=0,mode=0,wait
 function stop(){
  cancelAnimationFrame(frame);frame=0;surface.style.display='none';img.style.opacity='';el.style.transform='';tip.style.visibility=''
 }
 function act(which=mode,manual=false){
  if(!el.isConnected||drag||document.querySelector('.veil')||(!manual&&matchMedia('(prefers-reduced-motion: reduce)').matches))return
  stop()
  mode=(which+1)%6
  const start=performance.now()
  surface.style.display='block';img.style.opacity='0';tip.style.visibility='hidden'
  const duration=[4400,6100,4700,3700,3300,4500][which]
  function tick(now){
   const u=Math.max(0,(now-start)/duration)
   if(!el.isConnected||u>=1||drag){stop();return}
   const [x,y]=draw(which,u,spot[0]+51,spot[1]+64);el.style.transform='translate('+(x-spot[0]-51)+'px,'+(y-spot[1]-64)+'px)'
   frame=requestAnimationFrame(tick)
  }
  frame=requestAnimationFrame(tick)
 }
 function idle(){if(!el.isConnected)return;if(!document.hidden&&!frame&&!drag&&!el.matches(':hover')&&!document.querySelector('dialog[open],.veil'))act();wait=setTimeout(idle,14500)}
 wait=setTimeout(idle,2400)
 el.oncontextmenu=e=>{e.preventDefault();stop();let d=document.createElement('dialog');d.style.width='420px';d.innerHTML='<div class="between"><h2>小梭的动作</h2><button>关闭　×</button></div>'+['西部套索','吊线秋千','打滚出逃','花式跳绳','绷线空翻','一线绣心'].map((s,k)=>'<button style="display:block;padding:15px;width:100%;text-align:left;border-bottom:1px solid #ddd" data-move="'+k+'">0'+(k+1)+'　　 '+s+'</button>').join('');d.onclick=ev=>{let n=ev.target.dataset.move;d.close();d.remove();if(n!=null)act(+n,true)};document.body.append(d);d.showModal()}
 const halt=ev=>{if(frame&&!el.contains(ev.target)&&!ev.target.closest('dialog'))stop()}
 document.addEventListener('pointerdown',halt,true)
 const watcher=new MutationObserver(()=>{if(!el.isConnected){stop();surface.remove();clearTimeout(wait);document.removeEventListener('pointerdown',halt,true);watcher.disconnect()}})
 watcher.observe(document.body,{childList:true,subtree:true})



 el.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  const here=el.getBoundingClientRect(),box=document.body.getBoundingClientRect(),scale=box.width/1440
  const origin=frame?[(here.left-box.left)/scale,(here.top-box.top)/scale]:spot
  stop();blocked=false
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,origin,zoom:scale}
  el.setPointerCapture(e.pointerId)
 }
 el.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!blocked&&Math.hypot(dx,dy)<6)return
  blocked=true;el.classList.add('moving');el.classList.remove('teach')
  place(drag.origin[0]+dx/drag.zoom,drag.origin[1]+dy/drag.zoom)
 }
 el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>{
  if(!drag||drag.id!==e.pointerId)return
  drag=null;el.classList.remove('moving')
  if(blocked)remember()
 }
 el.onclick=e=>{if(blocked&&e.detail!==0){e.preventDefault();e.stopPropagation()}blocked=false}
 el.onkeydown=e=>{
  const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key]
  if(d||e.key==='Home')stop();if(!d&&e.key!=='Home')return
  e.preventDefault();e.stopPropagation()
  if(d){place(spot[0]+d[0]*16,spot[1]+d[1]*16);remember()}
  else {home();savedSpot=null;try{localStorage.removeItem('weaveme.shuttle.v1')}catch{}}
 }
}


