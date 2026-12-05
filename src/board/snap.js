import { polyAnchors } from '../shapes.js'
import { shared } from './core.js'
import { elements, isHid, safe } from './core.js'
import { ANCHOR_PX, SNAP_PX, bg, toWorld, view } from './view.js'
import { abox, hits, rotPt, snap45 } from '../lib/geometry.js'
import { BOXY } from '../lib/model.js'

const snapOn = (e) => shared.snapEnabled && !e.altKey

// cibles a l'écran + marge, 400 max
function snapTargets(excl) {
  const a = toWorld(0, 0),
    c = toWorld(innerWidth, innerHeight)
  const m = 200 / view.z
  const vr = { x: a.x - m, y: a.y - m, w: c.x - a.x + 2 * m, h: c.y - a.y + 2 * m }
  const out = []
  for (const [id, el] of elements) {
    if (excl.has(id) || el.type === 'pen' || isHid(el)) continue
    const b = abox(el)
    if (hits(b, vr)) out.push(b)
    if (out.length >= 400) break
  }
  return out
}

const lines = (b, axis) =>
  axis === 'x' ? [b.x, b.x + b.w / 2, b.x + b.w] : [b.y, b.y + b.h / 2, b.y + b.h]

function guidesFor(box, targets, ax, ay) {
  const eps = 1 / view.z
  const out = []
  for (const [on, axis] of [
    [ax, 'x'],
    [ay, 'y'],
  ]) {
    if (!on) continue
    for (const v of new Set(lines(box, axis))) {
      let lo = axis === 'x' ? box.y : box.x
      let hi = axis === 'x' ? box.y + box.h : box.x + box.w
      let matched = false
      for (const t of targets)
        if (lines(t, axis).some((l) => Math.abs(l - v) <= eps)) {
          matched = true
          lo = Math.min(lo, axis === 'x' ? t.y : t.x)
          hi = Math.max(hi, axis === 'x' ? t.y + t.h : t.x + t.w)
        }
      if (matched)
        out.push(axis === 'x' ? { x1: v, y1: lo, x2: v, y2: hi } : { x1: lo, y1: v, x2: hi, y2: v })
    }
  }
  return out
}

function snapBox(box, targets) {
  const th = SNAP_PX / view.z
  let bx = null,
    by = null
  for (const t of targets) {
    for (const mv of lines(box, 'x'))
      for (const tl of lines(t, 'x')) {
        const d = tl - mv
        if (Math.abs(d) <= th && (bx === null || Math.abs(d) < Math.abs(bx))) bx = d
      }
    for (const mv of lines(box, 'y'))
      for (const tl of lines(t, 'y')) {
        const d = tl - mv
        if (Math.abs(d) <= th && (by === null || Math.abs(d) < Math.abs(by))) by = d
      }
  }
  const dx = bx ?? 0,
    dy = by ?? 0
  const nb = { x: box.x + dx, y: box.y + dy, w: box.w, h: box.h }
  return { dx, dy, guides: guidesFor(nb, targets, bx !== null, by !== null) }
}

function snapPoint(p, targets) {
  const s = snapBox({ x: p.x, y: p.y, w: 0, h: 0 }, targets)
  return { x: p.x + s.dx, y: p.y + s.dy, guides: s.guides }
}

const gridOn = (e) => bg.snap && !e.altKey
const gsnap = (v) => Math.round(v / bg.sp) * bg.sp

function softSnap(p, e, targets) {
  if (gridOn(e)) {
    shared.guides = []
    return { x: gsnap(p.x), y: gsnap(p.y) }
  }
  if (!snapOn(e)) {
    shared.guides = []
    return p
  }
  const s = snapPoint(p, targets)
  shared.guides = s.guides
  return { x: s.x, y: s.y }
}

function anchors(el, id) {
  const e = safe(el)
  const cx = e.x + e.w / 2,
    cy = e.y + e.h / 2,
    r = Math.SQRT1_2
  let pts
  if (e.type === 'poly') {
    pts = polyAnchors(e)
  } else if (e.type === 'ellipse') {
    const rx = e.w / 2,
      ry = e.h / 2
    pts = [
      [cx, e.y],
      [cx + rx * r, cy - ry * r],
      [e.x + e.w, cy],
      [cx + rx * r, cy + ry * r],
      [cx, e.y + e.h],
      [cx - rx * r, cy + ry * r],
      [e.x, cy],
      [cx - rx * r, cy - ry * r],
    ]
  } else {
    const o =
      (e.type === 'rect' ? Math.min(e.r, e.w / 2, e.h / 2) : e.type === 'sticky' ? 4 : 0) * (1 - r)
    pts = [
      [cx, e.y],
      [e.x + e.w - o, e.y + o],
      [e.x + e.w, cy],
      [e.x + e.w - o, e.y + e.h - o],
      [cx, e.y + e.h],
      [e.x + o, e.y + e.h - o],
      [e.x, cy],
      [e.x + o, e.y + o],
    ]
  }
  if (e.rot)
    pts = pts.map(([x, y]) => {
      const q = rotPt(x, y, cx, cy, e.rot)
      return [q.x, q.y]
    })
  return pts.map(([x, y], i) => ({ x, y, id, i }))
}

function anchorAt(p, selfId) {
  const m = 28 / view.z
  let best = ANCHOR_PX / view.z
  let hit = null
  const list = []
  for (const [id, el] of elements) {
    if (id === selfId || !BOXY.has(el.type) || isHid(el)) continue
    const b = abox(el)
    if (p.x < b.x - m || p.x > b.x + b.w + m || p.y < b.y - m || p.y > b.y + b.h + m) continue
    for (const a of anchors(el, id)) {
      list.push(a)
      const d = Math.hypot(a.x - p.x, a.y - p.y)
      if (d < best) {
        best = d
        hit = a
      }
    }
  }
  shared.hint = list.length ? { list, hit } : null
  return hit
}

function resolvePoint(p, e, { fixed = null, selfId = null, targets = [] } = {}) {
  const a = snapOn(e) ? anchorAt(p, selfId) : (shared.hint = null)
  if (a) {
    shared.guides = []
    return { x: a.x, y: a.y, bind: { id: a.id, i: a.i } }
  }
  if (fixed && e.shiftKey) {
    shared.guides = []
    return { ...snap45(fixed.x, fixed.y, p, true), bind: null }
  }
  return { ...softSnap(p, e, targets), bind: null }
}

export { anchorAt, anchors, gridOn, gsnap, resolvePoint, snapBox, snapOn, snapTargets, softSnap }
