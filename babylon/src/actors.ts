import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Model, mix, type V, polar } from './geometry'
import type { Lighting } from './light'
import { clamp, tau } from './layout'
import type { Mood } from './temperament'
import type { Hold } from './items'

import { details, parents, pivots, styles } from './leafbun'
import '@babylonjs/core/Rendering/outlineRenderer'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector4 } from '@babylonjs/core/Maths/math.vector'
import { registry, type Species, type Identity } from './species'
export type { Species } from './species'
type Part = { model: Model; pivot: V; parent?: number }
type Pose = 'tamer' | 'ranger' | Species
// Height of the spot the tamer strokes on each species.
const crown: Record<Species, number> = { C001: 1.13, C002: 1.6, C003: 0.72 }
// Leafbun body language. Ears fold back (-) or perk forward (+), in radians.
type Look = { ear: number; splay: number; crouch: number; tilt: number; lean: number; breath: number; shake: number }
const looks: Record<Mood, Look> = {
  calm: { ear: 0, splay: 0.06, crouch: 0, tilt: 0, lean: 0.06, breath: 2.6, shake: 0 },
  alert: { ear: 0.2, splay: -0.08, crouch: -0.25, tilt: 0, lean: -0.1, breath: 3.4, shake: 0 },
  cautious: { ear: -0.62, splay: 0.2, crouch: 0.45, tilt: 0, lean: -0.04, breath: 4.5, shake: 0 },
  curious: { ear: 0.26, splay: 0.02, crouch: 0.05, tilt: 0.24, lean: 0.16, breath: 3.2, shake: 0 },
  frightened: { ear: -1.25, splay: 0.3, crouch: 1, tilt: 0, lean: 0.12, breath: 10, shake: 0.6 },
  panicked: { ear: -1.4, splay: 0.12, crouch: 0.5, tilt: 0, lean: 0.05, breath: 13, shake: 1 },
  comfortable: { ear: -0.2, splay: 0.3, crouch: 0.2, tilt: 0.06, lean: 0.05, breath: 1.9, shake: 0 },
  affectionate: { ear: -0.32, splay: 0.36, crouch: 0, tilt: 0.16, lean: 0.24, breath: 2.1, shake: 0 },
  defensive: { ear: -0.9, splay: 0.1, crouch: -0.3, tilt: 0, lean: 0.2, breath: 6, shake: 0 },
}
const hip = 0.756,
  shoulder = 1.213
const leather = 0x7d3d29,
  skin = 0xffbd86,
  wool = 0xffe5a9,
  brass = 0xffb63d,
  ink = 0x352133
const teal = 0x11736c,
  hair = 0x5c2e29,
  red = 0xd83b2b
function eyes(m: Model, x: number, y: number, z: number, r: number) {
  for (const s of [-1, 1]) {
    m.oval([x * s, y, z], [r, r * 1.26, r * 0.56], ink, 10, 6)
    m.oval([x * s + 0.015, y + r * 0.48, z + r * 0.44], [r * 0.38, r * 0.39, r * 0.25], 0xfffbed, 7, 4)
    m.oval([x * s * 1.47, y - r * 0.93, z - r * 0.36], [r * 0.84, r * 0.41, r * 0.25], 0xff8261, 7, 4)
  }
}

