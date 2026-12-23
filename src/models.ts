/** Every 3D model, built from primitives and merged into one vertex-coloured mesh per item. */
import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Euler,
  IcosahedronGeometry,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FAMILY, familyOf, tierOf } from './engine.ts'

type V3 = readonly [number, number, number]
interface Look {
  at?: V3
  size?: V3 | number
  turn?: V3
}

/** Collects parts. Models stand on y = 0 and fit in a 1 x 1 tile. */
class Kit {
  private parts: BufferGeometry[] = []
  add(shape: BufferGeometry, color: number, { at = [0, 0, 0], size = 1, turn = [0, 0, 0] }: Look = {}) {
    const g = shape.index ? shape.toNonIndexed() : shape
    const s = typeof size === 'number' ? new Vector3(size, size, size) : new Vector3(...size)
    g.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), s))
    g.deleteAttribute('uv')
    const c = new Color(color)
    const n = g.getAttribute('position').count
    const colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3)
    g.setAttribute('color', new BufferAttribute(colors, 3))
    this.parts.push(g)
    return this
  }
  ball(color: number, look: Look) {
    return this.add(new IcosahedronGeometry(1, 2), color, look)
  }
  rock(color: number, look: Look) {
    return this.add(new DodecahedronGeometry(1), color, look)
  }
  stem(color: number, h: number, r: number, look: Look = {}) {
    const [x, y, z] = look.at ?? [0, 0, 0]
    return this.add(new CylinderGeometry(r * 0.8, r, h, 7), color, { ...look, at: [x, y + h / 2, z] })
  }
  cone(color: number, h: number, r: number, look: Look = {}) {
    return this.add(new ConeGeometry(r, h, 7), color, look)
  }
  ring(color: number, r: number, tube: number, look: Look = {}) {
    return this.add(new TorusGeometry(r, tube, 6, 20), color, look)
  }
  box(color: number, size: V3, look: Look = {}) {
    return this.add(new BoxGeometry(...size), color, look)
  }
  build(): BufferGeometry {
    return mergeGeometries(this.parts)
  }
}

const LEAF = 0x5fa052,
  DARK_LEAF = 0x3c7a4a,
  BARK = 0x8a5a3c,
  CREAM = 0xfff1d6,
  GOLD = 0xffc23d,
  INK = 0x26313a
const around = (n: number, r: number, f: (x: number, z: number, a: number, i: number) => void) => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    f(Math.cos(a) * r, Math.sin(a) * r, a, i)
  }
}

function daisy(k: Kit, x: number, z: number, h: number, petal: number, s = 1) {
  k.stem(LEAF, h, 0.03 * s, { at: [x, 0, z] })
  k.ball(LEAF, { at: [x + 0.08 * s, h * 0.4, z], size: [0.1 * s, 0.025, 0.05 * s] })
  around(7, 0.13 * s, (px, pz) => k.ball(petal, { at: [x + px, h, z + pz], size: [0.075 * s, 0.035 * s, 0.075 * s] }))
  k.ball(GOLD, { at: [x, h + 0.02, z], size: [0.08 * s, 0.05 * s, 0.08 * s] })
}

