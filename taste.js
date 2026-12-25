/* "See it with your name on": a small sample site for whatever the visitor types.
   Used on the home page, /start/ and the trade pages. Pictures are samples, and the page says so.
   window.Taste = {trades, guess(text), draw(el,trade,name), open(trade,name,fromEl), name(), set(name,trade)} */
(function(){
var T=[
 /* key, label, theme, accent, line, button, three services, words that match */
 ['builder','Builder','bold','#F2B632','Extensions and kitchens, built properly.','Get a free quote',['Extensions','Kitchens','Loft rooms'],/build|construct|extension|joiner|carpent|roof|brick|kitchen|floor|plaster|tiler|tiling|landscap.*build|property maint|handy/i],
 ['plumber','Plumber','bold','#5CC8E8','Leaks, boilers and bathrooms. No mess left behind.','Call out today',['Leaks and repairs','Boilers','Bathrooms'],/plumb|heating|boiler|gas\b|bathroom/i],
 ['spark','Electrician','bold','#FFD23F','Safe, tidy work, explained in plain English.','Get a free quote',['Rewires','Lights and sockets','EV chargers'],/electric|\bsparks?\b|sparky|solar|alarm/i],
 ['paint','Decorator','fresh','#2C7DA0','Clean lines. Clean carpets too.','Get a free quote',['Inside','Outside','Wallpaper'],/paint|decorat|wallpaper/i],
 ['garden','Gardener','fresh','#3F7D3A','A garden you want to sit in.','Ask for a visit',['Regular care','Tidy ups','Planting'],/garden|landscap|\btree|lawn|fenc|turf/i],
 ['clean','Cleaner','fresh','#0E7F96','Come home to a clean house.','Get a free quote',['Homes','Offices','End of tenancy'],/clean|laundry|ironing|window|housekeep|maid|spotless|sparkl/i],
 ['food','Restaurant','warm','#E2552D','Fresh, hot and made to order.','Book a table',['Menu','Order','Find us'],/restaurant|kitchen\b|ramen|sushi|pizza|curry|taco|noodle|grill|bistro|takeaway|food|cater|kebab|burger|diner|\bpub\b|\binn\b|thai|indian|chinese|chip/i],
 ['cafe','Cafe or bakery','warm','#B5532A','Good coffee. Better cake.','See the menu',['Breakfast','Lunch','Cakes'],/caf[eé]|coffee|bak(e|ing)|cake|tea ?room|deli|brew/i],
 ['hair','Hair salon','soft','#7A3B4B','Hair that still looks good on day three.','Book your seat',['Cuts','Colour','Bridal'],/hair|salon|stylist|colou?rist/i],
 ['barber','Barber','bold','#D9A441','Sharp cuts. Good chat. No rush.','Book a chair',['Skin fades','Beards','Kids'],/barber|fade|gents/i],
 ['beauty','Beauty','soft','#8C4A45','A little time, just for you.','Book a treatment',['Facials','Brows and lashes','Nails'],/beaut|nail|\bbrows?\b|eyebrow|\blash|skin|aesthet|facial|makeup|wax|tan\b/i],
 ['massage','Therapist','soft','#5E6B4A','Come in tense. Leave lighter.','Book a session',['Deep tissue','Relaxing','Sports'],/massage|therap|spa\b|reiki|physio|osteo|chiro|wellbeing|yoga|pilates|holistic|counsel/i],
 ['let','Holiday let','soft','#4E5B3C','Your home from home. Book direct.','Check dates',['The house','What\'s nearby','Guest guide'],/holiday|cottage|airbnb|\blet(s|ting)?\b|b&b|lodge|retreat|guest|stay|glamp/i],
 ['dog','Dog groomer','fresh','#C2622D','Clean, brushed and very pleased.','Book them in',['Full groom','Wash and dry','Nails'],/\bdogs?\b|doggy|\bpets?\b|paws?\b|groom|\bvet|\bcats?\b|canine|kennel|pooch|pup/i],
 ['garage','Garage','bold','#FF6B3D','Honest repairs. You see the old part.','Book it in',['MOT','Servicing','Repairs'],/garage|motor|mechanic|\bcars?\b|auto|tyre|valet|van\b|bike/i],
 ['gym','Personal trainer','bold','#C6F04D','Start where you are.','Try a session',['One to one','Small groups','Online'],/gym|fitness|train|coach|box(ing)?\b|strength|crossfit/i],
 ['flower','Florist','soft','#8A3F5C','Flowers that look like you picked them.','Order flowers',['Bouquets','Weddings','Funerals'],/flor|flower|bloom|petal/i],
 ['shop','Shop','warm','#2F4B8F','Come in for one thing. Leave with three.','See what\'s in',['New in','Gifts','Visit us'],/shop|store|boutique|gift|cloth|vintage|antique|market\b|craft|jewel|book ?shop|books\b/i],
 ['photo','Photographer','fresh','#B24C2A','Photos you\'ll actually frame.','Check a date',['Weddings','Families','Business'],/photo|video|film/i],
 ['office','Something else','fresh','#2459C9','Clear advice from someone who picks up.','Have a chat',['What we do','Prices','About us'],/account|book ?keep|solicit|law|consult|insur|mortgage|financ|office|tax|tutor|nurser|child|school|driv/i]
].map(function(a){return{k:a[0],c:a[1],t:a[2],a:a[3],l:a[4],b:a[5],s:a[6],r:a[7]}});
/* more exact trades are tried before broad ones like "builder" and "shop" */
var ORDER=['barber','plumber','spark','garage','dog','flower','photo','gym','cafe','massage','let','beauty','hair','paint','garden','clean','food','builder','shop','office'];
var THEMES=['bold','fresh','warm','soft'],reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
function by(k){return T.filter(function(t){return t.k===k||t.c===k})[0]}
function guess(v){if(!v)return null;for(var i=0;i<ORDER.length;i++){var t=by(ORDER[i]);if(t.r.test(v))return t}return null}
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function store(k,v){try{if(v===undefined)return sessionStorage.getItem(k)||'';sessionStorage.setItem(k,v)}catch(e){return''}}
function pic(t,big,second){var i=el('img');i.alt='';i.src='/img/t/'+t.k+(second?'-2':big?'':'-s')+'.webp';return i}
function fit(e,max,min,lines){var s=max;e.style.fontSize=s+'px';while(s>min&&(e.scrollHeight>s*(lines+.25)||e.scrollWidth>e.clientWidth+1)){s-=1.5;e.style.fontSize=s+'px'}}
/* the little one, inside a phone */
function draw(box,t,name){
  var old=box.querySelector('.tm.on'),m=old&&old.dataset.k===t.k?old:null;
  if(!m){m=el('div','tm th-'+t.t);m.dataset.k=t.k;m.style.setProperty('--a',t.a);var p=el('div','tm-p'),im=pic(t);p.appendChild(im);m.appendChild(p);
    var b=el('div','tm-b');b.appendChild(el('b'));b.appendChild(el('p',null,t.l));b.appendChild(el('span',null,t.b));m.appendChild(b);
    var l=el('div','tm-l');t.s.forEach(function(x){l.appendChild(el('i',null,x))});m.appendChild(l);box.appendChild(m);
    var show=function(){m.classList.add('on');if(old){old.classList.remove('on');setTimeout(function(){old.remove()},500)}};
    if(old&&!im.complete){im.onload=im.onerror=show}else show()}
  var h=m.querySelector('b');h.textContent=name||'Your business';fit(h,Math.min(44,box.clientWidth*.15),18,3)}
/* the full-screen one: a page you can scroll, with a second and third look */
var dlg,cur,look,nm,from;
function build(){
  dlg=el('dialog','ts');dlg.setAttribute('aria-label','A sample website with your name on');
  dlg.innerHTML='<div class="ts-top"><span>A quick sample. Yours gets designed properly.</span><button type="button" class="ts-x">Close</button></div><div class="ts-s" tabindex="0"></div><div class="ts-bar"><button type="button" class="ts-k">Another look</button><a class="ts-go" href="/start/">Make it real, free</a></div>';
  document.body.appendChild(dlg);
  dlg.querySelector('.ts-x').onclick=function(){history.state&&history.state.ts?history.back():shut()};
  dlg.addEventListener('cancel',function(e){e.preventDefault();dlg.querySelector('.ts-x').click()});
  dlg.querySelector('.ts-k').onclick=function(){look=THEMES[(THEMES.indexOf(look)+1)%4];site();dlg.querySelector('.ts-s').scrollTop=0};
  addEventListener('popstate',function(){if(dlg.open)shut()})}
function shut(){dlg.close();document.documentElement.style.overflow='';if(from&&from.focus)from.focus({preventScroll:true})}
function site(){var t=cur,s=dlg.querySelector('.ts-s'),n=nm||'Your business';s.textContent='';s.className='ts-s th-'+look;s.style.setProperty('--a',t.a);
  var bar=el('div','f-bar');bar.appendChild(el('b',null,n));bar.appendChild(el('i'));s.appendChild(bar);
  var h=el('div','f-hero'),p=el('div','f-pic');p.appendChild(pic(t,true));h.appendChild(p);var hx=el('div','f-hx'),H=el('strong',null,n);hx.appendChild(H);hx.appendChild(el('p',null,t.l));hx.appendChild(el('span','f-btn',t.b));h.appendChild(hx);s.appendChild(h);
  var v=el('div','f-sv');t.s.forEach(function(x,i){var r=el('div');r.appendChild(el('em',null,'0'+(i+1)));r.appendChild(el('b',null,x));v.appendChild(r)});s.appendChild(v);
  var g=el('div','f-two');g.appendChild(pic(t,true,true));g.appendChild(el('p',null,'Local, friendly and easy to get hold of.'));s.appendChild(g);
  var q=el('div','f-q');q.appendChild(el('b',null,'What do you need?'));var c=el('div','f-c');t.s.concat(['Not sure']).forEach(function(x){var b=el('button',null,x);b.type='button';b.onclick=function(){q.querySelector('.f-ok').textContent='On your real site, this lands on your phone: "'+x+', please."';[].forEach.call(c.children,function(y){y.classList.toggle('on',y===b)})};c.appendChild(b)});q.appendChild(c);q.appendChild(el('p','f-ok','Tap one, like your customer would.'));s.appendChild(q);
  s.appendChild(el('div','f-end',n));fit(H,Math.min(92,s.clientWidth*.2),30,3);
  dlg.querySelector('.ts-go').href='/start/?'+(nm?'business='+encodeURIComponent(nm)+'&':'')+'trade='+encodeURIComponent(t.k==='office'?'':t.c)}
function open(t,name,src){if(!dlg)build();cur=t;nm=name;look=t.t;from=src;document.documentElement.style.overflow='hidden';dlg.showModal();site();dlg.querySelector('.ts-s').scrollTop=0;
  try{history.pushState({ts:1},'')}catch(e){}
  if(src&&!reduce&&dlg.animate){var r=src.getBoundingClientRect(),W=innerWidth,H=innerHeight;dlg.animate([{clipPath:'inset('+Math.max(0,r.top)+'px '+Math.max(0,W-r.right)+'px '+Math.max(0,H-r.bottom)+'px '+Math.max(0,r.left)+'px round 38px)'},{clipPath:'inset(0 0 0 0 round 0)'}],{duration:480,easing:'cubic-bezier(.3,.8,.2,1)'})}}
/* a small "type your name" box for the trade pages */
function form(f,key){var i=f.querySelector('input'),t=by(key);i.value=store('sd-name');f.addEventListener('submit',function(e){e.preventDefault();var n=i.value.trim(),g=guess(n);i.blur();store('sd-name',n);store('sd-trade',(g||t).c);open(g||t,n,f)})}
window.Taste={trades:T,form:form,by:by,guess:guess,draw:draw,open:open,name:function(){return store('sd-name')},trade:function(){return store('sd-trade')},set:function(n,t){store('sd-name',n||'');if(t)store('sd-trade',t)}};
})();
