/** Line icons for the portal, 24 x 24. Decorative: the label next to it carries the meaning. */
const PATHS = {
  hub: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
  inbox: 'M4 13l2.5-8h11L20 13v6H4zM4 13h5l1 3h4l1-3h5',
  company: 'M3 20h18M6 20V9l6-5 6 5v11M10 20v-5h4v5M10 11h4',
  trading: 'M4 20h16M5 15l4-5 4 3 6-8M15 5h4v4',
  runs: 'M4 7h5M4 17h5M15 12h5M9 4v6h6V4zM9 14v6h6v-6zM12 10v4',
  lab: 'M9 4h6M10 4v6l-5 9h14l-5-9V4M8 14h8',
  conversations: 'M4 5h16v11H10l-4 4v-4H4z',
  forms: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5',
  documents: 'M6 3h9l4 4v14H6zM15 3v4h4M9 13l2 2 4-4',
  knowledge: 'M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14',
  reports: 'M5 4h14v16H5zM9 16v-4M12 16V8M15 16v-6',
  activity: 'M3 12h4l3-7 4 14 3-7h4',
  exports: 'M12 4v11M8 11l4 4 4-4M5 20h14',
  team: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5c2 .8 3 2.8 3 5.5',
  more: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M20 12H4m6-6-6 6 6 6',
  next: 'M4 12h16m-6-6 6 6-6 6',
  lock: 'M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5M9 9h6',
  link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  file: 'M6 3h9l4 4v14H6zM15 3v4h4',
  add: 'M12 5v14M5 12h14',
  move: 'M12 3v18M3 12h18M12 3 9.5 5.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5',
} as const
export type IconName = keyof typeof PATHS

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" className="shrink-0">
      <path d={PATHS[name]} />
    </svg>
  )
}
