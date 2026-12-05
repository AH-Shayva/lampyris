import { isSeg, normAngle, num, sanitize } from './model.js'

export function bbox(el) {
  const e = sanitize(el)
  if (isSeg(e.type))
    return {
      x: Math.min(e.x, e.x2),
      y: Math.min(e.y, e.y2),
      w: Math.abs(e.x2 - e.x),
      h: Math.abs(e.y2 - e.y),
    }
  if (e.type === 'pen') {
    const p = e.points
    if (p.length < 2) return { x: e.x, y: e.y, w: 0, h: 0 }
    let x1 = Infinity,
      y1 = Infinity,
      x2 = -Infinity,
      y2 = -Infinity
    for (let i = 0; i < p.length; i += 2) {
      x1 = Math.min(x1, p[i])
      x2 = Math.max(x2, p[i])
      y1 = Math.min(y1, p[i + 1])
      y2 = Math.max(y2, p[i + 1])
    }
    return { x: e.x + x1, y: e.y + y1, w: x2 - x1, h: y2 - y1 }
  }
  return { x: e.x, y: e.y, w: e.w, h: e.h }
}

export function abox(el) {
  const e = sanitize(el)
  const b = bbox(e)
  if (!e.rot) return b
  const t = (e.rot * Math.PI) / 180,
    c = Math.abs(Math.cos(t)),
    s = Math.abs(Math.sin(t))
  const w = b.w * c + b.h * s,
    h = b.w * s + b.h * c
  return { x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - h / 2, w, h }
}

export const rotPt = (x, y, cx, cy, deg) => {
  const t = (deg * Math.PI) / 180,
    c = Math.cos(t),
    s = Math.sin(t)
  return { x: cx + (x - cx) * c - (y - cy) * s, y: cy + (x - cx) * s + (y - cy) * c }
}

export const centerOf = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })

export function rotatedCopy(o, d, pv) {
  if (isSeg(o.type)) {
    const a = rotPt(num(o.x), num(o.y), pv.x, pv.y, d),
      b = rotPt(num(o.x2), num(o.y2), pv.x, pv.y, d)
    return { ...o, x: a.x, y: a.y, x2: b.x, y2: b.y }
  }
  const c = centerOf(bbox(o))
  const n = rotPt(c.x, c.y, pv.x, pv.y, d)
  return { ...shifted(o, n.x - c.x, n.y - c.y), rot: normAngle(num(o.rot) + d) }
}

export function union(list) {
  let x1 = Infinity,
    y1 = Infinity,
    x2 = -Infinity,
    y2 = -Infinity
  for (const b of list) {
    x1 = Math.min(x1, b.x)
    y1 = Math.min(y1, b.y)
    x2 = Math.max(x2, b.x + b.w)
    y2 = Math.max(y2, b.y + b.h)
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
}

export const hits = (b, m) =>
  b.x <= m.x + m.w && b.x + b.w >= m.x && b.y <= m.y + m.h && b.y + b.h >= m.y

export function shifted(o, dx, dy) {
  const n = { ...o, x: num(o.x) + dx, y: num(o.y) + dy }
  if (isSeg(o.type)) {
    n.x2 = num(o.x2) + dx
    n.y2 = num(o.y2) + dy
  }
  return n
}

export function snap45(ox, oy, p, on) {
  if (!on) return p
  const q = Math.PI / 4
  const a = Math.round(Math.atan2(p.y - oy, p.x - ox) / q) * q
  const d = Math.hypot(p.x - ox, p.y - oy)
  return { x: ox + d * Math.cos(a), y: oy + d * Math.sin(a) }
}
