import { rnd, esc } from '../util.js'
import { shared } from './core.js'
import { RO, TEXTY, doc, elements, isHid, isLk, safe, toast, undoManager } from './core.js'
import { patch, setSelection, syncBound } from './docops.js'
import { fitH, fmtDate } from './render.js'
import { snapOn } from './snap.js'
import { editor } from './textedit.js'
import { applyView, toScreen, view } from './view.js'
import { abox, bbox, centerOf, rotatedCopy, shifted, union } from '../lib/geometry.js'
import { isSeg, normAngle, num } from '../lib/model.js'

function applyRotation(origins, d, pv) {
  const set = new Set(origins.keys())
  doc.transact(() => {
    for (const [id, o] of origins) {
      if (isLk(o) || o.type === 'frame') continue
      const n = { ...rotatedCopy(o, d, pv), mt: Date.now(), mb: shared.myName }
      if (isSeg(o.type)) {
        if (o.b1 && !set.has(o.b1.id)) delete n.b1
        if (o.b2 && !set.has(o.b2.id)) delete n.b2
      }
      elements.set(id, n)
    }
    syncBound(set)
  })
}

const FLIPPABLE = new Set(['poly', 'image', 'icon', 'pen'])

function flippedCopy(o, axis, pv) {
  const H = axis === 'h'
  if (isSeg(o.type)) {
    const m = (x, y) => (H ? { x: 2 * pv.x - x, y } : { x, y: 2 * pv.y - y })
    const a = m(num(o.x), num(o.y)),
      b = m(num(o.x2), num(o.y2))
    return { ...o, x: a.x, y: a.y, x2: b.x, y2: b.y }
  }
  const c = centerOf(bbox(o)),
    n = H ? { x: 2 * pv.x - c.x, y: c.y } : { x: c.x, y: 2 * pv.y - c.y }
  const m = { ...o }
  const rot = num(o.rot)
  if (o.type === 'pen' && Array.isArray(o.points)) {
    const p = o.points.slice()
    let lo = Infinity,
      hi = -Infinity
    for (let i = 0; i < p.length; i += 2) {
      lo = Math.min(lo, p[i])
      hi = Math.max(hi, p[i])
    }
    for (let i = 0; i < p.length; i += 2) p[i] = lo + hi - p[i]
    m.points = p
  } else if (FLIPPABLE.has(o.type)) m.fx = !o.fx
  m.rot = normAngle(FLIPPABLE.has(o.type) && !H ? 180 - rot : -rot) || 0
  return shifted(m, n.x - c.x, n.y - c.y)
}

function flipSelection(axis) {
  if (RO) return
  const ids = [...shared.selection].filter((i) => {
    const el = elements.get(i)
    return el && !isLk(el) && !isHid(el) && el.type !== 'frame'
  })
  if (!ids.length) return
  undoManager.stopCapturing()
  const origins = new Map(ids.map((i) => [i, elements.get(i)]))
  const pv = centerOf(union(ids.map((i) => abox(elements.get(i)))))
  const set = new Set(ids)
  doc.transact(() => {
    for (const [id, o] of origins) {
      const n = { ...flippedCopy(o, axis, pv), mt: Date.now(), mb: shared.myName }
      if (isSeg(o.type)) {
        if (o.b1 && !set.has(o.b1.id)) delete n.b1
        if (o.b2 && !set.has(o.b2.id)) delete n.b2
      }
      elements.set(id, n)
    }
    syncBound(set)
  })
}

function stickyInfo(e) {
  const edited = e.mt && e.ct && e.mt - e.ct > 1500
  const txt =
    `${e.au || '?'} · ${fmtDate(e.ct || e.mt)}${edited ? ' · modifié ' + fmtDate(e.mt) : ''}`.slice(
      0,
      Math.max(8, Math.floor((e.w - 14) / 5.4)),
    )
  return (
    `<text x="${e.x + 8}" y="${e.y + e.h - 6}` +
    `" font-size="9.5" fill="#000" fill-opacity=".5" font-family="system-ui, sans-serif">` +
    `${esc(txt)}</text>`
  )
}

function toggleStickyInfo() {
  const ids = [...shared.selection].filter((i) => {
    const el = elements.get(i)
    return el && el.type === 'sticky' && !isLk(el)
  })
  if (!ids.length) return
  const on = !ids.every((i) => elements.get(i).inf)
  undoManager.stopCapturing()
  doc.transact(() => ids.forEach((i) => patch(i, { inf: on })))
}

