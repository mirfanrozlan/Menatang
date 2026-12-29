import type { Engine } from '@babylonjs/core/Engines/engine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Lighting } from './light'
import { Cast } from './actors'
import { Model } from './geometry'
import { heart } from './hearts'
import { clamp, rng, tau } from './layout'
import { clearing, lawn } from './titleSet'

const smooth = (t: number) => t * t * (3 - 2 * t)

function wing(side: number, c: number, tip: number) {
  const m = new Model()
  m.oval([side * 0.075, 0, -0.035], [0.075, 0.005, 0.06], c, 9, 4, 0, 0.08, tip)
  m.oval([side * 0.055, 0, 0.055], [0.052, 0.005, 0.045], tip, 8, 4, 0, 0.08, c)
  return m
}

// A small, separate scene that shares the engine with the game. It is thrown
// away once the real world has loaded.
export function titleScene(engine: Engine) {
  const scene = new Scene(engine)
  scene.useRightHandedSystem = true
  const camera = new FreeCamera('Title camera', Vector3.Zero(), scene)
  camera.minZ = 0.1
  camera.maxZ = 420
  camera.fov = 0.64
  const light = new Lighting(scene, { rays: new Vector3(-0.62, -0.8, -0.5), span: 24, crest: 0.42 })
  const turnMill = clearing(light)
  const cast = new Cast(light, ['normal'])

  const tamer = cast.make('tamer')
  tamer.root.position.set(-2.16, lawn(-2.16, 0), 0)
  tamer.root.rotation.y = 1.28
  const friend = cast.make('C001', { appearance: 'normal', scale: 0.72 })
  const rest = new Vector3(-1.32, lawn(-1.32, 0.4), 0.4)
  friend.root.position.copyFrom(rest)

  const magic = light.paint('Title sparkle', 'MAGIC')
  const hearts = [0, 1].map((i) => {
    const mesh = heart().mesh('Title heart', magic)
    mesh.rotation.y = 0.1
    return { mesh, offset: i * 3.4 }
  })
  const rand = rng(91)
  const dust = new Model()
  for (let i = 0; i < 90; i++) {
    const s = 0.006 + rand() * 0.009
    dust.oval([rand() * 13 - 6.5, rand() * 4 + 0.1, rand() * -9 + 2], [s, s, s], i % 2 ? 0xfff3ad : 0xffffed, 6, 4)
  }
  const motes = dust.mesh('Title pollen', light.paint('Title motes', 'MAGIC', 'POLLEN'))

  // Falling leaves share one instanced mesh.
  const blade = new Model()
  blade.leaf([-0.075, 0, 0], 0, 0.15, 0.012, 0.036, 0x86b93a, 0xe6ea6c, 0.02)
  const leaves = blade.mesh('Falling leaves', light.paint('Title leaves', 'PLANT'))
  const drops = Array.from({ length: 13 }, () => ({
    x: rand() * 8 - 4.2,
    z: rand() * -5 + 1.6,
    start: rand(),
    pace: 0.05 + rand() * 0.035,
    spin: rand() * tau,
  }))
  const matrices = new Float32Array(drops.length * 16)
  leaves.thinInstanceSetBuffer('matrix', matrices, 16, false)
  leaves.alwaysSelectAsActiveMesh = true

  const flutter = light.paint('Butterflies', 'ACTOR')
  const butterflies = [
    [0xffb629, 0xfff0a0, 0.9, 0.75, 0.6],
    [0x4fb4f5, 0xc6efff, 2.3, 1.05, -1.2],
    [0xff86b4, 0xffe0ea, -0.35, 1.5, -1.6],
  ].map(([c, tip, x, y, z], i) => {
    const root = new TransformNode('Butterfly', scene)
    const wings: Mesh[] = [-1, 1].map((s) => {
      const m = wing(s, c, tip).mesh('Wing', flutter)
      m.parent = root
      return m
    })
    const body = new Model()
    body.oval([0, 0, 0], [0.011, 0.011, 0.065], 0x3a2a26, 6, 4)
    body.mesh('Body', flutter).parent = root
    root.scaling.setAll(1.25)
    return { root, wings, x, y, z, seed: i * 2.1, last: new Vector3() }
  })

  let time = 0
  const eye = new Vector3(),
    aim = new Vector3(),
    rot = new Quaternion(),
    at = new Vector3(),
    matrix = new Matrix(),
    one = Vector3.One(),
    centre = new Vector3(-0.8, 0, -1.5)

  // Wide windows follow the key art. Tall ones step back and centre the pair
  // in the lower third, under the button.
  function frameUp(aspect: number) {
    const tall = smooth(clamp((1.3 - aspect) / 0.55))
    const wide = 6.2 * Math.max(1, 1.72 / aspect)
    const narrow = 1.85 / (Math.tan(camera.fov / 2) * Math.max(0.42, aspect))
    const d = Math.min(wide + (narrow - wide) * tall, 14.5)
    const sway = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1
    const x = -1.5 * tall
    eye.set(
      x + sway * (0.16 * Math.sin(time * 0.19) + 0.05 * Math.sin(time * 0.43)),
      1.06 + 0.35 * tall + sway * 0.05 * Math.sin(time * 0.27 + 1),
      d + sway * 0.14 * Math.sin(time * 0.13),
    )
    aim.set(x + sway * 0.05 * Math.sin(time * 0.17 + 2), 1.32 + tall * d * 0.075, 0)
    camera.position.copyFrom(eye)
    camera.setTarget(aim)
  }

  function animate(dt: number) {
    time += dt
    frameUp(engine.getRenderWidth() / engine.getRenderHeight())
    turnMill(time)

    // Stroke, lean in, sigh. The cycles never line up, so no loop is visible.
    const joy = 0.5 + 0.5 * Math.sin(time * 0.52)
    tamer.sit(time)
    friend.root.position.copyFrom(rest)
    friend.root.rotation.set(0, -1.02 + 0.05 * Math.sin(time * 0.6), 0.025 * Math.sin(time * 1.9))
    friend.pose(time, 0)
    friend.feel(dt, time, 'affectionate', -0.3 + 0.12 * Math.sin(time * 0.45), 0)
    friend.bliss(smooth(clamp(joy * 2.6 - 1.35)))

    for (const { mesh, offset } of hearts) {
      const age = ((time + offset) % 6.8) / 3
      mesh.setEnabled(age < 1)
      if (age >= 1) continue
      mesh.position.set(-1.45 + 0.06 * Math.sin(age * 9), 1.12 + age * 0.75, 0.35)
      mesh.scaling.setAll(0.21 * Math.min(1, age * 7, (1 - age) * 4))
    }
    motes.position.set(Math.sin(time * 0.21) * 0.5, Math.sin(time * 0.4) * 0.2, Math.cos(time * 0.24) * 0.4)

    drops.forEach((l, i) => {
      const age = (l.start + time * l.pace) % 1,
        fall = 4.3 * (1 - age)
      Quaternion.RotationYawPitchRollToRef(l.spin + time * 0.9, Math.sin(time * 1.7 + l.spin), Math.cos(time * 1.3 + l.spin), rot)
      at.set(l.x + age * 1.7 + 0.32 * Math.sin(time * 1.1 + l.spin), lawn(l.x, l.z) + fall, l.z + 0.2 * Math.cos(time + l.spin))
      Matrix.ComposeToRef(one, rot, at, matrix)
      matrix.copyToArray(matrices, i * 16)
    })
    leaves.thinInstanceBufferUpdated('matrix')

    for (const b of butterflies) {
      const t = time * 0.42 + b.seed
      b.last.copyFrom(b.root.position)
      b.root.position.set(
        b.x + 0.75 * Math.sin(t) + 0.2 * Math.sin(t * 2.7),
        b.y + 0.28 * Math.sin(t * 1.6) + 0.045 * Math.sin(time * 5 + b.seed),
        b.z + 0.55 * Math.cos(t * 0.8),
      )
      b.root.rotation.y = Math.atan2(b.last.x - b.root.position.x, b.last.z - b.root.position.z)
      // Beat, then glide for a moment.
      const beat = Math.sin(time * 15 + b.seed) * (0.45 + 0.4 * clamp(Math.sin(time * 0.9 + b.seed) + 0.7))
      b.wings[0].rotation.z = -0.75 - beat
      b.wings[1].rotation.z = 0.75 + beat
    }
    light.update(time, camera.position, centre as { x: number; y: number; z: number })
  }

  return {
    scene,
    quality: (q: 'High' | 'Medium' | 'Low') => light.quality(q),
    frame(dt: number) {
      animate(dt)
      scene.render()
    },
    ready() {
      animate(0.001)
      return scene.isReady()
    },
    dispose: () => scene.dispose(),
  }
}
export type TitleScene = ReturnType<typeof titleScene>
