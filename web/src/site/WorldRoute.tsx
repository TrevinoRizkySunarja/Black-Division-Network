import { Suspense, lazy } from 'react'
import { Navigate, useParams } from 'react-router'
import { WorldPage } from '../worlds/WorldPage'
import { isWorldKey } from '../worlds/worlds'
import { SiteFooter } from './SiteFooter'
import { SiteHeader } from './SiteHeader'
import './site.css'

const brand = (import.meta.env.VITE_BRAND_NAME as string | undefined) ?? 'Black Division'

// the short film about the Pilot, for tools/adfilm.mjs; it is not in a build
const AdFilm = import.meta.env.DEV ? lazy(() => import('../trading3d/ad/AdFilm')) : null

/** /diensten/:key. The page itself is worlds/WorldPage; this puts the site around it. */
export default function WorldRoute() {
  const { key } = useParams()
  if (!isWorldKey(key)) return <Navigate to="/" replace />
  if (AdFilm && key === 'trading' && new URLSearchParams(window.location.search).has('adfilm')) return <Suspense><AdFilm /></Suspense>
  return (
    <div id="top" className="site site-night site-world">
      <SiteHeader brand={brand} />
      <WorldPage worldKey={key} />
      <SiteFooter brand={brand} />
    </div>
  )
}
