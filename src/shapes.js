// points ramenés dans un carré de 0 a 1
const norm = (pts) => {
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1])
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys)
  return pts.map(([x, y]) => [(x - x0) / (x1 - x0 || 1), (y - y0) / (y1 - y0 || 1)])
}
const regular = (n) =>
  norm(
    Array.from({ length: n }, (_, k) => [
      Math.cos(-Math.PI / 2 + (2 * Math.PI * k) / n),
      Math.sin(-Math.PI / 2 + (2 * Math.PI * k) / n),
    ]),
  )
const star = () =>
  norm(
    Array.from({ length: 10 }, (_, k) => {
      const a = -Math.PI / 2 + (Math.PI * k) / 5
      const r = k % 2 ? 0.382 : 1
      return [r * Math.cos(a), r * Math.sin(a)]
    }),
  )
const oct = 0.29

export const UNIT = {
  triangle: [
    [0.5, 0],
    [1, 1],
    [0, 1],
  ],
  rtriangle: [
    [0, 0],
    [1, 1],
    [0, 1],
  ],
  diamond: [
    [0.5, 0],
    [1, 0.5],
    [0.5, 1],
    [0, 0.5],
  ],
  pentagon: regular(5),
  hexagon: [
    [0.25, 0],
    [0.75, 0],
    [1, 0.5],
    [0.75, 1],
    [0.25, 1],
    [0, 0.5],
  ],
  octagon: [
    [oct, 0],
    [1 - oct, 0],
    [1, oct],
    [1, 1 - oct],
    [1 - oct, 1],
    [oct, 1],
    [0, 1 - oct],
    [0, oct],
  ],
  parallelogram: [
    [0.2, 0],
    [1, 0],
    [0.8, 1],
    [0, 1],
  ],
  trapezoid: [
    [0.2, 0],
    [0.8, 0],
    [1, 1],
    [0, 1],
  ],
  star: star(),
  cross: [
    [0.33, 0],
    [0.67, 0],
    [0.67, 0.33],
    [1, 0.33],
    [1, 0.67],
    [0.67, 0.67],
    [0.67, 1],
    [0.33, 1],
    [0.33, 0.67],
    [0, 0.67],
    [0, 0.33],
    [0.33, 0.33],
  ],
  arrowr: [
    [0, 0.3],
    [0.6, 0.3],
    [0.6, 0],
    [1, 0.5],
    [0.6, 1],
    [0.6, 0.7],
    [0, 0.7],
  ],
  arrowl: [
    [1, 0.3],
    [0.4, 0.3],
    [0.4, 0],
    [0, 0.5],
    [0.4, 1],
    [0.4, 0.7],
    [1, 0.7],
  ],
  arrowu: [
    [0.3, 1],
    [0.3, 0.4],
    [0, 0.4],
    [0.5, 0],
    [1, 0.4],
    [0.7, 0.4],
    [0.7, 1],
  ],
  arrowd: [
    [0.3, 0],
    [0.3, 0.6],
    [0, 0.6],
    [0.5, 1],
    [1, 0.6],
    [0.7, 0.6],
    [0.7, 0],
  ],
  arrowlr: [
    [0, 0.5],
    [0.25, 0],
    [0.25, 0.3],
    [0.75, 0.3],
    [0.75, 0],
    [1, 0.5],
    [0.75, 1],
    [0.75, 0.7],
    [0.25, 0.7],
    [0.25, 1],
  ],
  chevron: [
    [0, 0],
    [0.7, 0],
    [1, 0.5],
    [0.7, 1],
    [0, 1],
    [0.3, 0.5],
  ],
  homeplate: [
    [0, 0],
    [0.75, 0],
    [1, 0.5],
    [0.75, 1],
    [0, 1],
  ],
  manual: [
    [0, 0.25],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  offpage: [
    [0, 0],
    [1, 0],
    [1, 0.65],
    [0.5, 1],
    [0, 0.65],
  ],
  callout: [
    [0, 0],
    [1, 0],
    [1, 0.72],
    [0.45, 0.72],
    [0.22, 1],
    [0.27, 0.72],
    [0, 0.72],
  ],
}
export const KINDS = new Set([...Object.keys(UNIT), 'cylinder'])

export const polyPts = (e) =>
  (UNIT[e.k] || UNIT.triangle).map(([ux, uy]) => [e.x + (e.fx ? 1 - ux : ux) * e.w, e.y + uy * e.h])

const cylRy = (e) => Math.max(0, Math.min(e.h * 0.16, e.w / 4, e.h / 2))

export function cylinderPath(e) {
  const rx = e.w / 2,
    ry = cylRy(e),
    x = e.x,
    y = e.y,
    w = e.w,
    h = e.h
  return (
    `M${x} ${y + ry}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ` +
    `${x} ${y + h - ry}ZM${x + w} ${y + ry}A${rx} ${ry} 0 0 1 ${x} ${y + ry}`
  )
}

function cylOutline(e) {
  const rx = e.w / 2,
    ry = cylRy(e),
    cx = e.x + rx
  const pts = []
  for (let i = 0; i <= 12; i++) {
    const t = (Math.PI * i) / 12
    pts.push([cx - rx * Math.cos(t), e.y + ry - ry * Math.sin(t)])
  }
  for (let i = 0; i <= 12; i++) {
    const t = (Math.PI * i) / 12
    pts.push([cx + rx * Math.cos(t), e.y + e.h - ry + ry * Math.sin(t)])
  }
  return pts
}

function rayHit(poly, ox, oy, dx, dy) {
  let best = null,
    bt = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      c = poly[(i + 1) % poly.length]
    const ex = c[0] - a[0],
      ey = c[1] - a[1]
    const den = dx * ey - dy * ex
    if (Math.abs(den) < 1e-9) continue
    const t = ((a[0] - ox) * ey - (a[1] - oy) * ex) / den
    const u = ((a[0] - ox) * dy - (a[1] - oy) * dx) / den
    if (t > 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 && t > bt) {
      bt = t
      best = [ox + t * dx, oy + t * dy]
    }
  }
  return best
}

