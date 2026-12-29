import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import '@babylonjs/core/Meshes/thinInstanceMesh'
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { tau, type Spot } from './layout'

export type V = [number, number, number]
export function mix(a: number, b: number, t: number) {
  const channel = (k: number) => Math.round(((a >> k) & 255) * (1 - t) + ((b >> k) & 255) * t)
  return (channel(16) << 16) + (channel(8) << 8) + channel(0)
}
export const shade = (a: number, t: number) => mix(a, 0, t)
export const polar = ([x, y, z]: V, a: number, r: number, h = 0): V => [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r]
const unit = (x: number, y: number, z: number): V => {
  const l = Math.hypot(x, y, z) || 1
  return [x / l, y / l, z / l]
}
const cross = (a: V, b: V) => unit(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])

// One indexed surface per moving part or reusable plant. Vertex alpha encodes
// bend weight. Authored normals allow soft lobes and folded leaves in one draw.
export class Model {
  pos: number[] = []
  norm: number[] = []
  colors: number[] = []
  indices: number[] = []
  bend = 0
  vertex(p: V, n: V, c: number, wind = this.bend) {
    this.pos.push(...p)
    this.norm.push(...n)
    this.colors.push(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, wind)
    return this.pos.length / 3 - 1
  }
  join(a: number, b: number, n: number) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      this.indices.push(a + i, b + i, a + j, a + j, b + i, b + j)
    }
  }
  // Tilted ellipsoid with optional undulating radius, vertical color ramp and
  // flattened poles. Avoid collapsed ring triangles at the two poles.
  oval(p: V, r: V, c: number, n = 10, m = 6, tilt = 0, rough = 0, top = c) {
    const co = Math.cos(tilt),
      si = Math.sin(tilt)
    let start = 0
    for (let j = 0; j <= m; j++) {
      const phi = Math.PI * (j / m - 0.5),
        h = Math.sin(phi),
        s = Math.cos(phi)
      const base = this.pos.length / 3
      for (let k = 0; k < (j === 0 || j === m ? 1 : n); k++) {
        const a = (tau * k) / n + 0.22 * (j % 2),
          u = s * Math.cos(a),
          v = s * Math.sin(a)
        const d = 1 + rough * (Math.sin(3 * a + phi * 4) * 0.55 + Math.sin(7 * a - phi * 3) * 0.45) * s
        const x = u * r[0] * d,
          y = h * r[1] * d,
          z = v * r[2] * d
        const normal = unit(u / r[0], h / r[1], v / r[2])
        this.vertex(
          [p[0] + x * co - y * si, p[1] + y * co + x * si, p[2] + z],
          [normal[0] * co - normal[1] * si, normal[1] * co + normal[0] * si, normal[2]],
          mix(c, top, (h + 1) * 0.5),
        )
      }
      if (j === 1) for (let i = 0; i < n; i++) this.indices.push(start, base + i, base + ((i + 1) % n))
      else if (j === m) for (let i = 0; i < n; i++) this.indices.push(start + i, base, start + ((i + 1) % n))
      else if (j > 1) this.join(start, base, n)
      start = base
    }
  }
  // A swept branch, with a stable local frame for near-horizontal limbs.
  tube(a: V, b: V, r0: number, r1: number, c: number, n = 7, top = c, cap = false) {
    const d = unit(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const u = cross(d, Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]),
      v = cross(u, d)
    const start = this.pos.length / 3
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < n; i++) {
        const t = (tau * i) / n,
          co = Math.cos(t),
          si = Math.sin(t)
        const norm: V = [co * u[0] + si * v[0], co * u[1] + si * v[1], co * u[2] + si * v[2]]
        const p = j ? b : a,
          r = j ? r1 : r0
        this.vertex([p[0] + norm[0] * r, p[1] + norm[1] * r, p[2] + norm[2] * r], norm, j ? top : c)
      }
    this.join(start, start + n, n)
    if (cap)
      for (let i = 1; i < n - 1; i++)
        this.indices.push(start, start + i, start + i + 1, start + n, start + n + i + 1, start + n + i)
  }
  leaf(p: V, a: number, r: number, h: number, width: number, c: number, tip: number, arch = 0.04) {
    const co = Math.cos(a),
      si = Math.sin(a)
    const start = this.vertex(p, [0, 1, 0], c, this.bend * 0.5)
    for (const j of [-1, 1]) {
      const q = polar(p, a, r * 0.5, h * 0.55 + arch)
      this.vertex(
        [q[0] - j * si * width, q[1], q[2] + j * co * width],
        unit(co * 0.4 - j * si * 0.45, 1, si * 0.4 + j * co * 0.45),
        mix(c, tip, 0.65),
      )
    }
    this.vertex(polar(p, a, r, h), [co * 0.6, 0.8, si * 0.6], tip)
    this.indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3)
  }
  mesh(name: string, material: ShaderMaterial) {
    const m = new Mesh(name, material.getScene()),
      v = new VertexData()
    v.positions = this.pos
    v.normals = this.norm
    v.colors = this.colors
    v.indices = this.indices
    v.applyToMesh(m)
    m.material = material
    m.isPickable = false
    return m
  }
}

