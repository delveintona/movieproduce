const P: Record<string, React.ReactNode> = {
  cup: (<><path d="M5 9h11v5.5A4.5 4.5 0 0 1 11.5 19h-2A4.5 4.5 0 0 1 5 14.5z" /><path d="M16 10.5h1.5a2.25 2.25 0 0 1 0 4.5H16M8 3.5c-.6.8-.6 1.7 0 2.5M11.5 3.5c-.6.8-.6 1.7 0 2.5" /></>),
  camera: (<><path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h2.2l1.5-2h5.6l1.5 2h2.2A1.5 1.5 0 0 1 19 8.5v8A1.5 1.5 0 0 1 17.5 18h-13A1.5 1.5 0 0 1 3 16.5z" /><circle cx="11" cy="12.3" r="3.2" /><path d="M19 10.5l2.5-1.5v6.5L19 14" /></>),
  clapper: (<><path d="M4 10h16v8.5A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5z" /><path d="M4 10 3.4 7.2a1 1 0 0 1 .8-1.2l13.6-2.6a1 1 0 0 1 1.2.8L19.5 7" /><path d="m8 5.3 2.6 3.2M12.8 4.4l2.6 3.2" /></>),
  clipboard: (<><rect x="5" y="4.5" width="14" height="16" rx="2" /><path d="M9 4.5V3.8A.8.8 0 0 1 9.8 3h4.4a.8.8 0 0 1 .8.8v.7M8.5 10h7M8.5 13.5h7M8.5 17h4" /></>),
  person: (<><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" /></>),
  sheet: (<><rect x="3.5" y="4" width="17" height="16" rx="2" /><path d="M3.5 9h17M9 9v11M3.5 14.5h17" /></>),
  check: (<path d="m5 12.5 4.2 4L19 7" />),
  share: (<><circle cx="6" cy="12" r="2.4" /><circle cx="17.5" cy="6" r="2.4" /><circle cx="17.5" cy="18" r="2.4" /><path d="m8.2 10.9 7.1-3.7M8.2 13.1l7.1 3.7" /></>),
  clip: (<path d="m19 11.5-7.4 7.4a4.6 4.6 0 0 1-6.5-6.5l7.8-7.8a3 3 0 0 1 4.3 4.3l-7.8 7.8a1.5 1.5 0 0 1-2.1-2.1l7-7" />),
  x: (<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />),
  checklist: (<><path d="m4 7 1.6 1.5L8.5 5.5M4 13l1.6 1.5 2.9-3M4 19l1.6 1.5 2.9-3" /><path d="M11.5 7H20M11.5 13H20M11.5 19H20" /></>),
  phone: (<path d="M6.6 3.5h2.6l1.4 4-2 1.3a11 11 0 0 0 6.6 6.6l1.3-2 4 1.4v2.6a2 2 0 0 1-2.2 2A16.6 16.6 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z" />),
  contacts: (<><rect x="4.5" y="3" width="15" height="18" rx="2" /><circle cx="12" cy="10" r="2.6" /><path d="M8 17c.6-2 2-3 4-3s3.4 1 4 3M2.5 7.5h2M2.5 12h2M2.5 16.5h2" /></>),
  pin: (<><path d="M12 21s6.5-5.6 6.5-11A6.5 6.5 0 0 0 5.5 10c0 5.4 6.5 11 6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>),
  calendar: (<><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>),
  plus: (<path d="M12 5v14M5 12h14" />),
  trash: (<path d="M5 7h14M10 7V5h4v2M7 7l.8 12.2a1 1 0 0 0 1 .8h6.4a1 1 0 0 0 1-.8L17 7M10.5 11v5M13.5 11v5" />),
  print: (<><path d="M7 9V3.5h10V9" /><rect x="3.5" y="9" width="17" height="8" rx="1.5" /><path d="M7 14h10v6.5H7z" /></>),
  link: (<><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>),
  back: (<path d="m14.5 5-7 7 7 7" />),
  close: (<path d="M6 6l12 12M18 6 6 18" />),
  copy: (<><rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2" /><path d="M15.5 8.5V5.5A1.5 1.5 0 0 0 14 4H5.5A1.5 1.5 0 0 0 4 5.5V14a1.5 1.5 0 0 0 1.5 1.5h3" /></>),
  edit: (<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16zM13.5 6.5l4 4" />),
  wand: (<><path d="m4 20 11-11M13 7l1.5-1.5a1.4 1.4 0 0 1 2 2L15 9" /><path d="M18 3v3M16.5 4.5h3M20 10v2M19 11h2M8 3.5v2M7 4.5h2" /></>),
  up: (<path d="m6 15 6-6 6 6" />),
  minus: (<path d="M5 12h14" />),
  down: (<path d="m6 9 6 6 6-6" />),
  chat: (<path d="M4.5 5.5h15a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H10l-4.5 3.5V17h-1a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1z" />),
  map: (<><path d="M9 4.5 3.5 6.5v13l5.5-2 6 2 5.5-2v-13l-5.5 2z" /><path d="M9 4.5v13M15 6.5v13" /></>),
  car: (<><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M10 16.5v-9h3a2.6 2.6 0 0 1 0 5.2h-3" /></>),
};

export function Icon({ name, size = 20, label }: { name: keyof typeof P | string; size?: number; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden={label ? undefined : true} role={label ? "img" : undefined} aria-label={label}>
      {P[name]}
    </svg>
  );
}
