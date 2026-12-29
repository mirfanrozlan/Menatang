import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder'
import '@babylonjs/core/Shaders/ShadersInclude/instancesDeclaration'
import '@babylonjs/core/Shaders/ShadersInclude/instancesVertex'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Scene } from '@babylonjs/core/scene'
import type { XZ } from './layout'

const foodVaryings = `
#ifdef FOOD
varying vec2 surface;
uniform float signature;
#endif
#ifdef FOOD_FX
varying float pulse;
#endif
`
const vertexSource = `
precision highp float;
${foodVaryings}
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
#include<instancesDeclaration>
uniform mat4 viewProjection;
#ifdef LEAF_COAT
varying vec2 coatInfo;
varying vec3 localP;
#endif
uniform float time;
uniform vec3 eye;
varying vec3 tint, N, P;
void main(){
  #include<instancesVertex>
  vec4 w=finalWorld*vec4(position,1.);
  #ifdef FOOD
    surface=vec2(color.a,position.x+.55*position.y);
  #endif
  #ifdef FOOD_FX
    float phase=fract(time*.46+color.a);
    pulse=sin(3.14159*phase);
    vec3 q=position;
    #ifdef PETALS
      q.y+=.23-.29*phase;
      q.x+=.055*sin(phase*6.28+color.a*9.);
      pulse*=smoothstep(.3,.6,phase);
    #else
      float a=time*1.2+color.a;
      q.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*q.xz;
      q.y+=.085*sin(time*2.+color.a*7.);
    #endif
    w=finalWorld*vec4(q,1.);
  #endif
  N=normalize(mat3(finalWorld)*normal);
  tint=color.rgb;
  #ifdef LEAF_COAT
    // Alpha tags the material region on the opaque model.
    localP=position;
    coatInfo=vec2(color.a,position.y+position.x*.62);
  #endif
  #ifdef PLANT
    float wave=sin(dot(w.xz,vec2(.52,.30))+1.45*time)+.35*sin(w.z*1.38+time*2.82);
    w.xz+=vec2(.079,.034)*wave*color.a;
    float hue=sin(finalWorld[3].x*3.5+finalWorld[3].z*4.);
    tint*=vec3(1.+.10*hue,1.+.052*hue,1.-.1*hue);
    #ifdef GRASS
      w.y-=position.y*length(finalWorld[1].xyz)*smoothstep(24.,38.,distance(eye,w.xyz));
    #endif
  #endif
  #ifdef GAZE
    // Clear the depth shell that the neon outline leaves around the head.
    w.xyz+=normalize(eye-w.xyz)*.03;
  #endif
  P=w.xyz;
  gl_Position=viewProjection*w;
}`

