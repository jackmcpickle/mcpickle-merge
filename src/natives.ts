/** Models for the families that each belong to one place. */
import { CylinderGeometry, OctahedronGeometry, SphereGeometry } from 'three'
import { FAMILY } from './engine.ts'
import { BARK, CREAM, DARK_LEAF, GOLD, INK, type Kit, LEAF, around } from './kit.ts'

type Build = (t: number, k: Kit) => Kit
const FLAT = Math.PI / 2

const shell: Build = (t, k) => {
  const PEACH = 0xf6a98f,
    ROSE = 0xe9798a,
    SAND = 0xf0d9a4,
    TEAL = 0x4fb3a9
  const fan = (x: number, z: number, s: number, color: number) => {
    for (let i = -3; i <= 3; i++)
      k.ball(i % 2 ? color : CREAM, {
        at: [x + Math.sin(i * 0.32) * 0.17 * s, 0.07 * s + Math.cos(i * 0.32) * 0.19 * s, z],
        size: [0.05 * s, 0.17 * s, 0.05 * s],
        turn: [0, 0, -i * 0.32],
      })
    k.ball(color, { at: [x, 0.05 * s, z], size: [0.1 * s, 0.05 * s, 0.06 * s] })
  }
  if (t === 1) {
    k.ball(PEACH, { at: [0, 0.09, 0], size: [0.19, 0.12, 0.16] })
    for (const x of [-0.09, 0, 0.09]) k.ring(CREAM, 0.125, 0.012, { at: [x, 0.075, 0], turn: [0, FLAT, 0] })
    return k
  }
  if (t === 2) {
    fan(0, 0, 1.35, ROSE)
    return k
  }
  if (t === 3) {
    // Conch: rings that shrink into a point.
    for (let i = 0; i < 6; i++)
      k.ball(i % 2 ? CREAM : PEACH, {
        at: [-0.16 + i * 0.085, 0.2 + i * 0.045, 0],
        size: [0.075, 0.2 - i * 0.03, 0.2 - i * 0.03],
        turn: [0, 0, 0.45],
      })
    return k
      .cone(PEACH, 0.14, 0.05, { at: [0.35, 0.48, 0], turn: [0, 0, -1.1] })
      .ball(ROSE, { at: [-0.18, 0.13, 0.13], size: [0.13, 0.09, 0.07], turn: [0, 0, 0.4] })
  }
  if (t === 4) {
    // Starfish, propped up so it reads from above and from the side.
    around(5, 0.2, (x, z, a) => {
      k.ball(0xff8a4c, { at: [x, 0.3 + z * 0.95, 0.1 - z * 0.3], size: [0.17, 0.075, 0.06], turn: [-0.3, 0, a] })
      k.ball(CREAM, { at: [x * 1.05, 0.3 + z, 0.17 - z * 0.3], size: 0.024 })
    })
    return k.ball(0xff9d5e, { at: [0, 0.3, 0.1], size: [0.14, 0.14, 0.08] }).ball(SAND, {
      at: [0, 0.03, 0],
      size: [0.33, 0.06, 0.27],
    })
  }
  if (t === 5) {
    // Pearl oyster
    k.ball(TEAL, { at: [0, 0.12, 0], size: [0.36, 0.12, 0.3] })
      .ball(CREAM, { at: [0, 0.18, 0.02], size: [0.3, 0.08, 0.24] })
      .ball(0xffffff, { at: [0, 0.31, 0.06], size: 0.125 })
    for (let i = -3; i <= 3; i++)
      k.ball(i % 2 ? TEAL : 0x7fd0c2, {
        at: [Math.sin(i * 0.3) * 0.27, 0.22 + Math.cos(i * 0.3) * 0.22, -0.2],
        size: [0.075, 0.24, 0.06],
        turn: [-0.3, 0, -i * 0.3],
      })
    return k
  }
  // Coral crown
  k.ball(SAND, { at: [0, 0.06, 0], size: [0.42, 0.1, 0.38] })
  around(6, 0.24, (x, z, _, i) => {
    const h = 0.42 + (i % 3) * 0.12
    k.stem(ROSE, h, 0.055, { at: [x, 0.05, z], turn: [z * 0.7, 0, -x * 0.7] })
      .ball(0xffa7a7, { at: [x * 1.45, h + 0.05, z * 1.45], size: 0.075 })
      .ball(PEACH, { at: [x * 1.7, h * 0.66, z * 1.1], size: 0.055 })
  })
  return k.ring(GOLD, 0.24, 0.035, { at: [0, 0.27, 0], turn: [FLAT, 0, 0] }).ball(0xffffff, {
    at: [0, 0.5, 0],
    size: 0.15,
  })
}

