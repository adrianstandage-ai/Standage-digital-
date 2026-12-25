/* Shared by the demo sites. Nothing here sends anything anywhere. */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches,clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),ease=t=>1-(1-t)**3;
const gbp=n=>'£'+Math.round(n).toLocaleString('en-GB');
let toastT;function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('on'),4400)}
/* how far a tall section with a sticky screen inside has been scrolled, 0 to 1 */
function through(el){const r=el.getBoundingClientRect();return clamp(-r.top/Math.max(1,r.height-innerHeight))}
function countTo(el,to,fmt=gbp){const from=el._v??to;el._v=to;cancelAnimationFrame(el._r);if(calm||from===to){el.textContent=fmt(to);return}const t0=performance.now();(function f(t){const p=clamp((t-t0)/420);el.textContent=fmt(from+(to-from)*ease(p));if(p<1)el._r=requestAnimationFrame(f)})(t0)}
document.addEventListener('click',e=>{const n=e.target.closest('#notes');if(n){const on=document.body.classList.toggle('notes');n.dataset.t=n.dataset.t||n.textContent;n.setAttribute('aria-pressed',on);n.textContent=on?'Hide the notes':n.dataset.t;toast(on?'Blue notes now explain what each part does for your business.':'Notes hidden.');dispatchEvent(new Event('resize'));return}
 if(e.target.closest('[data-wa]'))toast('Demo only. On a real site this opens WhatsApp with the message written, ready to send.')});
