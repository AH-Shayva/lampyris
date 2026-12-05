import { rnd, store } from '../util.js'
import { shared } from './core.js'
import { a11ySel } from './a11y.js'
import { expandGroups } from './arrange.js'
import {
  $,
  RO,
  TEXTY,
  TKEYS,
  activeLy,
  awareness,
  doc,
  elements,
  hiddenLayers,
  isHid,
  isLk,
  layerInfo,
  layerOf,
  meta,
  safe,
  svg,
  toast,
  trash,
  undoManager,
} from './core.js'
import { cmRender } from './discussion.js'
import { setTool } from './eraser.js'
import { renderLayersMenu } from './libpanel.js'
import { applyStyle, renderProps } from './props.js'
import { renderAll, renderOverlay } from './render.js'
import { anchors } from './snap.js'
import { HEX, SHAPE_TYPES, clamp, isSeg, isShapeT, num } from '../lib/model.js'
import { abox, shifted } from '../lib/geometry.js'
import { INK } from '../lib/color.js'

const patch = (id, obj) => {
  const el = elements.get(id)
  if (el) elements.set(id, { ...el, ...obj, mt: Date.now(), mb: shared.myName })
}

function boundLines(ids) {
  const out = []
  for (const [lid, el] of elements)
    if (isSeg(el.type) && ((el.b1 && ids.has(el.b1.id)) || (el.b2 && ids.has(el.b2.id))))
      out.push([lid, el])
  return out
}

function syncBound(ids) {
  for (const [lid, el] of boundLines(ids)) {
    const u = {}
    for (const [bd, kx, ky] of [
      [el.b1, 'x', 'y'],
      [el.b2, 'x2', 'y2'],
    ]) {
      if (!bd || !ids.has(bd.id)) continue
      const shape = elements.get(bd.id)
      const a = shape && anchors(shape, bd.id)[bd.i]
      if (a) {
        u[kx] = a.x
        u[ky] = a.y
      }
    }
    if (Object.keys(u).length) elements.set(lid, { ...el, ...u })
  }
}

function unbind(ids) {
  for (const [lid, el] of boundLines(ids)) {
    const n = { ...el }
    if (n.b1 && ids.has(n.b1.id)) delete n.b1
    if (n.b2 && ids.has(n.b2.id)) delete n.b2
    elements.set(lid, n)
  }
}

function setEnd(id, upd, key, bd) {
  const el = elements.get(id)
  if (!el) return
  const n = { ...el, ...upd }
  if (bd) n[key] = bd
  else delete n[key]
  elements.set(id, n)
}