const harvest: Build = (t, k) => {
  const RED = 0xd8443c,
    ORANGE = 0xf08a2c,
    WICKER = 0xc59355
  const pumpkin = (x: number, y: number, z: number, s: number) => {
    around(7, 0.13 * s, (px, pz, _, i) =>
      k.ball(i % 2 ? ORANGE : 0xf79f45, { at: [x + px, y + 0.17 * s, z + pz], size: [0.12 * s, 0.17 * s, 0.12 * s] }),
    )
    k.stem(DARK_LEAF, 0.1 * s, 0.03 * s, { at: [x, y + 0.31 * s, z], turn: [0, 0, 0.25] })
  }
  const apple = (x: number, y: number, z: number, s: number, color = RED) =>
    k
      .ball(color, { at: [x, y + 0.14 * s, z], size: [0.15 * s, 0.14 * s, 0.15 * s] })
      .stem(BARK, 0.08 * s, 0.014 * s, { at: [x, y + 0.25 * s, z] })
      .ball(LEAF, { at: [x + 0.06 * s, y + 0.31 * s, z], size: [0.07 * s, 0.018, 0.035 * s], turn: [0, 0, 0.4] })
  const carrot = (x: number, z: number, h: number) => {
    k.cone(ORANGE, h, 0.085, { at: [x, h / 2, z], turn: [Math.PI, 0, 0] })
    for (const d of [-0.05, 0, 0.05])
      k.ball(LEAF, { at: [x + d, h + 0.08, z], size: [0.025, 0.11, 0.025], turn: [0, 0, -d * 7] })
  }
  if (t === 1) {
    around(3, 0.075, (x, z) => k.ball(0x8a4fa3, { at: [x, 0.085, z], size: 0.085 }))
    return k
      .ball(0xa768bd, { at: [0, 0.2, 0], size: 0.085 })
      .ball(LEAF, { at: [0.05, 0.29, 0], size: [0.1, 0.02, 0.05] })
  }
  if (t === 2) return apple(0, 0, 0, 1.45)
  if (t === 3) {
    carrot(-0.13, 0.04, 0.34)
    carrot(0.13, 0.04, 0.34)
    carrot(0, -0.08, 0.42)
    return k.ring(CREAM, 0.15, 0.025, { at: [0, 0.24, 0], turn: [FLAT, 0, 0] })
  }
  if (t === 4) {
    pumpkin(0, 0, 0, 1.55)
    return k.ball(LEAF, { at: [0.12, 0.5, 0.05], size: [0.13, 0.025, 0.08], turn: [0, 0, -0.3] })
  }
  if (t === 5) {
    // Full basket
    k.turned(WICKER, [
      [0, 0],
      [0.23, 0],
      [0.33, 0.27],
      [0.28, 0.27],
      [0, 0.2],
    ])
    for (const y of [0.08, 0.17, 0.26]) k.ring(0x9b6c38, 0.24 + y * 0.32, 0.022, { at: [0, y, 0], turn: [FLAT, 0, 0] })
    k.ring(0x9b6c38, 0.31, 0.024, { at: [0, 0.3, 0] })
    apple(-0.13, 0.22, 0.1, 0.8)
    apple(0.14, 0.22, 0.1, 0.8, 0x9cc24a)
    pumpkin(0, 0.22, -0.1, 0.75)
    return k
  }
  // Harvest cart
  k.box(BARK, [0.68, 0.06, 0.4], { at: [0, 0.24, 0] })
  for (const z of [-0.2, 0.2]) k.box(0xa9713f, [0.7, 0.15, 0.04], { at: [0, 0.33, z] })
  for (const x of [-0.34, 0.34]) k.box(0xa9713f, [0.04, 0.15, 0.4], { at: [x, 0.33, 0] })
  for (const z of [-0.25, 0.25]) {
    k.ring(BARK, 0.16, 0.03, { at: [-0.12, 0.18, z] }).ball(GOLD, { at: [-0.12, 0.18, z], size: 0.045 })
    k.box(BARK, [0.3, 0.025, 0.02], { at: [-0.12, 0.18, z] }).box(BARK, [0.025, 0.3, 0.02], { at: [-0.12, 0.18, z] })
  }
  k.box(BARK, [0.2, 0.04, 0.04], { at: [0.42, 0.22, 0], turn: [0, 0, -0.3] })
  pumpkin(-0.16, 0.3, 0, 1)
  apple(0.12, 0.32, 0.08, 0.8)
  apple(0.24, 0.32, -0.06, 0.8, 0x9cc24a)
  apple(0.15, 0.44, -0.02, 0.8)
  return k
}