function bloom(t: number, k: Kit) {
  const PINK = 0xf2789f,
    CORAL = 0xff8f6b
  if (t === 1)
    return k.ball(0xb98046, { at: [0, 0.14, 0], size: [0.13, 0.17, 0.13] }).cone(LEAF, 0.1, 0.04, { at: [0, 0.33, 0] })
  if (t === 2)
    return k
      .stem(LEAF, 0.28, 0.035)
      .ball(LEAF, { at: [0.12, 0.3, 0], size: [0.15, 0.04, 0.08], turn: [0, 0, 0.5] })
      .ball(0x7dbb5e, { at: [-0.12, 0.3, 0], size: [0.15, 0.04, 0.08], turn: [0, 0, -0.5] })
  if (t === 3)
    return k
      .stem(LEAF, 0.4, 0.035)
      .ball(LEAF, { at: [0.12, 0.18, 0], size: [0.13, 0.03, 0.06], turn: [0, 0, 0.4] })
      .ball(LEAF, { at: [0, 0.42, 0], size: [0.1, 0.08, 0.1] })
      .ball(PINK, { at: [0, 0.5, 0], size: [0.09, 0.15, 0.09] })
  if (t === 4) {
    daisy(k, 0, 0, 0.48, PINK, 1.45)
    return k
  }
  if (t === 5) {
    daisy(k, 0, -0.12, 0.6, PINK, 1.15)
    daisy(k, 0.2, 0.12, 0.42, CORAL, 1.05)
    daisy(k, -0.2, 0.12, 0.45, CREAM, 1.05)
    return k
  }
  if (t === 6) {
    k.ball(DARK_LEAF, { at: [0, 0.25, 0], size: [0.38, 0.28, 0.36] })
      .ball(LEAF, { at: [0.12, 0.42, 0.04], size: 0.24 })
      .ball(LEAF, { at: [-0.16, 0.38, 0], size: 0.22 })
    around(8, 0.33, (x, z, _, i) => k.ball(i % 2 ? PINK : CORAL, { at: [x, 0.3 + (i % 3) * 0.1, z], size: 0.075 }))
    return k
  }
  const big = t === 8
  k.stem(BARK, big ? 0.6 : 0.5, big ? 0.11 : 0.08)
  const crown = big ? [GOLD, 0xffd976, 0xffa94d] : [0xf79ab8, PINK, 0xffc2d4]
  const s = big ? 1.18 : 1
  k.ball(crown[0]!, { at: [0, 0.78 * s, 0], size: 0.3 * s })
    .ball(crown[1]!, { at: [0.2, 0.62 * s, 0.08], size: 0.22 * s })
    .ball(crown[2]!, { at: [-0.2, 0.64 * s, 0.05], size: 0.22 * s })
    .ball(crown[1]!, { at: [0, 0.64 * s, -0.2], size: 0.21 * s })
  around(big ? 6 : 4, 0.36, (x, z, _, i) =>
    k.ball(big ? CREAM : crown[i % 3]!, { at: [x, 0.03, z], size: [0.05, 0.02, 0.05] }),
  )
  if (big) around(5, 0.3, (x, z) => k.ball(0xfff6c9, { at: [x, 0.55, z], size: 0.06 }))
  return k
}

function orb(t: number, k: Kit) {
  const core = [0xffd75e, 0xffc63a, 0xffb21f, 0xffa31a, 0xff9612, 0xff8420, 0xd9d6ff, 0xffd84a][t - 1]!
  const r = 0.09 + t * 0.026
  if (t === 4) {
    // Lantern
    k.stem(0x55656f, 0.08, 0.2)
      .stem(0x55656f, 0.06, 0.18, { at: [0, 0.5, 0] })
      .ball(core, { at: [0, 0.29, 0], size: 0.17 })
    around(4, 0.17, (x, z) => k.stem(0x55656f, 0.44, 0.02, { at: [x, 0.06, z] }))
    return k.ring(0x55656f, 0.07, 0.015, { at: [0, 0.62, 0] })
  }
  if (t === 5) {
    // Beacon
    k.stem(0x9aa7a6, 0.4, 0.17).stem(0x7f8d8d, 0.06, 0.24, { at: [0, 0.38, 0] })
    k.ball(core, { at: [0, 0.62, 0], size: 0.18 })
    return k.cone(core, 0.22, 0.07, { at: [0, 0.88, 0] })
  }
  const y = 0.2 + r
  k.ball(core, { at: [0, y, 0], size: r })
  if (t >= 2)
    around(t === 2 ? 3 : 5, r + 0.1, (x, z, a) =>
      k.ball(0xfff6d6, { at: [x, y + Math.sin(a * 2) * 0.06, z], size: 0.028 + t * 0.003 }),
    )
  if (t === 6) k.ring(GOLD, 0.36, 0.025, { at: [0, y, 0], turn: [1.2, 0, 0] })
  if (t === 7)
    k.ball(0xd9d3ee, { at: [0.12, y + 0.1, 0.2], size: 0.07 })
      .ball(0xd9d3ee, { at: [-0.1, y - 0.08, 0.22], size: 0.05 })
      .ring(0xb9c6ff, 0.4, 0.018, { at: [0, y, 0], turn: [1.4, 0.3, 0] })
  if (t === 8) {
    around(8, 0.36, (x, z, a) => k.cone(GOLD, 0.24, 0.06, { at: [x, y + z, 0], turn: [0, 0, a - Math.PI / 2] }))
    k.ring(CREAM, 0.44, 0.015, { at: [0, y, 0], turn: [1.35, 0, 0] })
  }
  return k
}