function adventurer(kai: boolean) {
  const parts: Part[] = [],
    m = new Model(),
    hat = kai ? 0x405e3c : 0xeaa147,
    coat = kai ? 0x43814a : teal
  parts.push({ model: m, pivot: [0, 0, 0] })
  m.oval([0, 0.76, 0], [0.305, 0.25, 0.234], 0x423147)
  m.tube([0, 0.72, 0], [0, 1.3, 0], 0.363, 0.244, coat, 14, coat, true)
  m.oval([0, 1.16, 0], [0.338, 0.27, 0.26], coat, 14, 8)
  m.tube([0, 0.73, 0], [0, 0.77, 0], 0.365, 0.36, brass, 14)
  m.tube([0, 0.85, 0], [0, 0.94, 0], 0.35, 0.34, leather, 14)
  m.oval([0, 0.91, 0.34], [0.066, 0.061, 0.025], brass)
  m.oval([0, 1.32, 0], [0.421, 0.14, 0.37], red, 16, 7, 0.08)
  m.oval([0, 1.369, 0], [0.405, 0.115, 0.361], 0xff5b32, 16, 7, -0.11)
  m.oval([0.33, 1.31, -0.19], [0.145, 0.11, 0.106], red)
  m.tube([0.34, 1.31, -0.19], [0.56, 1.055, -0.46], 0.1, 0.061, red, 6, 0xff7644, true)
  m.oval([0, 1.66, 0.013], [0.394, 0.362, 0.36], skin, 18, 12)
  m.oval([0, 1.75, -0.084], [0.426, 0.395, 0.392], hair, 16, 11)
  for (const s of [-1, 1]) {
    m.oval([s * 0.39, 1.62, 0], [0.105, 0.124, 0.078], skin)
    m.oval([s * 0.315, 1.79, 0.175], [0.112, 0.238, 0.113], hair, 9, 7, s * 0.18)
    m.oval([s * 0.162, 1.925, 0.28], [0.184, 0.105, 0.081], hair, 9, 7, s * 0.35)
  }
  for (let i = -2; i <= 2; i++)
    m.oval(
      [i * 0.143, 1.613, -0.34 + Math.abs(i) * 0.049],
      [0.144, 0.24, 0.151],
      i % 2 ? 0x683728 : hair,
      10,
      6,
      0.22 * i,
    )
  eyes(m, 0.143, 1.635, 0.339, 0.047)
  m.oval([0, 1.532, 0.355], [0.043, 0.017, 0.014], 0x923f36)
  // Broad rolled brim with a stitched band, sprig and a small cosmos.
  m.oval([0, 1.948, 0], [0.66, 0.083, 0.606], hat, 28, 6, 0.054, 0.045, 0xffce69)
  m.oval([0, 2.025, 0], [0.426, 0.283, 0.393], hat, 20, 10, 0.024, 0.03, kai ? 0x689044 : 0xffd469)
  m.tube([0, 2.018, 0], [0, 2.116, 0], 0.44, 0.424, kai ? leather : teal, 24)
  m.tube([0, 2.026, 0], [0, 2.045, 0], 0.444, 0.441, brass, 24)
  m.oval([-0.394, 2.207, -0.18], [0.068, 0.238, 0.05], 0x51c886, 9, 7, 0.56)
  m.oval([-0.307, 2.255, -0.19], [0.056, 0.197, 0.043], 0x217c57, 9, 7, 0.15)
  for (let k = 0; k < 6; k++)
    m.oval(
      [-0.35 + Math.cos((k * tau) / 6) * 0.066, 2.1 + Math.sin((k * tau) / 6) * 0.066, -0.302],
      [0.05, 0.049, 0.036],
      wool,
      7,
      4,
    )
  m.oval([-0.35, 2.1, -0.34], [0.052, 0.052, 0.036], 0xf57520)
  if (!kai) {
    // Canvas pack, twin leather straps, brass studs and rolled sleeping mat.
    m.oval([0, 1.044, -0.323], [0.336, 0.327, 0.208], 0xa34e29, 16, 9)
    m.oval([0, 1.12, -0.414], [0.326, 0.177, 0.131], 0xd88338, 16, 9)
    m.oval([0, 0.92, -0.484], [0.196, 0.116, 0.08], 0xf8a242, 12, 7)
    for (const s of [-1, 1]) {
      m.tube([s * 0.195, 0.869, -0.447], [s * 0.195, 1.265, -0.437], 0.034, 0.037, leather, 6)
      m.oval([s * 0.192, 1.061, -0.514], [0.046, 0.048, 0.024], brass, 8, 5)
      m.tube([s * 0.196, 1.305, 0.211], [s * 0.196, 0.942, 0.243], 0.036, 0.031, leather)
    }
    m.tube([-0.382, 1.298, -0.408], [0.382, 1.298, -0.408], 0.112, 0.112, 0x398585, 14, 0x5dac99, true)
    for (const s of [-1, 1]) {
      m.tube([s * 0.205, 1.298, -0.408], [s * 0.26, 1.298, -0.408], 0.119, 0.119, leather, 12)
      m.oval([s * 0.385, 1.298, -0.408], [0.023, 0.081, 0.081], wool)
    }
  }
  const boots:Part[]=[]
  for (const s of [-1, 1]) {
    const thigh = new Model()
    thigh.tube([0, 0, 0], [0, -0.39, 0], 0.138, 0.11, 0x4e3542, 9)
    thigh.oval([0,-.36,0],[.116,.118,.116],0x4e3542)
    const leg = new Model()
    leg.tube([0, -0.37, 0], [0, -0.55, 0], 0.114, 0.12, wool, 9)
    leg.tube([0, -0.476, 0], [0, -0.672, 0], 0.135, 0.125, leather, 10)
    leg.tube([0, -0.469, 0], [0, -0.515, 0], 0.144, 0.144, 0xb96731, 10)
    leg.oval([0, -0.637, 0.05], [0.145, 0.116, 0.201], leather)
    leg.oval([0, -0.704, 0.055], [0.146, 0.063, 0.206], ink)
    for(let i=1;i<leg.pos.length;i+=3) leg.pos[i]+=.36
    boots.push({model:leg,parent:parts.length,pivot:[0,-.36,0]})
    parts.push({ model: thigh, pivot: [s * 0.158, 0.756, 0] })
  }
  for (const s of [-1, 1]) {
    const arm = new Model()
    arm.oval([s * 0.054, -0.16, 0], [0.145, 0.245, 0.147], coat, 10, 6, 0.24 * s)
    arm.tube([s * 0.081, -0.275, 0], [s * 0.116, -0.406, 0.02], 0.127, 0.117, wool, 9)
    arm.tube([s * 0.11, -0.396, 0.02], [s * 0.118, -0.483, 0.024], 0.114, 0.1, leather, 9)
    arm.oval([s * 0.118, -0.516, 0.043], [0.108, 0.137, 0.117], skin)
    parts.push({ model: arm, pivot: [s * 0.319, 1.213, 0] })
  }
  return [...parts,...boots]
}