const pottery: Build = (t, k) => {
  const CLAY = 0xc9774c,
    BLUE = 0x4a7fb5,
    GLAZE = 0xf3e6cf
  if (t === 1)
    return k
      .ball(CLAY, { at: [0, 0.1, 0], size: [0.19, 0.11, 0.17] })
      .ball(0xd98b60, { at: [0.05, 0.19, 0.02], size: [0.11, 0.08, 0.1] })
  if (t === 2)
    // Cup
    return k
      .turned(GLAZE, [
        [0, 0],
        [0.12, 0],
        [0.16, 0.06],
        [0.17, 0.27],
        [0.14, 0.27],
        [0.13, 0.22],
        [0, 0.22],
      ])
      .add(new CylinderGeometry(0.172, 0.17, 0.05, 14), BLUE, { at: [0, 0.16, 0] })
      .ring(GLAZE, 0.075, 0.022, { at: [0.2, 0.15, 0] })
  if (t === 3) {
    // Fruit bowl
    k.turned(BLUE, [
      [0, 0],
      [0.14, 0],
      [0.13, 0.05],
      [0.32, 0.22],
      [0.28, 0.22],
      [0, 0.12],
    ]).ring(GLAZE, 0.3, 0.02, { at: [0, 0.22, 0], turn: [FLAT, 0, 0] })
    return k
      .ball(0xf0a63a, { at: [-0.1, 0.24, 0.04], size: 0.1 })
      .ball(0xd8443c, { at: [0.1, 0.24, 0.05], size: 0.1 })
      .ball(0x9cc24a, { at: [0, 0.26, -0.1], size: 0.1 })
  }
  if (t === 4) {
    // Vase with two reeds
    k.turned(CLAY, [
      [0, 0],
      [0.13, 0],
      [0.23, 0.17],
      [0.21, 0.32],
      [0.09, 0.45],
      [0.13, 0.54],
      [0, 0.5],
    ])
      .ring(GLAZE, 0.225, 0.02, { at: [0, 0.2, 0], turn: [FLAT, 0, 0] })
      .ring(BLUE, 0.215, 0.02, { at: [0, 0.29, 0], turn: [FLAT, 0, 0] })
    for (const x of [-0.07, 0.06])
      k.stem(LEAF, 0.24, 0.015, { at: [x, 0.5, 0], turn: [0, 0, -x * 3] }).ball(GOLD, {
        at: [x * 1.8, 0.77, 0],
        size: [0.04, 0.09, 0.04],
      })
    return k
  }
  if (t === 5) {
    // Teapot
    k.ball(BLUE, { at: [0, 0.24, 0], size: [0.28, 0.23, 0.26] })
      .stem(BLUE, 0.04, 0.17)
      .ball(GLAZE, { at: [0, 0.43, 0], size: [0.16, 0.05, 0.15] })
      .ball(GOLD, { at: [0, 0.51, 0], size: 0.045 })
      .ring(GLAZE, 0.12, 0.03, { at: [-0.3, 0.27, 0] })
      .stem(BLUE, 0.24, 0.06, { at: [0.33, 0.18, 0], turn: [0, 0, -0.75] })
    around(6, 0.255, (x, z) => k.ball(GLAZE, { at: [x, 0.25, z * 0.95], size: [0.045, 0.045, 0.03] }))
    return k
  }
  // Kiln
  k.stem(0x9aa5a8, 0.08, 0.46)
    .add(new SphereGeometry(0.4, 12, 7, 0, Math.PI * 2, 0, FLAT), CLAY, { at: [0, 0.08, 0], size: [1, 1.25, 1] })
    .stem(0xa65f3b, 0.3, 0.1, { at: [0, 0.52, -0.05] })
    .ring(GLAZE, 0.09, 0.025, { at: [0, 0.82, -0.05], turn: [FLAT, 0, 0] })
    .ball(INK, { at: [0, 0.22, 0.35], size: [0.17, 0.17, 0.07] })
    .ball(0xff8a2a, { at: [0, 0.17, 0.4], size: [0.11, 0.1, 0.05] })
    .ball(0xffd24a, { at: [0, 0.14, 0.44], size: [0.06, 0.06, 0.03] })
  around(5, 0.41, (x, z, a) =>
    k.box(0xdc9168, [0.04, 0.07, 0.15], { at: [x * 0.97, 0.28, z * 0.97], turn: [0, -a, 0] }),
  )
  return k.turned(
    BLUE,
    [
      [0, 0],
      [0.07, 0],
      [0.1, 0.09],
      [0.05, 0.17],
      [0.07, 0.2],
    ],
    { at: [0.36, 0.08, 0.28] },
  )
}

