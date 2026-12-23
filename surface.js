const Surface=(()=>{
  'use strict';
  const dayMovie=document.querySelector('#idle-film');
  const nightMovie=document.querySelector('#moon-film');
  const layer=dayMovie.parentElement;
  const plate=nightMovie.parentElement;
  const directory=document.querySelector('#chart');
  const count=121,end=.8,fadeDuration=.25;
  const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
  const ease=x=>x*x*(3-2*x);
  const useFiles=location.protocol==='file:';
  let wantsPlay=false,needsPaint=true,underwater=false,fade=0;
  let night=false,blend=0;
  const day=makeFilm(false);
  let moon,film=day;
  const ready=day.ready;
  const idle=[.121,.043,.8625,.8625],entry=[.119,.052,.88,.88];
  // Register the moon and horizon across the idle and entry takes.
  const moonEntry=[.132,.055,.8625,.8625];
  const view=new Float32Array(4);
  function crop(rect,aspect){
    const [x,y,w,h]=rect;
    const ratio=aspect/(16/9);
    const width=w*Math.min(1,ratio),height=h/Math.max(1,ratio);
    // Keep the sun inside the portrait crop and clear the birds from the copy.
    const focus = .51 + .18 * (1 - ease(clamp((aspect - .55) / .58)));
    return [x+(w-width)*focus,y+(h-height)*.66,width,height];
  }
  function lunarCrop(rect,aspect){
    const region=crop(rect,aspect);
    // Reserve the left side for the title on portrait screens.
    const left=rect[0]+.63*rect[2]-.766*region[2];
    region[0]+=(Math.max(rect[0],left)-region[0])*(1-ease(clamp((aspect-.76)/.45)));
    return region;
  }
  function resize(){
    const aspect=innerWidth/innerHeight;
    const [x,y,w,h]=crop(idle,aspect);
    layer.style.width=100/w+'%';layer.style.height=100/h+'%';
    layer.style.left=-100*x/w+'%';layer.style.top=-100*y/h+'%';
    const offset=x-lunarCrop(idle,aspect)[0];
    plate.style.transform='translateX('+100*offset+'%)';
    view.set(night?lunarCrop(moonEntry,aspect):crop(entry,aspect));
    needsPaint=true;
  }
  const requested=new Set();
  function updatePlayback(){
    const play=wantsPlay&&!directory.open&&!document.hidden&&!underwater;
    for(const movie of [dayMovie,nightMovie]){
      const visible=movie===nightMovie ? (night||blend>0) : (!night||blend<1);
      if(play&&visible){
        if(movie.paused&&!movie.error&&!requested.has(movie)){
          requested.add(movie);
          movie.play().catch(()=>{}).finally(()=>requested.delete(movie));
        }
      }else if(!movie.paused)movie.pause();
    }
  }
  function prepareNight(){
    if(!moon)moon=makeFilm(true);
    return moon.ready.catch(error=>{moon=null;throw error});
  }
  function setNight(value){
    film.release();
    night=value;
    film=night?moon:day;
    film.sample(0,0);
    resize();
    updatePlayback();
  }
  for(const movie of [dayMovie,nightMovie])movie.muted=movie.defaultMuted=true;
  document.addEventListener('visibilitychange',updatePlayback);
  window.addEventListener('pagehide',()=>{dayMovie.pause();nightMovie.pause()});
  window.addEventListener('pageshow',updatePlayback);
  window.addEventListener('resize',resize);
  document.addEventListener('pointerdown',updatePlayback,{passive:true});
  directory.addEventListener('close',updatePlayback);
  resize();

  function makeFilm(dark){
    const poster=(dark?nightMovie:dayMovie).previousElementSibling;
    const sheet=new Image(),motionMap=new Image();
    sheet.src=dark?'media/moon-seek.webp':'media/seek.webp';
    motionMap.src=dark?'media/moon-flow.png':'media/flow.png';
    const url=n=>(dark?'frames/n':'frames/')+String(n).padStart(3,'0')+'.webp';
    const blobs=Array(count);
    const bitmaps=new Map(),busy=new Set(),failed=new Set();
    let priority=[],working=0,head=-1,heading=1;
    // Compressed frames stay in RAM (~9 MiB). Only a directional window of decoded
    // images is retained. A low-resolution contact sheet covers random cold seeks.
    function source(n){
      if(!blobs[n])blobs[n]=fetch(url(n)).then(r=>{
        if(!r.ok)throw new Error('Frame '+n+' HTTP '+r.status);
        return r.blob();
      }).catch(()=>{blobs[n]=null;return null});
      return blobs[n];
    }
    async function decode(n){
      if(!useFiles&&typeof createImageBitmap==='function'){
        const data=await source(n);
        if(data)return createImageBitmap(data);
      }
      const img=new Image();img.decoding='async';img.src=url(n);await img.decode();
      return img;
    }
    const close=img=>{if(img&&img.close)img.close()};
    const parallel=Math.min(4,Math.max(2,Math.floor((navigator.hardwareConcurrency||6)/3)));
    function pump(){
      while(working<parallel){
        const n=priority.find(i=>!bitmaps.has(i)&&!busy.has(i)&&!failed.has(i));
        if(n===undefined)return;
        busy.add(n);working++;
        decode(n).then(image=>{
          if(priority.includes(n)){
            bitmaps.set(n,image);
            if(n===head||n===head+1)needsPaint=true;
          }else close(image);
        }).catch(()=>{failed.add(n)}).finally(()=>{working--;busy.delete(n);pump()});
      }
    }
    function plan(n,dir){
      if(head===n&&dir===heading)return;
      head=n;heading=dir;
      const last=count-1;
      const candidates=[n,n+1];
      // Retain both sides of a reversal, favouring the current direction.
      for(let k=1;k<=15;k++){
        candidates.push(n+(dir>0?1+k:-k));
        if(k<=7)candidates.push(n+(dir>0?-k:1+k));
      }
      priority=candidates.filter(j=>j>=0&&j<=last);
      for(const [i,img] of bitmaps)if(!priority.includes(i)){close(img);bitmaps.delete(i)}
      pump();
    }
    let next=2;
    async function preload(){
      while(next<count)await source(next++);
    }
    const ready=Promise.all([sheet.decode(),poster.decode(),decode(0),decode(1),motionMap.decode()])
      .then(([, ,a,b])=>{
        bitmaps.set(0,a);bitmaps.set(1,b);plan(0,1);
        if(!useFiles)for(let i=0;i<4;i++)preload();
      });
    function release(){
      head=-1;priority=[];
      for(const image of bitmaps.values())close(image);
      bitmaps.clear();
    }
    function sample(p,speed){
      const time=clamp(p/end)*(count-1);
      const a=Math.floor(time),b=Math.min(a+1,count-1);
      const dir=speed>.0001?1:speed<-.0001?-1:heading;
      // On a return from the depths, refill the tail before the mix starts.
      if(p>1.01){
        if(head!==-1)release();
      }else plan(a,dir);
      return {a,b,f:time-a};
    }
    function resolve(index){
      const image=bitmaps.get(index);
      if(image)return {image,box:view,index};
      const [x,y,w,h]=view;
      return {image:sheet,index:-1,box:[(index%11+x)/11,(Math.floor(index/11)+y)/11,w/11,h/11]};
    }
    return {ready,release,sample,resolve,sheet,motionMap};
  }
  function sample(p,speed){return film.sample(p,speed)}
  function createGPU(gl,texture,bind){
    if(gl.getParameter(gl.MAX_TEXTURE_SIZE)<film.sheet.width)throw new Error('Low texture limit');
    let loaded,proxy,vectors;
    // A bounded texture ring keeps the two adjacent frames resident. Upload only
    // on integer changes, never when simply changing the interpolation weight.
    const slots=Array.from({length:5},()=>{
      const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1920,1080,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
      for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
      return {tex,index:-1};
    });
    function attach(n,unit,sampler,bounds){
      const {image,index,box}=film.resolve(n);
      let tex=proxy;
      if(index!==-1){
        const slot=slots[index%slots.length];tex=slot.tex;
        if(slot.index!==index){
          gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex);
          gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,image);
          slot.index=index;
        }
      }
      bind(unit,tex,sampler);gl.uniform4fv(bounds,box);
    }
    return function compose(pair,loc){
      if(loaded!==film){
        if(loaded){gl.deleteTexture(proxy);gl.deleteTexture(vectors)}
        proxy=texture(film.sheet);
        vectors=texture(film.motionMap);
        for(const slot of slots)slot.index=-1;
        loaded=film;
      }
      gl.uniform1f(loc.nightMode,night?1:0);
      bind(6,vectors,loc.flow);
      if(pair){
        const k=Math.min(119,pair.a);
        gl.uniform2f(loc.flowBase,k%10,Math.floor(k/10));
        attach(pair.a,2,loc.shotA,loc.regionA);attach(pair.b,4,loc.shotB,loc.regionB);
        gl.uniform1f(loc.betweenFrames,pair.f);
      }else{bind(2,proxy,loc.shotA);bind(4,proxy,loc.shotB)}
      gl.uniform4fv(loc.lensRect,view);
    };
  }
  function draw2D(ctx,pair,W,H,weight){
    const paint=(n,alpha)=>{
      const {image,box:[x,y,w,h]}=film.resolve(n);
      ctx.globalAlpha=alpha;
      ctx.drawImage(image,x*image.width,y*image.height,w*image.width,h*image.height,0,0,W,H);
    };
    ctx.save();
    const a=weight*(1-pair.f),b=weight*pair.f;
    if(a>0)paint(pair.a,a/(1-b));
    if(b>0)paint(pair.b,b);
    ctx.restore();
  }
  function motion(allowed){wantsPlay=allowed;updatePlayback()}
  function tick(p,dt){
    const target=night?1:0;
    if(blend!==target){
      const duration=!wantsPlay ? 0 : (p>.0001 ? .18 : 1.85);
      blend=duration?clamp(blend+(night?1:-1)*dt/duration):target;
      plate.style.opacity=ease(blend);
    }
    const old=fade;
    fade=clamp(fade+(p>.0001?1:-1)*dt/fadeDuration);
    underwater=p>.155&&fade===1;
    updatePlayback();
    const dirty=old!==fade||needsPaint;
    needsPaint=false;
    return dirty;
  }
  return {ready,prepareNight,setNight,createGPU,draw2D,sample,motion,tick,end,get opacity(){return ease(fade)}};
})();
