/* All coordinates in the storyboard are in viewport units with y pointing down.
   The five camera positions share one depth axis. */
const Ocean = (() => {
  const clamp = x => Math.max(0,Math.min(1,x));
  const smooth = (lo,hi,v) => {const t=clamp((v-lo)/(hi-lo));return t*t*(3-2*t)};
  // Both paintings share these landmarks: shoal, sea fans, arch and ravine.
  // Use one continuous monotone camera path so reversing the wheel retraces it.
  function windowOnDive(p,aspect,image){
    const ratio=image.naturalWidth/image.naturalHeight;
    const h=Math.min(.435,ratio/aspect);
    const portrait=smooth(.3,.435,h);
    const widen=smooth(.57,1.08,p);
    const height=h*(1-(1-widen)*(.06+.29*portrait));
    const width=Math.min(1,height*aspect/ratio);
    const y1=Math.max(.004,.164-h*.49);
    const y2=.397-h*.5, y3=.61-h*(.48-.16*portrait);
    const y4=1-h;
    const d1=Math.min(y1*5,y2-y1);
    const d2=Math.min(y2-y1,y3-y2);
    const d3=Math.min(y3-y2,y4-y3);
    function arc(u,a,b,m,n){
      return a+(b-a)*u*u*(3-2*u)+u*(1-u)*((1-u)*m-u*n);
    }
    const y=p<1 ? arc(clamp((p-.64)/.36),0,y1,0,.36*d1)
             :p<2 ? arc(p-1,y1,y2,d1,d2)
             :p<3 ? arc(p-2,y2,y3,d2,d3)
             :arc(clamp(p-3),y3,y4,d3,0);
    const focus=.795-.295*smooth(1,2,p)+.18*smooth(2,3,p)-.18*smooth(3,4,p);
    return [(1-width)*focus,Math.max(0,Math.min(1-height,y)),width,height];
  }
  const vertex = `
    attribute vec2 uv;
    varying vec2 screen;
    void main(){screen=uv;gl_Position=vec4(uv.x*2.-1.,1.-uv.y*2.,0.,1.);}
  `;
  const fragment = `
    precision highp float;
    varying vec2 screen;
    uniform sampler2D panorama, shotA, shotB;
    uniform vec4 regionA,regionB,lensRect;
    uniform float betweenFrames;
    uniform sampler2D flow;
    uniform vec2 flowBase;
    uniform float nightMode;
    uniform vec4 crop;
    uniform float clock,aspect,travel;
    vec3 film(vec2 pos){
      // Each atlas cell is a 64 x 36 midpoint displacement field measured
      // from the two source frames. Reproject both in opposite directions.
      vec2 at=clamp(lensRect.xy+pos*lensRect.zw,vec2(.008,.014),vec2(.992,.986));
      vec2 velocity=texture2D(flow,(flowBase+at)/vec2(10.,12.)).rg*255.-128.;
      vec2 mv=.91*velocity/(vec2(3840.,648.)*lensRect.zw);
      vec2 src=clamp(pos-mv*betweenFrames,0.,1.);
      vec2 dst=clamp(pos+mv*(1.-betweenFrames),0.,1.);
      vec3 x=texture2D(shotA,regionA.xy+src*regionA.zw).rgb;
      vec3 y=texture2D(shotB,regionB.xy+dst*regionB.zw).rgb;
      return mix(x,y,betweenFrames);
    }
    vec3 surfaceGrade(vec3 rgb,vec2 pos){
      float lift=1.-smoothstep(0.,1.,length((pos-vec2(.08,.25))/vec2(.5,.44)));
      rgb=mix(rgb,vec3(.85,.93,1.),lift*.18*(1.-nightMode)*(1.-smoothstep(.388,.495,travel)));
      return mix(rgb,vec3(.004,.055,.125),.55*smoothstep(.70,1.0,pos.y));
    }
    void main(){
      vec2 s=screen;
      vec3 take=vec3(0.);
      if(travel<.8){
        take=surfaceGrade(film(s),s);
        if(travel<=.54){gl_FragColor=vec4(take,1.);return;}
        // Let the last rays in the film fall off before reaching the canyon.
        float wet=smoothstep(.48,.77,travel);
        take*=mix(vec3(1.),mix(vec3(.96,.72,.76),vec3(.58,.62,.77),nightMode),wet);
      }
      vec2 uv=crop.xy+s*crop.zw;
      vec3 col=texture2D(panorama,uv).rgb;
      float tide=clock*.52;
      if(uv.y<.32){
        float angle=(uv.x-.80)/(.05+uv.y*2.65);
        float caustic=sin(17.*angle+tide)*sin(37.*angle-tide*.73);
        col*=1.+.09*caustic*(1.-smoothstep(.0,.32,uv.y));
      }
      if(nightMode>.5){
        // A slow pulse local to the translucent bells, leaving the water black.
        vec2 d=(uv-vec2(.725,.164))*vec2(6.,19.);
        vec2 e=(uv-vec2(.622,.626))*vec2(13.,27.);
        float glow=exp(-dot(d,d))*(.5+.5*sin(clock*1.48));
        glow+=exp(-dot(e,e))*(.5+.5*sin(clock*1.23+.8));
        col+=vec3(.025,.108,.19)*glow*(.20+col.b);
      }
      float edge=dot(s-.5,s-.5);
      col*=1.-.48*edge*edge;
      col*=1.-.26*smoothstep(.79,1.,s.y);
      col*=.76+.24*smoothstep(.0,.18,s.y);
      // The darker lower water resolves first, with no hard cut at frame 120.
      float lag=.046*(1.-s.y);
      gl_FragColor=vec4(mix(take,col,smoothstep(.54+lag,.754+lag,travel)),1.);
    }
  `;
  const motesVertex = `
    attribute vec4 seed;
    uniform float clock,depth,aspect,px,velocity;

    varying float alpha,air,nearPlane;
    void main(){
      float z=.46+seed.z*1.65;
      float x=fract(seed.x+clock*.0012/z+.011*sin(6.28*seed.w+clock*.36));
      float y=fract(seed.y-(depth*1.38+clock*(.0025+seed.w*.002))/z);
      air=step(.964,seed.w);
      if(air>.5){
        y=fract(seed.y-clock*(.033+.009*seed.w)/z-depth*1.65/z);
        x+=.012*cos(2.*clock+seed.y*45.);
      }
      vec2 coord=(vec2(x,y)-.5)*1.26;
      float angle=(.5+coord.y)-(1.395-1.54*smoothstep(.40,.502,depth+1.));
      nearPlane=1.-smoothstep(.45,.67,z);
      alpha=(.16+.30*seed.x)*(.77+.23*sin(clock*1.4+seed.y*53.));
      alpha*=smoothstep(.0,.19,angle)*smoothstep(-.569,-.362,depth);
      alpha*=1.+min(.51,abs(velocity)*.45);
      alpha*=mix(1.,1.-smoothstep(.6,1.6,depth),air);
      gl_Position=vec4(coord.x*2.,-coord.y*2.,0.,1.);
      gl_PointSize=px*mix((1.1+seed.y*2.3+nearPlane*3.5)/z,(5.+9.*seed.y)/z,air);
    }
  `;
  const motesFragment = `
    precision mediump float;
    varying float alpha,air,nearPlane;
    void main(){
      vec2 c=gl_PointCoord-.5;
      float r=length(c);
      float a=(1.-smoothstep(.024,.485,r))*(.86-.6*nearPlane);
      vec3 col=vec3(.64,.91,1.);
      if(air>.5){
        float ring=smoothstep(.265,.404,r)*(1.-smoothstep(.408,.49,r));
        float sparkle=1.-smoothstep(.024,.16,length(c+vec2(.19,.25)));
        a=ring*(.82-c.x-c.y)+sparkle*2.3;
      }
      gl_FragColor=vec4(col,a*alpha);
    }
  `;
  function makeGPU(gl,image){
    function compile(kind,source){
      const sh=gl.createShader(kind);
      gl.shaderSource(sh,source);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
      return sh;
    }
    function pass(vs,fs,data,n,names){
      const prog=gl.createProgram();
      for(const sh of [compile(gl.VERTEX_SHADER,vs),compile(gl.FRAGMENT_SHADER,fs)]) {
        gl.attachShader(prog,sh);gl.deleteShader(sh);
      }
      gl.bindAttribLocation(prog,0,n===4?'seed':'uv');
      gl.linkProgram(prog);
      if(!gl.getProgramParameter(prog,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
      const buffer=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
      const loc={};
      for(const k of names.split(' '))loc[k]=gl.getUniformLocation(prog,k);
      return (t,p)=>{
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0,n,gl.FLOAT,false,0,0);
        gl.uniform1f(loc.clock,t);gl.uniform1f(loc.depth,p);
        return loc;
      };
    }
    function texture(image){
      const tex=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      return tex;
    }
    const scene=pass(vertex,fragment,[0,0,1,0,0,1,1,1],2,'panorama shotA shotB regionA regionB lensRect betweenFrames flow flowBase nightMode clock depth aspect crop travel');
    let value=171;
    const rand=()=>((value=Math.imul(value,1664525)+1013904223>>>0)/4294967296);
    const rain=pass(motesVertex,motesFragment,Array.from({length:4*1450},rand),4,'clock depth aspect px velocity');
    const art=texture(image),moonArt=texture(nocturne);
    const swim=MarineLife.create(gl,texture);
    const bind=(slot,tex,loc)=>{
      gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(loc,slot);
    };
    const compose=Surface.createGPU(gl,texture,bind);
    // Warm the particle pipeline while its alpha is still zero.
    let warm=false;
    return function draw({p:travel,t,speed},W,H){
      const p=Math.max(0,travel-1),d=travel-1;
      const a=W/H;
      gl.viewport(0,0,W,H);
      gl.disable(gl.BLEND);
      const pair=Surface.sample(travel,speed);
      const b=scene(t,p);
      compose(travel<=Surface.end?pair:null,b);
      bind(0,document.body.classList.contains('night')?moonArt:art,b.panorama);
      gl.uniform1f(b.travel,travel);
      const crop=windowOnDive(travel,a,image);
      gl.uniform4fv(b.crop,crop);
      gl.uniform1f(b.aspect,a);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      if(d<=-.57&&warm)return;
      // Compile and upload while still above the waterline, with zero opacity.
      if(!warm)swim(windowOnDive(.84,a,image),t,1e-7);
      swim(crop,t,smooth(.60,.80,travel));
      warm=true;
      const m=rain(t,d);
      gl.uniform1f(m.aspect,a);
      gl.uniform1f(m.px,Math.max(.75,H/900));
      gl.uniform1f(m.velocity,speed);gl.drawArrays(gl.POINTS,0,1450);
    };
  }
  // The 2D alternative uses the same camera path. It works when WebGL is disabled.
  function make2D(canvas,image){
    const c=canvas.getContext('2d',{alpha:false});
    const swim=MarineLife.create(null,null);
    let layer;
    try{if(location.protocol==='file:')layer=MarineLife.localLayer()}catch(e){console.warn(e)}
    return function draw({p:travel,t,speed},W,H){
      const [x,y,w,h]=windowOnDive(travel,W/H,image);
      const plate=document.body.classList.contains('night')?nocturne:image;
      const iw=plate.naturalWidth,ih=plate.naturalHeight;
      c.drawImage(plate,x*iw,y*ih,w*iw,h*ih,0,0,W,H);
      if(travel>.6&&!(layer&&layer(c,[x,y,w,h],t)))swim([x,y,w,h],t,1,c);
      const pair=Surface.sample(travel,speed);
      if(travel<Surface.end)Surface.draw2D(c,pair,W,H,1-smooth(.56,.78,travel));
      const shade=c.createLinearGradient(0,0,0,H);
      shade.addColorStop(0,'rgba(1,21,42,'+(.36*smooth(.41,.71,travel))+')');
      shade.addColorStop(.21,'#00152b00');shade.addColorStop(.76,'#00182e00');
      shade.addColorStop(1,'#000e2c66');
      c.fillStyle=shade;c.fillRect(0,0,W,H);
      if(travel<.458)return;
      c.fillStyle='#ddfaff55';
      for(let k=0;k<410;k++){
        const yy=1-((k*.0789+travel*(1+k%8*.19)+t*.009)%1);
        if(yy<1.09-1.25*smooth(.418,.509,travel))continue;
        c.beginPath();c.arc(W*(k*.443723%1),yy*H,.45+.32*(k%4),0,Math.PI*2);c.fill();
      }
    };
  }
  const art=document.querySelector('#descent'),nocturne=document.querySelector('#nocturne');
  async function create(){
    let canvas=document.querySelector('#sea');
    await Promise.all([Surface.ready,art.decode(),nocturne.decode(),MarineLife.atlas.decode()]);
    let render,usable=false;
    function fallback(){
      if(usable){
        const copy=canvas.cloneNode(false);canvas.replaceWith(copy);canvas=copy;
      }
      usable=false;render=make2D(canvas,art);
    }
    try{
      const gl=location.protocol!=='file:'&&canvas.getContext('webgl',{alpha:false,antialias:false,premultipliedAlpha:false,depth:false,powerPreference:'high-performance'});
      if(!gl)fallback();
      else {
        usable=true;render=makeGPU(gl,art);
        canvas.addEventListener('webglcontextlost',event=>{
          event.preventDefault();fallback();window.dispatchEvent(new Event('resize'));
        },{once:true});
      }
    }catch(error){console.warn(error);fallback()}
    let oldW=0,oldH=0;
    return state=>{
      const w=innerWidth,h=innerHeight;
      if(w!==oldW||h!==oldH){
        const scale=Math.min(devicePixelRatio,Math.sqrt((usable?2900000:1670000)/(w*h)));
        oldW=w;oldH=h;
        canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
      }
      render(state,canvas.width,canvas.height);
      canvas.style.opacity=String(Surface.opacity);
      if(!canvas.classList.contains('live'))canvas.classList.add('live');
    };
  }
  return {create,art};
})();

