import { store } from '../util.js'
import { shared } from './core.js'
import { moveEach, reveal } from './arrange.js'
import { TKEYS, doc, elements, isHid, isLk, safe, toast, undoManager } from './core.js'
import { create, patch, setSelection } from './docops.js'
import { DIRS } from './render.js'
import { anchors } from './snap.js'
import { edit } from './textedit.js'
import { abox, centerOf, hits } from '../lib/geometry.js'
import { isSeg } from '../lib/model.js'

const NODE_TYPES = new Set(['rect', 'ellipse', 'poly', 'sticky', 'card', 'icon'])

const DIRI = { t: 0, r: 2, b: 4, l: 6 },
  OPP = { t: 4, r: 6, b: 0, l: 2 }

const isNode = (el) => !!el && NODE_TYPES.has(el.type)

const freeNode = (x, y, w, h, but) =>
  ![...elements].some(
    ([id, o]) =>
      id !== but &&
      isNode(o) &&
      !isHid(o) &&
      hits(abox(o), { x: x + 4, y: y + 4, w: w - 8, h: h - 8 }),
  )

const connectorsOf = () =>
  [...elements.values()].filter(
    (c) => isSeg(c.type) && c.b1 && c.b2 && elements.get(c.b1.id) && elements.get(c.b2.id),
  )

const nodeProps = (el) => {
  const props = {}
  for (const k of ['r', 'k', 'ic', 'color', 'fm', 'fc', 'sw', 'ds', 'sh', 'op', 'ly', ...TKEYS])
    if (k in el) props[k] = el[k]
  return props
}

function linkNodes(from, i1, to, i2, extra = {}) {
  const a = anchors(elements.get(from), from)[i1],
    b = anchors(elements.get(to), to)[i2]
  const src = elements.get(from)
  return create('arrow', {
    x: a.x,
    y: a.y,
    x2: b.x,
    y2: b.y,
    b1: { id: from, i: i1 },
    b2: { id: to, i: i2 },
    ...(src.ly ? { ly: src.ly } : {}),
    ...extra,
  })
}

function quickCreate(id, dir) {
  const el = elements.get(id)
  if (!el || isLk(el) || !isNode(el)) return
  const e = safe(el)
  let x = e.x,
    y = e.y
  if (dir === 'r') x = e.x + e.w + 80
  else if (dir === 'l') x = e.x - e.w - 80
  else if (dir === 't') y = e.y - e.h - 80
  else y = e.y + e.h + 80
  const perp = dir === 'r' || dir === 'l' ? [0, e.h + 30] : [e.w + 30, 0]
  for (let n = 0; n < 30 && !freeNode(x, y, e.w, e.h); n++) {
    x += perp[0]
    y += perp[1]
  }
  undoManager.stopCapturing()
  let nid
  const mm = inMindmap(id)
  const spec = el.mm ? { type: 'rect', r: 24, w: 150, h: 56, fm: 'opaque', fs: 16, b: false } : null
  doc.transact(() => {
    nid = create(spec ? spec.type : el.type, {
      ...nodeProps(el),
      ...(spec || {}),
      x,
      y,
      w: spec ? spec.w : e.w,
      h: spec ? spec.h : e.h,
      ...(mm && (dir === 't' || dir === 'b') ? { mv: dir } : {}),
    })
    linkNodes(id, DIRI[dir], nid, OPP[dir], mm ? { cn: 'curve', ah: 'none', sw: 3 } : {})
  })
  afterNodeAdded(nid, id)
  setSelection([nid], true)
  reveal(nid)
  setTimeout(() => edit(nid), 0)
}

const BRANCH = [
  '#3b55e6',
  '#2f9e44',
  '#f08c00',
  '#e03131',
  '#1098ad',
  '#7048e8',
  '#d6336c',
  '#5c940d',
]

const connectorEntries = () =>
  [...elements].filter(
    ([, c]) => isSeg(c.type) && c.b1 && c.b2 && elements.get(c.b1.id) && elements.get(c.b2.id),
  )

const rootOf = (id) => {
  let cur_ = id
  for (let n = 0; n < 60; n++) {
    const pl = parentLink(cur_)
    if (!pl) break
    cur_ = pl.b1.id
  }
  return cur_
}

const inMindmap = (id) => !!elements.get(rootOf(id))?.mm

shared.autoGrow = store.get('pb-autolayout') === '1'

