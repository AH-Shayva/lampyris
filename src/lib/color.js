export const INK = '#1f2430'

export const lum = (hex) => {
  const n = parseInt(hex.slice(1), 16)
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)
}

export const mix = (hex, to, t) => {
  const a = parseInt(hex.slice(1), 16),
    c = parseInt(to.slice(1), 16)
  const ch = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((c >> s) & 255) * t)
  return '#' + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')
}

export const textOn = (hex) => (lum(hex) > 150 ? INK : '#ffffff')

export const txtColor = (e) =>
  e.type === 'text' ? e.color : e.tc || (e.type === 'sticky' ? textOn(e.color) : INK)