const waymark: Build = (t, k) => {
  const RED = 0xd9553f,
    TEAL = 0x3f9a94,
    WOOD = 0xb98452
  if (t === 1)
    return k
      .stem(WOOD, 0.3, 0.06, { turn: [0, 0, 0.12] })
      .ring(RED, 0.055, 0.022, { at: [-0.02, 0.22, 0], turn: [FLAT, 0, 0] })
  if (t === 2)
    return k
      .stem(WOOD, 0.58, 0.03)
      .add(new CylinderGeometry(0.17, 0.17, 0.03, 3), RED, { at: [0.12, 0.47, 0], turn: [FLAT, FLAT, 0] })
      .ball(GOLD, { at: [0, 0.6, 0], size: 0.045 })
  if (t === 3)
    // Signpost
    return k
      .stem(WOOD, 0.66, 0.05)
      .box(CREAM, [0.42, 0.12, 0.05], { at: [0.08, 0.52, 0.05], turn: [0, 0.2, 0.05] })
      .box(TEAL, [0.38, 0.12, 0.05], { at: [-0.07, 0.35, 0.05], turn: [0, -0.2, -0.05] })
      .ball(LEAF, { at: [0.1, 0.05, 0.08], size: [0.11, 0.07, 0.09] })
      .rock(0x9aa5a8, { at: [-0.12, 0.05, 0.05], size: 0.08 })
  if (t === 4) {
    // Compass, tilted towards the player
    const tilt = 0.75
    const up = (x: number, y: number, z: number) =>
      [x, 0.27 + y * Math.cos(tilt) - z * Math.sin(tilt), y * Math.sin(tilt) + z * Math.cos(tilt)] as const
    k.add(new CylinderGeometry(0.32, 0.32, 0.1, 20), GOLD, { at: up(0, 0, 0), turn: [tilt, 0, 0] })
      .add(new CylinderGeometry(0.27, 0.27, 0.02, 20), CREAM, { at: up(0, 0.06, 0), turn: [tilt, 0, 0] })
      .box(RED, [0.06, 0.025, 0.2], { at: up(0, 0.08, -0.1), turn: [tilt, 0, 0] })
      .box(INK, [0.06, 0.025, 0.2], { at: up(0, 0.08, 0.1), turn: [tilt, 0, 0] })
      .ball(GOLD, { at: up(0, 0.09, 0), size: 0.045 })
      .ring(GOLD, 0.07, 0.02, { at: up(0, 0, -0.39), turn: [tilt + FLAT, 0, 0] })
    return k
  }
  if (t === 5) {
    // Tent
    k.add(new CylinderGeometry(0, 0.46, 0.56, 4), RED, { at: [0, 0.28, 0], turn: [0, Math.PI / 4, 0] })
      .add(new CylinderGeometry(0, 0.2, 0.36, 3), INK, { at: [0, 0.18, 0.2], turn: [-0.42, FLAT * 3, 0] })
      .stem(WOOD, 0.24, 0.02, { at: [0, 0.5, 0] })
      .box(GOLD, [0.16, 0.09, 0.02], { at: [0.08, 0.7, 0] })
    around(4, 0.4, (x, z) => k.ball(CREAM, { at: [x, 0.03, z], size: 0.04 }))
    return k
  }
  // Windmill
  k.stem(0x9aa5a8, 0.07, 0.33)
    .add(new CylinderGeometry(0.17, 0.27, 0.56, 9), CREAM, { at: [0, 0.35, 0] })
    .cone(TEAL, 0.24, 0.24, { at: [0, 0.75, 0] })
    .box(BARK, [0.13, 0.2, 0.05], { at: [0, 0.17, 0.24] })
    .ball(GOLD, { at: [0, 0.4, 0.21], size: 0.045 })
  for (let i = 0; i < 4; i++) {
    const a = i * FLAT + 0.45
    k.box(WOOD, [0.44, 0.03, 0.02], { at: [Math.cos(a) * 0.22, 0.62 + Math.sin(a) * 0.22, 0.27], turn: [0, 0, a] })
    k.box(i % 2 ? CREAM : RED, [0.28, 0.12, 0.015], {
      at: [Math.cos(a) * 0.29 - Math.sin(a) * 0.06, 0.62 + Math.sin(a) * 0.29 + Math.cos(a) * 0.06, 0.265],
      turn: [0, 0, a],
    })
  }
  return k.ball(GOLD, { at: [0, 0.62, 0.29], size: 0.05 })
}

