import type { ReactNode } from 'react'
import { PageLink } from '../../site/PageLink'
import type { World } from '../worlds'

/** The way into a world's page, from the film and from the still pictures. */
export function WorldLink({ world, className = 'w-enter', children }: { world: World; className?: string; children?: ReactNode }) {
  return (
    <PageLink to={`/diensten/${world.key}`} className={className} titleId={`w-${world.key}`}>
      {children ?? (world.forSale ? 'Ga naar binnen' : 'Bekijk het lab')}
      <span className="sr-only">: {world.name}</span>
    </PageLink>
  )
}
