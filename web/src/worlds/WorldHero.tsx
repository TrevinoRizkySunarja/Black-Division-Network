import { useState, type CSSProperties, type ReactNode, type Ref } from 'react'
import { CONTENT } from './content'
import { COVERS, PHONE, usesPhone } from './film/cover'
import { WORLDS, type WorldKey } from './worlds'
import './world-page.css'

export const asset = (key: WorldKey, file: string) => `${import.meta.env.BASE_URL}worlds/${key}/${file}`
/** `--len`: letters of the longest line when every word has its own; `--all`: letters on one line. */
export const colours = ({ accent, light, word }: { accent: string; light: string; word: string }) =>
  ({ '--a': accent, '--l': light, '--len': Math.max(...word.split(' ').map((s) => s.length)), '--all': word.length }) as CSSProperties

type Props = { worldKey: WorldKey; line: string; film?: boolean; title?: Ref<HTMLHeadingElement>; children: ReactNode }

/**
 * The top of a world's page: the picture, the word and the name. The way in (ui/passage.tsx) draws the very same thing
 * over the page before it is there, so the two may never differ.
 */
export function WorldHero({ worldKey, line, film, title, children }: Props) {
  const world = WORLDS.find((w) => w.key === worldKey)!
  return (
    <header className="wp-hero">
      <Scene world={worldKey} file="cover.webp" phone="cover-phone.webp" eager film={film} />
      <p className="wp-word bd-display" aria-hidden="true">{world.word.split(' ').map((s) => <span key={s}>{s}</span>)}</p>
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
  // filmed for a wide window; an upright phone keeps the picture that was made for it, and saves a megabyte
  const [wide] = useState(() => !usesPhone(window.innerWidth, window.innerHeight))
  return (
    <div className="wp-scene" data-empty={empty || undefined} aria-hidden="true">
      {!empty && (
        <picture>
          {phone && <source media={PHONE} srcSet={asset(world, phone)} />}
          {/* the first picture is there in the first frame of the page: it takes over from the one in the passage */}
          <img src={asset(world, file)} alt="" loading={eager ? undefined : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding={eager ? 'sync' : 'async'} onError={() => setEmpty(true)} />
        </picture>
      )}
      {film && wide && !empty && !noFilm && <video src={asset(world, 'loop.mp4')} data-playing={playing || undefined} autoPlay muted loop playsInline tabIndex={-1}
        // the loop has the object in the middle, the picture has it to the right: moved over, the one becomes the other
        style={{ '--over': -COVERS[world].wide.shift[0] } as CSSProperties} onPlaying={() => setPlaying(true)} onError={() => setNoFilm(true)} />}
    </div>
  )
}
