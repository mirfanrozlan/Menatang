import {wareFactory} from './wares'
import {signatureFoods} from './foodModels'
import {items} from './items'
import {Signatures} from './signatures'
import {Engine} from '@babylonjs/core/Engines/engine'
import {Scene} from '@babylonjs/core/scene'
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera'
import {Vector3} from '@babylonjs/core/Maths/math.vector'
import {Cast} from './actors'
import {Lighting,type Quality} from './light'
import {Model} from './geometry'
import {registry,sizes} from './species'
import {clamp,rng,tau} from './layout'
if(!['127.0.0.1','localhost','[::1]'].includes(location.hostname))throw Error('Local preview only')
const get=(id:string)=>document.getElementById(id) as HTMLInputElement
const canvas=document.querySelector('canvas')!
const engine=new Engine(canvas,true,{alpha:true,premultipliedAlpha:true})
const scene=new Scene(engine)
scene.useRightHandedSystem=true
scene.clearColor.set(0,0,0,0)
const camera=new FreeCamera('Review',new Vector3(0,1,8),scene)
camera.minZ=.05;camera.fov=.52
const light=new Lighting(scene),cast=new Cast(light)
scene.getMeshByName('Daylight')!.setEnabled(false)
const signatures=new Signatures(scene)
signatures.daylight=1 // dark backdrop
const stage=light.paint('Stand','ACTOR'),lamp=light.paint('Stand light','MAGIC')
// Each coat stands on its own small stage. These exist only in this gallery.
type Stage={rim:number;top:number;ring?:number}
const stages:Record<string,Stage>={
 normal:{rim:0xbc8846,top:0x5f9a3c},albino:{rim:0xbc8846,top:0x6f9f58},
 golden:{rim:0xf2b93a,top:0xe8a823,ring:0xffd04a},shadow:{rim:0xa87434,top:0x2c2340,ring:0x9b3dff},
 blossom:{rim:0xf08fb0,top:0xf2b4c4,ring:0xff5fa0},moonlight:{rim:0xc79a5c,top:0x5aaef0,ring:0x55b8ff}}
