(() => {
'use strict';
const $ = s => document.querySelector(s);
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(v,b));
const smooth=(a,b,v)=>{const k=clamp((v-a)/(b-a));return k*k*(3-2*k)};
const stops=[
  {m:0,name:'海平面',en:'Surface',desc:'',alt:'朝阳在海平线上方，海鸟飞过金色的波光。'},
  {m:8,name:'浅海',en:'Shallows',alt:'斜射的夕阳照亮黑白相间的鱼群。',moon:'月光下，透明的水母泛着冰蓝色的光。'},
  {m:30,name:'日光带',en:'Sunlight',alt:'小鱼掠过金色的海扇。',moon:'几点微光沿着礁石移动，水母漂过珊瑚。'},
  {m:350,name:'暮光带',en:'Twilight',alt:'银色鱼群穿过天然石拱。',moon:'石拱下，水母的伞缘泛着蓝紫色的光。'},
  {m:4000,name:'深渊带',en:'Abyss',alt:'两侧峭壁向幽蓝的峡谷延伸。',moon:'深海峡谷中只剩远处水母的微光。'}
];
const dive=$('#dive'), rail=$('#sounder'), directory=$('#chart'), menu=$('.menu-toggle');
const heading=$('.hero-text'), spreads=[...document.querySelectorAll('.spread')], playMotion=$('#motion'), sound=$('.sound');
const meter=$('#meters'), pointer=$('.pointer'), expand=$('#expand');
const nav=$('.nav'), chapterButtons=[...document.querySelectorAll('.chapters button')], scale=$('.rail');
const max=stops.length-1;
// Keep the instruments on separate compositor layers while the lens passes through water.
for(const el of [nav,scale,heading,$('.instruments')])el.style.willChange='transform, opacity';
scale.style.filter='none';
nav.style.textShadow='0 1px 5px rgba(3,19,38,.23)';
nav.querySelectorAll('button').forEach(el=>el.style.textShadow='inherit');
const tint=$('.tint'), clear=$('#clear');
let clean=false;
function setClean(on){
  clean=on;
  document.body.classList.toggle('clean',on);
  clear.setAttribute('aria-pressed',String(on));
  clear.title=on?'显示网页文字':'隐藏文字，只看海景';
  clear.setAttribute('aria-label',clear.title);
  nav.inert=on;
  dirty=true;
}
clear.addEventListener('click',()=>setClean(!clean));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let frozen=reduced.matches, dirty=true;
const state={p:0,t:0,speed:0};
let draw,last=0,previous=-1,zone=-1,depthValue=-1,curLabel='',flight=null;
const sky=$('#sky'),dayAlt=stops[0].alt;
let night=false,loadingSky=false;
sky.addEventListener('click',async()=>{
  if(loadingSky||state.p>.0001)return;
  loadingSky=true;
  sky.setAttribute('aria-busy','true');
  try{
    if(!night)await Surface.prepareNight();
    if(state.p>.0001||goal>.0001||flight||modalOpen())return;
    Surface.setNight(!night);
    night=!night;
    document.body.classList.toggle('night',night);
    sky.title=night?'切换到夕阳':'切换到夜晚';
    sky.setAttribute('aria-label',sky.title);
    stops[0].alt=night?'星空下，月光映在起伏的海浪上。':dayAlt;
    $('#sea').setAttribute('aria-label',stops[0].alt);
    links[0].firstChild.src=night?'media/moon.webp':'media/poster.webp';
    dirty=true;
  }catch(error){
    console.error(error);say('夜景加载失败，请重试。');
  }finally{
    loadingSky=false;
    sky.removeAttribute('aria-busy');
  }
});
// The first metre of travel needs more wheel resolution than the open ocean.
// Integrate a linearly changing pixels-per-chapter from .8 to 1.2 to avoid a
// velocity discontinuity. Coordinates and their inverse agree in both directions.
let plungeLength,stride,total,goal=0,pendingSync=false,writtenY=-1;
function measure(){
  plungeLength=Math.round(clamp(innerHeight*2.24,1900,2620));
  stride=Math.max(950,Math.round(innerHeight*1.36));
  total=plungeLength+(max-1)*stride;
  $('#top').style.height=(total+innerHeight)+'px';
}
function pixels(p){
  if(p<=.8)return p*plungeLength;
  if(p>=1.2)return plungeLength+(p-1)*stride;
  return p*plungeLength+(stride-plungeLength)*(p-.8)**2/.8;
}
function progress(y){
  y=clamp(y,0,total);
  if(y<=.8*plungeLength)return y/plungeLength;
  if(y>=plungeLength+.2*stride)return 1+(y-plungeLength)/stride;
  const x=y-.8*plungeLength;
  return .8+2*x/(plungeLength+Math.sqrt(plungeLength**2+5*(stride-plungeLength)*x));
}
if('scrollRestoration' in history)history.scrollRestoration='manual';
measure();window.scrollTo(0,0);
function goToPosition(value){
  goal=clamp(value,0,max);
  pendingSync=true;dirty=true;
}
// Only manual commands, transitions back to manual input, and a completed
// journey write the document position. Programmatic playback never scrolls per frame.
function syncDocument(){
  pendingSync=false;
  const y=Math.round(pixels(goal));
  if(Math.abs(scrollY-y)>.51){writtenY=y;window.scrollTo(0,y)}
}
function interrupt(){
  if(flight){
    flight=null;state.speed=0;goToPosition(state.p);
  }
}
function jump(to){
  interrupt();
  if(reduced.matches||frozen||Math.abs(to-state.p)<.006){goToPosition(to);return}
  const distance = Math.abs(to - state.p);
  flight={from:state.p,to,elapsed:0,span:.44 + distance * .13};
  pendingSync=false;
}
function setMotion(off){
  frozen=off;Surface.motion(!off);
  document.documentElement.classList.toggle('resting',off);
  playMotion.setAttribute('aria-pressed',String(off));
  playMotion.textContent=off?'恢复环境动画':'暂停环境动画';
  dirty=true;
}
setMotion(frozen);
reduced.addEventListener('change',e=>setMotion(e.matches));
playMotion.addEventListener('click',()=>setMotion(!frozen));
const thumbPositions=[0,9,37,64,100];
const chapterNames=['Home','About','Portfolio','Experience','Contact'];
chapterButtons.forEach((button,i)=>button.addEventListener('click',()=>jump(i)));
$('.begin').addEventListener('click',()=>jump(2));
for (const button of document.querySelectorAll('[data-chapter]')) {
  button.addEventListener('click', () => jump(Number(button.dataset.chapter)));
}
$('.screen').addEventListener('click',()=>{
  directory.close();interrupt();setClean(true);clear.focus({preventScroll:true});
  goal=state.p=state.speed=0;
  pendingSync=true;
});
const dialogs = [...document.querySelectorAll('.detail')];
const modalOpen = () => directory.open || dialogs.some(dialog => dialog.open);

function openDetail(id) {
  interrupt();
  const panel = document.getElementById(id);
  panel.showModal();
  panel.scrollTop = 0;
  Surface.motion(false);
}

for (const button of document.querySelectorAll('[data-open]')) {
  button.addEventListener('click', () => openDetail(button.dataset.open));
}
// Folder motion adapted from David Haz's Folder (see src/Folder-LICENSE.md).
const fileList=$('.file-list');
let opened=null, hoverTimer=0;
function fitFolder(){
  if(!opened)return;
  const art=opened.querySelector('.folder-art');
  const box=fileList.getBoundingClientRect();
  // Use layout metrics, independent of the current hover transform.
  const center=box.left+opened.offsetLeft;
  const base=box.top+opened.offsetTop-opened.offsetHeight/2+art.offsetTop+art.offsetHeight-8;
  const room=base-nav.getBoundingClientRect().bottom-8;
  const side=Math.min(center,innerWidth-center)-6;
  art.style.setProperty('--fit',clamp(Math.min(room/(art.offsetHeight*1.84),side/(art.offsetWidth*1.06)),.6,1));
}
function clearMagnet(paper){
  paper.style.removeProperty('--magnet-x');
  paper.style.removeProperty('--magnet-y');
}
function closeFolder(focus=false){
  clearTimeout(hoverTimer);
  if(!opened)return;
  const toggle=opened.querySelector('.folder-toggle');
  if(focus)toggle.focus({preventScroll:true});
  toggle.setAttribute('aria-expanded','false');
  opened.querySelector('.papers').inert=true;
  opened.classList.remove('open');
  opened.querySelectorAll('.folder-sheet').forEach(clearMagnet);
  opened=null;
}
function showFolder(folder){
  clearTimeout(hoverTimer);
  if(folder===opened||modalOpen())return;
  closeFolder();
  opened=folder;
  fitFolder();
  folder.classList.add('open');
  folder.querySelector('.folder-toggle').setAttribute('aria-expanded','true');
  folder.querySelector('.papers').inert=false;
}
for(const toggle of fileList.querySelectorAll('.folder-toggle')){
  const folder=toggle.closest('.folder');
  const papers=folder.querySelector('.papers');
  let pointer='';
  folder.addEventListener('pointerenter',event=>{
    if(event.pointerType==='mouse')showFolder(folder);
  });
  folder.addEventListener('pointerleave',event=>{
    if(event.pointerType!=='mouse'||opened!==folder)return;
    // Allow a short crossing between the moving sheets and the cover.
    clearTimeout(hoverTimer);
    hoverTimer=setTimeout(()=>{
      if(opened===folder&&!folder.matches(':hover'))closeFolder();
    },85);
  });
  toggle.addEventListener('pointerdown',event=>{pointer=event.pointerType});
  toggle.addEventListener('click',event=>{
    if(event.detail>0&&(event.pointerType||pointer)==='mouse'){
      openDetail(papers.dataset.open);
      return;
    }
    interrupt();
    if(folder===opened)closeFolder();
    else showFolder(folder);
  });
}
for(const paper of fileList.querySelectorAll('.folder-sheet')){
  paper.addEventListener('pointermove',event=>{
    if(!opened||!motionOK()||event.pointerType==='touch')return;
    const rect=paper.getBoundingClientRect();
    paper.style.setProperty('--magnet-x',((event.clientX-rect.left-rect.width/2)*.15)+'px');
    paper.style.setProperty('--magnet-y',((event.clientY-rect.top-rect.height/2)*.15)+'px');
  });
  paper.addEventListener('pointerleave',()=>clearMagnet(paper));
}
document.addEventListener('pointerdown',event=>{
  if(opened&&!modalOpen()&&!event.target.closest('.folder-toggle')&&!opened.contains(event.target))closeFolder();
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&opened&&!modalOpen()){
    event.preventDefault();
    closeFolder(true);
  }
});
window.addEventListener('resize',fitFolder);