// Select nearby instances per plant, rather than upgrading every tree in a
// sector when one crown comes into view. Reuse both buffers across LOD changes.
export function levels(name: string, mat: ShaderMaterial, list: Spot[], near: Model, far: Model) {
  const models = [near, far].map((shape, index) => {
    const mesh = shape.mesh(name + (index ? ' far' : ''), mat)
    const data = new Float32Array(list.length * 16)
    mesh.thinInstanceSetBuffer('matrix', data, 16, false)
    return { mesh, data, count: 0 }
  })
  const transforms = list.map(({ x, y, z, s, ry }) =>
    Matrix.Compose(new Vector3(s, s, s), Quaternion.RotationYawPitchRoll(ry, 0, 0), new Vector3(x, y, z)),
  )
  function select(x: number, z: number, radius: number, range: number) {
    for (const item of models) item.count = 0
    for (let i = 0; i < list.length; i++) {
      const d = (x - list[i].x) ** 2 + (z - list[i].z) ** 2
      if (d > range * range) continue
      const item = models[d < radius * radius ? 0 : 1]
      transforms[i].copyToArray(item.data, item.count++ * 16)
    }
    for (const { mesh, count } of models) {
      mesh.setEnabled(count > 0)
      if (count) {
        mesh.thinInstanceCount = count
        mesh.thinInstanceBufferUpdated('matrix')
        mesh.thinInstanceRefreshBoundingInfo(false)
      }
    }
  }
  return { select, close: models[0].mesh }
}

// Thin-instance matrix buffers belong to the geometry. Isolate each sector.
export function plant(name: string, model: Model, mat: ShaderMaterial, list: Spot[], cell = 42) {
  const groups = new Map<string, Spot[]>()
  for (const t of list) {
    const k = Math.round(t.x / cell) + ',' + Math.round(t.z / cell)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k)!.push(t)
  }
  const meshes: Mesh[] = []
  const matrix = new Matrix(),
    pos = new Vector3(),
    scale = new Vector3(),
    rot = new Quaternion()
  for (const group of groups.values()) {
    const mesh = model.mesh(name, mat)
    const matrices = new Float32Array(group.length * 16)
    group.forEach(({ x, y, z, s, ry }, i) => {
      Quaternion.RotationYawPitchRollToRef(ry, 0, 0, rot)
      Matrix.ComposeToRef(scale.setAll(s), rot, pos.set(x, y, z), matrix)
      matrix.copyToArray(matrices, i * 16)
    })
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, true)
    mesh.freezeWorldMatrix()
    meshes.push(mesh)
  }
  return meshes
}