function treeUnder(rootId) {
  const out = new Map()
  for (const [cid, c] of connectorEntries()) {
    if (!out.has(c.b1.id)) out.set(c.b1.id, [])
    out.get(c.b1.id).push([cid, c])
  }
  const children = new Map(),
    via = new Map(),
    seen = new Set([rootId]),
    q = [rootId]
  while (q.length) {
    const u = q.shift(),
      ch = []
    for (const [cid, c] of out.get(u) || []) {
      const v = c.b2.id
      if (seen.has(v) || !isNode(elements.get(v)) || isLk(elements.get(v))) continue
      seen.add(v)
      ch.push(v)
      via.set(v, cid)
      q.push(v)
    }
    ch.sort((a, b) => abox(elements.get(a)).y - abox(elements.get(b)).y)
    children.set(u, ch)
  }
  return { children, via, nodes: seen }
}

function mmLayout(rootId, keepSides = false) {
  const root = elements.get(rootId)
  if (!isNode(root)) return
  const { children, via, nodes } = treeUnder(rootId)
  const box = (id) => abox(elements.get(id))
  const GX = 70,
    GY = 18,
    VG = 26
  const mvOf = (id) => {
    const v = elements.get(id)?.mv
    return v === 't' || v === 'b' ? v : ''
  }
  const nk = (id) => (children.get(id) || []).filter((k) => !mvOf(k))
  const vk = (id, d) => (children.get(id) || []).filter((k) => mvOf(k) === d)
  const vroom = (id, d) => vk(id, d).reduce((t, k) => t + VG + box(k).h, 0)
  const span = new Map()
  const calc = (id) => {
    const ch = nk(id)
    const own = box(id).h + 2 * Math.max(vroom(id, 't'), vroom(id, 'b'))
    const v = Math.max(own, ch.reduce((t, k) => t + calc(k), 0) + GY * Math.max(0, ch.length - 1))
    span.set(id, v)
    vk(id, 't').concat(vk(id, 'b')).forEach(calc)
    return v
  }
  const kids = nk(rootId)
  kids.forEach(calc)
  vk(rootId, 't').concat(vk(rootId, 'b')).forEach(calc)
  const rb = box(rootId),
    rc = centerOf(rb)
  const R = [],
    L = []
  const pref = new Map(
    kids.map((k) => {
      const cx = centerOf(box(k)).x
      return [k, !keepSides ? 0 : cx < rc.x - 1 ? -1 : cx > rc.x + 1 ? 1 : 0]
    }),
  )
  let sr = 0,
    sl = 0
  for (const k of kids) {
    const p = pref.get(k)
    if (p > 0) sr += span.get(k) + GY
    else if (p < 0) sl += span.get(k) + GY
  }
  const sideOf = new Map()
  for (const k of kids) {
    let p = pref.get(k)
    if (!p) {
      p = sr <= sl ? 1 : -1
      if (p > 0) sr += span.get(k) + GY
      else sl += span.get(k) + GY
    }
    sideOf.set(k, p)
  }
  for (const k of kids) (sideOf.get(k) > 0 ? R : L).push(k)
  const target = new Map(),
    side = new Map()
  const stack = (list, dir, edge, from) => {
    let at = from
    for (const k of list) {
      place(k, dir, edge, at)
      at += span.get(k) + GY
    }
  }
  const total = (list) =>
    list.reduce((t, k) => t + span.get(k), 0) + GY * Math.max(0, list.length - 1)
  const vplace = (id, dir, x, y) => {
    const b = box(id)
    for (const d of ['t', 'b']) {
      let off = 0
      for (const v of vk(id, d)) {
        const bv = box(v)
        const tx = x + b.w / 2 - bv.w / 2,
          ty = d === 't' ? y - off - VG - bv.h : y + b.h + off + VG
        off += VG + bv.h
        target.set(v, { x: tx, y: ty })
        side.set(v, dir)
        const ch = nk(v)
        stack(ch, dir, dir > 0 ? tx + bv.w : tx, ty + bv.h / 2 - total(ch) / 2)
        vplace(v, dir, tx, ty)
      }
    }
  }
  function place(id, dir, edge, start) {
    const b = box(id),
      s_ = span.get(id),
      x = dir > 0 ? edge + GX : edge - GX - b.w,
      y = start + s_ / 2 - b.h / 2
    target.set(id, { x, y })
    side.set(id, dir)
    const ch = nk(id)
    stack(ch, dir, dir > 0 ? x + b.w : x, start + (s_ - total(ch)) / 2)
    vplace(id, dir, x, y)
  }
  for (const [list, dir] of [
    [R, 1],
    [L, -1],
  ])
    stack(list, dir, dir > 0 ? rb.x + rb.w : rb.x, rc.y - total(list) / 2)
  vplace(rootId, 1, rb.x, rb.y)
  doc.transact(() => {
    for (const [v, cid] of via) {
      const dir = side.get(v),
        c = elements.get(cid)
      if (dir === undefined || !c) continue
      const m = mvOf(v)
      const i1 = m ? (m === 't' ? 0 : 4) : dir > 0 ? 2 : 6,
        i2 = m ? (m === 't' ? 4 : 0) : dir > 0 ? 6 : 2
      patch(cid, { b1: { id: c.b1.id, i: i1 }, b2: { id: v, i: i2 }, cn: 'curve', ah: 'none' })
    }
  })
  const items = [...target].map(([id, t]) => {
    const b = box(id)
    return [id, elements.get(id), t.x - b.x, t.y - b.y]
  })
  for (const id of nodes) if (!target.has(id)) items.push([id, elements.get(id), 0, 0])
  moveEach(items)
}

