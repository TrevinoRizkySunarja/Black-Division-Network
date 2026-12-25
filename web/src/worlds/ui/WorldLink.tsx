import type { ReactNode } from 'react'
import { useHref } from 'react-router'
import { isPlainClick } from '../../site/motion'
import type { World } from '../worlds'

/** The way into a world's page: a real link, with the matching transition for a plain click. */
export function WorldLink({ world, onEnter, className = 'w-enter', children }: { world: World; onEnter: (world: World) => void; className?: string; children?: ReactNode }) {
  return (
    <a
      href={useHref(`/diensten/${world.key}`)}
      className={className}
      onClick={(e) => { if (isPlainClick(e)) { e.preventDefault(); onEnter(world) } }}
    >
      {children ?? (world.forSale ? 'Ga naar binnen' : 'Bekijk het lab')}
      <span className="sr-only">: {world.name}</span>
    </a>
  )
}
