export const ICON_LIB = {
  user: {
    label: 'Personne',
    cat: 'people',
    svg: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  },
  users: {
    label: 'Équipe',
    cat: 'people',
    svg:
      '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/>' +
      '<path d="M16 4.7a3.5 3.5 0 010 6.6"/><path d="M18 14.3c2.2.7 3.5 2.6 3.5 5.7"/>',
  },
  house: {
    label: 'Maison',
    cat: 'people',
    svg: '<path d="M3 11.5L12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-6h4v6"/>',
  },
  building: {
    label: 'Immeuble',
    cat: 'people',
    svg:
      '<rect x="5" y="3" width="14" height="18" rx="1"/>' +
      '<path d="M9 7h.01M12 7h.01M15 7h.01M9 11h.01M12 11h.01M15 11h.01M9 15h.01M15 ' +
      '15h.01M11 21v-3h2v3"/>',
  },
  pin: {
    label: 'Lieu',
    cat: 'people',
    svg:
      '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21z"/>' +
      '<circle cx="12" cy="9.5" r="2.5"/>',
  },
  globe: {
    label: 'Monde',
    cat: 'people',
    svg:
      '<circle cx="12" cy="12" r="9"/>' +
      '<path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  },
  monitor: {
    label: 'Écran',
    cat: 'tech',
    svg: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  },
  phone: {
    label: 'Mobile',
    cat: 'tech',
    svg: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  },
  server: {
    label: 'Serveur',
    cat: 'tech',
    svg:
      '<rect x="3" y="4" width="18" height="6" rx="1.5"/>' +
      '<rect x="3" y="14" width="18" height="6" rx="1.5"/><path d="M7 7h.01M7 17h.01"/>',
  },
  database: {
    label: 'Base de données',
    cat: 'tech',
    svg:
      '<ellipse cx="12" cy="6" rx="8" ry="3"/>' +
      '<path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/>' +
      '<path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  },
  cloud: {
    label: 'Nuage',
    cat: 'tech',
    svg: '<path d="M7 18a4.5 4.5 0 01-.6-8.96A6 6 0 0117.6 8.5 4.8 4.8 0 0117 18z"/>',
  },
  cpu: {
    label: 'Processeur',
    cat: 'tech',
    svg:
      '<rect x="6" y="6" width="12" height="12" rx="1.5"/>' +
      '<rect x="9.5" y="9.5" width="5" height="5"/>' +
      '<path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>',
  },
  terminal: {
    label: 'Terminal',
    cat: 'tech',
    svg: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M12 16h5"/>',
  },
  code: { label: 'Code', cat: 'tech', svg: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 5l-4 14"/>' },
  wifi: {
    label: 'Wi-Fi',
    cat: 'tech',
    svg:
      '<path d="M3 9a13 13 0 0118 0M6 12.5a8.5 8.5 0 0112 0M9 16a4 4 0 016 0"/>' +
      '<path d="M12 19.5h.01"/>',
  },
  battery: {
    label: 'Batterie',
    cat: 'tech',
    svg: '<rect x="3" y="8" width="16" height="9" rx="2"/><path d="M21 11v3M6 11v3M9.5 11v3"/>',
  },
  link: {
    label: 'Lien',
    cat: 'tech',
    svg:
      '<path d="M10 14a4.5 4.5 0 006.4 0l3-3a4.5 4.5 0 00-6.4-6.4l-1 1"/>' +
      '<path d="M14 10a4.5 4.5 0 00-6.4 0l-3 3a4.5 4.5 0 006.4 6.4l1-1"/>',
  },
  share: {
    label: 'Partager',
    cat: 'tech',
    svg:
      '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/>' +
      '<circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
  },
  mail: {
    label: 'Courriel',
    cat: 'office',
    svg: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/>',
  },
  calendar: {
    label: 'Calendrier',
    cat: 'office',
    svg: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  },
  clock: {
    label: 'Horloge',
    cat: 'office',
    svg: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  },
  folder: {
    label: 'Dossier',
    cat: 'office',
    svg: '<path d="M3 7a2 2 0 012-2h4l2 2.5h8a2 2 0 012 2V18a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',
  },
  file: {
    label: 'Document',
    cat: 'office',
    svg: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>',
  },
  book: {
    label: 'Livre',
    cat: 'office',
    svg:
      '<path d="M4 5.5A2.5 2.5 0 016.5 3H20v16H6.5A2.5 2.5 0 004 21.5z"/>' +
      '<path d="M4 21.5V5.5M8 7.5h8"/>',
  },
  pencil: {
    label: 'Crayon',
    cat: 'office',
    svg: '<path d="M4 20l1-4 11-11 3 3L8 19z"/><path d="M14 7l3 3"/>',
  },
  tag: {
    label: 'Étiquette',
    cat: 'office',
    svg: '<path d="M3 12V4h8l10 10-8 8z"/><path d="M7.5 8h.01"/>',
  },
  bookmark: { label: 'Marque-page', cat: 'office', svg: '<path d="M6 3.5h12v17l-6-4.5-6 4.5z"/>' },
  comment: { label: 'Commentaire', cat: 'office', svg: '<path d="M4 5h16v11H9l-5 4z"/>' },
  camera: {
    label: 'Appareil photo',
    cat: 'office',
    svg: '<path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  },
  mic: {
    label: 'Micro',
    cat: 'office',
    svg:
      '<rect x="9" y="3" width="6" height="11" rx="3"/>' +
      '<path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3"/>',
  },
  music: {
    label: 'Musique',
    cat: 'office',
    svg:
      '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/>' +
      '<circle cx="17.5" cy="16" r="2.5"/>',
  },
  cart: {
    label: 'Panier',
    cat: 'office',
    svg:
      '<path d="M3 4h2.5l2.2 11h10.3l2-8H6.5"/><circle cx="9.5" cy="19.5" r="1.4"/>' +
      '<circle cx="17" cy="19.5" r="1.4"/>',
  },
  dollar: {
    label: 'Argent',
    cat: 'office',
    svg:
      '<circle cx="12" cy="12" r="9"/>' +
      '<path d="M14.5 9a2.5 2.5 0 00-2.5-1.5c-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 ' +
      '2-2.5 2A2.5 2.5 0 019.5 15M12 6v1.5M12 16.5V18"/>',
  },
  key: {
    label: 'Clé',
    cat: 'office',
    svg: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/>',
  },
  gear: {
    label: 'Réglages',
    cat: 'office',
    svg:
      '<circle cx="12" cy="12" r="3"/>' +
      '<path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 ' +
      '2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
  },
  check: { label: 'Validé', cat: 'symbols', svg: '<path d="M4.5 12.5l5 5 10-11"/>' },
  x: { label: 'Refusé', cat: 'symbols', svg: '<path d="M5 5l14 14M19 5L5 19"/>' },
  warning: {
    label: 'Attention',
    cat: 'symbols',
    svg: '<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
  },
  info: {
    label: 'Information',
    cat: 'symbols',
    svg: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
  },
  question: {
    label: 'Question',
    cat: 'symbols',
    svg:
      '<circle cx="12" cy="12" r="9"/>' +
      '<path d="M9.5 9.5a2.6 2.6 0 115 .8c0 1.7-2.5 2-2.5 3.7"/><path d="M12 17.5h.01"/>',
  },
  star: {
    label: 'Étoile',
    cat: 'symbols',
    svg: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9L3.5 9.7l5.9-.8z"/>',
  },
  heart: {
    label: 'Cœur',
    cat: 'symbols',
    svg: '<path d="M12 20s-8-4.9-8-10.5A4.5 4.5 0 0112 7a4.5 4.5 0 018 2.5C20 15.1 12 20 12 20z"/>',
  },
  flag: {
    label: 'Drapeau',
    cat: 'symbols',
    svg: '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4 2.5 4H5"/>',
  },
  bell: {
    label: 'Cloche',
    cat: 'symbols',
    svg: '<path d="M6 17V11a6 6 0 0112 0v6l1.5 2h-15z"/><path d="M10 21h4"/>',
  },
  bulb: {
    label: 'Idée',
    cat: 'symbols',
    svg:
      '<path d="M9 17h6M10 20h4"/>' +
      '<path d="M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.1 1 2.1h5c0-1 .4-1.6 1-2.1A6 6 0 0012 ' +
      '3z"/>',
  },
  target: {
    label: 'Objectif',
    cat: 'symbols',
    svg:
      '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/>' +
      '<circle cx="12" cy="12" r="1"/>',
  },
  rocket: {
    label: 'Lancement',
    cat: 'symbols',
    svg:
      '<path d="M12 3c3.5 2 5 5.5 5 9l-2.5 3h-5L7 12c0-3.5 1.5-7 5-9z"/>' +
      '<circle cx="12" cy="10" r="1.6"/>' +
      '<path d="M9.5 15l-2 4.5 3-1.5M14.5 15l2 4.5-3-1.5"/>',
  },
  lightning: { label: 'Éclair', cat: 'symbols', svg: '<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>' },
  shield: {
    label: 'Sécurité',
    cat: 'symbols',
    svg:
      '<path d="M12 3l8 3v6c0 4.5-3.4 7.6-8 9-4.6-1.4-8-4.5-8-9V6z"/>' +
      '<path d="M8.5 12l2.5 2.5 4.5-5"/>',
  },
  thumb: {
    label: 'Pouce',
    cat: 'symbols',
    svg:
      '<path d="M8 11v9H4v-9zM8 11l4-7a2 2 0 012 2.5L13 10h6a2 2 0 012 2.3l-1 6a2 2 0 01-2 ' +
      '1.7H8"/>',
  },
  smile: {
    label: 'Sourire',
    cat: 'symbols',
    svg: '<circle cx="12" cy="12" r="9"/><path d="M8 14.5a5 5 0 008 0M9 9.5h.01M15 9.5h.01"/>',
  },
  lock: {
    label: 'Cadenas',
    cat: 'symbols',
    svg: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  },
  trash: {
    label: 'Corbeille',
    cat: 'symbols',
    svg: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  },
  download: {
    label: 'Télécharger',
    cat: 'symbols',
    svg: '<path d="M12 3v12M7 11l5 5 5-5M4 20h16"/>',
  },
  upload: { label: 'Envoyer', cat: 'symbols', svg: '<path d="M12 16V4M7 8l5-5 5 5M4 20h16"/>' },
  sun: {
    label: 'Soleil',
    cat: 'symbols',
    svg:
      '<circle cx="12" cy="12" r="4"/>' +
      '<path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 ' +
      '2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
  },
  moon: {
    label: 'Lune',
    cat: 'symbols',
    svg: '<path d="M20 14.5A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.5z"/>',
  },
  leaf: {
    label: 'Feuille',
    cat: 'symbols',
    svg: '<path d="M5 19c0-9 5-14 15-14 0 10-5 15-14 15"/><path d="M5 19l9-9"/>',
  },
  chartbar: {
    label: 'Histogramme',
    cat: 'symbols',
    svg:
      '<path d="M4 20V4M4 20h16"/><rect x="7.5" y="11" width="3" height="6"/>' +
      '<rect x="12.5" y="7" width="3" height="10"/>' +
      '<rect x="17" y="13" width="2.5" height="4"/>',
  },
  chartpie: {
    label: 'Camembert',
    cat: 'symbols',
    svg: '<path d="M12 3a9 9 0 109 9h-9z"/><path d="M15 3.5A9 9 0 0120.5 9H15z"/>',
  },
  trend: {
    label: 'Tendance',
    cat: 'symbols',
    svg: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  },
}

export const hasIcon = (name) =>
  typeof name === 'string' && Object.prototype.hasOwnProperty.call(ICON_LIB, name)
export const iconSvg = (name) => (hasIcon(name) ? ICON_LIB[name].svg : '')
export const iconPreview = (name, size = 30) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}` +
  `" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" ` +
  `stroke-linejoin="round" aria-hidden="true">${iconSvg(name)}</svg>`

export const LIB_TABS = [
  ['shapes', 'Formes'],
  ['flow', 'Flowchart'],
  ['arrows', 'Flèches'],
  ['icons', 'Icônes'],
  ['data', 'Données'],
  ['tpl', 'Modèles'],
]
export const ICON_CATS = [
  ['people', 'Personnes et lieux'],
  ['tech', 'Technologie'],
  ['office', 'Bureau'],
  ['symbols', 'Symboles'],
]
