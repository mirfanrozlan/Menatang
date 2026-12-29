import {Mesh} from '@babylonjs/core/Meshes/mesh'
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial'
import type {Scene} from '@babylonjs/core/scene'
import type {Quality} from './light'
import {styles} from './leafbun'
import {tau,clamp} from './layout'
import type {Mood} from './temperament'
type Point={x:number;y:number;z:number}
type Kind='spark'|'stars'|'mist'|'petals'|'leaves'|'pearls'
// Shapes: 0 star, 1 mote, 2 mist, 3 petal, 4 pulse, 5 halo behind the creature,
// 6 glow on the ground, 7 crescent, 8 rising wisp, 9 leaf.
const recipes={
 spark:{idle:0,hop:1,pet:0,tame:0,color:0xffd257,period:.34},
 stars:{idle:0,hop:0,pet:0,tame:0,color:0x9fe6ff,period:.42},
 mist:{idle:1,hop:2,pet:4,tame:4,color:0xa45cf0,period:.4},
 petals:{idle:3,hop:3,pet:3,tame:3,color:0xff8eaf,period:.42},
 pearls:{idle:1,hop:1,pet:1,tame:1,color:0xf6e4ff,period:1},
 leaves:{idle:9,hop:9,pet:9,tame:9,color:0x5fbf2e,period:.95}
}
const qualityScale={High:1,Medium:.62,Low:.32}
const capacity=160
const standing=160 // auras redrawn every frame
const slots=capacity+standing
// One camera-facing, alpha blended draw for the entire scene. Inactive
// slots have zero radius. No texture loads, post effects or per-actor emitters.
export class Signatures{
 private particles=Array.from({length:capacity},()=>({x:0,y:0,z:0,vx:0,vy:0,vz:0,age:2,life:1,size:0,shape:0,tint:0,gain:0}))
 private mesh:Mesh
 private positions=new Float32Array(slots*12)
 private colors=new Float32Array(slots*16)
 private params=new Float32Array(slots*12)
 private state=new WeakMap<object,{idle:number;trail:number}>()
 private auras:{x:number;y:number;z:number;size:number;spin:number;shape:number;tint:number;alpha:number}[]=[]
 private clock=0
 enabled=true
 daylight=.4 // halo strength by day; added light washes out sunny ground
 quality:Quality='High'
 night=false
 constructor(scene:Scene){
 const mat=new ShaderMaterial('Leafbun motes',scene,{
 vertexSource:`precision highp float;
 attribute vec3 position,particle;
 attribute vec4 color;
 attribute vec2 uv;
 uniform mat4 view,projection;
 varying vec2 q;
 varying vec4 tint;
 varying float mode,phase;
 void main(){
 vec3 w=position;
 if(abs(particle.z-6.)<.5)w.xz+=uv*particle.x;
 if(particle.z>11.5)w.xz+=uv*particle.x;
 if(particle.z>9.5&&particle.z<10.5){w.xz+=uv*particle.x;w.y+=(uv.x*.27+uv.y*.12)*particle.x;}
 vec4 p=view*vec4(w,1.);
 if(abs(particle.z-5.)<.5)p.z-=particle.x*.62;
 float turn=particle.z>7.5&&particle.z<8.5?0.:particle.y;
 phase=particle.y;
 float c=cos(turn),s=sin(turn);
 if(abs(particle.z-6.)>.5&&(particle.z<9.5||abs(particle.z-11.)<.5))p.xy+=mat2(c,s,-s,c)*uv*particle.x;
 q=uv;tint=color;mode=particle.z;
 gl_Position=projection*p;}`,
 fragmentSource:`precision highp float;
 varying vec2 q;varying vec4 tint;varying float mode,phase;
 void main(){
 float r=length(q);float alpha=1.-smoothstep(.15,1.,r);
 vec3 c=tint.rgb;
 if(mode<.5){
 float star=pow(abs(q.x)*1.16,.48)+pow(abs(q.y),.48);
 alpha=max(.28*alpha,1.-smoothstep(.88,1.07,star));
 c=mix(c,vec3(1.),1.-smoothstep(.09,.45,r));
 }else if(mode<1.5)alpha=1.-smoothstep(.46,.9,r);
 else if(mode<2.5){alpha*=.29;c=mix(vec3(.115,.065,.205),c,.21);}
 else if(mode<3.5){
 float f=length(vec2(q.x*1.64,q.y+.22*q.x*q.x));
 alpha=1.-smoothstep(.8,.97,f);
 c=mix(c,vec3(1.,.94,.76),.45+.47*q.y);
 }else if(mode<4.5)alpha*=.33;
 else if(mode<6.5)alpha=pow(max(0.,1.-r),1.7);
 else if(mode<7.5){
 alpha=(1.-smoothstep(.72,.8,r))*smoothstep(.6,.68,length(q-vec2(.34,.2)));
 c=mix(c,vec3(1.),.22);
 }else if(mode<8.5){
 // A ribbon of smoke that curls and thins as it rises.
 float h=q.y*.5+.5;
 float sway=.34*h*sin(h*5.2-phase*1.7)+.12*sin(h*11.-phase*2.6);
 float wide=.25*(1.-h)*(.55+.45*sin(h*7.-phase*2.1))+.05;
 alpha=(1.-smoothstep(.1,1.,abs(q.x-sway)/wide))*smoothstep(0.,.16,h)*(1.-smoothstep(.55,1.,h));
 c=mix(c,vec3(.93,.72,1.),.35*h);
 }else if(mode>11.5){
 float band=abs(r-.84);
 alpha=(1.-smoothstep(.006,.022,band))+.45*(1.-smoothstep(.0,.09,band));
 }else if(mode>10.5){
 float petal=.72+.19*cos(5.*atan(q.y,q.x));
 alpha=1.-smoothstep(petal-.08,petal,r);
 c=mix(vec3(1.,.8,.17),mix(c,vec3(1.),.5*r),smoothstep(.16,.24,r));
 }else if(mode>9.5){
 float trail=fract(atan(q.y,q.x)/6.2832-phase);
 float band=abs(r-.95);
 alpha=(1.-smoothstep(.006,.013,band))*(.35+.65*trail)+.3*(1.-smoothstep(0.,.045,band))*trail;
 }else{
 float half_=.5*(1.-q.y*q.y);
 alpha=1.-smoothstep(half_-.08,half_,abs(q.x));
 c=mix(c,vec3(.8,.96,.42),max(.35*q.y,1.-smoothstep(.02,.09,abs(q.x))));
 }
 // Premultiplied, so halos can add light instead of covering what is behind.
 float a=tint.a*alpha;
 gl_FragColor=vec4(c*a,a*(mode>4.5&&mode<6.5?.22:1.));}`},
 {attributes:['position','particle','color','uv'],uniforms:['view','projection'],needAlphaBlending:true})
 mat.alphaMode=7;mat.backFaceCulling=false;mat.disableDepthWrite=true
 const mesh=this.mesh=new Mesh('Leafbun signatures',scene)
 mesh.isPickable=false;mesh.alwaysSelectAsActiveMesh=true;mesh.material=mat
 const uv:number[]=[],indices:number[]=[]
 for(let i=0;i<slots;i++){
 const j=i*4
 uv.push(-1,-1,1,-1,1,1,-1,1);indices.push(j,j+1,j+2,j,j+2,j+3)
 }
 mesh.setVerticesData('position',this.positions,true,3)
 mesh.setVerticesData('particle',this.params,true,3)
 mesh.setVerticesData('color',this.colors,true,4)
 mesh.setVerticesData('uv',uv,false,2);mesh.setIndices(indices);mesh.setEnabled(false)
 }
 private emit(kind:Kind,p:Point,size:number,gain:number,event:'idle'|'hop'|'pet'|'tame'){
 const def=recipes[kind],burst=event==='pet'||event==='tame',trail=event==='hop'
 const count=burst?Math.ceil((kind==='mist'?3:event==='tame'?10:6)*qualityScale[this.quality]):1
 for(let j=0;j<count;j++){
 const item=this.particles.find(t=>t.age>=t.life)
 if(!item)return
 const a=Math.random()*tau,dx=Math.cos(a),dz=Math.sin(a)
 const shape=kind==='mist'&&trail&&Math.random()>.58?1:def[event]
 const mist=shape===2,petal=shape===3||shape===9,pulse=shape===4
 const radius=(pulse?.15:trail?.18:burst?.34:.58)*size
 Object.assign(item,{x:p.x+dx*radius,y:p.y+size*(pulse?.5:mist?.09:trail?.16:burst?.92:petal?1.63:.62+Math.random()*.94),z:p.z+dz*radius,
 vx:dx*size*(burst?1:.14),vz:dz*size*(burst?1:.14),
 vy:size*(pulse?.55:burst?.35+Math.random()*1.4:mist?.11:petal?-.74:.35),
 age:0,life:burst?.79:trail?.56:mist?1.13:petal?2.3:1.1,
 size:size*(mist?.38:pulse?.63:petal?.095:trail?.044:.124),shape,tint:def.color,gain})
 }
 }
 clear(){for(const p of this.particles)p.age=p.life}
 burst(name:string,p:Point,size:number,tame:boolean){
 const v=styles[name]
 if(!this.enabled||!v||v.effect==='none')return
 this.emit(v.effect,p,size,this.night?v.night:v.day,tame?'tame':'pet')
 }
 // Deterministic swirls share the existing bounded billboard buffer.
 welcome(name:string,p:Point,s:number,t:number,gain:number){
   if(!gain||!this.enabled)return
   const kind=styles[name]?.effect??'leaves'
   const tint=kind==='none'?0xffe8ff:recipes[kind].color
   const put=(x:number,y:number,z:number,size:number,shape:number,color=tint,alpha=1,spin=0)=>{
     if(this.auras.length>=standing)return
     this.auras.push({x:p.x+x*s,y:p.y+y*s,z:p.z+z*s,size:size*s,spin,shape,tint:color,alpha:gain*alpha})
   }
   const common=kind==='leaves'
   put(0,.045,0,1.35,6,tint,.95)
   put(0,.049,0,1.03+.06*Math.sin(t*4),12,tint,.94)
   if(!common){
     put(0,.07,0,1.26,12,tint,.58)
     put(0,.98,0,1.96,5,tint,kind==='none'?.28:.58)
     put(0,1.46,0,1.27,5,tint,kind==='none'?.22:.51)
     if(kind==='spark'||kind==='mist'||kind==='stars')put(0,.72,0,1.25,10,tint,.95,t*.53)
   }
   const count=common?18:this.quality==='Low'?25:40
   for(let i=0;i<count;i++){
      const a=i*2.4+t*(common?3:1.45)
      const f=(i*.613+t*.58)%1, fade=Math.sin(f*Math.PI)
      const r=.68+.62*(i%7)/7
      const x=r*Math.sin(a),z=r*Math.cos(a)
      if(common)put(x,2.3*f,z,.13,9,tint,fade,a)
      else if(kind==='petals'&&i%3===0)put(x,.14+.09*Math.sin(a),z,.18*fade,11,0xff91be,1,a*.22)
      else if(kind==='petals')put(x,2.42*(1-f),z,.115,3,tint,fade,a)
      else if(kind==='mist'&&i%2===0)put(x*.8,.12+f*.54,z*.8,.67,2,tint,fade)
      else if(kind==='mist'&&i%3===0)put(x,.86,z,.72,8,0xb45aff,fade,a)
      else{
        const pearl=kind==='none', star=kind==='stars'
        const color=pearl?[0xffe6f3,0xbefaff,0xfffadc][i%3]:star&&i%3===0?0xffebaf:tint
        const y=(kind==='spark'?1-f:f)*2.65
        put(x,y,z,(.067+.08*(i%4)/3)*fade,star&&i%9===0?7:pearl&&i%2===0?1:0,color,1,.16*Math.sin(a))
        put(x,y,z,.19,5,color,fade*.34)
      }
   }
 }
 follow(key:object,name:string,p:Point,scale:number,speed:number,mood:Mood,dt:number,distance:number,heading=0){
 const v=styles[name]
 if(!this.enabled||!v||v.effect==='none'||distance>23)return
 const scared=['panicked','frightened','defensive'].includes(mood)
 this.aura(v.effect,p,scale,heading,(this.night?v.night:v.day)*clamp((23-distance)/10)*(scared?.3:1))
 if(!dt)return
 let state=this.state.get(key)
 if(!state){state={idle:Math.random()*.5,trail:0};this.state.set(key,state)}
 const rate=(scared?.24:mood==='curious'?1.22:1)*qualityScale[this.quality]*clamp((23-distance)/10)
 const gain=(this.night?v.night:v.day)*Math.min(1,rate*1.65)
 state.idle-=dt*rate
 if(state.idle<=0){this.emit(v.effect,p,scale,gain,'idle');state.idle=recipes[v.effect].period*(.78+.46*Math.random())}
 if(speed>.15){
 state.trail-=dt*rate
 if(state.trail<=0){this.emit(v.effect,p,scale,gain,'hop');state.trail=.15}
 }
 }
 // The parts of a coat's magic that are always there, placed fresh each frame.
 private aura(kind:Kind,p:Point,s:number,heading:number,gain:number){
 const t=this.clock,low=this.quality==='Low'
 const put=(x:number,y:number,z:number,size:number,shape:number,tint:number,alpha:number,spin=0)=>{
 if(this.auras.length<standing)this.auras.push({x:p.x+x*s,y:p.y+y*s,z:p.z+z*s,size:size*s,spin,shape,tint,alpha:Math.min(1,alpha*gain)})
 }
 // Overlapping halos behind ears, chest and tail, so the light hugs the shape.
 const glow=(tint:number,k:number)=>{
 const a=k*(this.night?1:this.daylight)*(1+.07*Math.sin(t*1.9)),c=Math.cos(heading),n=Math.sin(heading)
 for(const [y,z,size,g] of [[1.5,-.2,1.1,.8],[.95,.24,.95,.75],[.5,0,1.1,.7],[.72,-.8,1.2,.95]])put(n*z,y,c*z,size,5,tint,a*g)
 put(0,.05,0,1.35,6,tint,a)
 }
 if(kind==='spark'){
 glow(0xff9a10,.7)
 }
 if(kind==='petals'){
 glow(0xff2f8c,.75)
 }
 if(kind==='mist'){
 glow(0xa01cf0,.7)
 for(let i=0;i<(low?2:5);i++){
 const a=i*tau/5+.5
 put(.6*Math.sin(a),.5+.2*(i%2),.6*Math.cos(a),.46+.1*(i%2),8,0xa566f5,.62,t+i*2.1)
 }
 }
 if(kind==='stars'){
 glow(0x1670ff,.95)
 put(.05*Math.sin(t*.8),1.62+.04*Math.sin(t*1.4),-.1,.12,7,0xffcf5a,1.4,.25)
 // One tilted golden orbit, with a bright star running along it.
 const a=t*.8
 put(0,.95,0,1.05,10,0xffdf8c,1.3,a/tau%1)
 put(Math.cos(a),.95+1.05*(.27*Math.cos(a)+.12*Math.sin(a))*.95,Math.sin(a),.12,0,0xfff0c0,1.4)
 }
 }
 draw(dt:number){
 this.clock+=dt
 let count=0
 this.params.fill(0)
 const quad=(x:number,y:number,z:number,size:number,spin:number,shape:number,tint:number,alpha:number)=>{
 for(let k=0;k<4;k++){
 const i=count*4+k,b=i*3,c=i*4
 this.positions[b]=x;this.positions[b+1]=y;this.positions[b+2]=z
 this.params[b]=size;this.params[b+1]=spin;this.params[b+2]=shape
 this.colors[c]=(tint>>16)/255;this.colors[c+1]=((tint>>8)&255)/255;this.colors[c+2]=(tint&255)/255;this.colors[c+3]=alpha
 }
 count++
 }
 if(this.enabled)for(const a of this.auras)quad(a.x,a.y,a.z,a.size,a.spin,a.shape,a.tint,a.alpha)
 this.auras.length=0
 for(const p of this.particles){
 if(!this.enabled)p.age=p.life
 if(p.age>=p.life)continue
 p.age+=dt
 const f=Math.min(1,p.age/p.life),fade=Math.sin(f*Math.PI)
 p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt
 const flat=p.shape===3||p.shape===9
 quad(p.x+(flat?Math.sin(f*8)*p.size:0),p.y,p.z,p.size*(p.shape===2||p.shape===4?.55+f:Math.sqrt(fade)),flat?f*5+p.x*7:Math.sin(f*4)*.19,p.shape,p.tint,Math.min(1,fade*p.gain*1.6))
 }
 this.mesh.setEnabled(count>0)
 if(!count)return
 this.mesh.updateVerticesData('position',this.positions)
 this.mesh.updateVerticesData('particle',this.params)
 this.mesh.updateVerticesData('color',this.colors)
 }
}
