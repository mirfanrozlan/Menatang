import { Model } from './geometry'
import type { Lighting } from './light'
import type { Animal, Game } from './play'

const crest = { C001: 1.45, C002: 2.35, C003: 1 }
const life = 1.5

export function heart() {
  const shape = new Model()
  for (const s of [-1, 1]) shape.oval([s * 0.16, 0, 0], [0.22, 0.4, 0.14], 0xe8285c, 12, 8, -s * 0.62, 0, 0xff6f92)
  return shape
}

// A few small, quiet hearts when a creature enjoys something.
export function hearts(light: Lighting) {
  const shape = heart()
  const material = light.paint('Hearts', 'MAGIC')
  const pool = Array.from({ length: 4 }, (_, i) => {
    const mesh = shape.mesh('Heart ' + i, material)
    mesh.setEnabled(false)
    return { mesh, age: life, x: 0, y: 0, z: 0, sway: i * 2.4 }
  })
  let delay = 0
  const emit = (w: Animal) => {
    const h = pool.find((t) => t.age >= life)
    if (!h) return
    h.age = 0
    h.x = w.x - Math.sin(w.heading) * 0.35 + (Math.random() - 0.5) * 0.9
    h.y = w.y + crest[w.id]
    h.z = w.z - Math.cos(w.heading) * 0.35 + (Math.random() - 0.5) * 0.9
  }
  // Hearts owed to creatures that just enjoyed something.
  const queue: Animal[] = []
  const draw = (game: Game, dt: number) => {
    delay -= dt
    if (game.petTime && game.petted && game.petBlend > 0.6 && delay <= 0) {
      delay = 0.7
      emit(game.petted)
    } else if (queue.length && delay <= 0) {
      delay = 0.22
      emit(queue.shift()!)
    }
    for (const h of pool) {
      if (h.age < life) h.age += dt
      const on = h.age < life
      h.mesh.setEnabled(on)
      if (!on) continue
      const t = h.age / life
      h.mesh.position.set(h.x + Math.sin(h.age * 4 + h.sway) * 0.07, h.y + t * 1.1, h.z)
      h.mesh.rotation.y = game.cam.yaw
      h.mesh.scaling.setAll(0.15 * Math.min(1, t * 6, (1 - t) * 3))
    }
  }
  return { draw, burst: (w: Animal, n: number) => void queue.push(...Array<Animal>(n).fill(w)) }
}
