for(const album of document.querySelectorAll('#photos,#designs')){
 const stage=album.querySelector('.photo-stage'),main=stage.querySelector('img'),thumbs=[...album.querySelectorAll('.filmstrip button:not(.zoom-design)')];
 let index=0,start;
 const zoom=album.querySelector('.zoom-design');
 function magnify(on){
  stage.classList.toggle('enlarged',on);
  stage.scrollTo(0,0);
  zoom.textContent=on?'缩小':'放大';
  zoom.setAttribute('aria-pressed',String(on));
 }
 if(zoom){
  zoom.onclick=stage.onclick=()=>magnify(!stage.classList.contains('enlarged'));
  stage.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();zoom.click()}};
 }
 function select(n){
  if(zoom)magnify(false);
  index=(n+thumbs.length)%thumbs.length;
  thumbs.forEach((t,i)=>t.setAttribute('aria-pressed',String(i===index)));
  main.src=thumbs[index].firstElementChild.src;
  main.alt=thumbs[index].getAttribute('aria-label');
  album.querySelector('.photo-info span').textContent=main.alt+'　'+(index+1)+' / '+thumbs.length;
 }
 thumbs.forEach((t,i)=>t.onclick=()=>select(i));
 album.querySelectorAll('.photo-info button').forEach((b,i)=>b.onclick=()=>select(index+(i?1:-1)));
 album.addEventListener('keydown',e=>{
  if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();select(index+(e.key==='ArrowLeft'?-1:1))}
 });
 stage.ontouchstart=e=>start=e.touches.length===1?e.touches[0]:null;
 stage.ontouchend=e=>{
  if(!start||stage.classList.contains('enlarged'))return;
  const p=e.changedTouches[0],dx=p.clientX-start.clientX;
  if(Math.abs(dx)>Math.max(36,Math.abs(p.clientY-start.clientY)))select(index+(dx<0?1:-1));
  start=null;
 };
 document.querySelector(album.id==='photos'?'.f5':'.f1').addEventListener('click',e=>select(Number(e.target.closest('[data-photo]')?.dataset.photo||0)),true);
 select(0);
}