function rotateSelection(d) {
  const ids = [...shared.selection].filter((i) => {
    const el = elements.get(i)
    return el && !isLk(el) && !isHid(el)
  })
  if (!ids.length) return
  undoManager.stopCapturing()
  applyRotation(
    new Map(ids.map((i) => [i, elements.get(i)])),
    d,
    centerOf(union(ids.map((i) => abox(elements.get(i))))),
  )
}

function snapAngle(a, e) {
  if (e.shiftKey) return Math.round(a / 15) * 15
  if (!snapOn(e)) return a
  const r = Math.round(a / 45) * 45
  return Math.abs(a - r) < 3 ? r : a
}

function expandGroups(ids) {
  const set = new Set(ids)
  const gs = new Set([...set].map((id) => elements.get(id)?.g).filter(Boolean))
  if (!gs.size) return set
  for (const [id, el] of elements) if (el.g && gs.has(el.g)) set.add(id)
  return set
}

const groupMates = (id) => [...expandGroups([id])]

function groupSelection() {
  const ids = [...shared.selection].filter((id) => {
    const el = elements.get(id)
    return el && !isLk(el)
  })
  if (ids.length < 2) return toast('Sélectionnez au moins deux éléments à grouper')
  const gid = rnd(8)
  undoManager.stopCapturing()
  doc.transact(() => ids.forEach((id) => patch(id, { g: gid })))
  setSelection(ids)
  toast('Groupe créé (double-clic pour modifier un seul élément)')
}

function ungroupSelection() {
  const ids = [...shared.selection].filter((id) => elements.get(id)?.g)
  if (!ids.length) return toast('Aucun groupe dans la sélection')
  undoManager.stopCapturing()
  doc.transact(() => ids.forEach((id) => patch(id, { g: '' })))
  setSelection([...shared.selection], true)
  toast('Groupe dissous')
}

function selectionUnits() {
  const map = new Map()
  for (const id of shared.selection) {
    const el = elements.get(id)
    if (!el || isHid(el) || isLk(el)) continue
    const k = el.g || id
    if (!map.has(k)) map.set(k, [])
    map.get(k).push(id)
  }
  return [...map.values()].map((ids) => ({
    ids,
    box: union(ids.map((i) => abox(elements.get(i)))),
  }))
}

function moveEach(items) {
  const ids = new Set(items.map((i) => i[0]))
  doc.transact(() => {
    for (const [id, o, dx, dy] of items) {
      if (!dx && !dy) continue
      const n = { ...shifted(o, dx, dy), mt: Date.now(), mb: shared.myName }
      if (isSeg(o.type)) {
        if (o.b1 && !ids.has(o.b1.id)) delete n.b1
        if (o.b2 && !ids.has(o.b2.id)) delete n.b2
      }
      elements.set(id, n)
    }
    syncBound(ids)
  })
}

function alignSelection(mode) {
  const us = selectionUnits()
  if (us.length < 2) return toast('Sélectionnez au moins deux éléments à aligner')
  const ref = union(us.map((u) => u.box))
  const items = []
  for (const u of us) {
    const b = u.box
    let dx = 0,
      dy = 0
    if (mode === 'left') dx = ref.x - b.x
    else if (mode === 'right') dx = ref.x + ref.w - (b.x + b.w)
    else if (mode === 'hcenter') dx = ref.x + ref.w / 2 - (b.x + b.w / 2)
    else if (mode === 'top') dy = ref.y - b.y
    else if (mode === 'bottom') dy = ref.y + ref.h - (b.y + b.h)
    else if (mode === 'vcenter') dy = ref.y + ref.h / 2 - (b.y + b.h / 2)
    for (const id of u.ids) items.push([id, elements.get(id), dx, dy])
  }
  undoManager.stopCapturing()
  moveEach(items)
}

function distributeSelection(axis) {
  const us = selectionUnits()
  if (us.length < 3) return toast('Sélectionnez au moins trois éléments à répartir')
  const h = axis === 'h'
  const pos = (b) => (h ? b.x : b.y),
    len = (b) => (h ? b.w : b.h)
  us.sort((a, b) => pos(a.box) - pos(b.box))
  const first = pos(us[0].box)
  const last = Math.max(...us.map((u) => pos(u.box) + len(u.box)))
  const gap = (last - first - us.reduce((t, u) => t + len(u.box), 0)) / (us.length - 1)
  let at = first
  const items = []
  for (const u of us) {
    const d = at - pos(u.box)
    for (const id of u.ids) items.push([id, elements.get(id), h ? d : 0, h ? 0 : d])
    at += len(u.box) + gap
  }
  undoManager.stopCapturing()
  moveEach(items)
}

