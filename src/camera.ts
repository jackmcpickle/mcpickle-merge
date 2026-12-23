import { PerspectiveCamera, Vector3 } from 'three'
import { W } from './engine.ts'

export const cellPos = (cell: number) => new Vector3((cell % W) - 4, 0, Math.floor(cell / W) - 4)

/** Fits nine tiles across on a phone and nine deep on a desktop. Returns the camera's distance. */
export function frameBoard(camera: PerspectiveCamera, width: number, height: number): number {
  camera.aspect = width / height
  const half = Math.tan((camera.fov * Math.PI) / 360)
  // A phone held upright looks from higher up, which fills more of its tall screen.
  const tall = camera.aspect < 0.8
  const distance = Math.max((tall ? 4.95 : 5.1) / (half * camera.aspect), 6.9 / half)
  camera.position.set(0, distance * (tall ? 0.9 : 0.8), distance * (tall ? 0.436 : 0.6))
  camera.lookAt(0, 0, tall ? 0.05 : 0.35)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return distance
}
export const boardCamera = () => new PerspectiveCamera(32, 1, 0.1, 100)
