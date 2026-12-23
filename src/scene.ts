/** Draws the island and plays engine events back as animation. Holds no game rules. */
import {
  AmbientLight,
  BufferGeometry,
  Color,
  DirectionalLight,
  DynamicDrawUsage,
  Fog,
  Group,
  HemisphereLight,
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
  Raycaster,
  RingGeometry,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { CELLS, W, type GameEvent, type View } from './engine.ts'
import { boardCamera, cellPos, frameBoard } from './camera.ts'
import { brambleGeometry, fogGeometry, islandGeometry, itemGeometry, materialFor, matte } from './models.ts'

const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches
const SPARKS = 160
interface Tween {
  t: number
  len: number
  step(p: number): void
  done?: () => void
}
interface Spark {
  life: number
  pos: Vector3
  vel: Vector3
}
const ease = (p: number) => 1 - (1 - p) ** 3
const spring = (p: number) => 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2

export class Board {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = boardCamera()
  private items: (Mesh | null)[] = Array.from({ length: CELLS }, () => null)
  private shown = new Uint32Array(CELLS)
  private fogScale = new Float32Array(CELLS)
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

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    this.scene.background = new Color(0x9fd0d3)
    this.scene.fog = new Fog(0x9fd0d3, 22, 60)
    this.scene.add(new AmbientLight(0xffffff, 0.7), new HemisphereLight(0xdff3ff, 0xb59a6a, 1.3))
    const sun = new DirectionalLight(0xfff0d0, 2.6)
    sun.position.set(-6, 11, 5)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 })
    sun.shadow.normalBias = 0.03
    this.scene.add(sun)
    const land = new Mesh(islandGeometry(), matte)
    land.receiveShadow = true
    this.scene.add(land)

    this.tiles = new InstancedMesh(
      new PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2),
      new MeshStandardMaterial({ roughness: 1 }),
      CELLS,
    )
    this.tiles.receiveShadow = true
    const a = new Color(0x9cc46b),
      b = new Color(0x8fb961)
    for (let i = 0; i < CELLS; i++) {
      const p = cellPos(i)
      this.tiles.setMatrixAt(i, this.m.makeTranslation(p.x, -0.1, p.z))
      this.tiles.setColorAt(i, ((i % W) + Math.floor(i / W)) % 2 ? a : b)
    }
    this.fog = new InstancedMesh(
      fogGeometry(),
      new MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, opacity: 0.93 }),
      CELLS,
    )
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
    this.scene.add(this.brambles, this.tiles, this.fog, this.sparkMesh, this.cursor, this.hint)
    addEventListener('resize', () => this.resize())
    this.resize()
  }

  private resize() {
    const w = innerWidth,
      h = innerHeight
    this.renderer.setSize(w, h, false)
    const d = frameBoard(this.camera, w, h)
    const fog = this.scene.fog as Fog
    fog.near = d * 1.05
    fog.far = d * 2.2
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
    for (const e of events) {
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
          () => this.burst(e.cell, 8 + e.group * 3),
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
        this.fogScale[e.cell] = -start
        this.tween(
          0.5,
          delay,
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
      if (fog[i]! > 0) this.fogScale[i] = 1
      else if (this.fogScale[i]! > 0) this.fogScale[i] = 0
    }
  }

  frame(dt: number, held: number) {
    this.time += dt
    const live = this.tweens
    this.tweens = []
    for (const w of live) {
      w.t += dt
      if (w.t >= 0) w.step(Math.min(1, w.t / w.len))
      if (w.t >= w.len) w.done?.()
      else this.tweens.push(w)
    }
    for (let i = 0; i < CELLS; i++) {
      const p = cellPos(i),
        s = Math.abs(this.fogScale[i]!)
      this.m.makeScale(s, s, s).setPosition(p.x, -0.08 + (STILL ? 0 : Math.sin(this.time + i) * 0.025), p.z)
      this.fog.setMatrixAt(i, this.m)
      const b = this.thorns[i] ? 0.75 + this.thorns[i]! * 0.2 : 0
      this.brambles.setMatrixAt(i, this.m.makeScale(b, b, b).setPosition(p.x, -0.08, p.z))
      const mesh = this.items[i]
      if (mesh && i !== held && !STILL) {
        const hop = this.ripe[i] || (this.lure && this.shown[i] === this.lure)
        mesh.rotation.z = hop ? Math.sin(this.time * 6 + i) * 0.13 : 0
      }
    }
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
    this.renderer.render(this.scene, this.camera)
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