function moveElements(origins, dx, dy) {
  const ids = new Set(origins.keys())
  doc.transact(() => {
    for (const [id, o] of origins) {
      if (isLk(o)) continue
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

const DRAW = new Set(['sticky', 'shape', 'line', 'arrow', 'pen', 'brush', 'highlighter', 'text'])

const STROKY = new Set([
  'rect',
  'ellipse',
  'poly',
  'shape',
  'frame',
  'table',
  'card',
  'icon',
  'line',
  'arrow',
  'pen',
  'brush',
  'highlighter',
])

const ckey = (t) => (isShapeT(t) ? 'shape' : t)

const cur = {
  colors: {
    sticky: '#ffd966',
    text: INK,
    shape: '#3b55e6',
    line: INK,
    arrow: INK,
    pen: INK,
    brush: INK,
    highlighter: '#ffd966',
  },
  sw: 3,
  hlsw: 18,
  bsw: 8,
  smooth: 2,
  er: { mode: 'full', size: 24 },
  ex: { highlighter: { op: 0.4, lc: 'square' } },
  fm: 'transparent',
  fc: null,
  tx: {},
}

try {
  const o = JSON.parse(store.get('pb-er') || '{}')
  if (o.mode === 'full' || o.mode === 'part') cur.er.mode = o.mode
  if (Number.isFinite(o.size)) cur.er.size = clamp(o.size, 4, 100)
} catch {}

{
  const v = parseFloat(store.get('pb-smooth'))
  if (Number.isFinite(v)) cur.smooth = clamp(v, 0, 10)
}

try {
  const o = JSON.parse(store.get('pb-draw') || '{}')
  if (o.colors && typeof o.colors === 'object')
    for (const [k, v] of Object.entries(o.colors))
      if (k in cur.colors && HEX.test(v)) cur.colors[k] = v
  for (const k of ['sw', 'hlsw', 'bsw']) if (Number.isFinite(o[k])) cur[k] = clamp(o[k], 1, 80)
  if (['opaque', 'transparent', 'none'].includes(o.fm)) cur.fm = o.fm
} catch {}

const saveDraw = () =>
  store.set(
    'pb-draw',
    JSON.stringify({ colors: cur.colors, sw: cur.sw, hlsw: cur.hlsw, bsw: cur.bsw, fm: cur.fm }),
  )

const saveEraser = () => store.set('pb-er', JSON.stringify(cur.er))

function create(type, props) {
  const id = rnd(10)
  const now = Date.now()
  const o = {
    type,
    z: now,
    color: cur.colors[ckey(type)],
    text: '',
    sw: cur.sw,
    ...(cur.ex[ckey(type)] || {}),
    ...props,
    au: shared.myName,
    ct: now,
    mt: now,
    mb: shared.myName,
  }
  if (layerInfo().list.length > 1) o.ly = activeLy()
  if (SHAPE_TYPES.has(type)) {
    o.fm = props && props.fm ? props.fm : cur.fm
    if (cur.fc && !(props && props.fm)) o.fc = cur.fc
  }
  if (TEXTY.has(type)) Object.assign(o, cur.tx[ckey(type)], props)
  elements.set(id, o)
  return id
}

function setSelection(ids, solo = false) {
  shared.selection = solo ? new Set(ids) : expandGroups(ids)
  awareness.setLocalStateField('selection', [...shared.selection])
  renderOverlay()
  renderProps()
  cmRender()
  a11ySel()
}

// corbeille plafonné en nombre et poids
const TRASH_MAX = 200,
  TRASH_BYTES = 3e6

function trashPut(ids) {
  const t = Date.now()
  for (const id of ids) {
    const el = elements.get(id)
    if (el) trash.set(id, { el, t, n: JSON.stringify(el).length, by: shared.myName || '' })
  }
  const all = [...trash.entries()].sort((a, b) => a[1].t - b[1].t)
  let bytes = all.reduce((n, [, v]) => n + (v.n || 0), 0),
    count = all.length
  for (const [id, v] of all) {
    if (count <= TRASH_MAX && bytes <= TRASH_BYTES) break
    trash.delete(id)
    count--
    bytes -= v.n || 0
  }
}

const trashDelete = (ids) =>
  doc.transact(() => {
    unbind(new Set(ids))
    trashPut(ids)
    ids.forEach((id) => elements.delete(id))
  })

elements.observe((ev) =>
  ev.keysChanged.forEach((k) => {
    if (!RO && trash.has(k) && elements.has(k)) trash.delete(k)
  }),
)

function deleteSelection() {
  if (!shared.selection.size) return
  const ids = new Set([...shared.selection].filter((id) => !elements.get(id)?.lk))
  if (!ids.size) return toast('Élément verrouillé : déverrouille-le pour le supprimer')
  undoManager.stopCapturing()
  trashDelete([...ids])
  setSelection([...shared.selection].filter((id) => !ids.has(id)))
}

const STYLE_KEYS = ['color', 'sw', 'fm', 'fc', 'ds', 'sh', 'sd', 'op', 'ah', 'cn', 'lc', ...TKEYS]

let copiedStyle = null,
  painter = false

function copyStyle() {
  const el = elements.get([...shared.selection][0])
  if (!el) return toast("Sélectionnez d'abord un objet dont copier le style")
  const e = safe(el)
  copiedStyle = {}
  for (const k of STYLE_KEYS) copiedStyle[k] = e[k]
  toast("Style copié : Coller le style, ou le pinceau, l'applique à un autre objet")
  renderProps(true)
}

function pasteStyle(ids) {
  if (!copiedStyle) return toast('Aucun style copié')
  const keep = shared.selection,
    memo = JSON.stringify({
      c: cur.colors,
      sw: cur.sw,
      hl: cur.hlsw,
      ex: cur.ex,
      fm: cur.fm,
      fc: cur.fc,
      tx: cur.tx,
    })
  shared.selection = new Set([...ids].filter((id) => elements.get(id)))
  if (!shared.selection.size) {
    shared.selection = keep
    return
  }
  undoManager.stopCapturing()
  applyStyle({ ...copiedStyle }, false)
  shared.selection = keep
  const m = JSON.parse(memo)
  Object.assign(cur, { colors: m.c, sw: m.sw, hlsw: m.hl, ex: m.ex, fm: m.fm, fc: m.fc, tx: m.tx })
  saveDraw()
  renderProps(true)
}

function setPainter(on) {
  if (on && !copiedStyle) {
    copyStyle()
    if (!copiedStyle) return
  }
  painter = on
  svg.style.cursor = on ? 'copy' : ''
  if (on) toast('Pinceau de style : cliquez sur les objets à mettre en forme (Échap pour finir)')
}

function toggleFlag(key) {
  const ids = [...(key === 'lk' ? withContents(shared.selection) : shared.selection)]
    .map((i) => (Array.isArray(i) ? i[0] : i))
    .filter((id) => elements.get(id))
  if (!ids.length) return
  const on = !ids.every((id) => elements.get(id)[key])
  undoManager.stopCapturing()
  doc.transact(() => ids.forEach((id) => patch(id, { [key]: on })))
  if (key === 'hid' && on) {
    setSelection([])
    toast(
      ids.length > 1
        ? 'Éléments masqués (bouton œil en bas à droite pour les réafficher)'
        : 'Élément masqué (bouton œil en bas à droite pour le réafficher)',
    )
  } else if (key === 'lk') toast(on ? 'Verrouillé' : 'Déverrouillé')
}

function setLayers(list) {
  doc.transact(() =>
    meta.set(
      'layers',
      list.map((l) => ({ id: l.id, name: l.name, lk: !!l.lk })),
    ),
  )
}

function moveToLayer(ids, lid) {
  const L = layerInfo()
  if (!L.byId.has(lid)) return
  const targets = [...ids].filter((id) => elements.get(id) && !isLk(elements.get(id)))
  if (!targets.length) return toast('Éléments verrouillés : rien à déplacer')
  undoManager.stopCapturing()
  doc.transact(() => targets.forEach((id) => patch(id, { ly: lid })))
}

function layerAction(act, lid, value) {
  const list = layerInfo().list.map((l) => ({ ...l }))
  const i = list.findIndex((l) => l.id === lid)
  if (act === 'add') {
    const l = { id: rnd(6), name: `Calque ${list.length + 1}`, lk: false }
    setLayers([...list, l])
    shared.activeLayer = l.id
    return
  }
  if (i < 0) return
  if (act === 'active') shared.activeLayer = lid
  else if (act === 'lock') {
    list[i].lk = !list[i].lk
    setLayers(list)
  } else if (act === 'rename') {
    list[i].name =
      String(value || '')
        .trim()
        .slice(0, 30) || list[i].name
    setLayers(list)
  } else if (act === 'up' && i < list.length - 1) {
    ;[list[i], list[i + 1]] = [list[i + 1], list[i]]
    setLayers(list)
  } else if (act === 'down' && i > 0) {
    ;[list[i], list[i - 1]] = [list[i - 1], list[i]]
    setLayers(list)
  } else if (act === 'eye') {
    hiddenLayers.has(lid) ? hiddenLayers.delete(lid) : hiddenLayers.add(lid)
    store.set('pb-hl', JSON.stringify([...hiddenLayers]))
    if (shared.selection.size)
      setSelection(
        [...shared.selection].filter((id) => elements.get(id) && !isHid(elements.get(id))),
        true,
      )
    renderAll()
    renderOverlay()
  } else if (act === 'del') {
    if (list.length < 2) return toast('Il faut garder au moins un calque')
    const n = [...elements.values()].filter((el) => layerOf(el).id === lid).length
    if (
      n &&
      !confirm(
        `Supprimer « ${list[i].name} » ? Ses ${n} élément${n > 1 ? 's' : ''} passe` +
          `${n > 1 ? 'nt' : ''} dans le calque voisin.`,
      )
    )
      return
    const to = (list[i - 1] || list[i + 1]).id
    doc.transact(() => {
      for (const [id, el] of elements) if (layerOf(el).id === lid) patch(id, { ly: to })
      meta.set(
        'layers',
        list.filter((l) => l.id !== lid).map((l) => ({ id: l.id, name: l.name, lk: !!l.lk })),
      )
    })
    hiddenLayers.delete(lid)
    if (shared.activeLayer === lid) shared.activeLayer = to
  } else if (act === 'tosel') moveToLayer(shared.selection, lid)
  renderAll()
  renderOverlay()
  renderLayersMenu()
  renderProps(true)
}

function mergeLayers(arr) {
  if (!Array.isArray(arr)) return
  const list = layerInfo().list.map((l) => ({ ...l }))
  for (const l of arr.slice(0, 30)) {
    if (
      !l ||
      typeof l.id !== 'string' ||
      !l.id ||
      list.some((x) => x.id === l.id.slice(0, 20)) ||
      list.length >= 30
    )
      continue
    list.push({
      id: l.id.slice(0, 20),
      name: String(l.name || 'Calque').slice(0, 30),
      lk: l.lk === true,
    })
  }
  if (list.length !== layerInfo().list.length) setLayers(list)
}

function showHidden() {
  const ids = [...elements].filter(([, el]) => el.hid === true).map(([id]) => id)
  if (!ids.length) return
  undoManager.stopCapturing()
  doc.transact(() => ids.forEach((id) => patch(id, { hid: false })))
  setTool('select')
  setSelection(ids)
}

function updateHiddenBtn() {
  const btn = $('#hiddenBtn')
  if (!btn) return
  const n = [...elements.values()].filter((el) => el.hid === true).length
  btn.hidden = n === 0
  btn.querySelector('span').textContent = n
  btn.title =
    `${n} élément${n > 1 ? 's' : ''} masqué${n > 1 ? 's' : ''}` + ` : cliquer pour les réafficher`
}

function reorder(front) {
  if (!shared.selection.size) return
  const zs = [...elements.values()].map((e) => num(e.z))
  let z = front ? Math.max(...zs) + 1 : Math.min(...zs) - 1
  doc.transact(() => shared.selection.forEach((id) => patch(id, { z: front ? z++ : z-- })))
}

function addItems(items, dx, dy, keep = false) {
  const ids = []
  const map = new Map()
  items.forEach((it) => {
    if (it._id) map.set(it._id, rnd(10))
  })
  const gcount = new Map(),
    gmap = new Map()
  items.forEach((it) => {
    if (it.g) gcount.set(it.g, (gcount.get(it.g) || 0) + 1)
  })
  doc.transact(() => {
    items.forEach((it, i) => {
      const id = map.get(it._id) || rnd(10)
      const now = Date.now()
      const n = keep
        ? { ...shifted(it, dx, dy), z: now + i }
        : {
            ...shifted(it, dx, dy),
            z: now + i,
            au: shared.myName,
            ct: now,
            mt: now,
            mb: shared.myName,
          }
      delete n._id
      if (n.g) {
        if (gcount.get(n.g) > 1) {
          if (!gmap.has(n.g)) gmap.set(n.g, rnd(8))
          n.g = gmap.get(n.g)
        } else n.g = ''
      }
      for (const k of ['b1', 'b2']) {
        if (n[k] && map.has(n[k].id)) n[k] = { ...n[k], id: map.get(n[k].id) }
        else delete n[k]
      }
      elements.set(id, n)
      ids.push(id)
    })
  })
  setTool('select')
  setSelection(ids)
}

function withContents(ids) {
  const out = new Map()
  for (const id of ids) {
    const el = elements.get(id)
    if (el) out.set(id, el)
  }
  for (const el of [...out.values()]) {
    if (el.type !== 'frame') continue
    const f = abox(el)
    for (const [oid, o] of elements) {
      if (out.has(oid) || isHid(o) || o === el) continue
      const b = abox(o)
      if (
        b.x >= f.x - 1 &&
        b.y >= f.y - 1 &&
        b.x + b.w <= f.x + f.w + 1 &&
        b.y + b.h <= f.y + f.h + 1
      )
        out.set(oid, o)
    }
  }
  return out
}

const contains = (m, b) =>
  m.x <= b.x && m.y <= b.y && m.x + m.w >= b.x + b.w && m.y + m.h >= b.y + b.h

function duplicate() {
  const items = [...withContents(shared.selection).keys()]
    .map((id) => {
      const el = elements.get(id)
      return el && { ...el, _id: id }
    })
    .filter(Boolean)
  if (!items.length) return
  undoManager.stopCapturing()
  addItems(items, 24, 24)
}

function nudge(dx, dy) {
  if (!shared.selection.size) return
  moveElements(new Map([...withContents(shared.selection)].filter(([, el]) => !isLk(el))), dx, dy)
  renderOverlay()
}

export {
  DRAW,
  STROKY,
  TRASH_MAX,
  addItems,
  ckey,
  contains,
  copiedStyle,
  copyStyle,
  create,
  cur,
  deleteSelection,
  duplicate,
  layerAction,
  mergeLayers,
  moveElements,
  moveToLayer,
  nudge,
  painter,
  pasteStyle,
  patch,
  reorder,
  saveDraw,
  saveEraser,
  setEnd,
  setPainter,
  setSelection,
  showHidden,
  syncBound,
  toggleFlag,
  trashDelete,
  unbind,
  updateHiddenBtn,
  withContents,
}
