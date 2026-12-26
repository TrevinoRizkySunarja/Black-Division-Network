import { useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react'
import { CONTENT } from './content'
import { PHONE } from './film/cover'
import { useFollow, useLoop, useRest } from './ui/heroLayer'
import { WORLDS, type WorldKey } from './worlds'
import { FILMS } from './films'
import './world-page.css'

export const asset = (key: WorldKey, file: string) => `${import.meta.env.BASE_URL}worlds/${key}/${file}`
export const colours = ({ accent, light }: { accent: string; light: string }) => ({ '--a': accent, '--l': light }) as CSSProperties

type Props = { worldKey: WorldKey; line: string; film?: boolean; title?: Ref<HTMLHeadingElement>; children: ReactNode }

/**
 * The top of a world's page: the picture and the name. The way in (ui/passage.tsx) draws the very same thing
 * over the page before it is there, so the two may never differ.
 */
export function WorldHero({ worldKey, line, film, title, children }: Props) {
  const world = WORLDS.find((w) => w.key === worldKey)!
  return (
    <header className="wp-hero">
      <Scene world={worldKey} file="cover.webp" phone="cover-phone.webp" eager film={film} />
      <div className="wp-hero-text">
        <p className="wp-status">{CONTENT[worldKey].status}</p>
        <h1 ref={title} tabIndex={-1} className="bd-display">{world.name}</h1>
        <p className="wp-line">{line}</p>
        <div className="wp-actions">{children}</div>
      </div>
    </header>
  )
}
export const actionsOf = (still: boolean) => ({ contact: 'Plan een kennismaking', motion: still ? 'Met beweging bekijken' : 'Beweging stilzetten' })

/** A full-width picture. Until its file exists (or when it fails) the stage stays lit in the colour of the world. */
export function Scene({ world, file, phone, eager, film }: { world: WorldKey; file: string; phone?: string; eager?: boolean; film?: boolean }) {
  const [empty, setEmpty] = useState(false)
  const [noFilm, setNoFilm] = useState(false)
  const [playing, setPlaying] = useState(false)
  const layer = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const loop = useLoop(!!film && FILMS.includes(world) && !empty && !noFilm)
  useFollow(layer, !!film)
  useRest(video, loop)
  return (
    <div className="wp-scene" data-empty={empty || undefined} aria-hidden="true">
      <div ref={layer} className="wp-layer">
        {!empty && (
          <picture>
            {phone && <source media={PHONE} srcSet={asset(world, phone)} />}
            {/* the first picture is there in the first frame of the page: it takes over from the one in the passage */}
            <img src={asset(world, file)} alt="" loading={eager ? undefined : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding={eager ? 'sync' : 'async'} onError={() => setEmpty(true)} />
          </picture>
        )}
        {loop && (
          <video ref={video} data-playing={playing || undefined} autoPlay muted loop playsInline tabIndex={-1} onPlaying={() => setPlaying(true)}>
            <source src={asset(world, 'loop.webm')} type={'video/webm; codecs="av01.0.08M.10"'} />
            <source src={asset(world, 'loop.mp4')} type={'video/mp4; codecs="avc1.640028"'} onError={() => setNoFilm(true)} />
          </video>
        )}
      </div>
    </div>
  )
}
