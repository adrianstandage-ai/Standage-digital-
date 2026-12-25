/* Header, full-screen menu and videos, shared by every page */
(function(){
var d=document,r=d.documentElement,top=d.querySelector('.top'),m=d.getElementById('menu'),b=d.querySelector('.burger'),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
function bar(){top.classList.toggle('solid',scrollY>40)}
if(top){bar();addEventListener('scroll',bar,{passive:true})}
if(m&&b&&m.showModal){
  b.addEventListener('click',function(){m.showModal();r.style.overflow='hidden';b.setAttribute('aria-expanded','true')});
  m.addEventListener('close',function(){r.style.overflow='';b.setAttribute('aria-expanded','false')});
  m.addEventListener('click',function(e){if(e.target===m||e.target.closest('.x')||e.target.closest('a'))m.close()});
}
/* clips load only when they're close, pause off screen, and stay still if you've asked for less motion or data */
var v=[].slice.call(d.querySelectorAll('video[data-src]')),save=navigator.connection&&navigator.connection.saveData;
v.forEach(function(x){
  if(reduce||save||!('IntersectionObserver' in window)){x.controls=true;x.src=x.dataset.src;x.preload='none';return}
  new IntersectionObserver(function(e){e=e[e.length-1];if(e.isIntersecting){if(!x.src)x.src=x.dataset.src;x.play().catch(function(){})}else if(x.src)x.pause()},{rootMargin:'200px 0px'}).observe(x)});
/* things that play once when they come into view */
var o=[].slice.call(d.querySelectorAll('[data-in]'));
if(reduce||!('IntersectionObserver' in window))o.forEach(function(x){x.classList.add('in')});
else{var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.35});o.forEach(function(x){io.observe(x)})}
/* carry the name they typed into the last heading on any page */
try{var n=sessionStorage.getItem('sd-name');if(n)[].forEach.call(d.querySelectorAll('[data-you]'),function(h){h.textContent=h.dataset.you.replace('{}',n)})}catch(e){}
})();