function stand(name:string){
 const {rim,top,ring}=stages[name],m=new Model(),g=new Model(),r=rng(name.length*7+3)
 for(const [y,w,c] of [[-.16,.86,0x173631],[-.12,.88,rim],[-.085,.875,0x1f3c38],[-.046,.85,rim],[-.012,.83,top]])m.tube([0,y-.045,0],[0,y,0],w,w,c,72,c,true)
 for(let i=0;i<36;i++){
  const a=i*tau/36
  m.oval([.88*Math.sin(a),-.1,.88*Math.cos(a)],[.012,.014,.012],0xf3c26d,6,4)
 }
 const hoop=(w:number,y:number,k:number,c:number)=>{for(let i=0;i<72;i++){const at=(j:number):[number,number,number]=>[w*Math.sin(j*tau/72),y,w*Math.cos(j*tau/72)];g.tube(at(i),at(i+1),k,k,c,5)}}
 if(ring){hoop(.84,-.008,.013,ring);hoop(.62,-.01,.009,ring);hoop(.885,-.06,.01,ring)}
 const spots=Array.from({length:26},()=>{const a=r()*tau,d=.62+r()*.16;return [d*Math.sin(a),d*Math.cos(a),r()] as const})
 for(const [x,z,k] of spots){
  if(name==='normal'||name==='albino')for(let j=0;j<5;j++)m.tube([x+.02*Math.sin(j*2),-.02,z+.02*Math.cos(j*2)],[x+.05*Math.sin(j*2+k),.03+.07*k*(1-j*.12),z+.05*Math.cos(j*2+k)],.011,.001,0x4d8f2c,4,0xa4d552)
  if(name==='blossom'&&k>.55)for(let j=0;j<5;j++)m.oval([x+.03*Math.sin(j*1.257),.006,z+.03*Math.cos(j*1.257)],[.022,.01,.022],0xffc4d6,7,4)
  if(name==='albino'&&k>.45)m.oval([x*.93,.012,z*.93],[.022+.02*k,.02+.012*k,.026],k>.75?0xe6d8f6:0xf6eef8,9,6)
  if(name==='moonlight')for(let j=0;j<3;j++)m.oval([x*1.08+.07*Math.sin(j*2.1+k*6),.02+.035*k*(j%2),z*1.08+.07*Math.cos(j*2.1+k*6)],[.075+.03*k,.06+.03*k,.075+.03*k],0xb9e2ff,12,8,0,0,0xffffff)
  if(name==='shadow'&&k>.5)g.tube([x*1.06,-.03,z*1.06],[x*1.18,.1+.13*k,z*1.18],.03,.001,0x6b2bb8,4,0xc070ff)
  if(name==='golden'&&k>.62)g.tube([x*1.05,-.02,z*1.05],[x*1.12,.08+.1*k,z*1.12],.016,.001,0xffb52e,4,0xfff0a0)
 }
 if(name==='normal')for(const [x,z,k] of [[-.66,.2,1],[-.56,.34,.62]]){
  m.tube([x,-.02,z],[x,.13*k,z],.026*k,.02*k,0xf6e6cc,8)
  m.oval([x,.14*k,z],[.075*k,.052*k,.075*k],0xe2502f,14,8,0,0,0xf58050)
  for(let j=0;j<4;j++)m.oval([x+.045*k*Math.sin(j*1.7),.172*k,z+.045*k*Math.cos(j*1.7)],[.012*k,.008*k,.012*k],0xfff3dc,6,4)
 }
 const root=m.mesh('Stand '+name,stage)
 if(ring||g.pos.length)g.mesh('Stand light '+name,lamp).parent=root
 return root
}
const foodMode=new URLSearchParams(location.search).has('food')
const factory=foodMode?wareFactory(light):null
const foods=foodMode?signatureFoods.map(id=>factory!.make(id,'Preview '+id)):[]
const names=signatureFoods.map(id=>id==='F002'?'Wild Carrot':items[id].name)
if(foodMode){
 document.body.classList.add('food')
 document.title='Food studies | Creature Rancher'
 const link=document.querySelector('header a') as HTMLAnchorElement
 link.href='gallery.html';link.textContent='Leafbun studies'
 document.querySelector('header p')!.innerHTML='Drag to rotate &middot; Scroll to zoom &middot; Select a food for a closer look'
 canvas.setAttribute('aria-label','3D food preview')
 get('hop').parentElement!.lastChild!.textContent=' Rotate'
}
const looks=registry.C001.looks
const list=foodMode?[]:looks.map(look=>{
 const identity={appearance:look.value,scale:1}
 return {look,identity,actor:cast.make('C001',identity),stand:stand(look.value)}
})
let guest:ReturnType<Cast['make']>|undefined
let selected=-1,rotation=0,tilt=.12,zoom=1,t=0,night=false,emotion=0
const nav=document.querySelector('nav')!
const pose=-1.02 // three-quarter view, head to the left
function reset(){rotation=foodMode?0:pose;tilt=foodMode?.28:.12;zoom=1}
function choose(index:number){
 signatures.clear();emotion=0;selected=index;reset()
 Array.from(nav.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index+1)))
 if(!foodMode)document.querySelector('h1')!.textContent=(index<0?'':looks[index].name+' ')+'Leafbun'
 if(foodMode){
   document.querySelector('h1')!.textContent=index<0?'Signature foods':index===2?'Wild Carrot (Crunch Root)':names[index]
   foods.forEach(({parts:[body]},i)=>{
     body.setEnabled(index<0||i===index)
     body.position.x=index<0?(i-2.5)*.49:0
   })
 }
 list.forEach(({actor,stand},i)=>{
 const show=index<0||i===index
 actor.root.setEnabled(show);stand.setEnabled(show)
 actor.root.position.x=stand.position.x=index<0?(i-2.5)*1.91:0
 })
}
;['All six',...(foodMode?names:looks.map(l=>l.name))].forEach((name,i)=>{
 const b=document.createElement('button')
 b.innerHTML=(i&&!foodMode?'<i style="background:#'+(looks[i-1].palette?.[0]??0x9ad63b).toString(16)+'"></i>':'')+name
 b.onclick=()=>choose(i-1);nav.append(b)
})
choose(-1)
for(const size of sizes)get('size').append(new Option(size.value+' size',String(size.scale)))
get('size').value='1'
get('reset').onclick=reset
get('night').onclick=()=>{night=!night;document.body.classList.toggle('night',night);get('night').textContent=night?'Moonlight':'Daylight'}
const quality=()=>get('quality').value as Quality
get('quality').onchange=()=>light.quality(quality())
light.quality(quality())
for(const id of ['pet','tame'])get(id).onclick=()=>{emotion=1;for(const {actor,identity} of list)if(actor.root.isEnabled())signatures.burst(identity.appearance,actor.root.position,identity.scale,id==='tame')}
canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){rotation+=e.movementX*.01;tilt=clamp(tilt+e.movementY*.006,-.04,.94)}}
canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.001),.55,2.4)}
if(location.search==='?capture')Object.assign(window,{greenleaf:{engine},preview:{list,signatures,seek:(time:number)=>{t=time},
 dismiss:()=>{guest?.dispose();guest=undefined},
 // Portraits of the other species: one creature alone, sized to fill the frame.
 guest:(id:'C002'|'C003',scale:number,turn:number,x:number,y:number)=>{
  for(const {actor,stand} of list){actor.root.setEnabled(false);stand.setEnabled(false)}
  guest?.dispose();guest=cast.make(id);guest.root.scaling.setAll(scale);guest.root.rotation.y=turn;guest.root.position.set(x,y,0);guest.pose(.35,0)
 }}})
