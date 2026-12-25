import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { REFLECT_LAYER } from '../materials'
import { useStage } from '../stageContext'

/**
 * A mirror image of the scene in the plane y = 0, for the wet floor. Rendered at a fixed small size with mipmaps:
 * the floor shader reads a blurred level, so it costs little and looks like wet stone instead of glass.
 */
export function useReflection() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const { active } = useStage()
  const r = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1024, 576, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    })
    const camera = new THREE.PerspectiveCamera()
    camera.layers.set(REFLECT_LAYER)
    return {
      target, camera,
      matrix: new THREE.Matrix4(),
      look: new THREE.Vector3(),
      plane: new THREE.Plane(),
      clip: new THREE.Vector4(),
      q: new THREE.Vector4(),
      bias: new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1),
    }
  }, [])
  useEffect(() => () => r.target.dispose(), [r])

  useFrame(({ camera }) => {
    if (!active) return
    const v = r.camera
    camera.updateMatrixWorld()
    const p = camera.position
    camera.getWorldDirection(r.look)
    v.position.set(p.x, -p.y, p.z)
    v.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    v.up.y *= -1
    v.lookAt(p.x + r.look.x, -p.y - r.look.y, p.z + r.look.z)
    v.near = (camera as THREE.PerspectiveCamera).near
    v.far = (camera as THREE.PerspectiveCamera).far
    v.updateMatrixWorld()
    v.projectionMatrix.copy(camera.projectionMatrix)
    // the mirror image is flipped left to right, so CameraRig's view offset flips with it
    v.projectionMatrix.elements[8] *= -1
    r.matrix.copy(r.bias).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse)

    // move the near plane onto the floor, so nothing below it ends up in the mirror (Lengyel's oblique frustum)
    r.plane.set(r.look.set(0, 1, 0), 0.0).applyMatrix4(v.matrixWorldInverse)
    r.clip.set(r.plane.normal.x, r.plane.normal.y, r.plane.normal.z, r.plane.constant)
    const m = v.projectionMatrix
    const e = m.elements
    r.q.set(
      (Math.sign(r.clip.x) + e[8]) / e[0],
      (Math.sign(r.clip.y) + e[9]) / e[5],
      -1,
      (1 + e[10]) / e[14],
    )
    r.clip.multiplyScalar(2 / r.clip.dot(r.q))
    e[2] = r.clip.x
    e[6] = r.clip.y
    e[10] = r.clip.z + 1
    e[14] = r.clip.w

    const before = gl.getRenderTarget()
    gl.setRenderTarget(r.target)
    gl.clear()
    gl.render(scene, v)
    gl.setRenderTarget(before)
  }, -0.5)

  return { texture: r.target.texture, matrix: r.matrix }
}