function reveal(id) {
  const el = elements.get(id)
  if (!el) return
  const b = abox(el)
  const a = toScreen(b.x, b.y),
    c = toScreen(b.x + b.w, b.y + b.h)
  let dx = 0,
    dy = 0
  if (c.x > innerWidth - 80) dx = innerWidth - 80 - c.x
  else if (a.x < 80) dx = 80 - a.x
  if (c.y > innerHeight - 110) dy = innerHeight - 110 - c.y
  else if (a.y < 80) dy = 80 - a.y
  if (dx || dy) {
    view.x += dx
    view.y += dy
    applyView()
  }
}

const LIST_RE = { bullet: /^• /, num: /^\d+\. / }
const LIST_ANY = /^(• |\d+\. )/

function toggleList(text, kind, from, to) {
  const lines = text.split('\n')
  const starts = []
  let pos = 0
  for (const l of lines) {
    starts.push(pos)
    pos += l.length + 1
  }
  const lineAt = (p) => {
    let i = 0
    while (i + 1 < starts.length && starts[i + 1] <= p) i++
    return i
  }
  let i0 = 0,
    i1 = lines.length - 1
  if (from !== undefined) {
    i0 = lineAt(from)
    i1 = lineAt(to > from ? to - 1 : to)
  }
  let targets = []
  for (let i = i0; i <= i1; i++) if (lines[i].trim()) targets.push(i)
  if (!targets.length && i0 === i1) targets = [i0]
  const all = targets.length > 0 && targets.every((i) => LIST_RE[kind].test(lines[i]))
  let n = 1
  for (const i of targets) {
    const bare = lines[i].replace(LIST_ANY, '')
    lines[i] = all ? bare : (kind === 'bullet' ? '• ' : `${n++}. `) + bare
  }
  const out = lines.join('\n')
  const ns = []
  pos = 0
  for (const l of lines) {
    ns.push(pos)
    pos += l.length + 1
  }
  const last = Math.max(...targets, i0)
  const endOf = (i) => ns[i] + lines[i].length
  return from !== undefined && to > from
    ? { text: out, a: ns[i0], b: endOf(i1) }
    : { text: out, a: endOf(last), b: endOf(last) }
}

function applyList(kind) {
  undoManager.stopCapturing()
  if (editor && shared.selection.has(editor.id)) {
    const ta = editor.ta
    const r = toggleList(ta.value, kind, ta.selectionStart, ta.selectionEnd)
    ta.value = r.text
    ta.setSelectionRange(r.a, r.b)
    ta.dispatchEvent(new Event('input'))
    return
  }
  doc.transact(() => {
    const moved = new Set()
    for (const id of shared.selection) {
      const el = elements.get(id)
      if (!el || isLk(el) || !TEXTY.has(el.type)) continue
      const e = safe(el)
      const text = toggleList(e.text, kind).text
      const upd = { text }
      if (e.rt.length) upd.rt = []
      if (el.type === 'text') {
        upd.h = fitH({ ...e, text, rt: [] })
        moved.add(id)
      }
      patch(id, upd)
    }
    if (moved.size) syncBound(moved)
  })
}

function listEnter(ta) {
  const v = ta.value,
    p = ta.selectionStart
  if (ta.selectionEnd !== p) return false
  const ls = v.lastIndexOf('\n', p - 1) + 1
  const m = /^(• |(\d+)\. )/.exec(v.slice(ls, p))
  if (!m) return false
  const le = v.indexOf('\n', p)
  const rest = v.slice(p, le === -1 ? v.length : le)
  if (p - ls === m[0].length && !rest) ta.setRangeText('', ls, p, 'end')
  else ta.setRangeText('\n' + (m[2] ? `${+m[2] + 1}. ` : '• '), p, p, 'end')
  ta.dispatchEvent(new Event('input'))
  return true
}

export {
  alignSelection,
  applyList,
  applyRotation,
  distributeSelection,
  expandGroups,
  flipSelection,
  groupMates,
  groupSelection,
  listEnter,
  moveEach,
  reveal,
  rotateSelection,
  selectionUnits,
  snapAngle,
  stickyInfo,
  toggleStickyInfo,
  ungroupSelection,
}