export function polyAnchors(e) {
  const poly = e.k === 'cylinder' ? cylOutline(e) : polyPts(e)
  const cx = e.x + e.w / 2,
    cy = e.y + e.h / 2
  const t = [
    [cx, e.y],
    [e.x + e.w, e.y],
    [e.x + e.w, cy],
    [e.x + e.w, e.y + e.h],
    [cx, e.y + e.h],
    [e.x, e.y + e.h],
    [e.x, cy],
    [e.x, e.y],
  ]
  return t.map(([tx, ty]) => rayHit(poly, cx, cy, tx - cx, ty - cy) || [tx, ty])
}

export const SHAPES = [
  { id: 'rect', label: 'Rectangle', type: 'rect', r: 0 },
  { id: 'rrect', label: 'Rectangle arrondi', type: 'rect', r: 16 },
  { id: 'ellipse', label: 'Ellipse / rond', type: 'ellipse' },
  { id: 'triangle', label: 'Triangle', type: 'poly', k: 'triangle' },
  { id: 'rtriangle', label: 'Triangle rectangle', type: 'poly', k: 'rtriangle' },
  { id: 'diamond', label: 'Losange', type: 'poly', k: 'diamond' },
  { id: 'pentagon', label: 'Pentagone', type: 'poly', k: 'pentagon' },
  { id: 'hexagon', label: 'Hexagone', type: 'poly', k: 'hexagon' },
  { id: 'octagon', label: 'Octogone', type: 'poly', k: 'octagon' },
  { id: 'parallelogram', label: 'Parallélogramme', type: 'poly', k: 'parallelogram' },
  { id: 'trapezoid', label: 'Trapèze', type: 'poly', k: 'trapezoid' },
  { id: 'star', label: 'Étoile', type: 'poly', k: 'star' },
  { id: 'cross', label: 'Croix', type: 'poly', k: 'cross' },
  { id: 'arrowr', label: 'Flèche pleine', type: 'poly', k: 'arrowr' },
  { id: 'cylinder', label: 'Cylindre', type: 'poly', k: 'cylinder' },
]
export const shapeDef = (id) => SHAPES.find((s) => s.id === id) || SHAPES[0]

export const defaultSize = (el) =>
  ['star', 'cross', 'pentagon', 'octagon', 'diamond', 'rtriangle', 'arrowu', 'arrowd'].includes(
    el.k,
  )
    ? [120, 120]
    : [160, 100]

export function shapeIcon(def, size = 22) {
  let g
  if (def.type === 'rect') g = `<rect x="3" y="5" width="18" height="14" rx="${def.r ? 4.5 : 0}"/>`
  else if (def.type === 'ellipse') g = '<ellipse cx="12" cy="12" rx="9" ry="7"/>'
  else if (def.k === 'cylinder')
    g = '<path d="M4 7a8 3 0 0116 0v10a8 3 0 01-16 0zM4 7a8 3 0 0016 0"/>'
  else
    g =
      `<polygon points="` +
      UNIT[def.k]
        .map(([x, y]) => `${(3 + x * 18).toFixed(2)},${(3 + y * 18).toFixed(2)}`)
        .join(' ') +
      `"/>`
  return (
    `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}` +
    `" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" ` +
    `aria-hidden="true">${g}</svg>`
  )
}