function animal(id: Species) {
  const m = new Model(),
    parts: Part[] = [{ model: m, pivot: [0, 0, 0] }]
  const deer = id === 'C002'
  if (deer) {
    m.oval([0, 0.954, 0], [0.47, 0.516, 0.937], 0x9b5231, 15, 10, 0, 0, 0xe49951)
    m.oval([0, 1.298, 0.582], [0.35, 0.664, 0.354], 0x9c532c)
    m.oval([0, 1.722, 0.727], [0.433, 0.462, 0.423], 0xb76831)
    m.oval([0, 1.62, 1.021], [0.291, 0.216, 0.231], wool)
    m.oval([0, 1.689, 1.212], [0.125, 0.087, 0.077], ink)
    m.oval([0, 1.126, -0.911], [0.186, 0.219, 0.226], wool)
    eyes(m, 0.239, 1.81, 1.062, 0.077)
    for (const s of [-1, 1]) {
      m.oval([s * 0.439, 1.925, 0.716], [0.133, 0.304, 0.123], 0xe49546, 10, 7, -s * 1.1)
      m.tube([s * 0.186, 2, 0.694], [s * 0.449, 2.643, 0.49], 0.088, 0.041, 0x71442b)
      m.tube([s * 0.35, 2.376, 0.573], [s * 0.655, 2.506, 0.623], 0.057, 0.028, 0x71442b)
      m.oval([s * 0.674, 2.526, 0.624], [0.071, 0.19, 0.085], 0x8bc740, 9, 6, -s * 0.87)
      m.oval([s * 0.454, 2.675, 0.49], [0.096, 0.175, 0.095], 0xb1df48, 9, 6, -s * 0.36)
      for (let j = 0; j < 4; j++) m.oval([s * 0.406, 1.144, -0.397 + j * 0.213], [0.048, 0.058, 0.062], wool, 6, 4)
    }
  } else {
    m.oval([0, 0.341, 0], [0.558, 0.36, 0.498], 0x576685, 11, 7, 0, 0.122, 0x9ba7a8)
    m.oval([0, 0.255, 0.178], [0.47, 0.245, 0.368], 0xffe99f)
    for (const s of [-1, 1]) {
      m.oval([s * 0.29, 0.626, 0.197], [0.223, 0.232, 0.204], 0x9ec951)
      m.oval([s * 0.525, 0.273, -0.202], [0.207, 0.224, 0.306], 0x659766)
    }
    eyes(m, 0.285, 0.669, 0.387, 0.107)
    m.oval([0, 0.357, 0.523], [0.15, 0.021, 0.033], ink)
    for (let j = 0; j < 5; j++) m.leaf([0, 0.65, -0.17], j * 2.4, 0.312, 0.16, 0.142, 0x4a823b, 0xc2df51)
  }
  for (const z of [1, -1])
    for (const s of [-1, 1]) {
      const leg = new Model()
      if (deer) {
        leg.tube([0, 0, 0], [0, -0.723, 0], 0.14, 0.081, 0xab5e31, 8, 0x703c29)
        leg.oval([0, -0.737, 0.022], [0.123, 0.112, 0.149], ink)
        parts.push({ model: leg, pivot: [s * 0.26, 0.837, z * 0.546] })
      } else {
        leg.oval([0, -0.096, 0.042], [0.121, 0.119, 0.163], 0x7fb74a, 8, 5)
        parts.push({ model: leg, pivot: [s * 0.344, 0.211, z * 0.244] })
      }
    }
  return parts
}