function creature(t: number, k: Kit) {
  const SKIN = 0x6fb7a2,
    BELLY = 0xd7efd9,
    HORN = 0xf3d9a4
  if (t <= 2) {
    k.ball(CREAM, { at: [0, 0.27, 0], size: [0.2, 0.27, 0.2], turn: [0, 0, t === 2 ? 0.2 : 0] })
    around(5, 0.17, (x, z, _, i) => k.ball(SKIN, { at: [x, 0.2 + (i % 3) * 0.08, z], size: 0.045 }))
    if (t === 2) k.ball(INK, { at: [-0.07, 0.36, 0.17], size: 0.03 }).ball(INK, { at: [0.07, 0.38, 0.17], size: 0.03 })
    return k
  }
  const s = 0.72 + (t - 3) * 0.075
  const v = (x: number, y: number, z: number): V3 => [x * s, y * s, z * s]
  k.ball(SKIN, { at: v(0, 0.24, 0), size: v(0.27, 0.25, 0.25) })
    .ball(BELLY, { at: v(0, 0.21, 0.1), size: v(0.19, 0.18, 0.18) })
    .ball(SKIN, { at: v(0, 0.58, 0.05), size: v(0.27, 0.23, 0.24) })
    .ball(BELLY, { at: v(0, 0.51, 0.21), size: v(0.13, 0.08, 0.09) })
  for (const x of [-1, 1]) {
    k.ball(INK, { at: v(x * 0.12, 0.62, 0.26), size: v(0.042, 0.055, 0.03) })
      .ball(0xffffff, { at: v(x * 0.12 + 0.012, 0.64, 0.287), size: 0.013 * s })
      .ball(0xf2a08f, { at: v(x * 0.19, 0.54, 0.22), size: v(0.04, 0.025, 0.02) })
      .ball(SKIN, { at: v(x * 0.15, 0.05, 0.1), size: v(0.1, 0.06, 0.13) })
      .ball(DARK_LEAF, { at: v(x * 0.22, 0.78, 0), size: v(0.06, 0.13, 0.04), turn: [0, 0, -x * 0.6] })
    if (t >= 5) k.cone(HORN, 0.17 * s, 0.045 * s, { at: v(x * 0.1, 0.85, 0.04), turn: [0, 0, -x * 0.2] })
    if (t >= 6)
      k.ball(0xa8dcc6, { at: v(x * 0.36, 0.42, -0.12), size: v(0.2, 0.12, 0.03), turn: [0, x * 0.4, x * 0.6] }).ball(
        0xc9ecd9,
        { at: v(x * 0.33, 0.28, -0.12), size: v(0.14, 0.08, 0.03), turn: [0, x * 0.4, -x * 0.2] },
      )
  }
  k.ball(SKIN, { at: v(0.08, 0.1, -0.27), size: v(0.08, 0.07, 0.17) })
  if (t >= 4)
    k.ball(LEAF, { at: v(0, 0.83, 0), size: v(0.11, 0.05, 0.1) }).ball(LEAF, {
      at: v(0, 0.44, -0.2),
      size: v(0.17, 0.12, 0.08),
    })
  if (t === 7) k.ball(CREAM, { at: v(0, 0.4, 0.24), size: v(0.1, 0.13, 0.05) })
  if (t === 8) {
    k.ring(GOLD, 0.13 * s, 0.03 * s, { at: v(0, 0.86, 0.02), turn: [Math.PI / 2, 0, 0] })
    around(6, 0.13 * s, (x, z) => k.cone(GOLD, 0.11 * s, 0.03 * s, { at: [x, 0.92 * s, z + 0.02] }))
    k.ball(0xf2789f, { at: v(0, 0.93, 0.15), size: 0.03 * s })
  }
  return k
}