const promptButtons=[...document.querySelectorAll('.prompt-tabs button')];
const promptTexts=[...document.querySelectorAll('.prompt-text p')];
const copyPrompt=$('#copy-prompt');
let chosenPrompt=0;
promptButtons.forEach((b,i)=>b.addEventListener('click',()=>{
  chosenPrompt=i;
  document.getElementById('prompt-note').textContent=["从评论里找选题，最难的是分清个人偏好和反复出现的需求。先保留读者原话，再把相似的问题放在一起，选题就有了具体的依据。","20 秒只够讲清一个变化。先给观众看一个熟悉的麻烦，再演示一次操作，最后用前后对比收尾，给每个镜头留出看懂的时间。","竖版封面要同时放下主角和标题。先把物件安排在右下方，给上方留出干净的背景，换成稍长的标题也不容易挡住主体。"][i];
  promptButtons.forEach((button,n)=>button.setAttribute('aria-pressed',String(n===i)));
  promptTexts.forEach((paragraph,n)=>paragraph.hidden=n!==i);
  copyPrompt.textContent='复制提示词';
}));
copyPrompt.addEventListener('click',async()=>{
  const sample=promptTexts[chosenPrompt];
  try{
    await navigator.clipboard.writeText(sample.innerText);
    copyPrompt.textContent='已复制 ✓';
  }catch{
    const range=document.createRange();range.selectNodeContents(sample);
    const selection=window.getSelection();
    selection.removeAllRanges();selection.addRange(range);
    copyPrompt.textContent='已选中，请手动复制';
  }
});

