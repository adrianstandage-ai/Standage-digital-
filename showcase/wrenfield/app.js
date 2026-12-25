(function(){
'use strict';
var $=function(i){return document.getElementById(i)},all=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
var calm=matchMedia('(prefers-reduced-motion:reduce)').matches,tall=matchMedia('(max-aspect-ratio:3/4)');
var lock=function(on){document.documentElement.style.overflow=on?'hidden':''};

/* ---- the weekend: photos, clock, smoke ---- */
all('picture[data-n]').forEach(function(p){var n=p.dataset.n;p.innerHTML='<source media="(max-aspect-ratio:3/4)" srcset="p/'+n+'-p.webp"><img src="p/'+n+'-l.webp" alt="" decoding="async">'});
function glows(){all('.glow').forEach(function(g){var v=(tall.matches?g.dataset.p:g.dataset.l).split(',');g.style.cssText='left:'+v[0]+'%;top:'+v[1]+'%;width:'+v[2]+'%;aspect-ratio:1;background:radial-gradient(circle,rgba(255,170,70,.75),rgba(255,130,30,.22) 38%,transparent 68%)'})}
glows();if(tall.addEventListener)tall.addEventListener('change',glows);
var phs=all('.ph'),chs=all('.ch'),txt=chs.map(function(c){return c.firstElementChild}),stage=$('stage'),clock=$('clock'),cb=clock.querySelector('b'),ci=clock.querySelector('i');
var days={5:'Friday',6:'Saturday',7:'Sunday'},times=chs.map(function(c){var t=c.dataset.t.split(',');return t[0]*1440+t[1]*60+ +t[2]});
var pos=0,dirty=true,clamp=function(x){return Math.max(0,Math.min(1,x))},ease=function(x){return x*x*(3-2*x)};
function frame(){
  dirty=false;var y=scrollY,h=stage.offsetHeight,i;
  /* pos: which chapter we're on, with the change happening over the last third */
  pos=0;for(i=1;i<chs.length;i++){var top=chs[i].offsetTop;pos+=ease(clamp((y-(top-h*.72))/(h*.62)))}
  phs.forEach(function(p,k){var o=k===0?1:clamp(pos-k+1);var gone=clamp(pos-k)>=1;p.style.opacity=gone?0:o;p.style.visibility=(o===0||gone)?'hidden':'visible';
    if(!calm&&o>0&&!gone)p.firstElementChild.style.transform='translate(-50%,-50%) scale('+(k===0?1+.1*clamp(pos):1.12-.09*clamp((pos-k+1)/2))+')'});
  txt.forEach(function(t,k){var d=pos-k,o=d<0?clamp(1+d*2.4):clamp(1-d*2.6);t.style.opacity=o;t.style.visibility=o?'visible':'hidden';if(!calm)t.style.transform='translateY('+(-d*46)+'px)'});
  var a=Math.min(times.length-1,Math.floor(pos)),b=Math.min(times.length-1,a+1),m=Math.round(times[a]+(times[b]-times[a])*(pos-a)),dd=Math.floor(m/1440),hh=Math.floor(m%1440/60),mm=m%60;
  cb.innerHTML=(hh<10?'0':'')+hh+'<span>:</span>'+(mm<10?'0':'')+mm;ci.textContent=days[dd];
  clock.classList.toggle('on',pos>.35&&stage.getBoundingClientRect().top>-24);
  var end=$('cottage').offsetTop;$('top').classList.toggle('on',y>end-60);
  var dt=$('dates').getBoundingClientRect(),ow=$('owners').getBoundingClientRect();
  $('dock').classList.toggle('on',y>end-h*.5&&(dt.top>innerHeight*.8||dt.bottom<innerHeight*.3)&&ow.top>innerHeight*.5);
}
function ask(){if(!dirty){dirty=true;requestAnimationFrame(frame)}}
addEventListener('scroll',ask,{passive:true});addEventListener('resize',ask);addEventListener('load',ask);frame();

/* chimney smoke on the first photo, steam on the tub */
if(!calm){(function(){
  var cv=$('air'),c=cv.getContext('2d'),P=[],last=0,W,H,k;
  var puff=document.createElement('canvas');puff.width=puff.height=64;var pc=puff.getContext('2d'),g=pc.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(222,232,240,.5)');g.addColorStop(.5,'rgba(222,232,240,.18)');g.addColorStop(1,'rgba(222,232,240,0)');pc.fillStyle=g;pc.fillRect(0,0,64,64);
  function size(){k=Math.min(1.5,devicePixelRatio||1);W=stage.offsetWidth;H=stage.offsetHeight;cv.width=W*k;cv.height=H*k}size();addEventListener('resize',size);
  var E={0:{p:[[.072,.372,.012],[.87,.449,.012]],l:[[.049,.105,.006],[.588,.268,.006]],r:7,v:19,s:9,grow:15,life:6,a:.34,wind:-9},
         6:{p:[[.6,.575,.42]],l:[[.356,.57,.17]],r:12,v:22,s:30,grow:26,life:4.5,a:.3,wind:5}};
  function tick(t){requestAnimationFrame(tick);if(scrollY>chs[7].offsetTop+H)return;var dt=Math.min(.05,(t-last)/1000||0);last=t;
    var id=pos<.9?0:(pos>5.4&&pos<6.8?6:-1),e=E[id];
    if(e){var bx=phs[id].firstElementChild.getBoundingClientRect(),sb=stage.getBoundingClientRect();
      (tall.matches?e.p:e.l).forEach(function(q){if(Math.random()<e.r*dt)P.push({id:id,x:bx.left-sb.left+(q[0]+(Math.random()-.5)*q[2])*bx.width,y:bx.top-sb.top+q[1]*bx.height,t:0,w:Math.random()*6.3,e:e})})}
    c.setTransform(k,0,0,k,0,0);c.clearRect(0,0,W,H);
    for(var i=P.length;i--;){var p=P[i],q=p.e;p.t+=dt/q.life;if(p.t>=1){P.splice(i,1);continue}
      p.y-=q.v*dt*(1-p.t*.35);p.x+=(q.wind*p.t*2+Math.sin(p.w+p.t*5)*5)*dt;
      var r=q.s+q.grow*p.t*2,layer=p.id===0?clamp(1-pos*1.6):clamp(pos-p.id+1)*clamp(p.id+1-pos);
      c.globalAlpha=q.a*Math.min(1,p.t*6)*(1-p.t)*layer;c.drawImage(puff,p.x-r,p.y-r,r*2,r*2)}
  }requestAnimationFrame(tick)})()}

/* ---- menu ---- */
var menu=$('menu');function mset(o){menu.classList.toggle('open',o);$('mo').setAttribute('aria-expanded',o);lock(o)}
$('mo').onclick=function(){mset(true);$('mc').focus()};$('mc').onclick=function(){mset(false)};
all('a',menu).forEach(function(a){a.addEventListener('click',function(){mset(false)})});

/* ---- rooms ---- */
var rooms=$('rooms'),rb=$('rbar');
function rbar(){var f=rooms.clientWidth/rooms.scrollWidth;rb.style.transform='translateX('+(rooms.scrollLeft/rooms.scrollWidth*100)+'%) scaleX('+f+')'}
rooms.addEventListener('scroll',rbar,{passive:true});addEventListener('load',rbar);rbar();
var btns=all('button',rooms),look=$('look'),run=$('run');
run.innerHTML=btns.map(function(b){var i=b.querySelector('img');return '<figure><img loading="lazy" src="'+i.getAttribute('src')+'" alt="'+i.alt+'"><figcaption>'+b.querySelector('strong').textContent+'</figcaption></figure>'}).join('');
btns.forEach(function(b,i){b.onclick=function(){look.classList.add('open');lock(true);run.scrollLeft=run.clientWidth*i;$('lc').focus()}});
function shut(){look.classList.remove('open');lock(false)}$('lc').onclick=shut;

/* ---- dates ---- */
var MN='January February March April May June July August September October November December'.split(' ');
var now=new Date(),today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
var add=function(d,n){return new Date(d.getFullYear(),d.getMonth(),d.getDate()+n)},id=function(d){return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()},same=function(a,b){return a&&b&&id(a)===id(b)},gap=function(a,b){return Math.round((b-a)/864e5)};
var full={},fresh={};
(function(){ /* made-up bookings, the same on every visit */
  var last=add(today,400);
  for(var d=add(today,-7);d<last;d=add(d,1)){if(d.getDay()!==5)continue;
    var w=Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/6048e5),r=(w*7919+13)%10;
    var a=null;if(r<4)a=[0,3];else if(r<6)a=[-4,3];else if(r===6)a=[0,7];
    if(a)for(var i=a[0];i<a[0]+a[1];i++)full[id(add(d,i))]=1}
})();
function price(d){var m=d.getMonth(),n=d.getDate();if((m===11&&n>=20)||(m===0&&n<=2))return 240;return d.getDay()===5||d.getDay()===6?195:165}
function free(a,b){for(var d=a;d<b;d=add(d,1))if(full[id(d)])return false;return true}
var A=null,Z=null,G=2,CLEAN=45,lastM=11,off=0;
var show=function(d){return d.getDate()+' '+MN[d.getMonth()].slice(0,3)},wd=function(d){return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()]};
var gbp=function(n){return '£'+n.toLocaleString('en-GB')};
function monthAt(o){return new Date(today.getFullYear(),today.getMonth()+o,1)}
function total(a,b){var s=0;for(var d=a;d<b;d=add(d,1))s+=price(d);return s}
function draw(){
  var f=monthAt(off),y=f.getFullYear(),m=f.getMonth(),n=new Date(y,m+1,0).getDate(),lead=(f.getDay()+6)%7,h='MTWTFSS'.split('').map(function(x){return '<small aria-hidden="true">'+x+'</small>'}).join('');
  $('mn').textContent=MN[m]+' '+y;$('pv').disabled=off===0;$('nx').disabled=off===lastM;
  for(var i=0;i<lead;i++)h+='<span></span>';
  for(i=1;i<=n;i++){var d=new Date(y,m,i),k=id(d),past=d<today,cls='d',dis;
    var choosingEnd=A&&!Z&&d>A;
    dis=past||(choosingEnd?!free(A,d)&&!!full[k]:!!full[k]);
    if(full[k]&&!past&&!(choosingEnd&&!dis))cls+=' full';if(fresh[k])cls+=' new';
    if(same(d,A))cls+=Z?' a':' a solo';if(same(d,Z))cls+=' z';if(A&&Z&&d>A&&d<Z)cls+=' mid';
    h+='<button class="'+cls+'" data-k="'+i+'"'+(dis?' disabled':'')+' aria-label="'+wd(d)+' '+show(d)+(past?', gone':full[k]?', booked':', '+gbp(price(d)))+'">'+i+(dis&&!same(d,Z)?'':'<small>'+(same(d,A)?'arrive':same(d,Z)?'leave':price(d))+'</small>')+'</button>'}
  $('grid').innerHTML=h;fresh={};
}
$('grid').onclick=function(e){var b=e.target.closest('.d');if(!b||b.disabled)return;var f=monthAt(off),d=new Date(f.getFullYear(),f.getMonth(),+b.dataset.k),note='';
  if(!A||Z||d<A){A=d;Z=null}else if(same(d,A)){A=null}else if(!free(A,d)){A=d;note='Someone’s booked in between, so we’ve started again from here. '}else if(gap(A,d)<2){note='It’s two nights minimum. '}else Z=d;
  /* a day that's booked can only ever be a leaving day */
  if(A&&!Z&&full[id(A)]){A=null}
  paint(note)};
