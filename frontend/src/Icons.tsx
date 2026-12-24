const paths = {
  upload: 'M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  refresh: 'M20 10a8 8 0 1 0-1.4 6M20 4v6h-6',
  next: 'M4 12h16m-6-6 6 6-6 6',
  back: 'M20 12H4m6-6-6 6 6 6',
  close: 'M6 6l12 12M18 6 6 18',
  table: 'M4 4h16v16H4zM4 9h16M4 14.5h16M10 9v11',
}

export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>
}

export function Folder() {
  return <svg className="folder" viewBox="0 0 128 100" aria-hidden="true">
    <ellipse cx="63" cy="91" rx="51" ry="4" fill="#d5ebe3" />
    <path fill="#156353" d="M17 35q0-6 6-6h27l8 8h45q6 0 6 6v41H17Z" />
    <g transform="rotate(9 70 45)">
      <rect x="46" y="9" width="53" height="65" rx="5" fill="#fff" stroke="#83b5a9" />
      <path d="M56 23h29M56 32h34M56 41h34M56 50h34M67 32v25M79 32v25" stroke="#8bbbad" strokeWidth="2.5" />
    </g>
    <path fill="#39a689" d="M10 52q-1-5 5-5h86q5 0 6 6l4 30q1 6-6 6H22q-5 0-6-6Z" />
    <circle cx="98" cy="71" r="20" fill="#d2f68f" stroke="#f1faf6" strokeWidth="3"/>
    <path d="M98 80V63m-7 7 7-7 7 7" fill="none" stroke="#13493c" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
}
