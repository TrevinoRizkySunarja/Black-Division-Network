import { Navigate, useParams } from 'react-router'
import { WorldPage } from '../worlds/WorldPage'
import { isWorldKey } from '../worlds/worlds'
import { SiteFooter } from './SiteFooter'
import { SiteHeader } from './SiteHeader'
import './site.css'

const brand = (import.meta.env.VITE_BRAND_NAME as string | undefined) ?? 'Black Division'

/** /diensten/:key. The page itself is worlds/WorldPage; this puts the site around it. */
export default function WorldRoute() {
  const { key } = useParams()
  if (!isWorldKey(key)) return <Navigate to="/" replace />
  return (
    <div id="top" className="site site-night site-world">
      <SiteHeader brand={brand} />
      <WorldPage worldKey={key} />
      <SiteFooter brand={brand} />
    </div>
  )
}