const utilities = `
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float field(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
// Linear-light shoulder keeps the midtones intact. Encode the canvas once.
uniform float night;
vec3 display(vec3 c){
 #ifndef MAGIC
 #ifdef LEAF_COAT
 c*=mix(vec3(1.),vec3(.157,.207,.365),night);
 #else
 c*=mix(vec3(1.),vec3(.085,.134,.31),night);
 #endif
 #endif
  c*=1.09;
  vec3 excess=max(c-.65,vec3(0.));
  c=min(c,vec3(.65))+.35*excess/(excess+.35);
  return mix(12.92*c,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),c));
}
vec3 horizon=vec3(.575,.835,.89);
`
const fragmentSource = `
precision highp float;
${foodVaryings}
varying vec3 tint,N,P;
#ifdef LEAF_COAT
varying vec2 coatInfo;
varying vec3 localP;
uniform vec3 muzzle;
uniform float welcomeGlow;
uniform float signature;
uniform vec4 rim;
#endif
uniform vec3 eye, sun, skyLight, groundLight, sunLight;
uniform float time;
#ifdef TERRAIN
uniform sampler2D meadow;
uniform vec3 contact;
#endif
#ifdef SHADOW
uniform mat4 sunMatrix;
uniform highp sampler2DShadow sunDepth;
uniform float pixel;
float visibility(vec3 normal){
  vec3 p=(sunMatrix*vec4(P+normal*.038,1.)).xyz*.5+.5;
  float edge=max(abs(p.x-.5),abs(p.y-.5));
  if(edge>.499) return 1.;
  float s=0.;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){
    s+=texture(sunDepth,p+vec3(float(x)*pixel,float(y)*pixel,-.00014));
  }
  return mix(s/9.,1.,smoothstep(.39,.495,edge));
}
#endif
${utilities}
void main(){
  vec3 n=normalize(N), look=normalize(eye-P);
  float d=distance(P,eye);
  vec3 albedo=tint;
  #ifdef LEAF_COAT
  if(abs(coatInfo.x-.63)<.01){
    vec3 q=localP/.9744;
    // White face. Colour starts at the ears and runs down the nape.
    float line=mix(min(.64,.37+1.15*abs(q.x)),.0,smoothstep(-.06,-.27,q.z));
    albedo=mix(albedo,muzzle,1.-smoothstep(-.006,.006,q.y-line));
  }
  #endif
  float ao=1.;
  #ifdef TERRAIN
    albedo*=texture2D(meadow,P.xz/88.+.5).rgb;
    float soil=field(P.xz*3.)*.075+field(P.xz*17.)*.055;
    albedo*=.935+soil;
    float brush=field(P.xz*vec2(6.,13.));
    albedo*=1.+.059*(smoothstep(.65,.72,brush)-smoothstep(.75,.82,1.-brush));
    vec2 offset=(P.xz-contact.xz)*vec2(1.35,1.54);
    ao-=.51*max(0.,1.-dot(offset,offset))*clamp(1.+(P.y-contact.y)*.16,.15,1.);
  #endif
  #ifdef GROVE
    vec2 st=vec2(P.x*1.34+P.z,P.y);
    float groveGrain=field(st*vec2(13.,1.2));
    float leafLight=field((P.xz+P.y*.37)*3.8);
    albedo*=.946+.068*smoothstep(.24,.73,groveGrain)+.067*smoothstep(.61,.76,leafLight);
  #endif
  albedo=mix(albedo/12.92,pow((albedo+.055)/1.055,vec3(2.4)),step(vec3(.04045),albedo));
  float lit=1.;
  #ifdef SHADOW
    lit=visibility(n);
  #endif
  float key=max(0.,dot(n,sun)*.84+.16);
  vec3 bounce=mix(groundLight,skyLight,n.y*.5+.5);
  #ifndef ACTOR
    vec2 q=(P.xz+P.y*.45)*.070+time*.008;
    float cloud=field(q)+.34*field(q*2.8);
    lit*=.38+.62*smoothstep(.34,.83,cloud);
  #endif
  #ifdef PLANT
    key=mix(key, .73, .16);
    bounce+=vec3(.04,.065,.015);
  #endif
  #ifdef LEAF_COAT
    // Soft fill, so no side of the face turns grey.
    float fill=abs(coatInfo.x-.63)<.01||coatInfo.x<.01?.55:.3;
    key=mix(key,.74,fill);lit=mix(lit,1.,fill);
  #endif
  float edge=pow(clamp(1.-dot(n,look),0.,1.),3.);
  vec3 c=albedo*(bounce+sunLight*key*lit)*ao;
  c+=edge*key*lit*(albedo+.1)*vec3(.41,.31,.18);
  #ifdef ACTOR
    c+=albedo*.085;
  #endif
  #ifdef LEAF_COAT
    // Warm shade beneath the muzzle and cheeks gives the face its form.
    if(abs(coatInfo.x-.63)<.01)c*=mix(vec3(.92,.8,.77),vec3(1.),smoothstep(-.85,.1,n.y));
    float fx=signature*(1.-smoothstep(12.,28.,d));
    float region=coatInfo.x;
    #ifdef SATIN
      c+=welcomeGlow*vec3(1.,.53,.045)*(.14+.6*edge+.12*max(n.y,0.));
    #endif
    c+=night*albedo*.46;
    // Coloured light hugging the outline.
    float hug=pow(clamp(1.-abs(dot(n,look)),0.,1.),3.);
    c+=rim.rgb*rim.a*hug*fx*(2.+.5*night+.12*sin(time*1.9));
    // Light carries through thin leaves and petals.
    if(abs(region-.42)<.01)c+=albedo*(.16+.3*max(0.,-dot(n,sun)))*(1.-night*.4);
    if(region>.12){
      vec3 h=normalize(look+sun);
      float nh=max(0.,dot(n,h));
      float nl=max(0.,dot(n,sun));
      // GGX microfacet lobe with Schlick Fresnel and Smith masking.
      float a2=.086;
      float D=a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.));
      float F=.045+.955*pow(1.-clamp(dot(look,h),0.,1.),5.);
      float spec=D*F*.25*nl/max(.08,(nl*.8+.2)*(max(0.,dot(n,look))*.8+.2));
      #ifdef SATIN
        float stripe=fract(time*.215)*3.8-1.2-coatInfo.y;
        float sweep=(1.-smoothstep(.0,.14,abs(stripe)))*fx;
        c+=vec3(1.,.65,.21)*(spec*2.2+edge*.19+sweep*.41+night*.23);
      #endif
      #ifdef PEARL
        c=c*.89+vec3(.19,.155,.24)*edge+vec3(1.,.82,.96)*spec;
        if(region>.35)c+=vec3(.17,.082,.075)*max(0.,-dot(n,sun));
        // Mother of pearl: hue drifts with the viewing angle and along the leaf.
        if(abs(region-.42)<.01){
          vec3 sheen=.5+.5*cos(6.2832*(1.3*dot(n,look)+1.1*localP.y+.7*localP.z+vec3(0.,.33,.67)));
          c=mix(c,c*(.72+.62*sheen),.5);
        }
      #endif
      #ifdef VELVET
        c+=vec3(.086,.047,.18)*(edge*.5+night*.6);
        if(region>.8)c+=vec3(.52,.12,.95)*(.42+.16*sin(time*1.7))*(1.+night*1.5)*fx;
      #endif
      #ifdef MOON
        if(region>.8)c+=vec3(.29,.75,1.)*(.56+.2*sin(time*2.1))*(1.+night*7.)*fx;
      #endif
    }
  #endif
  #ifdef FOOD
    float tag=surface.x;
    float spec=pow(max(0.,dot(n,normalize(look+normalize(vec3(-.48,.88,.56))))),44.);
    float pulse=.5+.5*sin(time*2.3);
    vec3 emission=vec3(0.);
    c+=albedo*.12;
    if(abs(tag-.2)<.02){
      float band=reflect(-look,n).y;
      float sweep=1.-smoothstep(.0,.046,abs(fract(time*.33)*.82-.27-surface.y));
      c=albedo*vec3(1.,.79,.5)*(.45+.25*band+.62*smoothstep(-.2,.08,band)+.33*edge);
      c+=vec3(1.,.72,.2)*(.33*pow(abs(band),6.)+edge*.69+signature*sweep*.66);
      c*=.83+.22*n.y;
      c+=vec3(1.,.59,.12)*(.23*pow(max(0.,1.-abs(band+.35)),4.)+.33*edge);
      c+=vec3(1.,.93,.56)*spec*2.4;
      emission=albedo*.45;
    }else if(tag>.05 && tag<.36){
      c*=.86+.22*n.y;
      c+=spec*vec3(.85,.63,.62)+albedo*(.12+.18*edge);
      if(tag>.25)emission=vec3(.43,.04,.74)*edge*(.45+.56*pulse);
    }else if(tag>.36 && tag<.46){
      c*=vec3(.92,.56,.69);
      emission=albedo*(.31+.12*pulse)+vec3(.24,.025,.09)*edge;
    }else if(tag>.46 && tag<.56){
      c+=spec*.82;
      emission=(albedo*.65+vec3(.02,.42,.86)*edge)*(1.+night*.84);
    }else if(tag>.56 && tag<.66){
      emission=vec3(.32,1.3,1.8)*(1.+night+pulse*.3);
    }else if(tag>.86){
      emission=albedo*.6;
    }else if(tag>.76){
      c+=albedo*(.13+.14*n.y)+vec3(.26,.13,.04)*sqrt(spec);
    }else if(tag>.66)emission=albedo*(.18+night*.68);
    // Compensate only self-lit regions for display()'s night exposure.
    c+=signature*emission/mix(vec3(1.),vec3(.085,.134,.31),night);
  #endif
  #ifdef RIDGE
    c=mix(vec3(.165,.36,.42),c,smoothstep(8.,18.,P.y));
  #endif
  #ifdef POLLEN
    if(d<2.7) discard;
  #endif
  #ifdef MAGIC
    c=albedo*(1.35+.22*sin(time*2.6+P.y*1.8));
  #endif
  #ifdef FOOD_FX
    if(pulse<.28)discard;
    c=albedo*(.86+1.7*pulse*pulse);
  #endif
  float fog=1.-exp(-pow(max(0.,d-6.)*.0115,1.62));
  vec3 haze=mix(vec3(.14,.425,.563),vec3(.45,.722,.838),smoothstep(31.,135.,d));
  // Share the same mist at the tree roots and the steep outer wall.
  #if defined(TERRAIN) || defined(RIDGE)
    float mist=smoothstep(86.,102.,max(abs(P.x),abs(P.z)))*smoothstep(22.,67.,d);
    #ifdef RIDGE
      mist*=1.-smoothstep(17.,28.,P.y);
    #endif
    fog=mix(fog,1.,mist);
    haze=mix(haze,vec3(.35,.645,.753),mist);
  #endif
  c=mix(c,haze,fog);
  gl_FragColor=vec4(display(c),1.);
}`