function paint(note){
  draw();weekends();
  $('hint').textContent=(note||'')+(!A?'Tap the day you’d like to arrive.':!Z?'Now tap the day you’ll leave.':wd(A)+' '+show(A)+' to '+wd(Z)+' '+show(Z)+'. Tap another day to change it.');
  var L=$('lines'),b=$('ask');
  if(A&&Z){var n=gap(A,Z),s=total(A,Z);L.innerHTML='<div><span>'+n+' nights</span><span>'+gbp(s)+'</span></div><div><span>Cleaning</span><span>'+gbp(CLEAN)+'</span></div><div class="tot"><span>All in</span><span>'+gbp(s+CLEAN)+'</span></div>';b.disabled=false;b.textContent='Ask for these dates'}
  else{L.innerHTML='<div><span>From</span><span>£165 a night</span></div><div><span>Fridays and Saturdays</span><span>£195</span></div><div><span>Christmas and New Year</span><span>£240</span></div>';b.disabled=true;b.textContent=A?'Pick your leaving day':'Pick your dates'}
}
function weekends(){var out=[],d=add(today,(5-today.getDay()+7)%7||7);while(out.length<3&&gap(today,d)<300){if(free(d,add(d,2)))out.push(d);d=add(d,7)}
  $('wk').innerHTML='';out.forEach(function(f){var s=add(f,2),b=document.createElement('button');b.innerHTML='<span>Fri '+show(f)+' to Sun '+show(s)+'</span><em>'+gbp(total(f,s)+CLEAN)+'</em>';if(same(f,A)&&same(s,Z))b.className='pick';
    b.onclick=function(){A=f;Z=s;off=(f.getFullYear()-today.getFullYear())*12+f.getMonth()-today.getMonth();paint()};$('wk').appendChild(b)})}