// Share the vertex buffers of each species, including the articulated parts.
export class Cast {
  templates = new Map<string, { mesh: Mesh; pivot: V; parent?: number }[]>()
  coats = new Map<string, ShaderMaterial>()
  gazes = new Map<string, ShaderMaterial>() // eyes of the outlined coats
  material: ShaderMaterial
  light: Lighting
  // Each Leafbun coat takes a while to model. Pass a shorter list to build only
  // those now, and dress() the others later.
  constructor(light: Lighting, coats = registry.C001.looks.map((l) => l.value)) {
    this.light = light
    this.material = light.paint('Travelers', 'ACTOR')
    for (const name of coats) this.dress(name)
  }
  dress(name: string) {
    if (this.coats.has(name)) return
    const light = this.light
    for(const look of registry.C001.looks.filter((l) => l.value === name)){
      const v=styles[look.value]
      const coat=(name:string,...extra:string[])=>{
      const mat=light.paint(name,'ACTOR','LEAF_COAT',v.finish.toUpperCase(),...extra)
      mat.setColor3('muzzle',Color3.FromInts(v.coat>>16,(v.coat>>8)&255,v.coat&255))
      mat.setVector4('rim',new Vector4((v.rim>>16)/255,((v.rim>>8)&255)/255,(v.rim&255)/255,v.shine))
      mat.setFloat('signature',1)
      return mat
      }
      const mat=coat('Leafbun · '+look.name)
      if(v.shine>=.5)this.gazes.set(look.value,coat('Leafbun eyes · '+look.name,'GAZE'))
      this.coats.set(look.value,mat)
      this.templates.set(look.value,details(v).map((model,i)=>{
        const mesh=model.mesh('Leafbun '+look.name,mat)
        mesh.setEnabled(false)
        return {mesh,pivot:pivots[i],parent:parents[i]}
      }))
    }
  }
  make(id: Pose, identity?: Pick<Identity,'appearance'|'scale'>) {
    const key=id==='C001'?identity?.appearance??'normal':id
    if (id==='C001') this.dress(key)
    const coat=this.coats.get(key)
    if (!this.templates.has(key)) {
      const parts = id === 'tamer' || id === 'ranger' ? adventurer(id === 'ranger') : animal(id)
      this.templates.set(
        id,
        parts.map(({ model, pivot, parent }) => {
          const mesh = model.mesh(id, this.material)
          mesh.setEnabled(false)
          return { mesh, pivot, parent }
        }),
      )
    }
    const root = new TransformNode(id, this.light.scene)
    const pieces: Mesh[] = []
    for (const { mesh, pivot, parent } of this.templates.get(key)!) {
      const m = mesh.clone(id, parent!==undefined ? pieces[parent] : root)
      if (coat) {
        m.material = (pieces.length === 8 && this.gazes.get(key)) || coat
        // A neon edge for the strongly glowing coats, with no extra meshes.
        const v = styles[key]
        if (v.shine >= 0.5 && pieces.length !== 8) { // the eyes stay clear
          m.renderOutline = true
          m.outlineWidth = 0.013
          // A pale core. The coloured light around it comes from the halos.
          const edge = mix(v.rim, 0xffffff, v.shape === 'thorn' ? 0.12 : 0.38)
          m.outlineColor = Color3.FromInts(edge >> 16, (edge >> 8) & 255, edge & 255)
        }
      }
      m.setEnabled(true)
      m.position.set(...pivot)
      this.light.add(m)
      pieces.push(m)
    }
    // Items sit in this palm. It is kept level however the arm is raised.
    const palm = new TransformNode(id + ' palm', this.light.scene)
    palm.parent = root // dispose the attachment with every despawning actor
    if (id === 'tamer') {
      palm.parent = pieces[4]
      palm.position.set(0.118, -0.6, 0.05)
    }
    let load = 0
    const now = { ...looks.calm, yaw: 0 }
    let beat = 0
    return {
      root,
      palm,
      pose: (time: number, speed: number, mounted = false, jump = false) => {
        const step = time * (id === 'C002' ? 9 : 11),
          walk = Math.sin(step) * speed
        const hop = Math.abs(walk)
        const lift = mounted ? 0.69 : id === 'C001' ? 0.231 * hop : 0.064 * hop
        root.scaling.setAll(identity?.scale ?? 1)
        root.scaling.y *= 1 + 0.009 * Math.sin(time * 3)
        pieces[0].position.y = lift
        pieces[0].rotation.z = walk * 0.038
        if (id==='tamer'||id==='ranger') {
          pieces[0].rotation.x=pieces[0].position.z=0
          pieces[3].rotation.y=pieces[3].position.z=pieces[4].position.z=0
          pieces[5].rotation.x=pieces[6].rotation.x=0
        } else if (pieces[5]) {
          pieces[5].position.y = this.templates.get(key)![5].pivot[1] + lift
          pieces[5].rotation.z = walk * 0.038
        }
        for (let i = 1; i < 5; i++) {
          const limb = pieces[i],
            s = i % 2 === 1 ? -1 : 1
          limb.rotation.x = mounted
            ? i < 3
              ? -0.94
              : -0.69
            : jump
              ? i < 3
                ? s * 0.46
                : -1.22
              : s * (i < 3 ? 0.78 : -0.71) * walk
          limb.rotation.z = mounted && i < 3 ? s * 0.84 : 0
          limb.position.y = this.templates.get(key)![i].pivot[1] + lift
        }
      },
      // Raise the arm to carry something. Call after pose(), before stroke().
      carry: (dt: number, time: number, how: Hold['pose'] | undefined, speed: number) => {
        load += (Number(!!how) - load) * clamp(dt * 10)
        const arm = pieces[4],
          lift = how === 'hang' ? -1.05 : how === 'cup' ? -0.98 : -0.85
        arm.rotation.x += (lift + Math.sin(time * 11) * 0.05 * speed - arm.rotation.x) * load
        arm.rotation.y = -0.1 * load
        palm.rotation.x = -arm.rotation.x
      },
      // Layer over pose(). The tamer bends at the hips and strokes; k eases in.
      // With `gap`, food is held out just short of a creature that far away.
      stroke: (time: number, k: number, target: Species, gap?: number, scale = 1) => {
        const bend = k * Math.max(0, Math.min(0.5, (shoulder - crown[target] * scale) * 1.1)),
          s = Math.sin(bend),
          c = Math.cos(bend)
        pieces[0].rotation.x = bend
        pieces[0].position.z = -s * hip
        pieces[0].position.y += (1 - c) * hip
        const y = hip + c * (shoulder - hip),
          z = s * (shoulder - hip)
        for (const arm of [pieces[3], pieces[4]]) {
          arm.position.y += (y - shoulder) * k
          arm.position.z = z
        }
        const arm = pieces[4],
          drop = Math.max(-0.7, Math.min(0.8, (y - crown[target] * scale) / 0.6))
        const angle =
          gap === undefined
            ? -Math.acos(drop) + Math.sin(time * 7) * 0.2
            : -Math.asin(Math.max(0.3, Math.min(0.75, (gap - 0.8 - z) / 0.6)))
        arm.rotation.x += (angle - arm.rotation.x) * k
        arm.rotation.y += (-0.4 + Math.sin(time * 3.5) * (gap === undefined ? 0.16 : 0) - arm.rotation.y) * k
        palm.rotation.x = -arm.rotation.x
      },
      // Fold each boot back under the knee and lower the hips by the
      // lost vertical reach. Keep the near hand raised toward the new friend.
      crouch:(k:number,scale:number)=>{
        const bend=k*Math.min(1.29,1.14/scale)
        const drop=.68*(1-Math.cos(bend))
        for(let i=0;i<5;i++)pieces[i].position.y-=drop
        for(let i=1;i<=2;i++){
          pieces[i].rotation.x=-bend
          pieces[i+4].rotation.x=bend*2
        }
        pieces[3].rotation.x-=k*(1.62+.18*scale)
        pieces[3].rotation.y=.35*k
        pieces[4].rotation.x*=1-.72*k
      },
      // Seated on the ground, leaning back, with both hands on a friend's fur.
      sit: (time: number) => {
        const seat = 0.2,
          lean = -0.1 + 0.012 * Math.sin(time * 1.4),
          s = Math.sin(lean),
          c = Math.cos(lean)
        root.scaling.setAll(1)
        pieces[0].rotation.set(lean, 0, 0.012 * Math.sin(time * 0.8))
        pieces[0].position.set(0, seat - c * hip, -s * hip)
        for (const [i, thigh, shin] of [[1, -1.5, 0.12], [2, -1.92, 0.98]]) {
          pieces[i].position.y = seat
          pieces[i].rotation.set(thigh, 0, 0)
          pieces[i + 4].rotation.x = shin
        }
        const stroke = Math.sin(time * 1.9)
        for (const i of [3, 4]) {
          pieces[i].position.y = seat + c * (shoulder - hip)
          pieces[i].position.z = s * (shoulder - hip)
        }
        pieces[3].rotation.set(-1.02 + 0.05 * stroke, 0.1, 0)
        pieces[4].rotation.set(-1.5 + 0.13 * stroke, -0.3 + 0.1 * Math.cos(time * 1.9), 0)
      },
      // Close the eyes in contentment, over feel().
      bliss: (k: number) => {
        const face = pieces[8]
        if (face) face.scaling.y = Math.min(face.scaling.y, 1 - 0.88 * k)
      },
      // Layer a mood over pose(). `yaw` is where the player is, relative to it.
      feel: (dt: number, time: number, mood: Mood, yaw: number, speed: number) => {
        const [body, , , , , head, left, right, face] = pieces
        if (!head) return
        const to = looks[mood],
          ease = clamp(dt * (to.shake ? 9 : 4))
        for (const key of ['ear', 'splay', 'crouch', 'tilt', 'lean', 'breath', 'shake'] as const)
          now[key] += (to[key] - now[key]) * ease
        now.yaw += (Math.max(-0.85, Math.min(0.85, yaw)) - now.yaw) * clamp(dt * 5)
        beat += dt * now.breath
        const still = 1 - speed,
          shiver = Math.sin(time * 47) * 0.012 * now.shake * still
        root.scaling.y = (identity?.scale ?? 1) * (1 - 0.13 * now.crouch + 0.013 * Math.sin(beat))
        body.position.x = shiver
        head.position.x = shiver
        head.position.z = pivots[5][2] + now.lean * 0.3
        // Curious noses work quickly; idle heads graze now and then.
        const sniff = mood === 'curious' ? Math.sin(time * 13) * 0.035 * clamp(Math.sin(time * 1.3) * 3) : 0
        const graze = mood === 'calm' ? 0.42 * clamp(Math.sin(time * 0.6) * 4 - 1) * still : 0
        // Frightened creatures glance about rapidly.
        const dart = now.shake * Math.sin(time * 6.3) * Math.sin(time * 2.1) * 0.4 * still
        head.rotation.x = now.lean * 0.5 + sniff + graze
        head.rotation.y = now.yaw + dart
        head.rotation.z += now.tilt
        const flick = Math.max(0, Math.sin(time * 1.1) - 0.97) * 9
        left.rotation.x = now.ear + flick+.045*Math.sin(time*2.8)
        right.rotation.x = now.ear+.045*Math.cos(time*2.65)
        left.rotation.z = now.splay
        right.rotation.z = -now.splay
        // Relaxed creatures blink slowly, tense ones barely blink.
        const slow = mood === 'comfortable' || mood === 'affectionate'
        const phase = (time * (slow ? 0.45 : 0.22)) % 1,
          shut = slow ? 0.16 : 0.035
        face.scaling.y = phase < shut ? 1 - 0.9 * Math.sin((phase / shut) * Math.PI) : slow ? 0.82 : 1
      },
      // A petted creature sways and bounces, paws included.
      delight: (time: number, k: number) => {
        root.rotation.z = Math.sin(time * 9) * 0.07 * k
        root.position.y += Math.abs(Math.sin(time * 7)) * (id === 'C002' ? 0.04 : 0.09) * k
      },
      dispose: () => {
        for (const m of pieces) this.light.remove(m)
        root.dispose()
      },
    }
  }
}