function stone(t: number, k: Kit) {
  const A = 0x9aa5a8,
    B = 0x7f8b90,
    C = 0xb5bcb8,
    MOSS = 0x7da35a
  const pillar = (x: number, z: number, h: number) =>
    k.box(A, [0.13, h, 0.12], { at: [x, h / 2, z], turn: [0, x * 2, 0] })
  if (t === 1) return k.rock(A, { at: [0, 0.1, 0], size: [0.18, 0.11, 0.15] })
  if (t === 2)
    return k
      .rock(A, { at: [-0.12, 0.13, 0], size: [0.2, 0.14, 0.17] })
      .rock(C, { at: [0.17, 0.08, 0.1], size: [0.13, 0.09, 0.12] })
  if (t === 3 || t === 4) {
    for (let i = 0; i < t; i++)
      k.rock([A, B, C, A][i]!, {
        at: [(i % 2) * 0.04, 0.1 + i * 0.165, 0],
        size: [0.29 - i * 0.055, 0.105, 0.25 - i * 0.045],
        turn: [0, i, 0],
      })
    if (t === 4) k.ball(MOSS, { at: [0.14, 0.17, 0.12], size: [0.1, 0.04, 0.08] })
    return k
  }
  if (t === 5)
    return k
      .box(A, [0.3, 0.78, 0.2], { at: [0, 0.39, 0], turn: [0, 0.3, 0.05] })
      .box(0xffd98a, [0.05, 0.3, 0.02], { at: [0.03, 0.46, 0.115], turn: [0, 0.3, 0.05] })
      .ball(MOSS, { at: [0, 0.78, 0], size: [0.17, 0.05, 0.12] })
      .rock(B, { at: [0.25, 0.07, 0.12], size: 0.09 })
  if (t === 6) {
    pillar(-0.24, 0, 0.6)
    pillar(0.24, 0, 0.6)
    return k
      .box(C, [0.72, 0.14, 0.2], { at: [0, 0.67, 0] })
      .ball(MOSS, { at: [-0.15, 0.74, 0], size: [0.18, 0.04, 0.1] })
  }
  if (t === 7) {
    around(6, 0.34, (x, z, _, i) => pillar(x, z, 0.42 + (i % 2) * 0.14))
    return k.stem(MOSS, 0.03, 0.42).rock(0xffd98a, { at: [0, 0.14, 0], size: 0.12 })
  }
  k.box(B, [0.86, 0.09, 0.86], { at: [0, 0.045, 0] }).box(A, [0.7, 0.09, 0.7], { at: [0, 0.135, 0] })
  for (const x of [-0.26, 0.26]) for (const z of [-0.26, 0.26]) k.stem(CREAM, 0.42, 0.06, { at: [x, 0.18, z] })
  return k
    .box(C, [0.72, 0.08, 0.72], { at: [0, 0.64, 0] })
    .add(new ConeGeometry(0.52, 0.28, 4), 0x4f8f8a, { at: [0, 0.82, 0], turn: [0, Math.PI / 4, 0] })
    .ball(GOLD, { at: [0, 0.99, 0], size: 0.06 })
    .ball(GOLD, { at: [0, 0.32, 0], size: 0.12 })
}

