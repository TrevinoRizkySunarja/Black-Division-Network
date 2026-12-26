import { Bloom, EffectComposer, Noise, Vignette } from '@react-three/postprocessing'
import { BlendFunction } from 'postprocessing'
import { memo, useEffect, useMemo } from 'react'
import { FilmTone } from './film'

/**
 * The grade: bloom only above 1.0 (the emissive parts), film tone mapping, a vignette and light grain.
 * Exposure comes from renderer.toneMappingExposure, which Atmosphere sets.
 */
export const Effects = memo(function Effects() {
  const tone = useMemo(() => new FilmTone(), [])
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
