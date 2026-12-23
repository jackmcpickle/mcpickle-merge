/** Draws the island and plays engine events back as animation. Holds no game rules. */
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  AmbientLight,
  CanvasTexture,
  BufferGeometry,
  Color,
  DirectionalLight,
  DynamicDrawUsage,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  RingGeometry,
  Scene,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { CELLS, FAMILY, W, familyOf, tierOf, type GameEvent, type View } from './engine.ts'
import { boardCamera, cellPos, frameBoard } from './camera.ts'
import { brambleGeometry, fogGeometry, itemGeometry, materialFor, matte, softCloud } from './models.ts'
import { World, lookOf } from './world.ts'

const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches
const SPARKS = 160
const MOTES = 90
interface Tween {
  t: number
  len: number
  step(p: number): void
  done?: () => void
}
interface Mote {
  t: number
  len: number
  from: Vector3
  to: Vector3
  size: number
}
interface Spark {
  life: number
  pos: Vector3
  vel: Vector3
}
const ease = (p: number) => 1 - (1 - p) ** 3
const spring = (p: number) => 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2

/** A tile with rounded corners. */
function tileGeometry() {
  const h = 0.475
  const c = 0.13
  const s = new Shape()
  s.moveTo(-h + c, -h)
  s.lineTo(h - c, -h).quadraticCurveTo(h, -h, h, -h + c)
  s.lineTo(h, h - c).quadraticCurveTo(h, h, h - c, h)
  s.lineTo(-h + c, h).quadraticCurveTo(-h, h, -h, h - c)
  s.lineTo(-h, -h + c).quadraticCurveTo(-h, -h, -h + c, -h)
  return new ShapeGeometry(s, 5).rotateX(-Math.PI / 2)
}
function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  fade.addColorStop(0, 'rgba(255,255,255,1)')
  fade.addColorStop(0.35, 'rgba(255,255,255,0.35)')
  fade.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = fade
  g.fillRect(0, 0, 64, 64)
  return new CanvasTexture(c)
}

export class Board {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = boardCamera()
  private items: (Mesh | null)[] = Array.from({ length: CELLS }, () => null)
  private shown = new Uint32Array(CELLS)
  private fogScale = new Float32Array(CELLS)
  /** The most fog seen on each tile, to show how far it has thinned. */
  private fogFull = new Uint32Array(CELLS)
  private fog: InstancedMesh
  private tiles: InstancedMesh
  private brambles: InstancedMesh
  private thorns = new Uint32Array(CELLS)
  private ripe = new Uint8Array(CELLS)
  private lure = 0
  private sparkMesh: InstancedMesh
  private sparks: Spark[] = Array.from({ length: SPARKS }, () => ({ life: 0, pos: new Vector3(), vel: new Vector3() }))
  private nextSpark = 0
  private tweens: Tween[] = []
  private cursor: Mesh
  private hint: Group = new Group()
  private hintLeft = 0
  private ray = new Raycaster()
  private ground = new Plane(new Vector3(0, 1, 0), 0)
  private m = new Matrix4()
  private time = 0
  private world: World
  private island = 1
  private glow: InstancedMesh
  private motes: Mote[] = Array.from({ length: MOTES }, () => ({
    t: 1,
    len: 1,
    from: new Vector3(),
    to: new Vector3(),
    size: 0,
  }))
  private nextMote = 0
  private facing = new Quaternion()
  private waves: Mesh[] = []
  private kick = 0
  private slowFrames = 0
  private detail = 2

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.02
    this.scene.add(new AmbientLight(0xffffff, 0.55))
    this.world = new World(this.scene)
    this.tiles = new InstancedMesh(tileGeometry(), new MeshStandardMaterial({ roughness: 1 }), CELLS)
    this.tiles.receiveShadow = true
    this.fog = new InstancedMesh(fogGeometry(), softCloud, CELLS)
    this.fog.instanceMatrix.setUsage(DynamicDrawUsage)
    this.fog.frustumCulled = false
    this.brambles = new InstancedMesh(brambleGeometry(), matte, CELLS)
    this.brambles.castShadow = true
    this.brambles.frustumCulled = false
    this.sparkMesh = new InstancedMesh(
      new IcosahedronGeometry(0.06),
      new MeshBasicMaterial({ color: 0xffe28a }),
      SPARKS,
    )
    this.sparkMesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.sparkMesh.frustumCulled = false
    this.glow = new InstancedMesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({
        map: glowTexture(),
        color: 0x9a6418,
        blending: AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
      CELLS + MOTES,
    )
    this.glow.instanceMatrix.setUsage(DynamicDrawUsage)
    this.glow.frustumCulled = false
    this.glow.renderOrder = 3
    const ring = (color: number) => {
      const r = new Mesh(
        new RingGeometry(0.4, 0.48, 32).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({ color, depthTest: false, transparent: true }),
      )
      r.renderOrder = 2
      return r
    }
    this.cursor = ring(0xffffff)
    this.cursor.visible = false
    this.hint.add(ring(0xffb02e), ring(0xffb02e))
    this.hint.visible = false
    for (let i = 0; i < 6; i++) {
      const w = ring(0xfff0b8)
      w.visible = false
      this.waves.push(w)
    }
    this.scene.add(
      ...this.waves,
      this.glow,
      this.brambles,
      this.tiles,
      this.fog,
      this.sparkMesh,
      this.cursor,
      this.hint,
    )
    addEventListener('resize', () => this.resize())
    this.resize()
  }