function shroom(t: number, k: Kit) {
  const RED = 0xd9553f,
    PLUM = 0x9a5a86,
    AMBER = 0xe39a3b
  const one = (x: number, z: number, h: number, r: number, color: number) => {
    k.stem(CREAM, h, r * 0.38, { at: [x, 0, z] })
    k.add(new SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), color, {
      at: [x, h * 0.92, z],
      size: [1, 0.8, 1],
    })
    k.add(new CylinderGeometry(r, r * 0.5, 0.03, 12), 0xf0d9b8, { at: [x, h * 0.91, z] })
    around(5, r * 0.62, (px, pz) =>
      k.ball(CREAM, { at: [x + px, h * 0.92 + r * 0.6, z + pz], size: [r * 0.14, r * 0.07, r * 0.14] }),
    )
  }
  if (t === 1)
    return k.ball(PLUM, { at: [0, 0.11, 0], size: 0.1 }).ball(0xc993b6, { at: [0.12, 0.06, 0.07], size: 0.05 })
  if (t === 2) one(0, 0, 0.18, 0.15, AMBER)
  if (t === 3) one(0, 0, 0.36, 0.27, RED)
  if (t === 4) {
    one(0, -0.1, 0.46, 0.24, RED)
    one(0.22, 0.14, 0.24, 0.16, AMBER)
    one(-0.2, 0.15, 0.3, 0.17, PLUM)
  }
  if (t === 5) {
    one(0, 0, 0.7, 0.3, PLUM)
    k.ring(CREAM, 0.13, 0.03, { at: [0, 0.45, 0], turn: [Math.PI / 2, 0, 0] })
  }
  if (t >= 6) {
    const h = t === 6 ? 0.42 : 0.62
    k.stem(CREAM, h, 0.25).add(new SphereGeometry(0.42, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), t === 8 ? PLUM : RED, {
      at: [0, h * 0.92, 0],
      size: [1, 0.78, 1],
    })
    around(6, 0.27, (x, z) => k.ball(CREAM, { at: [x, h * 0.92 + 0.24, z], size: [0.06, 0.03, 0.06] }))
    k.box(BARK, [0.13, 0.2, 0.05], { at: [0, 0.1, 0.23] })
      .ball(GOLD, { at: [0.13, h * 0.62, 0.17], size: 0.045 })
      .ball(GOLD, { at: [-0.13, h * 0.62, 0.17], size: 0.045 })
  }
  if (t >= 7) one(0.33, 0.24, 0.24, 0.13, AMBER)
  if (t === 8) {
    one(-0.33, 0.24, 0.3, 0.14, RED)
    k.ball(GOLD, { at: [0, 0.96, 0], size: 0.08 })
  }
  return k
}

function chest(t: number, k: Kit) {
  const wood = [0xa9713f, 0x8f5a34, 0x5d7386, 0x7d4a7c][t - 1]!
  const trim = [0x6b4a30, 0xc98a3a, 0xd9e2e6, GOLD][t - 1]!
  const w = 0.5 + t * 0.05
  k.box(wood, [w, 0.26, 0.38], { at: [0, 0.13, 0] })
  k.add(new CylinderGeometry(0.19, 0.19, w, 10, 1, false, 0, Math.PI), wood, {
    at: [0, 0.26, 0],
    turn: [0, 0, Math.PI / 2],
  })
  for (const x of [-0.36, 0.36]) k.box(trim, [0.06, 0.3, 0.41], { at: [x * w * 1.05, 0.15, 0] })
  k.box(trim, [w + 0.02, 0.04, 0.41], { at: [0, 0.26, 0] }).box(GOLD, [0.1, 0.12, 0.04], { at: [0, 0.24, 0.21] })
  if (t >= 3) k.ball(t === 4 ? 0xf2789f : 0x6cc7e8, { at: [0, 0.47, 0], size: 0.06 })
  return k
}

export function brambleGeometry(): BufferGeometry {
  const k = new Kit()
  around(6, 0.22, (x, z, a, i) => {
    k.ring(i % 2 ? 0x6b5a3e : 0x57683c, 0.2, 0.035, { at: [x, 0.13, z], turn: [a, a * 1.7, 0.4] })
    k.cone(0x8d7a55, 0.12, 0.03, { at: [x * 1.4, 0.24 + (i % 3) * 0.05, z * 1.4], turn: [z * 2, 0, -x * 2] })
  })
  k.ball(DARK_LEAF, { at: [0, 0.12, 0], size: [0.3, 0.16, 0.3] })
  return k.build()
}

const BUILD: Record<number, (t: number, k: Kit) => Kit> = {
  [FAMILY.flower]: bloom,
  [FAMILY.orb]: orb,
  [FAMILY.creature]: creature,
  [FAMILY.stone]: stone,
  [FAMILY.shroom]: shroom,
  [FAMILY.chest]: chest,
}
const cache = new Map<number, BufferGeometry>()
export function itemGeometry(item: number): BufferGeometry {
  let g = cache.get(item)
  if (!g) {
    const build = BUILD[familyOf(item)]
    if (!build) throw new Error(`No model for item ${item}`)
    g = build(tierOf(item), new Kit()).build()
    // Low tiers are small by nature, so enlarge them until they read on a phone.
    const grow = [1.75, 1.45, 1.3, 1.2, 1.1][tierOf(item) - 1] ?? 1
    g.scale(grow, grow, grow)
    cache.set(item, g)
  }
  return g
}