const sky = `
precision highp float;
varying vec3 dir;
uniform vec3 sun;
uniform float time;
uniform float crest; // height of the painted peaks
${utilities}
void main(){
  vec3 v=normalize(dir);
  float h=max(0.,v.y);
  float facing=max(0.,dot(v,sun));
  vec3 c=mix(horizon,vec3(.054,.378,.812),1.-exp(-h*3.6));
  vec2 q=v.xz/(h+.065)*1.35+vec2(.005*time,0.);
  float cloud=field(q)+.46*field(2.17*q)+.19*field(5.5*q)+.065*field(12.*q);
  c=mix(c,mix(vec3(.82,.92,.99),vec3(1.55,1.46,1.17),smoothstep(1.,1.22,cloud)),smoothstep(.89,1.,cloud)*smoothstep(.03,.23,h));
  c+=vec3(1.,.83,.54)*(.25*pow(facing,9.)+.58*pow(facing,90.)+2.8*smoothstep(.9985,.9993,facing));
  // Paint broken silhouettes at the horizon behind the physical playable rim.
  vec2 az=normalize(v.xz);
  float peaks=.226+.102*field(az*6.)+.046*field(az*18.)+.015*field(az*73.);
  peaks*=crest;
  float cut=peaks-h;
  vec3 cliff=mix(vec3(.31,.591,.786),vec3(.58,.78,.87),smoothstep(.01,.146,cut));
  c=mix(c,cliff,smoothstep(-.002,0.,cut));
  float ridge=.15+.112*field(az*11.+2.)+.02*field(az*47.);
  ridge*=crest;
  c=mix(c,vec3(.39,.672,.783),smoothstep(-.002,0.,ridge-h));
  gl_FragColor=vec4(display(c),1.);
}`