function mv(n){off=Math.max(0,Math.min(lastM,off+n));draw()}
$('pv').onclick=function(){mv(-1)};$('nx').onclick=function(){mv(1)};
var tx=null,ty;$('cal').addEventListener('touchstart',function(e){tx=e.touches[0].clientX;ty=e.touches[0].clientY},{passive:true});
$('cal').addEventListener('touchend',function(e){var x=e.changedTouches[0].clientX-tx,y=e.changedTouches[0].clientY-ty;if(Math.abs(x)>60&&Math.abs(x)>Math.abs(y)*1.6)mv(x<0?1:-1)});
function gs(n){G=Math.max(1,Math.min(4,G+n));$('gn').textContent=G}$('gm').onclick=function(){gs(-1)};$('gp').onclick=function(){gs(1)};
/* open on the first month with a decent choice of days */
(function(){for(var o=0;o<3;o++){var f=monthAt(o),c=0;for(var d=f;d.getMonth()===f.getMonth();d=add(d,1))if(d>=today&&!full[id(d)])c++;if(c>8){off=o;return}}})();
paint();

/* ---- the owner's side ---- */
var sheet=$('sheet'),card=$('card');
function close(){sheet.classList.remove('open');lock(false)}
function open(h){card.innerHTML=h;card.scrollTop=0;sheet.classList.add('open');lock(true);var b=card.querySelector('button');if(b)b.focus({preventScroll:true})}
$('ask').onclick=function(){var t=gbp(total(A,Z)+CLEAN),when=wd(A)+' '+show(A)+' to '+wd(Z)+' '+show(Z);
  open('<h3>Now you’re the owner</h3><p>This is a preview of what lands on your phone. Nothing has been sent.</p><div class="msg"><strong>New request for Wrenfield</strong><div class="big">'+when+'</div>'+gap(A,Z)+' nights, '+G+(G>1?' guests':' guest')+', '+t+' all in</div><div class="two"><button class="btn" id="yes">Accept</button><button class="btn line" id="no">Decline</button></div>');
  $('yes').onclick=function(){for(var d=A;d<Z;d=add(d,1)){full[id(d)]=1;fresh[id(d)]=1}var keep=fresh;off=(A.getFullYear()-today.getFullYear())*12+A.getMonth()-today.getMonth();
    card.innerHTML='<h3>Done. Dates closed.</h3><p>And this is what your guest would get:</p><div class="msg"><strong>You’re booked in</strong>'+when+'. Everything you need is in your guest guide, including the door code on the day. See you soon.</div><a class="btn" href="guide/">Open the guest guide</a><button class="btn line" id="bk">See the calendar</button><p style="font-size:1rem">Preview only. Refresh the page and the dates open up again.</p>';
    A=Z=null;$('bk').onclick=function(){close();fresh=keep;paint();$('cal').scrollIntoView({block:'center'})};paint()};
  $('no').onclick=function(){card.innerHTML='<h3>No problem.</h3><p>Your guest would get a polite no, and the dates stay open for someone else.</p><div class="msg"><strong>Sorry, we can’t do those dates</strong>Have a look at the calendar, there may be another weekend that works.</div><button class="btn" id="bk">Back to the calendar</button>';$('bk').onclick=close}};
sheet.onclick=function(e){if(e.target===sheet){close();paint()}};
addEventListener('keydown',function(e){if(e.key==='Escape'){close();shut();mset(false)}});
})();