/** Adds a soft rim of light, which makes small shapes read against the ground. */
function rim<T extends MeshStandardMaterial>(material: T, strength: number, soft = false): T {
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float facing = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
       outgoingLight += diffuseColor.rgb * pow(1.0 - facing, 2.5) * ${strength.toFixed(2)};
       ${soft ? 'diffuseColor.a *= smoothstep(0.02, 0.62, facing);' : ''}
       #include <opaque_fragment>`,
    )
  }
  material.customProgramCacheKey = () => `rim${strength}${soft}`
  return material
}
export const matte = rim(new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 }), 0.5)
export const smooth = rim(new MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), 0.7)
/** Orbs carry their own light. */
const glowing = rim(
  new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: 0xff8a00, emissiveIntensity: 0.2 }),
  0.35,
)
export const softCloud = rim(
  new MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    transparent: true,
    opacity: 0.96,
    emissive: 0xc3d3ee,
    emissiveIntensity: 0.62,
  }),
  0.2,
  true,
)
/** Muted twins for items still stuck in fog. */
const misted = new Map(
  [matte, smooth, glowing].map(m => {
    const twin = m.clone()
    twin.color.set(0x93a4bd)
    twin.emissive.set(0x8fa3bf)
    twin.emissiveIntensity = 0.22
    return [m, twin] as const
  }),
)
export function materialFor(item: number, inFog = false): MeshStandardMaterial {
  const f = familyOf(item)
  const m = f === FAMILY.orb ? glowing : f === FAMILY.stone || f === FAMILY.chest ? matte : smooth
  return inFog ? (misted.get(m) ?? m) : m
}

export type Prop =
  | 'oak'
  | 'pine'
  | 'snowpine'
  | 'palm'
  | 'willow'
  | 'maple'
  | 'rock'
  | 'crystal'
  | 'tuft'
  | 'daisies'
  | 'shell'
  | 'log'
  | 'islet'
const props = new Map<Prop, BufferGeometry>()
export function propGeometry(prop: Prop): BufferGeometry {
  const known = props.get(prop)
  if (known) return known
  const k = new Kit()
  const crown = (a: number, b: number, c: number) =>
    k
      .stem(BARK, 0.55, 0.08)
      .ball(a, { at: [0, 0.82, 0], size: [0.36, 0.33, 0.36] })
      .ball(b, { at: [0.22, 0.66, 0.1], size: 0.23 })
      .ball(c, { at: [-0.2, 0.7, 0.12], size: 0.24 })
      .ball(b, { at: [0.02, 1.05, -0.05], size: 0.22 })
  const tiers = (a: number, b: number, tip: number) =>
    k
      .stem(BARK, 0.35, 0.08)
      .cone(a, 0.6, 0.42, { at: [0, 0.55, 0] })
      .cone(b, 0.52, 0.34, { at: [0, 0.85, 0] })
      .cone(tip, 0.42, 0.24, { at: [0, 1.15, 0] })
  if (prop === 'oak') crown(0x5fa052, 0x79b85c, 0x4c8f4e)
  if (prop === 'maple') crown(0xd9683a, 0xeb9a3e, 0xc4502f)
  if (prop === 'willow') {
    crown(0x9d8fc4, 0xb7a3d6, 0x8b83b8)
    around(8, 0.36, (x, z) => k.ball(0xb7a3d6, { at: [x, 0.55, z], size: [0.05, 0.24, 0.05] }))
  }
  if (prop === 'pine') tiers(0x2f6a4c, 0x3c7a52, 0x4c8f5b)
  if (prop === 'snowpine') tiers(0x4d8078, 0xc9dde2, 0xffffff)
  if (prop === 'palm') {
    for (let i = 0; i < 5; i++)
      k.stem(0xb08455, 0.24, 0.07 - i * 0.006, { at: [i * i * 0.014, i * 0.21, 0], turn: [0, 0, -0.06 * i] })
    around(7, 0.27, (x, z, a) =>
      k.ball(0x58a65a, { at: [0.24 + x, 1.08, z], size: [0.3, 0.035, 0.09], turn: [0, -a, -0.35] }),
    )
    k.ball(0x7a5233, { at: [0.3, 1.0, 0.08], size: 0.06 }).ball(0x7a5233, { at: [0.18, 1.0, 0.09], size: 0.06 })
  }
  if (prop === 'rock')
    k.rock(0x9aa5a8, { at: [0, 0.12, 0], size: [0.32, 0.22, 0.26] }).rock(0xb5bcb8, {
      at: [0.28, 0.06, 0.1],
      size: [0.15, 0.12, 0.13],
    })
  if (prop === 'crystal')
    around(5, 0.12, (x, z, _, i) =>
      k.add(new CylinderGeometry(0, 0.08, 0.4 + (i % 3) * 0.16, 5), i % 2 ? 0x9fd8ee : 0xc9b8f2, {
        at: [x, 0.2, z],
        turn: [z * 2, 0, -x * 2],
      }),
    )
  if (prop === 'tuft')
    around(7, 0.09, (x, z, _, i) =>
      k.cone(i % 2 ? 0x6fa84e : 0x88bd58, 0.26 + (i % 3) * 0.05, 0.035, { at: [x, 0.12, z], turn: [z * 3, 0, -x * 3] }),
    )
  if (prop === 'daisies') {
    daisy(k, 0, 0, 0.26, 0xfff6e8, 0.7)
    daisy(k, 0.22, 0.1, 0.2, 0xf6b5c6, 0.6)
    daisy(k, -0.17, 0.14, 0.22, 0xffe08a, 0.6)
  }
  if (prop === 'shell')
    k.ball(0xf6b9a4, { at: [0, 0.07, 0], size: [0.15, 0.08, 0.13] }).ball(0xfff1e0, {
      at: [0.24, 0.05, 0.1],
      size: [0.09, 0.05, 0.08],
    })
  if (prop === 'log')
    k.stem(BARK, 0.8, 0.13, { at: [0, -0.26, 0], turn: [0, 0, Math.PI / 2] }).ball(LEAF, {
      at: [0.1, 0.25, 0],
      size: [0.18, 0.05, 0.11],
    })
  if (prop === 'islet') {
    k.ball(0xf0dba6, { at: [0, 0, 0], size: [1.3, 0.2, 1] }).ball(0x7fb350, {
      at: [0, 0.14, 0],
      size: [0.95, 0.28, 0.72],
    })
    for (const x of [-0.35, 0.25])
      k.stem(BARK, 0.45, 0.06, { at: [x, 0.3, 0] }).ball(0x5fa052, { at: [x, 0.85, 0], size: 0.3 })
  }
  const g = k.build()
  props.set(prop, g)
  return g
}

