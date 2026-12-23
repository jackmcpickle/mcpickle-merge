/** Shared parts for building models from primitives. */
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
  LatheGeometry,
  Matrix4,
  Quaternion,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type V3 = readonly [number, number, number]
interface Look {
  at?: V3
  size?: V3 | number
  turn?: V3
}

/** Collects parts. Models stand on y = 0 and fit in a 1 x 1 tile. */
export class Kit {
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
  /** A shape spun on a potter's wheel, from [radius, height] pairs. */
  turned(color: number, outline: readonly (readonly [number, number])[], look: Look = {}) {
    return this.add(
      new LatheGeometry(
        outline.map(([r, y]) => new Vector2(r, y)),
        14,
      ),
      color,
      look,
    )
  }
  box(color: number, size: V3, look: Look = {}) {
    return this.add(new BoxGeometry(...size), color, look)
  }
  build(): BufferGeometry {
    return mergeGeometries(this.parts)
  }
}

export const LEAF = 0x5fa052,
  DARK_LEAF = 0x3c7a4a,
  BARK = 0x8a5a3c,
  CREAM = 0xfff1d6,
  GOLD = 0xffc23d,
  INK = 0x26313a
export const around = (n: number, r: number, f: (x: number, z: number, a: number, i: number) => void) => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    f(Math.cos(a) * r, Math.sin(a) * r, a, i)
  }
}

export function daisy(k: Kit, x: number, z: number, h: number, petal: number, s = 1) {
  k.stem(LEAF, h, 0.03 * s, { at: [x, 0, z] })
  k.ball(LEAF, { at: [x + 0.08 * s, h * 0.4, z], size: [0.1 * s, 0.025, 0.05 * s] })
  around(7, 0.13 * s, (px, pz) => k.ball(petal, { at: [x + px, h, z + pz], size: [0.075 * s, 0.035 * s, 0.075 * s] }))
  k.ball(GOLD, { at: [x, h + 0.02, z], size: [0.08 * s, 0.05 * s, 0.08 * s] })
}
