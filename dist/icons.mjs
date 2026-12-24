const paths={
  rotate:'<path d="M3.5 14C-1 7 22 3 22 12c0 4-7 6-13 4m-1-4-3 3 3 4"/><circle cx="12.5" cy="11.5" r="1.5"/>',
  reset:'<path d="M3 11a9 9 0 1 1 1.5 6M3 4v7h7"/>',
  sparkle:'<path d="M10 3c.8 6.4 2.6 8.2 9 9-6.4.8-8.2 2.6-9 9-.8-6.4-2.6-8.2-9-9 6.4-.8 8.2-2.6 9-9Zm9-2v6m-3-3h6m-2 13v4m-2-2h4"/>',
  eye:'<path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3.3"/>',
  power:'<rect x="2" y="6" width="18" height="12" rx="2"/><path d="M22 10v4M6 10v4m4-4v4"/>',
  palette:'<path d="M12 22a10 10 0 1 1 10-10c0 3-1.8 4.5-5 4.5h-2c-2.5 0 .5 5.5-3 5.5Z"/><circle cx="7" cy="13" r=".8"/><circle cx="8" cy="8" r=".8"/><circle cx="13" cy="6" r=".8"/><circle cx="17" cy="10" r=".8"/>',

  heart:'<path d="M20.8 4.8a5.5 5.5 0 0 0-7.8 0l-1 1-1-1A5.5 5.5 0 0 0 3.2 13L12 21l8.8-8a5.5 5.5 0 0 0 0-8.2Z"/>',
  bookmark:'<path d="M5.5 4a1.5 1.5 0 0 1 1.5-1.5h10A1.5 1.5 0 0 1 18.5 4v17L12 17l-6.5 4Z"/>',
  save:'<path d="M5 20.5V4a1.5 1.5 0 0 1 1.5-1.5h11A1.5 1.5 0 0 1 19 4v16.5L12 16Z"/><path d="M9.4 9H14.6M12 6.4v5.2"/>',
  check:'<path d="m4.5 12.5 5 5 10-11"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',minus:'<path d="M5 12h14"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  cube:'<path d="m12 2 9 5v10l-9 5-9-5V7l9-5Zm0 20V12m-9-5 9 5 9-5M7.5 4.5l9 5"/>',
  layout:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  expand:'<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
  tablet:'<rect x="2" y="4" width="20" height="16" rx="2.5"/><path d="M10 16.8h4"/>',
  chip:'<rect x="5" y="5" width="14" height="14" rx="2.5"/><rect x="9" y="9" width="6" height="6" rx="1.1"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/>',
  layers:'<path d="m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5"/>',
  info:'<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5M12 7.5v.3"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M16 5a3.3 3.3 0 0 1 0 6.3M18 14a5 5 0 0 1 4 5v1"/>',
  case:'<rect x="2" y="6.5" width="20" height="14" rx="2.5"/><path d="M8 6.5V5q0-2 2-2h4q2 0 2 2v1.5M2 11q10 5 20 0M12 12v3"/>',
  wave:'<path d="M2 10v4m4-9v14m4-11v8m4-14v20m4-16v12m4-8v4"/>',
  bot:'<rect x="4" y="7" width="16" height="13" rx="3"/><path d="M12 7V3H9m0 9v2m6-2v2M1.5 12v3m21-3v3M10 17h4"/>',
  glasses:'<circle cx="6.5" cy="14" r="4.5"/><circle cx="17.5" cy="14" r="4.5"/><path d="M11 13q1-1 2 0M2 13l2-7Q4.5 5 6 5m16 8-2-7q-.5-1-2-1"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 16a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2"/>',
  trash:'<path d="M3 6h18M9 5V3h6v2m4 1-1 14q0 1-1 1H7q-1 0-1-1L5 6m5 4v7m4-7v7"/>',
  lock:'<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 4v3"/>',
  target:'<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.5"/>'
};
export const icon=(name,size=20)=>`<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||''}</svg>`;