for(const row of document.querySelectorAll('.method')){
  const value=row.querySelector('strong'), label=row.querySelector('.duplicate span');
  let timer;
  for(const button of row.querySelectorAll('[data-duplicate]')){
    button.addEventListener('click',async()=>{
      clearTimeout(timer);
      try{
        await navigator.clipboard.writeText(value.textContent.replace(/\s/g,''));
        label.textContent='已复制';
      }catch{
        const range=document.createRange();
        range.selectNodeContents(value);
        const selection=window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        say('已选中，请手动复制');
        label.textContent='已选中';
      }
      timer=setTimeout(()=>label.textContent='复制',2000);
    });
  }
}
for (const button of document.querySelectorAll('[data-switch]')) {
  button.addEventListener('click', () => {
    button.closest('dialog').close();
    openDetail(button.dataset.switch);
  });
}
for (const panel of dialogs) {
  panel.querySelector('.dismiss').addEventListener('click', () => panel.close());
  panel.addEventListener('click', event => {
    if (event.target !== panel) return;
    const box = panel.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) panel.close();
  });
  panel.addEventListener('close', () => {
    if (!modalOpen()) Surface.motion(!frozen);
    dirty = true;
  });
}

const checklist = $('#tide .sample');
checklist.addEventListener('change', () => {
  const done = checklist.querySelectorAll('input:checked').length;
  const progress = checklist.querySelector('progress');
  progress.value = done;
  $('#count').textContent = done + ' / ' + progress.max;
  const left = progress.max - done;
  $('#observation-status').textContent = left ? '还剩 ' + left + ' 个动作' : '今日训练已完成';
});
const choices = [...document.querySelectorAll('.choices button')];
const examples = [...document.querySelectorAll('.examples p')];
choices.forEach((button, index) => {
  button.addEventListener('click', () => {
    choices.forEach((option, i) => option.setAttribute('aria-pressed', String(i === index)));
    examples.forEach((sample, i) => sample.hidden = i !== index);
  });
});


