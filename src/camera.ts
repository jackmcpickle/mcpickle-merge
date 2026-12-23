import { PerspectiveCamera, Vector3 } from 'three'
import { W } from './engine.ts'

export const cellPos = (cell: number) => new Vector3((cell % W) - 4, 0, Math.floor(cell / W) - 4)

/** Fits nine tiles across on a phone and nine deep on a desktop. Returns the camera's distance. */
export function frameBoard(camera: PerspectiveCamera, width: number, height: number): number {
  camera.aspect = width / height
  const half = Math.tan((camera.fov * Math.PI) / 360)
  const distance = Math.max(5.1 / (half * camera.aspect), 6.9 / half)
  camera.position.set(0, distance * 0.8, distance * 0.6)
  camera.lookAt(0, 0, 0.35)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return distance
}
export const boardCamera = () => new PerspectiveCamera(32, 1, 0.1, 100)