// Export directly from the same scene, with transparent surroundings.
if(foodMode && location.search.includes('capture'))Object.assign(window,{foodIcon:(i:number)=>{
 choose(i)
 get('fx').checked=false
 renderFoods(0,true)
 return canvas.toDataURL()
}})
function renderFoods(dt:number,icon=false){
 const fx=get('fx').checked
 factory!.food.setFloat('signature',fx||icon?1:0)
 if(get('hop').checked)rotation+=dt*.65
 const all=selected<0
 const y=all?.2:[.18,.204,.241,.18,.156,.18][selected]
 camera.fov=all?.18:.52
 const range=icon?[.93,.94,1.08,.94,.92,.9][selected]:
   zoom*(all?2.94:1)*Math.max(1.18,(all?5.9:1.12)*canvas.height/canvas.width)
 const pitch=tilt+(selected===4?.23:0)
 camera.position.set(0,y+range*Math.sin(pitch),range*Math.cos(pitch))
 camera.setTarget(new Vector3(0,y,0))
 foods.forEach(({parts:[m],flame},i)=>{
   m.rotation.y=rotation-Math.atan2(m.position.x,camera.position.z)
   if(all&&i===4)m.rotation.x=.22
   else m.rotation.x=0
   flame?.setEnabled(fx)
 })
 light.update(icon?1:t,camera.position,Vector3.Zero(),+night)
 scene.render()
 if(scene.isReady())document.body.dataset.ready='true'
}
const ro=new ResizeObserver(()=>engine.resize())
ro.observe(canvas)
engine.runRenderLoop(()=>{
 const dt=Math.min(engine.getDeltaTime()/1000,.04)
 t+=dt;emotion=Math.max(0,emotion-dt)
 if(foodMode)return renderFoods(dt)
 signatures.enabled=get('fx').checked
 signatures.quality=quality()
 signatures.night=night
 for(const mat of cast.coats.values())mat.setFloat('signature',signatures.enabled?1:0)
 const scale=+get('size').value,hop=get('hop').checked
 const range=zoom*Math.max(selected<0?4.55*scale:4.5*scale,(selected<0?23.7:3.9*scale)*canvas.height/canvas.width)
 const y=scale*.9
 const orbit=selected<0?0:-rotation
 camera.position.set(range*Math.sin(orbit)*Math.cos(tilt),y+range*Math.sin(tilt),range*Math.cos(tilt)*Math.cos(orbit))
 camera.setTarget(new Vector3(0,y,0))
 for(const [i,{actor,identity}] of list.entries()){
 if(selected>=0&&selected!==i)continue
 identity.scale=scale
 actor.root.rotation.y=selected<0?rotation-Math.atan2(actor.root.position.x,camera.position.z):0
 actor.root.position.y=0
 for(const m of actor.root.getChildMeshes(false))if(m.outlineWidth===.013)m.renderOutline=signatures.enabled
 actor.pose(t+i*.43,hop?.85:0)
 actor.feel(dt,t+i*.43,emotion?'affectionate':'alert',selected<0||rotation===pose?.17:0,hop?.85:0)
 actor.delight(t,emotion)
 signatures.follow(actor,identity.appearance,actor.root.position,scale,hop?.85:0,'calm',dt,0,actor.root.rotation.y)
 }
 signatures.draw(dt)
 light.update(t,camera.position,Vector3.Zero(),+night)
 scene.render()
 if(scene.isReady())document.body.dataset.ready='true'
})
addEventListener('pagehide',e=>{if(!e.persisted){ro.disconnect();engine.dispose()}})