export type Quality = 'High' | 'Medium' | 'Low'
export class Lighting {
  sun: DirectionalLight
  shadow?: ShadowGenerator
  casters = new Set<Mesh>()
  materials: ShaderMaterial[] = []
  sky: ShaderMaterial
  origin = Vector3.Zero()
  scene: Scene
  fill: HemisphericLight
  span: number // width of ground the shadow map covers
  constructor(scene: Scene, { rays = new Vector3(-0.84, -0.94, 0.34), span = 54, crest = 1 } = {}) {
    this.scene = scene
    this.span = span
    this.sun = new DirectionalLight('Afternoon', rays.normalize(), scene)
    this.sun.diffuse = new Color3(1.18, 1.01, 0.76)
    this.sun.shadowFrustumSize = span
    this.sun.shadowMinZ = 1
    this.sun.shadowMaxZ = 125
    this.fill = new HemisphericLight('Skylight', Vector3.Up(), scene)
    this.fill.diffuse = new Color3(0.365, 0.481, 0.65)
    this.fill.groundColor = new Color3(0.37, 0.253, 0.254)
    const dome = CreateSphere('Daylight', { diameter: 420, segments: 16 }, scene)
    dome.infiniteDistance = true
    dome.isPickable = false
    this.sky = new ShaderMaterial(
      'Daylight',
      scene,
      {
        vertexSource: `attribute vec3 position; varying vec3 dir;
        uniform mat4 worldViewProjection;
        void main(){ dir=position; gl_Position=worldViewProjection*vec4(position,1.); }`,
        fragmentSource: sky,
      },
      { attributes: ['position'], uniforms: ['worldViewProjection', 'sun', 'time', 'night', 'crest'] },
    )
    this.sky.setVector3('sun', this.sun.direction.negate()).setFloat('crest', crest)
    this.sky.backFaceCulling = false
    dome.material = this.sky
  }
  paint(name: string, ...defines: string[]) {
    const mat = new ShaderMaterial(
      name,
      this.scene,
      { vertexSource, fragmentSource },
      {
        attributes: ['position', 'normal', 'color'],
        uniforms: [
          'world',
          'viewProjection',
          'sun',
          'eye',
          'skyLight',
          'groundLight',
          'sunLight',
          'time',
          'night',
          'sunMatrix',
          'pixel',
          'contact',
          'signature',
          'rim',
          'muzzle',
          'welcomeGlow',
        ],
        samplers: ['sunDepth', 'meadow'],
        defines: defines.map((d) => '#define ' + d),
      },
    )
    mat.backFaceCulling = false
    mat
      .setVector3('sun', this.sun.direction.negate())
      .setColor3('skyLight', this.fill.diffuse)
      .setColor3('groundLight', this.fill.groundColor)
      .setColor3('sunLight', this.sun.diffuse)
    mat.onBindObservable.add((mesh) => {
      if (!this.shadow) return
      const effect = mesh!.subMeshes[0].effect!
      effect.setDepthStencilTexture('sunDepth', this.shadow.getShadowMap())
    })
    this.materials.push(mat)
    return mat
  }
  add(...meshes: Mesh[]) {
    for (const m of meshes) {
      this.casters.add(m)
      this.shadow?.addShadowCaster(m, false)
    }
  }
  remove(mesh: Mesh) {
    this.casters.delete(mesh)
    this.shadow?.removeShadowCaster(mesh, false)
  }
  quality(q: Quality) {
    this.shadow?.dispose()
    this.shadow = undefined
    const res = q === 'High' ? 2048 : 1024
    if (q !== 'Low') {
      this.shadow = new ShadowGenerator(
        res,
        this.sun,
        false,
        undefined,
        !!this.scene.getEngine().getCaps().textureHalfFloatRender,
      )
      this.shadow.usePercentageCloserFiltering = true
      this.shadow.bias = 0.00045
      const map = this.shadow.getShadowMap()!
      map.renderList = Array.from(this.casters)
      // Shadow targets with an explicit render list can draw every caster
      // regardless of the main frustum. Keep nearby off-camera casters.
      map.getCustomRenderList = () =>
        Array.from(this.casters).filter((m) => {
          if (!m.isEnabled()) return false
          const b = m.getBoundingInfo().boundingSphere
          return Vector3.DistanceSquared(this.origin, b.centerWorld) < (32 + b.radiusWorld) ** 2
        })
    }
    for (const mat of this.materials) {
      mat.setDefine('SHADOW', !!this.shadow)
      mat.setFloat('pixel', 1.15 / res)
    }
  }
  update(t: number, eye: Vector3, player: XZ & { y: number }, night = 0) {
    this.sky.setFloat('time', t).setFloat('night', night)
    const p = new Vector3(player.x, player.y, player.z)
    this.origin.copyFrom(p)
    if (this.shadow) {
      // Quantize in the light's plane to keep subpixel movement out of the map.
      const f = this.sun.direction
      const r = Vector3.Cross(Vector3.Up(), f).normalize(),
        u = Vector3.Cross(f, r)
      const step = this.span / this.shadow.getShadowMap()!.getSize().width
      const snap = (axis: Vector3) => Math.round(Vector3.Dot(p, axis) / step) * step
      this.sun.position.copyFrom(
        r
          .scale(snap(r))
          .add(u.scale(snap(u)))
          .add(f.scale(-62)),
      )
    }
    for (const mat of this.materials) {
      mat.setFloat('time', t).setFloat('night', night).setVector3('eye', eye).setVector3('contact', p)
      if (this.shadow) mat.setMatrix('sunMatrix', this.shadow.getTransformMatrix())
    }
  }
}