const crystal: Build = (t, k) => {
  const ICE = 0xa6e0f5,
    BLUE = 0x5fa8ea,
    VIOLET = 0xb48af0,
    PINK = 0xf5a3d3
  /** A six-sided point. */
  const point = (x: number, z: number, h: number, r: number, color: number, lean = 1.1) => {
    const turn = [z * lean, 0, -x * lean] as const
    k.add(new CylinderGeometry(r, r * 0.8, h * 0.72, 6), color, { at: [x, h * 0.36, z], turn })
    k.add(new CylinderGeometry(0, r, h * 0.28, 6), color, {
      at: [
        x + Math.sin(x * lean) * h * 0.5,
        h * 0.36 + Math.cos(x * lean) * Math.cos(z * lean) * h * 0.5,
        z + Math.sin(z * lean) * h * 0.5,
      ],
      turn,
    })
  }
  if (t === 1)
    return k.add(new OctahedronGeometry(0.15), ICE, { at: [0, 0.13, 0], size: [1.1, 0.8, 0.9], turn: [0.3, 0.4, 0.3] })
  if (t === 2) {
    point(0, 0, 0.5, 0.12, BLUE)
    return k
  }
  if (t === 3) {
    point(0, -0.05, 0.56, 0.12, BLUE)
    point(0.18, 0.08, 0.36, 0.09, ICE)
    point(-0.18, 0.08, 0.4, 0.09, VIOLET)
    return k
  }
  if (t === 4) {
    // Geode: half a rock, sparkling inside
    k.ball(0x6f7884, { at: [0, 0.27, -0.06], size: [0.36, 0.31, 0.24] })
      .ball(0xe6ddf7, { at: [0, 0.28, 0.07], size: [0.29, 0.24, 0.13] })
      .ball(0x7a52c7, { at: [0, 0.28, 0.12], size: [0.23, 0.18, 0.11] })
    around(7, 0.13, (x, z, a, i) =>
      k.cone(i % 2 ? VIOLET : PINK, 0.15, 0.05, { at: [x, 0.28 + z * 0.8, 0.23], turn: [FLAT * 0.8, 0, a] }),
    )
    return k.cone(CREAM, 0.17, 0.055, { at: [0, 0.28, 0.27], turn: [FLAT, 0, 0] })
  }
  if (t === 5) {
    // Prism spire
    point(0, 0, 0.98, 0.17, VIOLET)
    around(5, 0.22, (x, z, _, i) => point(x, z, 0.34 + (i % 3) * 0.12, 0.085, [BLUE, ICE, PINK][i % 3]!))
    return k
  }
  // Crystal heart, floating over a ring of points
  around(6, 0.32, (x, z, _, i) => point(x, z, 0.26 + (i % 2) * 0.1, 0.075, i % 2 ? ICE : BLUE, 1.6))
  for (const x of [-1, 1])
    k.add(new OctahedronGeometry(0.21), x < 0 ? PINK : 0xf07fbd, {
      at: [x * 0.12, 0.72, 0],
      size: [0.95, 1, 0.75],
      turn: [0, 0, x * 0.5],
    })
  return k
    .add(new CylinderGeometry(0.27, 0, 0.34, 6), 0xf28fc6, { at: [0, 0.51, 0], size: [1, 1, 0.6] })
    .ring(GOLD, 0.38, 0.018, { at: [0, 0.58, 0], turn: [1.3, 0.2, 0] })
}