function colorBranches(rootId) {
  const { children, via } = treeUnder(rootId)
  const paint = (id, col) => {
    doc.transact(() => {
      patch(id, { color: col })
      const cid = via.get(id)
      if (cid) patch(cid, { color: col })
      for (const k of children.get(id) || []) paint(k, col)
    })
  }
  ;(children.get(rootId) || []).forEach((k, i) => paint(k, BRANCH[i % BRANCH.length]))
}

function afterNodeAdded(nid, parentId) {
  const root = rootOf(parentId)
  if (elements.get(root)?.mm) {
    const pl = parentLink(nid)
    const col =
      parentId === root
        ? BRANCH[
            ((treeUnder(root).children.get(root) || []).length - 1 + BRANCH.length) % BRANCH.length
          ]
        : elements.get(parentId).color
    doc.transact(() => {
      patch(nid, { color: col })
      if (pl) {
        const cid = connectorEntries().find(([, c]) => c === pl)?.[0]
        if (cid) patch(cid, { color: col })
      }
    })
    mmLayout(root, true)
  } else if (shared.autoGrow) {
    const keep = shared.selection
    shared.selection = new Set([root])
    autoLayout('h', true)
    shared.selection = keep
  }
}

const parentLink = (id) => connectorsOf().find((c) => c.b2.id === id && c.b1.id !== id)

const dirLetter = (dx, dy) =>
  Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'r' : 'l') : dy >= 0 ? 'b' : 't'

function addChild(id) {
  const el = elements.get(id)
  if (!isNode(el)) return toast('Sélectionnez une forme ou une note')
  const pl = parentLink(id)
  let d = 'r'
  if (el.mm && !pl) {
    const rc = centerOf(abox(el)).x
    let n = 0
    for (const [, c] of connectorEntries())
      if (c.b1.id === id) {
        const t = elements.get(c.b2.id)
        if (t) n += centerOf(abox(t)).x < rc ? -1 : 1
      }
    d = n > 0 ? 'l' : 'r'
  }
  if (pl) {
    const a = centerOf(abox(elements.get(pl.b1.id))),
      b = centerOf(abox(el))
    d = dirLetter(b.x - a.x, b.y - a.y)
  }
  quickCreate(id, d)
}

function addSibling(id) {
  const el = elements.get(id)
  if (!isNode(el) || isLk(el)) return
  const pl = parentLink(id)
  if (!pl) return toast("Ce nœud n'a pas de parent : ajoutez d'abord un enfant au nœud racine")
  const e = safe(el)
  const horiz = DIRS[pl.b1.i] && Math.abs(DIRS[pl.b1.i][0]) >= Math.abs(DIRS[pl.b1.i][1])
  const step = horiz ? [0, e.h + 30] : [e.w + 30, 0]
  let x = e.x + step[0],
    y = e.y + step[1]
  for (let n = 0; n < 30 && !freeNode(x, y, e.w, e.h); n++) {
    x += step[0]
    y += step[1]
  }
  undoManager.stopCapturing()
  let nid
  doc.transact(() => {
    nid = create(el.type, { ...nodeProps(el), x, y, w: e.w, h: e.h })
    linkNodes(pl.b1.id, pl.b1.i, nid, pl.b2.i, {
      cn: pl.cn,
      color: pl.color,
      sw: pl.sw,
      ds: pl.ds,
      ah: pl.ah,
    })
  })
  afterNodeAdded(nid, pl.b1.id)
  setSelection([nid], true)
  reveal(nid)
  setTimeout(() => edit(nid), 0)
}

