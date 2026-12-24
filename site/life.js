/* The rig uses coordinates in the 793 x 1983 ocean. Camera movement, animal
   time and swimming phase are independent. No scene changes at depth stops. */
const MarineLife=(()=>{
'use strict';
const {sin,cos,PI,sqrt,max,min,abs}=Math;
const clamp=x=>max(0,min(1,x));
const smooth=(a,b,x)=>{const z=clamp((x-a)/(b-a));return z*z*(3-2*z)};
const TAU=2*PI;
const atlas=document.querySelector('#fauna');
const vs=`
 attribute vec4 vertex;
 attribute vec4 material;
 uniform vec4 view;
 varying vec4 coat;
 varying vec2 tex,screen;
 void main(){
   tex=vertex.zw/vec2(1024.,640.);
   coat=material;
   screen=(vertex.xy-view.xy)/view.zw;
   gl_Position=vec4(2.*screen.x-1.,1.-2.*screen.y,0.,1.);
 }`;
const fs=`
 precision mediump float;
 varying vec4 coat;
 varying vec2 tex,screen;
 uniform sampler2D skin;
 uniform float fade;
 void main(){
   float edge=dot(screen-.5,screen-.5);
   float transmission=(1.-.4*edge*edge)*(1.-.31*smoothstep(.78,1.,screen.y))*(.67+.33*smoothstep(0.,.2,screen.y));
   vec4 ink;
   if(coat.w<0.){
     // Fish: each facet carries a separate amount of reflected skylight.
     ink=vec4(coat.rgb,1.-smoothstep(.15,1.,abs(tex.y)));
   }else{
     ink=texture2D(skin,tex);
     ink.rgb*=coat.rgb;
   }
   float coverage=ink.a*fade;
   gl_FragColor=vec4(ink.rgb*transmission*coverage,coverage*max(0.,1.-abs(coat.w)));
 }`;
function gpu(gl,skin){
 const program=gl.createProgram();
 for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
   const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);
   if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
   gl.attachShader(program,sh);gl.deleteShader(sh);
 }
 gl.bindAttribLocation(program,0,'vertex');gl.bindAttribLocation(program,1,'material');
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 const loc=name=>gl.getUniformLocation(program,name);
 const camera=loc('view'),alpha=loc('fade'),image=loc('skin');
 const vbo=gl.createBuffer(),ibo=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,8*4*22000,gl.DYNAMIC_DRAW);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,2*85000,gl.DYNAMIC_DRAW);
 return (rect,fade,points,indices,count,faces)=>{
   if(!faces)return;
   gl.useProgram(program);
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,skin);gl.uniform1i(image,1);
   gl.uniform4fv(camera,rect);gl.uniform1f(alpha,fade);
   gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
   gl.bufferSubData(gl.ARRAY_BUFFER,0,points.subarray(0,count*8));
   for(let i=0;i<2;i++){
     gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);
   }
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);
   gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,0,indices.subarray(0,faces));
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   gl.drawElements(gl.TRIANGLES,faces,gl.UNSIGNED_SHORT,0);
   gl.disableVertexAttribArray(1);
   gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 };
}
// Constant-speed, arc-length sampled spline. Fish in the same current have
// distinct depth, lateral offsets and phase, even around the bend.
function current(knots){
 let prev=knots[0],length=0;
 const values=[...prev];
 for(let k=0;k<knots.length-1;k++){
   const a=knots[max(k-1,0)],b=knots[k],c=knots[k+1],d=knots[min(k+2,knots.length-1)];
   for(let j=1;j<=512;j++){
     const t=j/512,t2=t*t,t3=t*t2;
     const point=b.map((v,i)=>v+.5*((c[i]-a[i])*t+(2*a[i]-5*v+4*c[i]-d[i])*t2+(3*v-3*c[i]-a[i]+d[i])*t3));
     const l=Math.hypot(point[0]-prev[0],point[1]-prev[1]);
     if(l>=1){length++;values.push(...point);prev=point}
   }
 }
 return {p:new Float32Array(values),length};
}
const streams=[
 current([[660,426],[565,542],[436,633],[292,702],[178,794],[153,884],[221,941],[399,1026],[514,1135],[475,1227]]),
 current([[257,912],[353,853],[467,791],[504,694],[578,606],[663,477]]),
 current([[358,1160],[593,1240],[501,1354],[254,1320],[136,1428],[261,1523]])
];
let seed=716;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const school=[];
for(const [i,n] of [244,54,61].entries()){
 for(let k=0;k<n;k++){
   const z=random(),size=(i===1?12:8)*(.52+z*.85);
   school.push({line:streams[i],s:(k+random())/n,rate:(i===1?28:18)*(1+.34*z+.12*random()),
     bias:(random()+random()-1)*(i===0?66:40),phase:TAU*random(),size,
     gain:(.22+z*.62)*(i===2 ? .44:1),group:i});
 }
}
// When Chrome blocks direct local textures, composite the animal pass
// from the self-contained atlas on a transparent WebGL surface.
function localLayer(){
 const layer=document.createElement('canvas');
 const gl=layer.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false});
 if(!gl)return null;
 const paint=create(gl,img=>{
   const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
   for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
   for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
   return tex;
 });
 return (c,crop,t)=>{
   if(gl.isContextLost())return false;
   const w=c.canvas.width,h=c.canvas.height;
   if(layer.width!==w||layer.height!==h){layer.width=w;layer.height=h;gl.viewport(0,0,w,h)}
   gl.clear(gl.COLOR_BUFFER_BIT);paint(crop,t,1);
   c.drawImage(layer,0,0);return true;
 };
}
function create(gl,texture){
 const draw=gl?gpu(gl,texture(atlas)):null;
 // Vertices contain projected position, UV, reflected RGB, then material kind.
 const v=new Float32Array(22000*8),idx=new Uint16Array(85000);
 let nv,ni,ctx,t,level,lower,upper;
 const camera=new Float32Array(4);
 function tri(a,b,c){idx[ni++]=a;idx[ni++]=b;idx[ni++]=c}
 let X,Y,Z,L;
 // Project a textured surface. Local z is measured relative to the spine.
 function mesh(sx,sy,w,h,nx,ny,skin,bright=1,glow=false,stripes=false){
   if(ctx){drawSlices(sx,sy,w,h,skin,bright,glow,stripes);return}
   const start=nv;
   for(let j=0;j<=ny;j++){
     const y=h*j/ny;
     for(let i=0;i<=nx;i++){
       const x=w*i/nx;
       skin(x,y);
       const p=nv++*8;
       v[p]=X;v[p+1]=Y;v[p+2]=sx+x;v[p+3]=sy+y;
       const light=L*bright;
       v[p+4]=light;v[p+5]=light;v[p+6]=light;v[p+7]=glow?1:0;
       if(i&&j){
         const a=start+j*(nx+1)+i;
         tri(a-nx-2,a-1,a);tri(a-nx-2,a,a-nx-1);
       }
     }
   }
 }
 // The file:// fallback projects cross-sections from the same skeleton.
 function drawSlices(sx,sy,w,h,skin,bright,glow,horizontal){
   const count=horizontal?max(16,Math.ceil(h/4)):max(1,Math.ceil(w/5));
   const a=(horizontal?h:w)/count,b=horizontal?w:h;
   ctx.save();if(glow)ctx.globalCompositeOperation='lighter';
   ctx.globalAlpha=level*min(1,bright);
   for(let i=0;i<count;i++){
     const q=i*a;
     skin(horizontal?0:q,horizontal?q:0);const x0=X,y0=Y;
     skin(horizontal?0:q+a,horizontal?q+a:0);const dx=(X-x0)/a,dy=(Y-y0)/a;
     skin(horizontal?w:q+a/2,horizontal?q+a/2:h);const ex=(X-x0-dx*a/2)/b,ey=(Y-y0-dy*a/2)/b;
     ctx.save();
     if(horizontal){
       ctx.transform(ex,ey,dx,dy,x0,y0);
       ctx.drawImage(atlas,sx,sy+q,w,a,0,0,w,a+.28);
     }else{
       ctx.transform(dx,dy,ex,ey,x0,y0);
       ctx.drawImage(atlas,sx+q,sy,a,h,0,0,a+.45,h);
     }
     ctx.restore();
   }
   ctx.restore();
 }
 function medusa(sx,sy,w,h,bx,by,ox,oy,radius,phase,tilt,gain){
   const a=t*(1.77+phase*.09)+phase, contraction=(.5+.5*cos(a+.49*sin(a)))**2;
   const dx=18*sin(.38*t+phase)+6*cos(.17*t+phase)+3*sin(a);
   const dy=25*cos(.32*t+phase)-6*sin(a-.41);
   const rot=.085*sin(.68*t+phase);
   if(ctx){
     ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=min(1,level*gain*(.86+.14*contraction));
     ctx.translate(bx+dx,by+dy);ctx.rotate(tilt+rot);ctx.scale(1-.13*contraction,1+.085*contraction);ctx.rotate(-tilt);
     ctx.drawImage(atlas,sx,sy,w,h,-ox,-oy,w,h);ctx.restore();return;
   }
   const s=sin(tilt),c=cos(tilt),sn=sin(tilt+rot),cs=cos(tilt+rot);
   mesh(sx,sy,w,h,32,46,(x,y)=>{
     const u=(x-ox)*c+(y-oy)*s,vv=-(x-ox)*s+(y-oy)*c;
     const trail=smooth(.19,1.35,vv/radius);
     const cap=1-smooth(.01,1.2,vv/radius);
     const rim=clamp(.68+vv/radius);
     const width=1-.18*contraction*(.36+.64*rim)*cap;
     const z=radius*sqrt(max(0,1-(u/radius)**2-(vv/radius)**2))*cap;
     const wave=.22*radius*trail*sin(.058*vv-a+phase+.014*u);
     const r=u*width+wave+trail*9*sin(.033*vv-.82*t)+.08*z*sin(a);
     const b=vv+.16*contraction*vv*cap+trail*4*sin(.045*vv-a);
     X=bx+dx+cs*r-sn*b;
     Y=by+dy+sn*r+cs*b;
     L=1+.14*contraction+.07*sin(phase+.86*t);
   },gain,true,true);
 }
 function shoal(){
   for(const f of school){
     // A continuous path sampled at true distance keeps the fish from
     // accelerating round corners. Fade only at the distant stream ends.
     const {p,length}=f.line;
     const dist=(f.s*length+t*f.rate)%length;
     const i=2*Math.floor(dist),u=dist%1;
     let x=p[i]*(1-u)+p[i+2]*u,y=p[i+1]*(1-u)+p[i+3]*u;
     if(y<upper-105||y>lower+105)continue;
     const a=max(0,i-26),b=min(length*2,i+26);
     const heading=Math.atan2(p[b+1]-p[a+1],p[b]-p[a])+.1*sin(.93*t+f.phase);
     const tx=cos(heading),ty=sin(heading);
     const lane=f.bias+9*sin(t*.62+f.phase)+12*sin(.012*dist+.39*t);
     x-=ty*lane;y+=tx*lane;
     if(x<camera[0]-12||x>camera[0]+camera[2]+12||y<upper-10||y>lower+10)continue;
     const wave=sin(t*(6+.18*f.size)+f.phase);
     const flash=max(0,cos(1.84*t+f.phase*5))**6;
     const gain=f.gain*smooth(0,130,dist)*smooth(length,length-134,dist);
     const l=f.size*(.78+.15*wave);
     const light=gain*(.44+.39*flash);
     if(ctx){
       ctx.save();ctx.translate(x,y);ctx.rotate(heading);
       ctx.globalAlpha=min(.94,level*light);ctx.fillStyle='#99d9ee';
       ctx.beginPath();ctx.moveTo(l*.5,0);ctx.quadraticCurveTo(0,-.19*l,-.3*l,0);
       ctx.lineTo(-.54*l,l*(.13+.13*wave));ctx.lineTo(-.54*l,l*(-.13+.13*wave));ctx.lineTo(-.3*l,0);
       ctx.quadraticCurveTo(0,.18*l,l*.5,0);ctx.fill();ctx.restore();continue;
     }
     const k=nv;
     function point(along,across,z,g){
       const r=nv++*8;
       const h=along*l,w=(1.65*across+.32*wave*z)*f.size;
       v[r]=x+tx*h-ty*w;v[r+1]=y+ty*h+tx*w;v[r+2]=0;v[r+3]=across*5120;
       v[r+4]=light*g*.61;v[r+5]=light*g*.89;v[r+6]=light*g;v[r+7]=-1;
     }
     point(.5,0,0,.79);point(.11,-.124,0,1.12);point(.07,0,.14,1.15);
     point(.08,.125,0,.36);point(-.31,0,.07,.4);
     point(-.57,-.125,.32,.64);point(-.56,.125,.32,.52);
     tri(k,k+1,k+2);tri(k,k+2,k+3);tri(k+1,k+2,k+4);tri(k+2,k+4,k+3);tri(k+4,k+5,k+6);
   }
 }
 return function swim(crop,clock,fade,canvas2d){
   if(fade<=0)return;
   t=clock;ctx=canvas2d;nv=ni=0;level=fade;
   for(let i=0;i<4;i++)camera[i]=crop[i]*(i%2?1983:793);
   upper=camera[1];lower=upper+camera[3];
   if(ctx){
     ctx.save();ctx.scale(ctx.canvas.width/camera[2],ctx.canvas.height/camera[3]);
     ctx.translate(-camera[0],-camera[1]);
   }
   if(document.body.classList.contains('night')){
     if(upper<1000&&lower>500){
       medusa(530,320,115,128,181,656,43,54,20,4.2,.37,.70);
       medusa(370,320,146,172,123,771,44,44,23,2.2,.27,.88);
     }
     if(upper<1850&&lower>1290){
       medusa(530,320,115,128,326,1512,43,54,20,.62,.37,.75);
       medusa(370,320,146,172,442,1610,44,44,23,1.8,.27,.64);
     }
   }else if(upper<1620&&lower>300)shoal();
   if(ctx)ctx.restore();
   else draw(camera,fade,v,idx,nv,ni);
 };
}
return {create,atlas,localLayer};
})();