const links=stops.map((s,i)=>{
  const el=document.createElement('button');
  el.type='button';
  el.innerHTML='<img class="thumb" width="144" height="81" loading="lazy" alt=""><b lang="en">'+chapterNames[i]+'</b><span class="name">'+chapterButtons[i].textContent+'</span><small>'+s.m+' m</small>';
  el.firstChild.src=i?'art/descent.png':$('.hero__bg').src;
  if(i)el.firstChild.style.objectPosition='center '+thumbPositions[i]+'%';
  el.addEventListener('click',()=>{directory.close();jump(i)});
  $('.directory nav').append(el);
  return el;
});
$('.scale').innerHTML='<i></i>'.repeat(41);
let dragging=false;
rail.addEventListener('pointerdown',()=>{dragging=true;interrupt()});
const release=()=>{dragging=false;dirty=true};
rail.addEventListener('pointerup',release);
rail.addEventListener('lostpointercapture',release);
rail.addEventListener('input',()=>{const p=Number(rail.value)*.001;interrupt();goToPosition(p)});
menu.addEventListener('click',()=>{
  interrupt();menu.setAttribute('aria-expanded','true');directory.showModal();directory.scrollTop=0;Surface.motion(!frozen);
});
$('#close').addEventListener('click',()=>directory.close());
directory.addEventListener('close',()=>{menu.setAttribute('aria-expanded','false');dirty=true});
directory.addEventListener('click',e=>{if(e.target!==directory)return;const r=directory.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)directory.close()});
$('.wordmark').addEventListener('click',e=>{e.preventDefault();jump(0)});
dive.addEventListener('click',()=>{
  if(state.p>max-.06){setClean(false);jump(0)}
  else jump(Math.min(max,Math.floor(state.p+.06)+1));
});
let noticeId;
function say(msg){
  $('#notice').textContent=msg;
  clearTimeout(noticeId);noticeId=setTimeout(()=>$('#notice').textContent='',3500);
}
expand.hidden=!document.fullscreenEnabled;
expand.addEventListener('click',async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch(e){say('浏览器未能切换全屏，可尝试按 F11。')}
});
document.addEventListener('fullscreenchange',()=>{
  const name=document.fullscreenElement?'退出全屏':'进入全屏';
  expand.setAttribute('aria-label',name);expand.title=name;
});
window.addEventListener('resize',()=>{
  measure();if(!flight)goToPosition(goal);
});
window.addEventListener('wheel',e=>{
  if(e.ctrlKey||modalOpen()||!e.deltaY)return;
  const panel=e.target.closest('.spread');
  if(panel&&panel.scrollHeight>panel.clientHeight+1&&
    (e.deltaY<0?panel.scrollTop>0:panel.scrollTop+panel.clientHeight<panel.scrollHeight-1))return;
  interrupt();
  if(!e.cancelable)return;
  e.preventDefault();
  const unit=e.deltaMode===1?32:e.deltaMode===2?innerHeight:1;
  // Preserve fractional trackpad deltas even when several arrive in one frame.
  const opposite=(goal-state.p)*e.deltaY<0;
  const start=opposite?state.p:goal;
  goToPosition(progress(pixels(start)+e.deltaY*unit));
},{passive:false});
window.addEventListener('touchstart',e=>{
  if(!e.target.closest('button, a, dialog, summary')){interrupt();syncDocument()}
},{passive:true});
window.addEventListener('scroll',()=>{
  if(Math.abs(scrollY-writtenY)<.9){writtenY=-1;return}
  if(!flight&&!modalOpen()&&!pendingSync){
    writtenY=-1;goal=progress(scrollY);dirty=true;
  }
},{passive:true});
window.addEventListener('keydown',e=>{
  if(e.defaultPrevented||modalOpen()||e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.key==='Escape'){interrupt();setClean(false);return}
  if(e.target===rail&&/^(Home|End|Arrow|Page)/.test(e.key))return;
  if(['PageDown','PageUp','Home','End','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();
    if(e.key==='Home')jump(0);
    else if(e.key==='End')jump(max);
    else if(e.key==='PageDown'||e.key==='ArrowRight')jump(Math.min(max,Math.floor(state.p+.055)+1));
    else if(e.key==='PageUp'||e.key==='ArrowLeft')jump(Math.max(0,Math.ceil(state.p-.055)-1));
    else {interrupt();goToPosition(goal+(e.key==='ArrowUp'?-.051:.051))}
  }
});
// Two asynchronous layers of surf over a quiet filtered low swell. No audio before a click.
let audio=null,muted=true;
function makeSound(){
  const ac=new AudioContext();
  const out=ac.createGain();out.gain.value=0;out.connect(ac.destination);
  const waves=[];
  for(let i=0;i<3;i++){
    const len=Math.round(ac.sampleRate*(8.75+2.29*i));
    const buffer=ac.createBuffer(2,len,ac.sampleRate);
    for(let ch=0;ch<2;ch++){
      const samples=buffer.getChannelData(ch);
      let sum=0;
      for(let k=0;k<len;k++){
        const r=Math.random()*2-1;sum=.979*sum+r*.102;
        samples[k]=sum*.76+r*.135;
      }
    }
    const noise=ac.createBufferSource(), filter=ac.createBiquadFilter();
    noise.buffer=buffer;noise.loop=true;
    filter.type=i===2?'lowpass':'bandpass';filter.Q.value=i===1?.5:.78;
    const vol=ac.createGain(),lfo=ac.createOscillator(),amt=ac.createGain();
    lfo.frequency.value=[.124,.182,.074][i];amt.gain.value=[.115,.099,.057][i];
    vol.gain.value=[.176,.152,.155][i];
    lfo.connect(amt).connect(vol.gain);noise.connect(filter).connect(vol).connect(out);
    noise.start();lfo.start();waves.push(filter);
  }
  function tone(p){
    [840,2380,135].forEach((hz,i)=>{
      const immersion=smooth(.204,.59,p);
      const f=i===2?hz-16*p:hz*Math.exp(-(immersion*.9+p*.35)*(i===1?3.6:2.2))+63;
      waves[i].frequency.setTargetAtTime(f,ac.currentTime,.23);
    });
  }
  function level(){
    out.gain.setTargetAtTime(muted||document.hidden?0:.63,ac.currentTime,.29);
  }
  tone(state.p);
  return {ac,tone,level};
}
sound.addEventListener('click',async()=>{
  try{
    if(!audio)audio=makeSound();
    await audio.ac.resume();muted=!muted;audio.level();
    sound.setAttribute('aria-pressed',String(!muted));
    sound.setAttribute('aria-label',muted?'开启海洋环境音':'关闭海洋环境音');
    $('.sound-text').textContent=muted?'音效 · 关':'音效 · 开';
  }catch(e){say('当前浏览器无法播放环境音。')}
});
// Portfolio interactions share the existing motion setting and dive clock.
const finePointer=matchMedia('(hover:hover) and (pointer:fine)');
const motionOK=()=>!reduced.matches&&!frozen;
const curve=getComputedStyle(document.documentElement).getPropertyValue('--ease').trim();
const title=$('.nameplate');
const titleText=title.textContent;
title.setAttribute('aria-label',titleText);
const units=typeof Intl.Segmenter==='function'
  ?Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(titleText),s=>s.segment)
  :Array.from(titleText);