function autoLayout(axis, quiet = false) {
  const sel = [...shared.selection].filter(
    (id) => isNode(elements.get(id)) && !isLk(elements.get(id)),
  )
  if (!sel.length) return toast("Sélectionnez le nœud de départ d'un diagramme")
  const out = new Map(),
    inn = new Map()
  for (const c of connectorsOf()) {
    if (!out.has(c.b1.id)) out.set(c.b1.id, [])
    if (!inn.has(c.b2.id)) inn.set(c.b2.id, [])
    out.get(c.b1.id).push(c.b2.id)
    inn.get(c.b2.id).push(c.b1.id)
  }
  const nodes = new Set(sel)
  const queue = [...sel]
  while (queue.length) {
    const u = queue.pop()
    for (const v of out.get(u) || [])
      if (!nodes.has(v) && isNode(elements.get(v)) && !isLk(elements.get(v))) {
        nodes.add(v)
        queue.push(v)
      }
  }
  if (nodes.size < 2) return toast("Aucune flèche ne part de ce nœud : reliez d'abord des éléments")
  let roots = sel.filter((id) => !(inn.get(id) || []).some((p) => nodes.has(p)))
  if (!roots.length) roots = [sel[0]]
  const H = axis === 'h'
  const box = (id) => abox(elements.get(id))
  const cross = (id) => (H ? box(id).y : box(id).x)
  const children = new Map(),
    level = new Map(roots.map((r) => [r, 0])),
    seen = new Set(roots)
  let frontier = [...roots]
  while (frontier.length) {
    const next = []
    for (const u of frontier) {
      const ch = []
      for (const v of out.get(u) || [])
        if (nodes.has(v) && !seen.has(v)) {
          seen.add(v)
          level.set(v, level.get(u) + 1)
          ch.push(v)
          next.push(v)
        }
      children.set(
        u,
        ch.sort((a, b) => cross(a) - cross(b)),
      )
    }
    frontier = next
  }
  const GAP_L = 90,
    GAP_S = 28
  const size = (id) => (H ? box(id).h : box(id).w)
  const depth = (id) => (H ? box(id).w : box(id).h)
  const thick = []
  for (const [id, l] of level) thick[l] = Math.max(thick[l] || 0, depth(id))
  const pos = []
  let acc = 0
  thick.forEach((t, l) => {
    pos[l] = acc
    acc += t + GAP_L
  })
  const span = new Map()
  const calc = (id) => {
    const ch = children.get(id) || []
    const tot = ch.reduce((t, c) => t + calc(c), 0) + GAP_S * Math.max(0, ch.length - 1)
    const v = Math.max(size(id), tot)
    span.set(id, v)
    return v
  }
  roots.forEach(calc)
  const ox = Math.min(...roots.map((r) => (H ? box(r).x : box(r).y)))
  let at = Math.min(...roots.map(cross))
  const target = new Map()
  const place = (id, start) => {
    const ch = children.get(id) || [],
      s = span.get(id),
      b = box(id),
      c = start + s / 2
    target.set(
      id,
      H
        ? { x: ox + pos[level.get(id)], y: c - b.h / 2 }
        : { x: c - b.w / 2, y: ox + pos[level.get(id)] },
    )
    const used = ch.reduce((t, k) => t + span.get(k), 0) + GAP_S * Math.max(0, ch.length - 1)
    let q = start + (s - used) / 2
    for (const k of ch) {
      place(k, q)
      q += span.get(k) + GAP_S
    }
  }
  for (const r of roots) {
    place(r, at)
    at += span.get(r) + GAP_S
  }
  undoManager.stopCapturing()
  moveEach(
    [...target].map(([id, t]) => {
      const b = box(id)
      return [id, elements.get(id), t.x - b.x, t.y - b.y]
    }),
  )
  if (!quiet) {
    setSelection([...target.keys()], true)
    toast(`${target.size} éléments organisés`)
  }
}

export {
  NODE_TYPES,
  addChild,
  addSibling,
  autoLayout,
  colorBranches,
  isNode,
  linkNodes,
  mmLayout,
  quickCreate,
  rootOf,
  treeUnder,
}