const honey: Build = (t, k) => {
  const AMBER = 0xf5a623,
    DEEP = 0xd97f12,
    STRAW = 0xe5bd62
  const bee = (x: number, y: number, z: number, s: number) => {
    k.ball(GOLD, { at: [x, y, z], size: [0.2 * s, 0.16 * s, 0.16 * s] })
    for (const d of [-0.07, 0.05]) k.ring(INK, 0.145 * s, 0.026 * s, { at: [x + d * s, y, z], turn: [0, FLAT, 0] })
    k.ball(INK, { at: [x + 0.19 * s, y + 0.02 * s, z], size: 0.09 * s })
    for (const d of [-1, 1])
      k.ball(0xe8f6ff, {
        at: [x - 0.02 * s, y + 0.18 * s, z + d * 0.1 * s],
        size: [0.09 * s, 0.025 * s, 0.14 * s],
        turn: [d * -0.6, 0, 0],
      }).ball(0xffffff, { at: [x + 0.25 * s, y + 0.05 * s, z + d * 0.045 * s], size: 0.025 * s })
  }
  const cell = (x: number, y: number, r: number, full: boolean) =>
    k
      .add(new CylinderGeometry(r, r, 0.14, 6), DEEP, { at: [x, y, 0], turn: [FLAT, 0, 0] })
      .add(new CylinderGeometry(r * 0.76, r * 0.76, 0.15, 6), full ? 0xffc94a : 0x9a5a10, {
        at: [x, y, 0.005],
        turn: [FLAT, 0, 0],
      })
  if (t === 1)
    return k.ball(AMBER, { at: [0, 0.12, 0], size: [0.13, 0.12, 0.13] }).cone(AMBER, 0.17, 0.095, { at: [0, 0.27, 0] })
  if (t === 2) {
    bee(-0.02, 0.24, 0, 1.25)
    return k
  }
  if (t === 3) {
    cell(0, 0.36, 0.13, true)
    for (let i = 0; i < 6; i++)
      cell(
        Math.sin((i * Math.PI) / 3 + FLAT) * 0.225,
        0.36 + Math.cos((i * Math.PI) / 3 + FLAT) * 0.225,
        0.13,
        i % 3 !== 1,
      )
    return k
  }
  if (t === 4)
    // Honey jar and dipper
    return k
      .turned(AMBER, [
        [0, 0],
        [0.22, 0],
        [0.27, 0.08],
        [0.27, 0.3],
        [0.19, 0.4],
        [0.19, 0.44],
        [0, 0.44],
      ])
      .add(new CylinderGeometry(0.275, 0.275, 0.13, 14), CREAM, { at: [0, 0.19, 0] })
      .ball(DEEP, { at: [0, 0.19, 0.27], size: [0.06, 0.05, 0.02] })
      .add(new CylinderGeometry(0.22, 0.24, 0.07, 14), 0xd9553f, { at: [0, 0.47, 0] })
      .stem(BARK, 0.34, 0.025, { at: [0.33, 0.1, 0.1], turn: [0, 0, 0.35] })
      .ball(DEEP, { at: [0.39, 0.09, 0.1], size: [0.075, 0.09, 0.075] })
  const skep = (x: number, y: number, z: number, s: number) => {
    for (let i = 0; i < 5; i++)
      k.ring(i % 2 ? 0xd3a548 : STRAW, [0.25, 0.26, 0.23, 0.17, 0.08][i]! * s, 0.075 * s, {
        at: [x, y + (0.07 + i * 0.11) * s, z],
        turn: [FLAT, 0, 0],
      })
    k.ball(STRAW, { at: [x, y + 0.27 * s, z], size: [0.24 * s, 0.27 * s, 0.24 * s] })
    k.ball(INK, { at: [x, y + 0.13 * s, z + 0.3 * s], size: [0.08 * s, 0.09 * s, 0.04 * s] })
  }
  if (t === 5) {
    skep(0, 0.05, 0, 1.08)
    k.stem(BARK, 0.06, 0.38)
    bee(0.28, 0.46, 0.22, 0.5)
    return k
  }
  // Bee palace
  k.stem(BARK, 0.07, 0.46)
  skep(0, 0.07, -0.06, 1.12)
  skep(-0.29, 0.06, 0.18, 0.55)
  skep(0.29, 0.06, 0.18, 0.55)
  around(5, 0.09, (x, z) => k.cone(GOLD, 0.13, 0.035, { at: [x, 0.79, z - 0.06] }))
  k.ring(GOLD, 0.09, 0.028, { at: [0, 0.73, -0.06], turn: [FLAT, 0, 0] })
  bee(0.3, 0.6, 0.12, 0.45)
  bee(-0.34, 0.52, 0.12, 0.4)
  return k
}

export const NATIVES: Record<number, Build> = {
  [FAMILY.shell]: shell,
  [FAMILY.harvest]: harvest,
  [FAMILY.pottery]: pottery,
  [FAMILY.waymark]: waymark,
  [FAMILY.crystal]: crystal,
  [FAMILY.honey]: honey,
}