const glyphs=units.map(letter=>{
  const span=document.createElement('span');
  span.textContent=letter;span.setAttribute('aria-hidden','true');return span;
});
title.replaceChildren(...glyphs);
if(motionOK()){
  function arrive(node,dy,delay){
    node.animate([{opacity:0,transform:'translateY('+dy+')'},{opacity:1,transform:'translateY(0)'}],
      {duration:850,easing:curve,delay,fill:'backwards'});
  }
  glyphs.forEach((el,i)=>arrive(el,'.23em', Math.min(6,i)*50));
  arrive($('.hero__lead'),'12px',0);
  arrive($('.identity [lang]'),'12px',180);
  arrive($('.intro'),'12px',320);
  arrive($('.cta'),'12px',380);
}

// Keep the title and photo motion independent of the background.
function followPointer(host,paint,reset){
  let frame=0,px,py;
  function cancel(){
    cancelAnimationFrame(frame);frame=0;reset();
  }
  host.addEventListener('pointermove',e=>{
    if(!finePointer.matches||!motionOK()||e.pointerType==='touch')return;
    px=e.clientX;py=e.clientY;
    if(frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      const rect=host.getBoundingClientRect();
      if(!rect.width||!rect.height)return;
      paint(px-rect.left,py-rect.top,rect.width,rect.height);
    });
  },{passive:true});
  host.addEventListener('pointerleave',cancel);
  host.addEventListener('pointercancel',cancel);
  reduced.addEventListener('change',cancel);
  playMotion.addEventListener('click',cancel);
}
followPointer(title,(x,y,w,h)=>{
  const pos=x/w*glyphs.length;
  glyphs.forEach((glyph,i)=>{
    const lift=Math.exp(-1.55*(i+.5-pos)**2);
    glyph.style.transform='translateY('+(-.085*h*lift)+'px)';
  });
},()=>glyphs.forEach(el=>el.style.transform=''));

