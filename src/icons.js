const P = {
  select: '<path d="M5 3l5.5 16 2.3-6.7L19.5 10z"/>',
  hand:
    '<path d="M18 11V6a2 2 0 00-4 0"/><path d="M14 10V4a2 2 0 00-4 0v2"/>' +
    '<path d="M10 10.5V6a2 2 0 00-4 0v8"/>' +
    '<path d="M18 8a2 2 0 114 0v6a8 8 0 01-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 ' +
    '012.8-2.8L7 15"/>',
  sticky:
    '<path d="M15.5 3H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V8.5z"/><path d="M15 3v6h6"/>',
  rect: '<rect x="3" y="5" width="18" height="14" rx="2.5"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="9" ry="7"/>',
  line: '<path d="M5 19L19 5"/>',
  arrow: '<path d="M5 19L19 5"/><path d="M9 5h10v10"/>',
  pen: '<path d="M17 3a2.8 2.8 0 114 4L7.5 20.5 2 22l1.5-5.5z"/>',
  text: '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 010 11H11"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 000 11H13"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 012-2h9"/>',
  front: '<rect x="3" y="3" width="12" height="12" rx="2"/><path d="M9 21h10a2 2 0 002-2V9"/>',
  back: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M15 3H5a2 2 0 00-2 2v10"/>',
  fit: '<path d="M4 9V4h5"/><path d="M20 9V4h-5"/><path d="M4 15v5h5"/><path d="M20 15v5h-5"/>',
  download: '<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 21h16"/>',
  help:
    '<circle cx="12" cy="12" r="9"/>' +
    '<path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2"/><path d="M12 17h.01"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  magnet:
    '<path d="M6 15l-4-4 6.75-6.77a7.79 7.79 0 0111 11L13 22l-4-4 6.39-6.36a2.14 2.14 0 ' +
    '00-3-3L6 15"/><path d="M5 8l4 4"/><path d="M12 16l4 4"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  alignL: '<path d="M4 6h16"/><path d="M4 10h10"/><path d="M4 14h16"/><path d="M4 18h10"/>',
  alignC: '<path d="M4 6h16"/><path d="M7 10h10"/><path d="M4 14h16"/><path d="M7 18h10"/>',
  alignR: '<path d="M4 6h16"/><path d="M10 10h10"/><path d="M4 14h16"/><path d="M10 18h10"/>',
  valT: '<path d="M4 4h16"/><rect x="8" y="8" width="8" height="10" rx="1.5"/>',
  valM: '<path d="M4 12h3"/><path d="M17 12h3"/><rect x="8" y="6" width="8" height="12" rx="1.5"/>',
  valB: '<path d="M4 20h16"/><rect x="8" y="6" width="8" height="10" rx="1.5"/>',
  alignl:
    '<path d="M4 3v18"/><rect x="7" y="6" width="12" height="4" rx="1"/>' +
    '<rect x="7" y="14" width="7" height="4" rx="1"/>',
  alignch:
    '<path d="M12 3v18"/><rect x="5" y="6" width="14" height="4" rx="1"/>' +
    '<rect x="8" y="14" width="8" height="4" rx="1"/>',
  alignr:
    '<path d="M20 3v18"/><rect x="5" y="6" width="12" height="4" rx="1"/>' +
    '<rect x="10" y="14" width="7" height="4" rx="1"/>',
  alignt:
    '<path d="M3 4h18"/><rect x="6" y="7" width="4" height="12" rx="1"/>' +
    '<rect x="14" y="7" width="4" height="7" rx="1"/>',
  aligncv:
    '<path d="M3 12h18"/><rect x="6" y="5" width="4" height="14" rx="1"/>' +
    '<rect x="14" y="8" width="4" height="8" rx="1"/>',
  alignb:
    '<path d="M3 20h18"/><rect x="6" y="5" width="4" height="12" rx="1"/>' +
    '<rect x="14" y="10" width="4" height="7" rx="1"/>',
  disth:
    '<path d="M4 3v18"/><path d="M20 3v18"/><rect x="9.5" y="7" width="5" height="10" rx="1"/>',
  distv:
    '<path d="M3 4h18"/><path d="M3 20h18"/><rect x="7" y="9.5" width="10" height="5" rx="1"/>',
  group:
    '<rect x="3" y="3" width="12" height="12" rx="2" stroke-dasharray="3 2.2"/>' +
    '<rect x="9" y="9" width="12" height="12" rx="2"/>',
  ungroup:
    '<rect x="3" y="3" width="8" height="8" rx="1.5"/>' +
    '<rect x="13" y="13" width="8" height="8" rx="1.5"/>',
  laser:
    '<circle cx="12" cy="12" r="3"/><path d="M12 3v3"/><path d="M12 18v3"/>' +
    '<path d="M3 12h3"/><path d="M18 12h3"/><path d="M5.6 5.6l2.1 2.1"/>' +
    '<path d="M16.3 16.3l2.1 2.1"/><path d="M18.4 5.6l-2.1 2.1"/>' +
    '<path d="M7.7 16.3l-2.1 2.1"/>',
  smile:
    '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.2a4.2 4.2 0 007 0"/>' +
    '<path d="M9 9.5h.01"/><path d="M15 9.5h.01"/>',
  fliph:
    '<path d="M12 3v18" stroke-dasharray="2.5 2.5"/><path d="M9 7L3 18h6z"/>' +
    '<path d="M15 7l6 11h-6z"/>',
  flipv:
    '<path d="M3 12h18" stroke-dasharray="2.5 2.5"/><path d="M7 9L18 3v6z"/>' +
    '<path d="M7 15l11 6v-6z"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2"/><path d="M9.5 2.5h5"/>',
  thumb:
    '<path d="M7 11v9H4v-9z"/>' +
    '<path d="M7 11l4-7c1.7 0 2.6 1.3 2.2 3L12.7 10H19a2 2 0 012 2.3l-1.2 6a2 2 0 01-2 ' +
    '1.7H7"/>',
  navback: '<path d="M15 6l-6 6 6 6"/>',
  navfwd: '<path d="M9 6l6 6-6 6"/>',
  chat: '<path d="M4 5h16v11H10l-6 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  cmt: '<path d="M4 5h16v11H10l-6 4z"/><path d="M12 8v5M9.5 10.5h5"/>',
  eraser:
    '<path d="M20 20H9L4.3 15.3a1.5 1.5 0 010-2.1l8.9-8.9a1.5 1.5 0 012.1 0l5 5a1.5 1.5 0 ' +
    '010 2.1L12 20"/><path d="M8 11l6 6"/>',
  image:
    '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.7"/>' +
    '<path d="M21 16l-5-5-8 9"/>',
  rotl: '<path d="M4 12a8 8 0 108-8H8"/><path d="M11 1L8 4l3 3"/>',
  rotr: '<path d="M20 12a8 8 0 11-8-8h4"/><path d="M13 1l3 3-3 3"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12.5l9 5 9-5"/><path d="M3 17l9 5 9-5"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14"/><path d="M15 6v14"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
  mindmap:
    '<circle cx="12" cy="12" r="3"/><circle cx="4.5" cy="5.5" r="2"/>' +
    '<circle cx="19.5" cy="5.5" r="2"/><circle cx="4.5" cy="18.5" r="2"/>' +
    '<circle cx="19.5" cy="18.5" r="2"/>' +
    '<path d="M10 10.5L6 7M14 10.5l4-3.5M10 13.5L6 17M14 13.5l4 3.5"/>',
  library:
    '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/>' +
    '<rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/>' +
    '<rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/>' +
    '<path d="M17.2 13.5v7.5M13.5 17.2H21"/>',
  sun:
    '<circle cx="12" cy="12" r="4"/>' +
    '<path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 ' +
    '5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.5z"/>',
  auto:
    '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17"/>' +
    '<path d="M12 3.5a8.5 8.5 0 010 17z" fill="currentColor"/>',
  settings:
    '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/>' +
    '<circle cx="9" cy="17" r="2"/>',
  brush:
    '<path d="M18.5 3.5l2 2-9.5 9.5-2.5-2.5z"/>' +
    '<path d="M8.5 12.5C5.5 12.5 5 15 4.5 17c-.4 1.5-1 2.3-2 3 3.5.8 7-.3 7-4"/>',
  frame: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 017.4-2"/>',
  eye:
    '<path d="M2.5 12C3.5 10 7 6 12 6s8.5 4 9.5 6c-1 2-4.5 6-9.5 6s-8.5-4-9.5-6z"/>' +
    '<circle cx="12" cy="12" r="3"/>',
  eyeoff:
    '<path d="M3 3l18 18"/>' +
    '<path d="M10.6 6.1A9.8 9.8 0 0112 6c5 0 8.5 4 9.5 6a14 14 0 01-2.7 3.5"/>' +
    '<path d="M6.6 6.7A14 14 0 002.5 12c1 2 4.5 6 9.5 6a9.6 9.6 0 004-.9"/>' +
    '<path d="M9.9 9.9a3 3 0 004.2 4.2"/>',
  expand: '<path d="M9 4H4v5"/><path d="M4 4l6 6"/><path d="M15 20h5v-5"/><path d="M20 20l-6-6"/>',
  shrink:
    '<path d="M4 10h6V4"/><path d="M10 10L3.5 3.5"/><path d="M20 14h-6v6"/>' +
    '<path d="M14 14l6.5 6.5"/>',
  target:
    '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3"/>' +
    '<path d="M12 19v3"/><path d="M2 12h3"/><path d="M19 12h3"/>',
  grid:
    '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/>' +
    '<path d="M3 15h18"/><path d="M9 3v18"/><path d="M15 3v18"/>',
  panels: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  highlighter: '<path d="M14.5 4.5l5 5L10 19H5v-5z"/><path d="M4 21.5h16"/>',
  meet:
    '<rect x="9" y="3" width="6" height="11" rx="3"/>' +
    '<path d="M5 11a7 7 0 0014 0M12 18v3M9 21h6"/>',
  hist:
    '<path d="M3.5 12a8.5 8.5 0 108.5-8.5 8.5 8.5 0 00-6.4 2.8L3.5 8.5"/>' +
    '<path d="M3.5 4v4.5H8M12 8v4.5l3 2"/>',
  link:
    '<path d="M10 13a5 5 0 007.5.5l3-3a5 5 0 00-7-7l-1.7 1.7"/>' +
    '<path d="M14 11a5 5 0 00-7.5-.5l-3 3a5 5 0 007 7l1.7-1.7"/>',
}

export const icon = (name, size = 20) =>
  `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}` +
  `" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ` +
  `stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`
