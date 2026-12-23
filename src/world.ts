/** Everything around the board: sea, land, props and light. One look per island layout. */
import {
  type BufferGeometry,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Mesh,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Shape,
} from 'three'
import { cloudGeometry, matte, propGeometry, smooth, softCloud, wellGeometry, type Prop } from './models.ts'

interface Look {
  sea: readonly [number, number]
  sand: number
  grass: number
  tiles: readonly [number, number]
  cliff: number
  sun: number
  sky: number
  bounce: number
  props: readonly Prop[]
}
const LOOKS: readonly Look[] = [
  // Meadow Rest: a clear morning.
  {
    sea: [0x2a9db0, 0x8fe0d6],
    sand: 0xf4dfa8,
    grass: 0x7fb350,
    tiles: [0xa9d46c, 0x9bca60],
    cliff: 0xb98a5c,
    sun: 0xfff0cf,
    sky: 0xd8f0ff,
    bounce: 0xb9a468,
    props: ['oak', 'oak', 'tuft', 'daisies', 'rock'],
  },
  // Long Shore: bright and sandy.
  {
    sea: [0x1a8fc4, 0x86e6e4],
    sand: 0xffe9b8,
    grass: 0xdfc07a,
    tiles: [0xfaedc4, 0xf0dca2],
    cliff: 0xd3a868,
    sun: 0xfff6dc,
    sky: 0xdaf4ff,
    bounce: 0xe0b878,
    props: ['palm', 'palm', 'shell', 'rock', 'tuft'],
  },
  // Bramblewick: deep woods.
  {
    sea: [0x23696f, 0x69b5a2],
    sand: 0xc9b98a,
    grass: 0x4f8148,
    tiles: [0x7eab5c, 0x719f53],
    cliff: 0x7b6148,
    sun: 0xffe9b8,
    sky: 0xc3ddd2,
    bounce: 0x6f8a58,
    props: ['pine', 'pine', 'pine', 'log', 'tuft'],
  },
  // Twin Hollows: a lilac evening.
  {
    sea: [0x4a5fa5, 0xc4a8dc],
    sand: 0xe9cfc6,
    grass: 0x7d9a78,
    tiles: [0xa8bf8e, 0x9ab384],
    cliff: 0x96788a,
    sun: 0xffd3b0,
    sky: 0xd6cdf5,
    bounce: 0xa88aa0,
    props: ['willow', 'willow', 'daisies', 'rock', 'tuft'],
  },
  // The Crossroads: autumn.
  {
    sea: [0x2f7f92, 0xa5d6c0],
    sand: 0xeccb8b,
    grass: 0xc08f3e,
    tiles: [0xdcb45c, 0xd1a750],
    cliff: 0x96603c,
    sun: 0xffe0a8,
    sky: 0xf5e6d0,
    bounce: 0xb8854a,
    props: ['maple', 'maple', 'maple', 'log', 'rock'],
  },
  // High Summit: snow.
  {
    sea: [0x2f6fa0, 0xa8dcee],
    sand: 0xc9d3da,
    grass: 0xc3d9e6,
    tiles: [0x9cc3da, 0x8db7d1],
    cliff: 0x8794a3,
    sun: 0xfff4e4,
    sky: 0xe4f2ff,
    bounce: 0xa8bccb,
    props: ['snowpine', 'snowpine', 'crystal', 'rock', 'snowpine'],
  },
]
/** Later rounds revisit the six places in another light. */
const ROUNDS: readonly { tint: number; dim: number }[] = [
  { tint: 0xffffff, dim: 1 },
  { tint: 0xffb48a, dim: 0.86 },
  { tint: 0xffe3ee, dim: 1.02 },
  { tint: 0xdfeaff, dim: 0.97 },
  { tint: 0x9fb2ff, dim: 0.72 },
]
export const lookOf = (island: number) => LOOKS[(island - 1) % LOOKS.length]!

/** Repeatable scatter, so an island looks the same each visit. */
function dice(seed: number) {
  let s = (seed * 16807 + 11) % 2147483647
  return () => (s = (s * 48271) % 2147483647) / 2147483647
}

/** A soft square with a wandering edge. */
function coast(half: number, wobble: number, seed: number) {
  const shape = new Shape()
  const n = 72
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    const c = Math.cos(a)
    const s = Math.sin(a)
    const box = (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** (-1 / 5)
    const r = half * box * (1 + wobble * (Math.sin(a * 3 + seed) * 0.6 + Math.sin(a * 7 + seed * 2) * 0.4))
    if (i) shape.lineTo(c * r, s * r)
    else shape.moveTo(c * r, s * r)
  }
  return shape
}
function slab(shape: Shape, depth: number, bevel: number): BufferGeometry {
  return new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 4,
    curveSegments: 1,
  }).rotateX(-Math.PI / 2)
}

export class World {
  private scene: Scene
  private land: Group | null = null
  private clouds: { mesh: Mesh; speed: number }[] = []
  private island = 0
  private sun = new DirectionalLight(0xffffff, 3)
  private sky = new HemisphereLight(0xffffff, 0xffffff, 1.5)
  private sea: ShaderMaterial