  private resize() {
    const w = innerWidth,
      h = innerHeight
    this.renderer.setSize(w, h, false)
    frameBoard(this.camera, w, h)
    this.facing.copy(this.camera.quaternion)
  }

  private point(x: number, y: number) {
    this.ray.setFromCamera(new Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera)
    return this.ray.ray.intersectPlane(this.ground, new Vector3())
  }
  /** The cell under a screen point, or -1. */
  pick(x: number, y: number) {
    const p = this.point(x, y)
    if (!p) return -1
    const cx = Math.round(p.x) + 4,
      cz = Math.round(p.z) + 4
    return cx < 0 || cx >= W || cz < 0 || cz >= W ? -1 : cz * W + cx
  }
  screen(cell: number) {
    const p = cellPos(cell).setY(0.7).project(this.camera)
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight }
  }
  /** Items of this kind hop while the player holds one. Zero for none. */
  attract(item: number) {
    this.lure = item
  }
  drag(cell: number, x: number, y: number) {
    const mesh = this.items[cell],
      p = this.point(x, y)
    if (mesh && p) mesh.position.set(p.x, 0.45, p.z)
  }
  settle(cell: number) {
    const mesh = this.items[cell]
    if (!mesh) return
    const from = mesh.position.clone(),
      to = cellPos(cell)
    this.tween(0.18, 0, p => mesh.position.lerpVectors(from, to, ease(p)))
  }
  setCursor(cell: number, held = false) {
    this.cursor.visible = cell >= 0
    if (cell >= 0) this.cursor.position.copy(cellPos(cell)).setY(0.02)
    ;(this.cursor.material as MeshBasicMaterial).color.set(held ? 0xffc23d : 0xffffff)
  }
  showHint(from: number, to: number) {
    this.hint.children[0]!.position.copy(cellPos(from)).setY(0.02)
    this.hint.children[1]!.position.copy(cellPos(to)).setY(0.02)
    this.hint.visible = true
    this.hintLeft = 4
  }

  private tween(len: number, delay: number, step: (p: number) => void, done?: () => void) {
    this.tweens.push({ t: -delay, len: STILL ? 0.001 : len, step, ...(done ? { done } : {}) })
  }
  private burst(cell: number, n: number) {
    if (STILL) return
    for (let i = 0; i < n; i++) {
      const s = this.sparks[this.nextSpark++ % SPARKS]!
      s.life = 0.5 + Math.random() * 0.4
      s.pos.copy(cellPos(cell)).setY(0.4)
      s.vel.set((Math.random() - 0.5) * 3.4, 2 + Math.random() * 2.6, (Math.random() - 0.5) * 3.4)
    }
  }
  /** A flash and a widening ring where a merge lands. */
  private shock(cell: number, group: number) {
    if (STILL) return
    const wave = this.waves.shift()!
    this.waves.push(wave)
    wave.visible = true
    wave.position.copy(cellPos(cell)).setY(0.04)
    const size = 1.6 + group * 0.35
    this.tween(
      0.5,
      0,
      p => {
        wave.scale.setScalar(0.5 + ease(p) * size)
        ;(wave.material as MeshBasicMaterial).opacity = 1 - p
      },
      () => (wave.visible = false),
    )
    this.kick = Math.min(1, this.kick + group * 0.07)
  }
  /** Light leaves a merge and flies to the fog it burns. */
  private stream(from: number, to: number, n: number, delay: number) {
    if (STILL) return
    for (let i = 0; i < n; i++) {
      const m = this.motes[this.nextMote++ % MOTES]!
      m.t = -delay - i * 0.05
      m.len = 0.5 + Math.random() * 0.2
      m.from.copy(cellPos(from)).setY(0.4)
      m.to.copy(cellPos(to)).add(new Vector3((Math.random() - 0.5) * 0.5, 0.15, (Math.random() - 0.5) * 0.5))
      m.size = 0.45 + Math.random() * 0.3
    }
  }
  private nearestFog(cell: number) {
    const here = cellPos(cell)
    let best = -1
    let near = Infinity
    for (let i = 0; i < CELLS; i++) {
      const d = this.fogScale[i]! > 0 ? cellPos(i).distanceToSquared(here) : Infinity
      if (d < near) [best, near] = [i, d]
    }
    return best
  }
  private make(item: number, at: Vector3) {
    const mesh = new Mesh<BufferGeometry>(itemGeometry(item), materialFor(item))
    mesh.castShadow = true
    mesh.position.copy(at)
    mesh.rotation.y = 0.25
    this.scene.add(mesh)
    return mesh
  }
  private put(cell: number, item: number, delay: number, from?: Vector3) {
    const old = this.items[cell]
    if (old) this.scene.remove(old)
    const to = cellPos(cell),
      start = from ?? to
    const mesh = this.make(item, start)
    this.items[cell] = mesh
    this.shown[cell] = item
    mesh.scale.setScalar(0.001)
    this.tween(from ? 0.42 : 0.34, delay, p => {
      mesh.scale.setScalar(Math.max(0.001, spring(p)))
      if (from) {
        mesh.position.lerpVectors(start, to, ease(p))
        mesh.position.y += Math.sin(p * Math.PI) * 1.2
      }
    })
  }

  /** Plays events in order. Each merge in a cascade waits for the one before it. */
  play(events: readonly GameEvent[]) {
    let delay = 0
    let source = -1
    for (const e of events) {
      if (e.kind === 'light') {
        source = e.cell
        const to = this.nearestFog(e.cell)
        if (to >= 0) this.stream(e.cell, to, Math.min(9, 2 + Math.floor(Math.sqrt(e.amount))), delay)
      }
      if (e.kind === 'moved') {
        const a = this.items[e.from] ?? null,
          b = this.items[e.to] ?? null
        this.items[e.to] = a
        this.items[e.from] = b
        const s = this.shown[e.from]!
        this.shown[e.from] = this.shown[e.to]!
        this.shown[e.to] = s
        this.settle(e.to)
        this.settle(e.from)
      } else if (e.kind === 'used') {
        const mesh = this.items[e.cell]
        this.items[e.cell] = null
        this.shown[e.cell] = 0
        if (!mesh) continue
        const from = mesh.position.clone(),
          to = e.into < CELLS ? cellPos(e.into).setY(0.3) : from.clone().setY(3)
        this.tween(
          0.2,
          delay,
          p => {
            mesh.position.lerpVectors(from, to, p * p)
            mesh.scale.setScalar(1 - p * 0.6)
          },
          () => this.scene.remove(mesh),
        )
      } else if (e.kind === 'merged') {
        const at = delay + 0.17
        const old = this.items[e.cell]
        this.items[e.cell] = null
        if (old)
          this.tween(
            0.17,
            delay,
            () => {},
            () => this.scene.remove(old),
          )
        this.put(e.cell, e.item, at)
        this.tween(
          0.01,
          at,
          () => {},
          () => {
            this.burst(e.cell, 8 + e.group * 3)
            this.shock(e.cell, e.group)
          },
        )
        delay += 0.28
      } else if (e.kind === 'spawned') {
        this.put(e.cell, e.item, delay, e.source <= 2 || e.source === 7 ? new Vector3(0, 0, 5.4) : undefined)
      } else if (e.kind === 'harvest' || e.kind === 'opened') {
        this.burst(e.cell, 18)
      } else if (e.kind === 'bramble') {
        this.burst(e.cell, 10)
      } else if (e.kind === 'cleared') {
        const start = this.fogScale[e.cell]!
        if (source >= 0) this.stream(source, e.cell, 3, delay)
        this.fogScale[e.cell] = -start
        this.tween(
          0.6,
          delay + 0.35,
          p => {
            this.fogScale[e.cell] = -start * (1 - p)
          },
          () => {
            this.fogScale[e.cell] = 0
            this.burst(e.cell, 6)
          },
        )
      }
    }
  }

  ripen(view: View) {
    for (let i = 0; i < CELLS; i++) this.ripe[i] = view.isRipe(i) ? 1 : 0
  }

  /** Makes the picture match the engine exactly, whatever the animations did. */
  sync(view: View) {
    const { items, fog } = view
    if (view.island !== this.island || !this.tiles.instanceColor) {
      this.island = view.island
      this.fogFull.fill(0)
      this.world.show(view.island)
      const [a, b] = lookOf(view.island).tiles
      const ca = new Color(a)
      const cb = new Color(b)
      for (let i = 0; i < CELLS; i++) {
        const p = cellPos(i)
        this.tiles.setMatrixAt(i, this.m.makeTranslation(p.x, -0.1, p.z))
        this.tiles.setColorAt(i, ((i % W) + Math.floor(i / W)) % 2 ? ca : cb)
      }
      this.tiles.instanceColor!.needsUpdate = true
      this.tiles.computeBoundingSphere()
    }
    this.thorns.set(view.thorns)
    this.ripen(view)
    for (let i = 0; i < CELLS; i++) {
      const item = items[i]!
      if (item !== this.shown[i]) {
        const old = this.items[i]
        if (old) this.scene.remove(old)
        this.items[i] = null
        this.shown[i] = item
        if (item) this.items[i] = this.make(item, cellPos(i))
      }
      this.fogFull[i] = Math.max(this.fogFull[i]!, fog[i]!)
      if (fog[i]! > 0) this.thin(i, 0.62 + 0.38 * (fog[i]! / this.fogFull[i]!))
      else if (this.fogScale[i]! > 0) this.fogScale[i] = 0
    }
  }

  /** Fog shrinks as light soaks into it. */
  private thin(cell: number, to: number) {
    const from = this.fogScale[cell]!
    if (from <= 0) this.fogScale[cell] = to
    else if (from - to > 0.01)
      this.tween(0.4, 0.35, p => {
        if (this.fogScale[cell]! > 0) this.fogScale[cell] = from + (to - from) * ease(p)
      })
  }
  /** Bursts sweep across a finished island. */
  celebrate() {
    for (let i = 0; i < 34; i++) {
      const cell = Math.floor(Math.random() * CELLS)
      this.tween(
        0.01,
        0.3 + i * 0.085,
        () => {},
        () => {
          this.burst(cell, 10)
          if (i % 3 === 0) this.shock(cell, 2)
        },
      )
    }
    for (const [i, mesh] of this.items.entries()) {
      if (!mesh) continue
      const at = cellPos(i)
      this.tween(0.5, 0.4 + (i % W) * 0.08 + Math.floor(i / W) * 0.05, p => {
        mesh.position.y = at.y + Math.sin(p * Math.PI) * 0.55
      })
    }
  }

  /** Idle life: mosslings breathe, look about and hop; blooms sway; orbs float. */
  private liven(mesh: Mesh, cell: number, item: number) {
    if (STILL) return
    const t = this.time + cell * 1.37
    const kind = familyOf(item)
    const called = this.ripe[cell] || (this.lure > 0 && item === this.lure)
    const resting = this.fogScale[cell]! > 0
    const small = mesh.scale.x < 0.98
    mesh.rotation.z = called ? Math.sin(this.time * 7 + cell) * 0.14 : 0
    if (resting || small) return
    if (kind === FAMILY.creature && tierOf(item) > 1) {
      const beat = t % 5
      const jump = beat < 0.45 ? Math.sin((beat / 0.45) * Math.PI) : 0
      const breath = Math.sin(t * 2.6) * 0.025
      mesh.scale.set(1 - breath - jump * 0.06, 1 + breath + jump * 0.12, 1 - breath - jump * 0.06)
      mesh.rotation.y = 0.25 + Math.sin(t * 0.6) * 0.55
      mesh.rotation.z += jump ? Math.sin(beat * 14) * 0.05 : 0
    } else if (kind === FAMILY.flower || kind === FAMILY.shroom) mesh.rotation.z += Math.sin(t * 1.4) * 0.035
    else if (kind === FAMILY.orb) mesh.rotation.y = t * 0.5
  }

  /** Slow devices get fewer pixels, then no shadows. One slow frame alone changes nothing. */
  private keepPace(dt: number) {
    this.slowFrames = dt > 0.045 ? this.slowFrames + 1 : 0
    if (this.slowFrames < 10 || this.detail === 0) return
    this.slowFrames = 0
    this.detail--
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.detail ? 1 : 0.6))
    if (this.detail === 0) this.world.dropShadows()
    this.resize()
  }

  frame(dt: number, held: number) {
    this.keepPace(dt)
    this.time += dt
    const live = this.tweens
    this.tweens = []
    for (const w of live) {
      w.t += dt
      if (w.t >= 0) w.step(Math.min(1, w.t / w.len))
      if (w.t >= w.len) w.done?.()
      else this.tweens.push(w)
    }
    this.world.frame(STILL ? 0 : this.time, STILL ? 0 : dt)
    const none = new Vector3()
    const size = new Vector3()
    const spot = new Vector3()
    const turn = new Quaternion()
    const up = new Vector3(0, 1, 0)
    for (let i = 0; i < CELLS; i++) {
      const p = cellPos(i)
      const s = Math.abs(this.fogScale[i]!)
      const drift = STILL ? 0 : Math.sin(this.time * 0.8 + i * 1.7) * 0.05
      turn.setFromAxisAngle(up, i * 2.4)
      this.fog.setMatrixAt(i, this.m.compose(spot.set(p.x + drift, -0.08, p.z), turn, size.setScalar(s * (1 + drift))))
      const b = this.thorns[i] ? 0.75 + this.thorns[i]! * 0.2 : 0
      this.brambles.setMatrixAt(
        i,
        this.m.makeScale(b, b, b).setPosition(p.x, this.fogScale[i]! > 0 ? 0.12 : -0.08, p.z),
      )
      const mesh = this.items[i]
      const item = this.shown[i]!
      const kind = familyOf(item)
      let halo = 0
      if (mesh) {
        mesh.material = materialFor(item, this.fogScale[i]! > 0)
        if (i !== held) this.liven(mesh, i, item)
        if (this.fogScale[i]! > 0) halo = 0
        else if (kind === FAMILY.orb) halo = 0.75 + tierOf(item) * 0.12 + Math.sin(this.time * 2 + i) * 0.06
        else if (this.ripe[i]) halo = 1.25 + Math.sin(this.time * 4) * 0.15
        else if (tierOf(item) >= 7) halo = 0.9
        halo *= Math.min(1, mesh.scale.x)
        spot.copy(mesh.position).y += 0.42
      }
      this.glow.setMatrixAt(i, this.m.compose(halo ? spot : none, this.facing, size.setScalar(halo)))
    }
    for (const [i, m] of this.motes.entries()) {
      m.t += dt
      const k = Math.min(1, m.t / m.len)
      const flying = m.t > 0 && k < 1
      spot.lerpVectors(m.from, m.to, k * k).y += Math.sin(Math.max(0, k) * Math.PI) * 1.3
      this.glow.setMatrixAt(CELLS + i, this.m.compose(spot, this.facing, size.setScalar(flying ? m.size : 0)))
    }
    this.glow.instanceMatrix.needsUpdate = true
    this.fog.instanceMatrix.needsUpdate = true
    this.brambles.instanceMatrix.needsUpdate = true
    for (const [i, s] of this.sparks.entries()) {
      s.life -= dt
      const k = Math.max(0, s.life)
      s.vel.y -= 9 * dt
      s.pos.addScaledVector(s.vel, dt)
      this.sparkMesh.setMatrixAt(i, this.m.makeScale(k, k, k).setPosition(s.pos))
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true
    if (this.hint.visible) {
      this.hintLeft -= dt
      const pulse = 1 + (STILL ? 0 : Math.sin(this.time * 7) * 0.12)
      for (const c of this.hint.children) c.scale.setScalar(pulse)
      if (this.hintLeft <= 0) this.hint.visible = false
    }
    if (held >= 0) {
      const mesh = this.items[held]
      if (mesh) mesh.rotation.y += dt * 1.5
    }
    // A big merge nudges the camera.
    this.kick = Math.max(0, this.kick - dt * 3.2)
    const y = this.camera.position.y
    this.camera.position.y = y - this.kick * this.kick * 0.35 * Math.sin(this.time * 32)
    this.renderer.render(this.scene, this.camera)
    // Taps are measured against the steady camera, not the shaken one.
    this.camera.position.y = y
    this.camera.updateMatrixWorld()
  }

  /** Small pictures of items for the order cards and the recipe book. */
  portraits(list: readonly number[], px = 96): Map<number, string> {
    const canvas = document.createElement('canvas')
    const r = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
    r.setSize(px, px, false)
    const s = new Scene(),
      cam = new PerspectiveCamera(28, 1, 0.1, 10)
    const sun = new DirectionalLight(0xfff0d0, 2.6)
    sun.position.set(-2, 4, 3)
    s.add(new AmbientLight(0xffffff, 1.3), sun)
    const out = new Map<number, string>()
    for (const item of list) {
      const mesh = new Mesh(itemGeometry(item), materialFor(item))
      mesh.rotation.y = 0.25
      mesh.geometry.computeBoundingSphere()
      const b = mesh.geometry.boundingSphere!
      cam.position.set(0, b.center.y + b.radius * 1.9, b.radius * 4)
      cam.lookAt(0, b.center.y, 0)
      s.add(mesh)
      r.render(s, cam)
      s.remove(mesh)
      out.set(item, canvas.toDataURL())
    }
    r.dispose()
    r.forceContextLoss()
    return out
  }
}
