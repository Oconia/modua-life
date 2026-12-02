(() => {
'use strict';
window.bindBrochureReader = function(root){
 if(!root || root.dataset.bound)return;
 root.dataset.bound='true';
 const find=s=>root.querySelector(s), viewport=find('.brochure-viewport'),pages=find('.brochure-pages');
 const sheets=[...root.querySelectorAll('.brochure-page')];
 const select=find('[data-reader-page]'),prev=find('[data-reader-prev]'),next=find('[data-reader-next]');
 const zoomOut=find('[data-reader-out]'),zoomIn=find('[data-reader-in]'),fit=find('[data-reader-fit]');
 const levels=[100,150,200,300,400];let zoom=0,frame;
 const topOf=sheet=>sheet.getBoundingClientRect().top-viewport.getBoundingClientRect().top+viewport.scrollTop;
 function sync(){
  const position=viewport.scrollTop+Math.min(150,viewport.clientHeight/3);
  let current=0;sheets.forEach((sheet,i)=>{if(topOf(sheet)<=position)current=i;});
  if(viewport.scrollTop+viewport.clientHeight>=viewport.scrollHeight-2)current=sheets.length-1;
  select.value=String(current+1);prev.disabled=current===0;next.disabled=current===sheets.length-1;
 }
 function jump(index){viewport.scrollTo({top:topOf(sheets[index]),left:viewport.scrollLeft,behavior:'instant'});sync();}
 select.addEventListener('change',()=>jump(Number(select.value)-1));
 prev.addEventListener('click',()=>jump(Math.max(0,Number(select.value)-2)));
 next.addEventListener('click',()=>jump(Math.min(sheets.length-1,Number(select.value))));
 function setZoom(index){
  const current=sheets[Number(select.value)-1];
  const offset=Math.max(0,(viewport.scrollTop-topOf(current))/current.getBoundingClientRect().height);
  const center=(viewport.scrollLeft+viewport.clientWidth/2)/pages.getBoundingClientRect().width;
  zoom=Math.max(0,Math.min(levels.length-1,index));pages.style.width=levels[zoom]+'%';fit.textContent=levels[zoom]+'%';
  zoomOut.disabled=zoom===0;zoomIn.disabled=zoom===levels.length-1;
  viewport.scrollTop=topOf(current)+offset*current.getBoundingClientRect().height;
  viewport.scrollLeft=center*pages.getBoundingClientRect().width-viewport.clientWidth/2;sync();
 }
 zoomOut.addEventListener('click',()=>setZoom(zoom-1));zoomIn.addEventListener('click',()=>setZoom(zoom+1));
 fit.addEventListener('click',()=>setZoom(0));
 viewport.addEventListener('scroll',()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(sync);},{passive:true});
 requestAnimationFrame(sync);
};
document.querySelectorAll('[data-brochure-reader]').forEach(window.bindBrochureReader);
})();
