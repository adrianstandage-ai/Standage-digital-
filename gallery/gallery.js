/* Public gallery widget. <div class="gx" data-api="https://.../api/media" data-limit="0" data-empty="Photos coming soon"></div>
   Same-origin sites can omit data-api (defaults to /api/media). */
(function(){
"use strict";
var roots=document.querySelectorAll(".gx");
[].forEach.call(roots,init);
function init(root){
var api=root.getAttribute("data-api")||"/api/media",limit=parseInt(root.getAttribute("data-limit")||"0",10);
var emptyTxt=root.getAttribute("data-empty")||"";
fetch(api).then(function(r){return r.json()}).then(function(list){
if(limit>0)list=list.slice(0,limit);
if(!list.length){if(emptyTxt){var e=document.createElement("p");e.className="gx-empty";e.textContent=emptyTxt;root.appendChild(e)}root.setAttribute("data-count","0");return}
render(root,list);
}).catch(function(){});
}
function render(root,list){
var g=document.createElement("div");g.className="gx-grid";
list.forEach(function(it,i){
var b=document.createElement("button");b.type="button";b.className="gx-tile";b.style.animationDelay=Math.min(i,10)*45+"ms";
b.setAttribute("aria-label",(it.kind==="video"?"Play video":"Open photo")+(it.caption?": "+it.caption:""));
var src=it.kind==="video"?it.poster:it.url;
if(src){var im=new Image();im.src=src;im.alt=it.caption||"";im.loading=i<4?"eager":"lazy";im.decoding="async";if(it.w&&it.h){im.width=it.w;im.height=it.h}b.appendChild(im)}
else{var d=document.createElement("div");d.className="gx-novid";d.style.aspectRatio=(it.w&&it.h)?it.w+"/"+it.h:"9/16";b.appendChild(d)}
if(it.kind==="video"){var p=document.createElement("span");p.className="gx-play";p.innerHTML="<i></i>";b.appendChild(p)}
b.addEventListener("click",function(){open(list,i,b)});
g.appendChild(b);
});
root.appendChild(g);root.setAttribute("data-count",String(list.length));
}
var lb,track,cur=0,data=[],opener=null,pos;
function build(){
lb=document.createElement("div");lb.className="gx-lb";lb.hidden=true;lb.setAttribute("role","dialog");lb.setAttribute("aria-modal","true");
lb.innerHTML='<button class="gx-x" type="button" aria-label="Close">×</button><span class="gx-n"></span><button class="gx-nav gx-prev" type="button" aria-label="Previous">‹</button><button class="gx-nav gx-next" type="button" aria-label="Next">›</button><div class="gx-track"></div>';
document.body.appendChild(lb);
track=lb.querySelector(".gx-track");pos=lb.querySelector(".gx-n");
lb.querySelector(".gx-x").addEventListener("click",close);
lb.querySelector(".gx-prev").addEventListener("click",function(){go(cur-1)});
lb.querySelector(".gx-next").addEventListener("click",function(){go(cur+1)});
lb.addEventListener("click",function(e){if(e.target.classList.contains("gx-slide"))close()});
document.addEventListener("keydown",function(e){if(lb.hidden)return;if(e.key==="Escape")close();if(e.key==="ArrowLeft")go(cur-1);if(e.key==="ArrowRight")go(cur+1)});
var t;track.addEventListener("scroll",function(){clearTimeout(t);t=setTimeout(settle,90)},{passive:true});
}
function settle(){var i=Math.round(track.scrollLeft/track.clientWidth);if(i!==cur||!track.querySelector("[data-on]")){cur=i;mount(i)}}
function mount(i){
[].forEach.call(track.children,function(s,k){
var on=Math.abs(k-i)<=1;
if(on&&!s.firstChild){fill(s,data[k])}
if(!on&&s.firstChild&&s.firstChild.tagName==="VIDEO"){s.firstChild.pause()}
if(k!==i){var v=s.querySelector("video");if(v)v.pause();s.removeAttribute("data-on")}else s.setAttribute("data-on","1");
});
pos.textContent=(i+1)+" / "+data.length;
}
function fill(s,it){
var m;
if(it.kind==="video"){m=document.createElement("video");m.src=it.url;if(it.poster)m.poster=it.poster;m.controls=true;m.playsInline=true;m.preload="metadata";m.setAttribute("playsinline","")}
else{m=new Image();m.src=it.url;m.alt=it.caption||""}
s.appendChild(m);
if(it.caption){var c=document.createElement("div");c.className="gx-cap";c.textContent=it.caption;s.appendChild(c)}
}
function go(i){if(i<0||i>=data.length)return;track.scrollTo({left:i*track.clientWidth,behavior:"smooth"})}
function open(list,i,from){
if(!lb)build();
data=list;opener=from;track.textContent="";
list.forEach(function(){var s=document.createElement("div");s.className="gx-slide";track.appendChild(s)});
lb.hidden=false;document.documentElement.style.overflow="hidden";
cur=i;track.style.scrollBehavior="auto";track.scrollLeft=i*track.clientWidth;mount(i);
lb.querySelector(".gx-x").focus();
}
function close(){
[].forEach.call(track.querySelectorAll("video"),function(v){v.pause()});
lb.hidden=true;track.textContent="";document.documentElement.style.overflow="";
if(opener)opener.focus();
}
})();