// Follow the same continuous, reversible depth as the background. No delayed
// section animations left running when the wheel changes direction.
const groups = [
  [$('.bio-photo'), $('.identity-note'), $('.track-record'), $('.kit'), $('.areas')],
  [$('.index-title'), $('.file-list')],
  [$('.work-sign'), $('.role-note'), $('.results')],
  [$('#contact-title'), $('.reach')]
];
function stageContents(k,reveal,d){
  const parts=groups[k];
  const amount=motionOK()?1-reveal:0;
  parts.forEach((part,i)=>{
    const lag=[0,8,15,21,26][i];
    const shift=(12+lag)*amount*(d<0?1:-1);
    part.style.translate=amount?'0 '+shift+'px':'';
    part.style.opacity=amount?String(1-amount*lag/32):'';
  });
}


function hud(p){
  const i=Math.min(max-1,Math.floor(p)),part=i===0?clamp((p-.36)/.64):p-i;
  const num=Math.round(stops[i].m+(stops[i+1].m-stops[i].m)*part);
  const index=clamp(Math.floor(p+.5),0,max),s=stops[index];
  if(zone!==index){
    zone=index;
    $('#sea').setAttribute('aria-label',night&&index?s.moon:s.alt);


    for(const group of [links,chapterButtons])group.forEach((el,k)=>{if(k===index)el.setAttribute('aria-current','location');else el.removeAttribute('aria-current')});
  }
  if(depthValue!==num){
    depthValue=num;
    const band=num===0?stops[0]:num<200?stops[2]:num<1000?stops[3]:num<4000?{name:'午夜带',en:'Midnight'}:stops[4];
    if($('#place').textContent!==band.name){
      $('#place').textContent=band.name;$('#place-en').textContent=band.en;
    }
    meter.textContent=String(num);rail.setAttribute('aria-valuetext',band.name+'，'+num+' 米');
  }
  if(!dragging)rail.value=String(Math.round((document.activeElement===rail?goal:p)*1000));
  pointer.style.top=(p*100/max)+'%';
  const ruler=smooth(.37,.67,p);
  scale.style.opacity=.001+.999*ruler;
  chapterButtons.forEach((el,k)=>{
    const value=1-smooth(.365,.635,Math.abs(k-p));
    el.style.setProperty('--underline',value);
  });
  scale.style.transform='translate('+((1-ruler)*11)+'px,-50%)';
  scale.inert=!dragging&&ruler===0;
  scale.style.pointerEvents=scale.inert?'none':'auto';
  const sub=smooth(.442,.498,p);
  document.body.classList.toggle('underwater', sub > .5);
  sky.inert=p>.0001;
  nav.style.color=night?'#f3faff':'rgb('+(5+250*sub)+' '+(31+224*sub)+' '+(54+201*sub)+')';
  nav.style.opacity=night?1:1-.66*Math.sin(Math.PI*sub);

  const up=p>max-.06,label=up?'返回海面':(p<.55?'滚动下潜':'继续下潜');
  if(label!==curLabel){curLabel=label;dive.setAttribute('aria-label',label);dive.classList.toggle('up',up);dive.querySelector('span').textContent=label}
  const lift=smooth(0,.31,p),opacity=clean?0:1-smooth(.072,.244,p);
  if(heading.inert!==(opacity<.25))heading.inert=opacity<.25;
  heading.style.visibility=opacity?'visible':'hidden';
  heading.style.opacity=opacity;
  heading.style.transform='translateY(calc(-50% - '+(reduced.matches?0:lift*16)+'vh))';
  let shade=0;
  spreads.forEach((page,k)=>{
    const d=p-(k+1);
    // Leave the lens clear during entry. Hold each spread around its depth marker.
    const reveal=clean||index!==k+1?0:(k===0?smooth(.9,1,p):1)*(1-smooth(.225,.47,Math.abs(d)));
    if(k===1&&opened&&reveal<.35)closeFolder();
    if(page.inert!==(reveal<.35))page.inert=reveal<.35;
    if(!reveal&&page.style.opacity==='0')return;
    page.style.visibility=reveal?'visible':'hidden';
    page.style.opacity=reveal;
    stageContents(k,reveal,d);
    const offset=reduced.matches?0:Math.sign(d)*smooth(.225,.47,Math.abs(d))*6;
    page.style.transform='translate(-50%, '+(-50-offset)+'%)';
    if(reveal>0)tint.dataset.chapter=k;
    shade=Math.max(shade,reveal*(night?[.42,.33,.54,.38]:[.61,.43,.64,.48])[k]);
  });
  tint.style.opacity=shade;
  if(audio&&!muted)audio.tone(p);
}
document.addEventListener('visibilitychange',()=>{last=0;dirty=true;if(audio)audio.level()});
// Analytic, critically damped spring. A bounded target limits camera speed
// through the interface even on a large wheel fling. No oscillation at rest.
function integrate(dt){
  if(reduced.matches||frozen){state.p=goal;state.speed=0;return}
  const delta=goal-state.p;
  if(Math.abs(delta)<.000025&&Math.abs(state.speed)<.0012){state.p=goal;state.speed=0;return}
  const near=1-smooth(.59,.97,state.p);
  const omega=dragging?20:11.4-.6*near;
  // Keep the source advance below one picture per 60 Hz tick, including
  // fast returns from the deep scenes. A direct ruler seek remains unrestricted.
  const nearFilm=1-smooth(.82,1.12,state.p);
  const limit=dragging?3.8:1.68-1.35*nearFilm;
  const x=clamp(-delta,-2*limit/omega,2*limit/omega);
  const e=Math.exp(-omega*dt);
  const k=state.speed+omega*x;
  let step=(x+k*dt)*e-x;
  state.speed=(state.speed-k*omega*dt)*e;
  if(!dragging&&state.p<.87){
    const cap=.364+1.7*smooth(.807,.87,state.p);
    step=clamp(step,-cap*dt,cap*dt);state.speed=clamp(state.speed,-cap,cap);
  }
  if((delta-step)*delta<=0){
    state.p=goal;state.speed=0;
  }else state.p=clamp(state.p+step,0,max);
}
function animate(now){
  requestAnimationFrame(animate);
  const dt=last?clamp((now-last)/1000,0,.075):1/60;
  last=now;
  if(document.hidden||modalOpen())return;
  const navigating = Boolean(flight);
  if(flight){
    flight.elapsed+=dt;
    const u=smooth(0,flight.span,flight.elapsed);
    goal=flight.from+(flight.to-flight.from)*u;
    if(u>=1){goal=flight.to;flight=null;pendingSync=true}
  }
  if(pendingSync&&!flight)syncDocument();
  if (navigating) {
    state.speed = (goal - state.p) / Math.max(dt, .001);
    state.p = goal;
  } else {
    integrate(dt);
  }
  if(!frozen){
    // Swim by elapsed time, never by wheel distance. Ignore time spent on
    // another tab, in a dialog or while motion is paused.
    state.t+=dt;
  }
  if(state.p!==previous||dirty)hud(state.p);
  const filmChanged=Surface.tick(state.p,dt);
  if(draw&&(filmChanged||dirty||state.p!==previous||(!frozen&&state.p>.429)))draw(state);
  dirty=false;previous=state.p;
}
// Optional direct preview of the underwater artwork, without the page copy.
const preview=new URLSearchParams(location.search).get('view');
const angles=new Map([['whale',.855],['reef',1.89],['jelly',2.84]]);
const pages=new Map([['about',1],['book',1],['portfolio',2],['work',3],['contact',4]]);
if(pages.has(preview)){
  state.p=goal=pages.get(preview);
  pendingSync=true;
}else if(angles.has(preview)){
  setClean(true);
  state.p=goal=angles.get(preview);
  pendingSync=true;
}else if(preview==='dive'){
  setClean(true);
  state.p=goal=.835;
  pendingSync=true;
}
hud(state.p);
requestAnimationFrame(animate);
Ocean.create().then(renderer=>{draw=renderer;dirty=true})
  .catch(error=>{console.error(error);document.body.classList.add('still');say('已切换到静态海景。')});
})();
