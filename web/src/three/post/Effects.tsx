import { Bloom, EffectComposer, Noise, Vignette } from '@react-three/postprocessing'
import { BlendFunction } from 'postprocessing'
import { memo, useEffect, useMemo } from 'react'
import { NeutralNight } from './neutral'

/**
 * The grade: bloom only above 1.0 (the emissive parts), neutral tone mapping, a vignette and light grain.
 * Exposure comes from renderer.toneMappingExposure, which Atmosphere drives with `dawn`.
 */
export const Effects = memo(function Effects() {
  const tone = useMemo(() => new NeutralNight(), [])
  useEffect(() => () => tone.dispose(), [tone])
  return (
    <EffectComposer multisampling={4}>
      <Bloom luminanceThreshold={1} luminanceSmoothing={0.2} intensity={0.5} radius={0.6} mipmapBlur />
      <primitive object={tone} dispose={null} />
      <Vignette offset={0.3} darkness={0.55} />
      <Noise opacity={0.035} blendFunction={BlendFunction.OVERLAY} />
    </EffectComposer>
  )
})