  constructor(scene: Scene) {
    this.scene = scene
    const { sun } = this
    sun.position.set(-6, 11, 6)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 })
    sun.shadow.normalBias = 0.04
    sun.shadow.radius = 5
    this.sea = new ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        deep: { value: new Color() },
        shallow: { value: new Color() },
        light: { value: new Color() },
      },
      vertexShader:
        'varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec2 p;
        uniform float time;
        uniform vec3 deep, shallow, light;
        float hash(vec2 q) { return fract(sin(dot(q, vec2(41.3, 289.1))) * 43758.5); }
        float noise(vec2 q) {
          vec2 i = floor(q), f = fract(q);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          vec2 a = abs(p);
          // Distance from a rounded square about the size of the island.
          float d = pow(pow(a.x, 5.0) + pow(a.y, 5.0), 0.2) - 6.7;
          float n = noise(p * 0.7 + time * 0.12) + 0.5 * noise(p * 1.7 - time * 0.18);
          vec3 c = mix(shallow, deep, smoothstep(-0.2, 7.0, d + n));
          c += light * 0.07 * smoothstep(0.95, 1.25, n);
          float wave = sin(d * 3.6 - time * 1.1 + n * 2.6);
          float foam = smoothstep(0.86, 1.0, wave) * smoothstep(3.4, 0.2, d);
          foam = max(foam, smoothstep(0.42, 0.18, d + n * 0.22 + sin(time * 0.9) * 0.06));
          float glint = step(0.986, noise(p * 5.0 + time * 0.5)) * step(0.4, noise(p * 0.5 - time * 0.2));
          c = mix(c, vec3(1.0), clamp(foam * 0.75 + glint * 0.55, 0.0, 1.0));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    })
    const water = new Mesh(new PlaneGeometry(120, 120).rotateX(-Math.PI / 2), this.sea)
    water.position.y = -1
    scene.add(sun, this.sky, water)
    const cloud = cloudGeometry()
    for (let i = 0; i < 5; i++) {
      const mesh = new Mesh(cloud, softCloud)
      mesh.position.set(-16 + i * 8, -0.4, [-9.5, 9.8, -11, 11.5, -8.6][i])
      mesh.scale.setScalar(0.8 + (i % 3) * 0.35)
      this.clouds.push({ mesh, speed: 0.16 + i * 0.04 })
      scene.add(mesh)
    }
  }

  show(island: number) {
    if (island === this.island) return
    this.island = island
    const look = lookOf(island)
    const round = ROUNDS[Math.floor((island - 1) / LOOKS.length) % ROUNDS.length]!
    const tint = new Color(round.tint)
    this.sun.color.set(look.sun).multiply(tint)
    this.sun.intensity = 3 * round.dim
    this.sky.color.set(look.sky).multiply(tint)
    this.sky.groundColor.set(look.bounce)
    this.sky.intensity = 1.55 * round.dim
    this.sea.uniforms.deep!.value.set(look.sea[0]).multiply(tint).multiplyScalar(round.dim)
    this.sea.uniforms.shallow!.value.set(look.sea[1]).multiply(tint).multiplyScalar(round.dim)
    this.sea.uniforms.light!.value.set(look.sun)

    if (this.land) this.scene.remove(this.land)
    const land = new Group()
    const layer = (half: number, y: number, depth: number, bevel: number, color: number) => {
      const material = smooth.clone()
      material.vertexColors = false
      material.color.set(color)
      const mesh = new Mesh(slab(coast(half, 0.022, island * 1.7), depth, bevel), material)
      mesh.position.y = y
      mesh.receiveShadow = true
      land.add(mesh)
    }
    layer(6.25, -1.35, 0.35, 0.3, look.sand)
    layer(5.55, -1, 0.55, 0.12, look.cliff)
    layer(5.6, -0.42, 0.14, 0.13, look.grass)

    const rnd = dice(island)
    const put = (prop: Prop, x: number, z: number, y: number, s: number) => {
      const mesh = new Mesh(propGeometry(prop), prop === 'rock' || prop === 'crystal' ? matte : smooth)
      mesh.position.set(x, y, z)
      mesh.scale.setScalar(s)
      mesh.rotation.y = rnd() * 6.3
      mesh.castShadow = true
      mesh.receiveShadow = true
      land.add(mesh)
    }
    // Tall props stay behind and beside the board so they never hide a tile.
    for (let i = 0; i < 26; i++) {
      const prop = look.props[Math.floor(rnd() * look.props.length)]!
      const low =
        prop === 'tuft' ||
        prop === 'daisies' ||
        prop === 'rock' ||
        prop === 'shell' ||
        prop === 'log' ||
        prop === 'crystal'
      const side = i % 4
      const along = rnd() * 10.4 - 5.2
      if (side === 0) put(prop, along, -5.25 - rnd() * 0.25, -0.15, low ? 0.8 : 0.85 + rnd() * 0.4)
      else if (side === 3) {
        if (low && Math.abs(along) > 1.3) put(prop, along, 5.2 + rnd() * 0.2, -0.15, 0.75)
      } else if (low || along < 2)
        put(prop, (side === 1 ? -1 : 1) * (5.2 + rnd() * 0.25), along, -0.15, low ? 0.8 : 0.7 + rnd() * 0.25)
    }
    const well = new Mesh(wellGeometry(), smooth)
    well.position.set(0, -0.15, 5.3)
    well.castShadow = true
    land.add(well)
    for (const [x, z, s] of [
      [-13, -13, 1.5],
      [12, -15, 2],
      [15, 8, 1.2],
      [-15, 10, 1.1],
    ] as const) {
      const islet = new Mesh(propGeometry('islet'), smooth)
      islet.position.set(x, -1.05, z)
      islet.scale.setScalar(s)
      land.add(islet)
    }
    this.land = land
    this.scene.add(land)
  }

  dropShadows() {
    this.sun.castShadow = false
  }

  frame(time: number, dt: number) {
    this.sea.uniforms.time!.value = time
    for (const c of this.clouds) {
      c.mesh.position.x += c.speed * dt
      if (c.mesh.position.x > 20) c.mesh.position.x = -20
    }
  }
}
