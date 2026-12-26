import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { WATER_LEVEL } from '../layout'
import { REFLECT_LAYER } from '../materials'
import { useStage } from '../stageContext'
import type { FrameRef } from './frame'
import { BASE_QUALITY } from './quality'

/** A picture of the scene in a level mirror. Mipmaps give the blur of rough water and wet concrete for free. */
export class Mirror {
  readonly matrix = new THREE.Matrix4()
  readonly target: THREE.WebGLRenderTarget
  readonly level: number
  private camera = new THREE.PerspectiveCamera()
  private look = new THREE.Vector3()
  private plane = new THREE.Plane()
  private clip = new THREE.Vector4()
  private q = new THREE.Vector4()
  private static bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)

  constructor(level: number) {
    this.level = level
    this.target = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    })
    this.camera.layers.set(REFLECT_LAYER)
  }

  draw(gl: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera, width: number) {
    const height = Math.round(width / Math.max(0.5, Math.min(2.4, eye.aspect || 1.6)))
    if (this.target.width !== width || this.target.height !== height) this.target.setSize(width, height)
    const { camera: v, level } = this
    const p = eye.position
    eye.getWorldDirection(this.look)
    v.position.set(p.x, 2 * level - p.y, p.z)
    v.up.set(0, 1, 0).applyQuaternion(eye.quaternion)
    v.up.y *= -1
    v.lookAt(p.x + this.look.x, v.position.y - this.look.y, p.z + this.look.z)
    v.near = eye.near
    v.far = eye.far
    v.updateMatrixWorld()
    v.projectionMatrix.copy(eye.projectionMatrix)
    // the mirror image is flipped left to right, so a view offset flips with it
    v.projectionMatrix.elements[8] *= -1
    this.matrix.copy(Mirror.bias).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse)

    // move the near plane onto the mirror, so nothing below it ends up in the picture (Lengyel's oblique frustum)
    // and a hair above it, or the deck would hide its own reflection
    this.plane.set(this.look.set(0, 1, 0), -level - 0.012).applyMatrix4(v.matrixWorldInverse)
    const { clip, q } = this
    clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant)
    const e = v.projectionMatrix.elements
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
    clip.multiplyScalar(2 / clip.dot(q))
    e[2] = clip.x
    e[6] = clip.y
    e[10] = clip.z + 1
    e[14] = clip.w

    const before = gl.getRenderTarget()
    gl.setRenderTarget(this.target)
    gl.clear()
    gl.render(scene, v)
    gl.setRenderTarget(before)
  }
}

/**
 * Two mirrors: the water, and the wet deck a little above it. They take turns, one per frame. A picture keeps the
 * matrix it was made with, so a mirror that is one frame old still lies in the right place.
 */
export function useReflection(frame: FrameRef) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const { active } = useStage()
  const mirrors = useMemo(() => ({ water: new Mirror(WATER_LEVEL), deck: new Mirror(0), turn: 0, drawn: 0 }), [])
  useEffect(() => () => {
    mirrors.water.target.dispose()
    mirrors.deck.target.dispose()
  }, [mirrors])

  useFrame(({ camera }) => {
    if (!active) return
    const quality = BASE_QUALITY[frame.current.quality]
    const eye = camera as THREE.PerspectiveCamera
    eye.updateMatrixWorld()
    const both = !frame.current.ambient || mirrors.drawn < 2
    mirrors.drawn++
    mirrors.turn = 1 - mirrors.turn
    if (both || !quality.deck || mirrors.turn) mirrors.water.draw(gl, scene, eye, quality.mirror)
    if (quality.deck && (both || !mirrors.turn)) mirrors.deck.draw(gl, scene, eye, quality.mirror)
  }, -0.5)

  return mirrors
}