/** The Wellspring stands at the near edge. Items leap out of it. */
export function wellGeometry(): BufferGeometry {
  const k = new Kit()
  around(10, 0.42, (x, z, a, i) =>
    k.box([0xa9b3b4, 0x939fa2, 0xbcc4c2][i % 3]!, [0.25, 0.26, 0.17], {
      at: [x, 0.13, z],
      turn: [0, -a + Math.PI / 2, 0],
    }),
  )
  k.add(new CylinderGeometry(0.4, 0.4, 0.04, 20), 0x7fe3e0, { at: [0, 0.2, 0] })
  for (const [x, z] of [
    [-0.62, 0.1],
    [0.6, -0.1],
  ] as const)
    daisy(k, x, z, 0.2, 0xfff6e8, 0.6)
  return k.build()
}

export function cloudGeometry(): BufferGeometry {
  const k = new Kit()
  for (const [x, y, z, s] of [
    [0, 0, 0, 0.9],
    [0.9, -0.1, 0.1, 0.65],
    [-0.9, -0.12, 0, 0.7],
    [0.4, 0.3, -0.2, 0.6],
    [-0.4, 0.22, 0.2, 0.55],
  ] as const)
    k.ball(0xffffff, { at: [x, y, z], size: [s, s * 0.6, s * 0.8] })
  return k.build()
}

/** One tile's worth of mist. Neighbours overlap, so a bank of it looks continuous. */
export function fogGeometry(): BufferGeometry {
  const k = new Kit()
  k.ball(0xe9eff7, { at: [0, 0.06, 0], size: [0.64, 0.2, 0.64] })
  around(4, 0.33, (x, z, _, i) =>
    k.ball(i % 2 ? 0xd6e0ee : 0xffffff, { at: [x, 0.13 + (i % 3) * 0.03, z], size: [0.33, 0.2, 0.33] }),
  )
  return k.build()
}
