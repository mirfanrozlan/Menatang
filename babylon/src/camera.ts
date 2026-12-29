import { clamp, dist, height } from './layout'
import type { Game } from './play'

// While the player stands with a creature, drift round until neither hides the
// other. Never while walking, riding or soon after the player moved the camera.
function frame(game: Game, dt: number) {
  const { p, cam } = game
  const busy = game.offered?.w ?? (game.petTime ? game.petted : undefined) ?? game.celebration?.w
  const w = busy ?? game.focus
  const on = w && !game.riding && p.speed < 0.08 && dist(w, p) < 9.5
  cam.near += ((on && dist(w, p) < 5 ? 1 - (busy ? 0.26 : 0.14) * cam.wide : 1) - cam.near) * (1 - Math.exp(-dt * 2.5))
  if (!on || game.time - cam.touched < 3) return
  const a = Math.atan2(w.x - p.x, w.z - p.z) - cam.yaw - Math.PI,
    rel = Math.atan2(Math.sin(a), Math.cos(a)),
    clear = clamp(1.7 / dist(w, p), 0.22, 0.9) * (0.35 + 0.65 * cam.wide) // a nearer creature needs a wider angle
  const want = Math.max(clear, Math.min(2.4, Math.abs(rel))) * (rel < 0 ? -1 : 1)
  cam.yaw += (rel - want) * (1 - Math.exp(-dt * 2.2))
}

export function orbit(game: Game, dt: number) {
  frame(game, dt)
  const { p, cam, forest: f } = game
  const aim = p.y + (game.riding ? 2.48 : 1.6)
  const x = Math.sin(cam.yaw) * Math.cos(cam.pitch),
    z = Math.cos(cam.yaw) * Math.cos(cam.pitch),
    y = Math.sin(cam.pitch)
  let arm = Math.max(3.4, cam.dist * cam.near) * (game.riding ? 1.2 : 1)
  // Sweep from the player out through terrain, trunks, canopy and the gate.
  // Retract immediately on penetration. Ease out after clearing the obstacle.
  for (let d = 1; d < arm; d += 0.27) {
    const a = p.x + x * d,
      b = p.z + z * d,
      h = aim + y * d
    if (h < height(a, b) + 0.34 || (Math.abs(b + 9) < 0.39 && Math.hypot(a, h - height(0, -9) - 3) < 3.08)) {
      arm = Math.max(1.25, d - 0.32)
      break
    }
    let hit = false
    for (const list of [f.oaks, f.pines]) {
      for (const t of list) {
        if (Math.abs(a - t.x) > 5.8 || Math.abs(b - t.z) > 5.8) continue
        const u = (h - t.y) / t.s
        if (u > 10 || u < 0) continue
        const r =
          list === f.oaks
            ? u > 2.9 && u < 7.9
              ? f.narrow.has(t)
                ? 2.46
                : 3.5
              : 0.48
            : u > 1.58
              ? 2.39 - (u - 1.58) * 0.247
              : 0.4
        if ((a - t.x) ** 2 + (b - t.z) ** 2 < (r * t.s + 0.12) ** 2) {
          hit = true
          break
        }
      }
      if (hit) break
    }
    if (hit) {
      arm = Math.max(1.25, d - 0.31)
      break
    }
  }
  cam.arm = Math.min(arm, cam.arm + (arm - cam.arm) * (1 - Math.exp(-dt * 7)))
  const a = p.x + x * cam.arm,
    b = p.z + z * cam.arm
  return { x: a, y: Math.max(height(a, b) + 0.55, aim + y * cam.arm), z: b, aim }
}
