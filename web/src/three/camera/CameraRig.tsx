import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { PerspectiveCamera } from 'three'
import { useStage } from '../stageContext'
import { dampPose, fitPose, poseDistance, type Pose } from './poses'

type Props = {
  pose: Pose
  /** Damping: 4 for the zoom, 2.5 for the film, 0 to follow the pose exactly. */
  smoothing?: number
  /**
   * Move the picture by a fraction of the frame, [right, up]. Use it to keep the subject clear of a caption or a
   * side panel, e.g. [-0.15, 0] with a panel on the right.
   */
  offset?: [number, number]
}

/** Damps the camera towards `pose` and asks for frames only while it is still moving. */
export function CameraRig({ pose, smoothing = 4, offset }: Props): null {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  const { reducedMotion } = useStage()
  const current = useRef<Pose | null>(null)
  const shift = useRef<[number, number] | null>(null)
  const ox = offset?.[0] ?? 0
  const oy = offset?.[1] ?? 0

  useEffect(() => invalidate(), [pose, size, ox, oy, invalidate])

  useFrame((_, delta) => {
    const cut = smoothing <= 0 || reducedMotion || !current.current || !shift.current
    // After an idle spell the clock reports one huge step; never move more than a normal frame.
    const dt = Math.min(delta, 1 / 20)
    if (cut) {
      current.current = pose
      shift.current = [ox, oy]
    } else {
      current.current = dampPose(current.current!, pose, smoothing, dt)
      const k = 1 - Math.exp(-smoothing * dt)
      const [sx, sy] = shift.current!
      shift.current = [sx + (ox - sx) * k, sy + (oy - sy) * k]
      const rest = poseDistance(current.current, pose)
        + 10 * (Math.abs(shift.current[0] - ox) + Math.abs(shift.current[1] - oy))
      if (rest < 0.002) {
        current.current = pose
        shift.current = [ox, oy]
      } else invalidate()
    }
    const p = fitPose(current.current!, size.width / Math.max(1, size.height))
    camera.position.set(...p.position)
    camera.lookAt(...p.target)
    camera.fov = p.fov
    const [sx, sy] = shift.current!
    if (sx || sy) camera.setViewOffset(size.width, size.height, -sx * size.width, sy * size.height, size.width, size.height)
    else camera.clearViewOffset()
    camera.updateProjectionMatrix()
  }, -3)
  return null
}
