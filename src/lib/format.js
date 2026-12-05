export const fmtClock = (ms) => {
  const s = Math.floor(ms / 1000),
    h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    x = s % 60
  return (
    (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) +
    ':' +
    String(x).padStart(2, '0')
  )
}

export const frameName = (el) =>
  (el.text || 'cadre')
    .split('\n')[0]
    .trim()
    .replace(/[^\w\-]+/g, '_')
    .slice(0, 30) || 'cadre'

// pour relire les saves faites avant le switch de nom
export const isSaveFormat = (f) => f === 'lampyris' || f === 'peerboard'

// un element par ligne
export const jsonText = (head, items) =>
  '{\n' +
  Object.entries(head)
    .map(([k, v]) => `"${k}": ${JSON.stringify(v)},\n`)
    .join('') +
  '"elements": [\n' +
  items.map((i) => JSON.stringify(i)).join(',\n') +
  '\n]\n}\n'

export const baseName = (title) =>
  (title || 'lampyris')
    .trim()
    .replace(/[^\w\-]+/g, '_')
    .slice(0, 40) || 'lampyris'
