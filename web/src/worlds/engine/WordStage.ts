import * as THREE from 'three'
import { viewAt } from '../film/frame'
import type { Camera } from '../film/timeline'
import { fitWord, makeRoom } from '../film/word'
import type { Look } from './Compositor'
import { Word3D, type WordState } from './Word3D'

/** `fold`: the height that is in view with a phone's own bars shown */
export type Window = { width: number; height: number; fold: number }
/** how far behind the object the word stands */
const BEHIND = 2.5
const eye = new THREE.PerspectiveCamera()
const v = new THREE.Vector3()
const plane = new THREE.Plane()
const ray = new THREE.Raycaster()
const on = new THREE.Vector2()

/** The word in its place: film/word.ts says where on the screen, this turns that into a place in the room. */
export class WordStage {
  readonly box = new THREE.Group()
  readonly word: Word3D
  /** how far the picture has to go down while the word is read, in shares of the window's height */
  room = 0
  /** the place of the word on screen, -1..1 */
  readonly quiet = { left: 0, right: 0, bottom: 0, top: 0, power: 0 }
  private text: string
  private key = ''

  constructor(text: string, look: Look) {
    this.text = text
    this.word = new Word3D(look)
    this.box.add(this.word.group)
  }

  /** `read`: the shot in which the word is read. `near`: the closest shot while it is there. `top`: highest point of the object. */
  fit(window: Window, read: Camera, near: Camera, top: number) {
    const key = `${window.width}x${window.height}`
    if (key === this.key) return
    this.key = key
    const aspect = window.width / window.height
    const fit = fitWord(this.text, window)
    const look = (shot: Camera) => {
      eye.aspect = aspect
      eye.fov = shot.fov
      eye.position.set(...shot.position)
      eye.lookAt(v.set(...shot.target))
      eye.updateProjectionMatrix()
      eye.updateMatrixWorld()
    }
    const over = (shot: Camera) => { look(shot); return makeRoom(fit, 0.5 - v.set(0, top, 0).project(eye).y / 2) }
    this.room = Math.max(over(near), over(read))
    const yaw = Math.atan2(eye.position.x, eye.position.z) * 0.72
    plane.setFromNormalAndCoplanarPoint(v.set(Math.sin(yaw), 0, Math.cos(yaw)), new THREE.Vector3(-Math.sin(yaw) * BEHIND, 0, -Math.cos(yaw) * BEHIND))
    const heightOf = (share: number) => {
      ray.setFromCamera(on.set(0, 1 - 2 * (share - this.room)), eye)
      return ray.ray.intersectPlane(plane, v)?.y ?? 0
    }
    this.box.position.y = (heightOf(fit.top) + heightOf(fit.bottom)) / 2
    this.word.layout(fit, viewAt(near, aspect, BEHIND).width * fit.width)
    Object.assign(this.quiet, { left: -fit.width, right: fit.width, top: 1 - 2 * fit.top, bottom: 1 - 2 * (fit.bottom + 0.05) })
  }

  update(state: WordState, camera: THREE.Camera, lean: number) {
    this.box.rotation.y = Math.atan2(camera.position.x, camera.position.z) * 0.72
    this.word.update(state)
    this.word.group.position.x = -lean * 0.08
    this.word.group.position.z -= BEHIND
    this.quiet.power = state.show * (1 - state.recede)
  }

  dispose() { this.word.dispose() }
}

/** Moves the picture on screen without changing its perspective: x to the right, y down, in shares of the window. */
export function shiftView(camera: THREE.PerspectiveCamera, x: number, y: number) {
  camera.updateProjectionMatrix()
  camera.projectionMatrix.elements[8] -= x * 2
  camera.projectionMatrix.elements[9] += y * 2
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
}
