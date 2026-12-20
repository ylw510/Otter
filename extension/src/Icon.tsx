const paths = {
  cap: 'M2 9l10-5 10 5-10 5L2 9Zm4 2v6q6 5 12 0v-6m4-2v8',
  gear: 'M10 2h4l.6 2.6 2 .9L19 4l3 4-2 2v4l2 2-3 4-2.4-1.5-2 .9L14 22h-4l-.6-2.6-2-.9L5 20l-3-4 2-2v-4L2 8l3-4 2.4 1.5 2-.9L10 2Zm5.5 10a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  eye: 'M2 12q10-16 20 0-10 16-20 0Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  translate: 'M3 6h12M9 3v3m4 0Q11 14 4 17m2-8q2 4 6 6m0 6 5-12 5 12m-8-4h6',
  database: 'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 1 0 16 0V6m-16 6a8 3 0 1 0 16 0',
  layers: 'm12 3 10 5-10 5L2 8l10-5Zm-10 9 10 5 10-5M2 16l10 5 10-5',
  article: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM8 8h8M8 12h8M8 16h5',
  stats: 'M4 20V10m8 10V4m8 16v-7',
  streak: 'M12 2c1 6-8 8-8 13a8 8 0 0 0 16 0c0-4-2-7-4-8 0 2-1 4-2 4 1-4 0-7-2-9ZM9 19c-1-3 1-4 3-6 0 2 4 3 3 6',
  speaker: 'M11 5 6 9H3v6h3l5 4V5ZM15.5 8.5a5 5 0 0 1 0 7M18 6a9 9 0 0 1 0 12',
  copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
  chevron: 'm6 9 6 6 6-6',
  list: 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
  cards: 'M4 4h16v6H4zM4 14h16v6H4z',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  upload: 'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
  review: 'M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v5l3 2',
  back: 'M19 12H5m7-7-7 7 7 7',
  check: 'm5 12 4 4L19 6',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  settings: 'M4 7h9m4 0h3M4 17h3m4 0h9M17 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  activity: 'M2 12h5l3-9 4 18 3-9h5',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  sort: 'M3 6h10M3 11h7M3 16h4M17 5v14m-4-4 4 4 4-4',
  edit: 'm15 5 4 4M4 16 17 3a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1Z',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M10 10v7m4-7v7',
  link: 'M13 5h6v6m0-6L5 19',
  bookmark: 'M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-5-7 5Z',
  close: 'm6 6 12 12M6 18 18 6',
  sparkle: 'M10 4Q9 13 2 13q7 1 8 9 1-8 8-9-7 0-8-9ZM19 2v6m-3-3h6',
}

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d={paths[name]} />
    </svg>
  )
}
