import { shapeDef, defaultSize } from '../shapes.js'
import { shared } from './core.js'
import { applyRotation, groupMates, snapAngle } from './arrange.js'
import { $, doc, elements, isHid, isLk, safe, svg, undoManager } from './core.js'
import {
  contains,
  create,
  cur,
  moveElements,
  painter,
  pasteStyle,
  patch,
  setEnd,
  setPainter,
  setSelection,
  syncBound,
  trashDelete,
  withContents,
} from './docops.js'
import { eraseStep, setTool } from './eraser.js'
import { laserPoint } from './live.js'
import { quickCreate } from './mindmap.js'
import { sendCursor } from './presence.js'
import { measureH, nodes, renderOverlay } from './render.js'
import {
  anchorAt,
  gridOn,
  gsnap,
  resolvePoint,
  snapBox,
  snapOn,
  snapTargets,
  softSnap,
} from './snap.js'
import { createMindRoot } from './tables.js'
import { edit } from './textedit.js'
import { applyView, ptrs, toWorld, view, zoomAt } from './view.js'
import { abox, bbox, centerOf, hits, rotPt, union } from '../lib/geometry.js'
import { clamp, num } from '../lib/model.js'

const pointerWorld = (e) => {
  const r = svg.getBoundingClientRect()
  return toWorld(e.clientX - r.left, e.clientY - r.top)
}

function startPinch() {
  const [a, b] = [...ptrs.values()]
  const r = svg.getBoundingClientRect()
  shared.drag = {
    kind: 'pinch',
    d0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
    z0: view.z,
    w0: toWorld((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top),
  }
}

function startRotate(w) {
  const ids = [...shared.selection].filter((i) => {
    const el = elements.get(i)
    return el && !isLk(el) && !isHid(el)
  })
  if (!ids.length) return false
  const pv = centerOf(union(ids.map((i) => abox(elements.get(i)))))
  shared.drag = {
    kind: 'rotate',
    origins: new Map(ids.map((i) => [i, elements.get(i)])),
    pivot: pv,
    delta: 0,
    a0: Math.atan2(w.y - pv.y, w.x - pv.x),
    single: ids.length === 1 ? safe(elements.get(ids[0])).rot : null,
  }
  return true
}

function startHandleDrag(hnd) {
  const id = [...shared.selection][0]
  const targets = snapTargets(new Set([id]))
  if (hnd.dataset.ep) shared.drag = { kind: 'endpoint', id, ep: hnd.dataset.ep, targets }
  else {
    const box = bbox(elements.get(id))
    shared.drag = {
      kind: 'resize',
      id,
      h: hnd.dataset.handle,
      box,
      rot: safe(elements.get(id)).rot,
      c0: centerOf(box),
      targets,
    }
  }
}

// double clic maison, 400 ms et 8 px max, marche au tactile
function isDoubleTap(e, hitId) {
  const now = performance.now()
  const dbl =
    !e.shiftKey &&
    !!shared.lastTap &&
    shared.lastTap.id === hitId &&
    now - shared.lastTap.t < 400 &&
    Math.hypot(e.clientX - shared.lastTap.x, e.clientY - shared.lastTap.y) < 8
  shared.lastTap = dbl ? null : { id: hitId, t: now, x: e.clientX, y: e.clientY }
  return dbl
}

function startMove(e, w, id, dbl) {
  if (e.shiftKey) {
    const next = new Set(shared.selection)
    const on = !next.has(id)
    for (const m of groupMates(id)) on ? next.add(m) : next.delete(m)
    setSelection(next, true)
  } else if (!shared.selection.has(id)) setSelection([id])
  shared.drag = {
    kind: 'move',
    start: w,
    sx: e.clientX,
    sy: e.clientY,
    moved: false,
    clickId: id,
    shift: e.shiftKey,
    dbl,
    origins: new Map([...withContents(shared.selection)].filter(([, el]) => !isLk(el))),
    clickW: w,
  }
}

function selectDown(e, w) {
  const qc = e.target.closest?.('[data-qc]')
  if (qc && shared.selection.size === 1) {
    quickCreate([...shared.selection][0], qc.dataset.qc)
    return
  }
  const rh = e.target.closest?.('[data-rot],[data-rotm]')
  if (rh && startRotate(w)) return
  const hnd = e.target.closest?.('[data-handle],[data-ep]')
  if (hnd && shared.selection.size === 1) {
    startHandleDrag(hnd)
    return
  }
  const g = e.target.closest?.('[data-id]')
  const hitId = g?.dataset.id || null
  if (painter) {
    if (hitId) {
      pasteStyle(groupMates(hitId))
      if (!e.shiftKey) setPainter(false)
    } else setPainter(false)
    return
  }
  const dbl = isDoubleTap(e, hitId)
  if (!hitId) {
    if (!e.shiftKey) setSelection([])
    shared.drag = {
      kind: 'marquee',
      start: w,
      add: e.shiftKey,
      base: new Set(shared.selection),
      dbl,
      moved: false,
    }
    return
  }
  startMove(e, w, hitId, dbl)
}

function noteOrTextDown(w) {
  const id = create(
    shared.tool,
    shared.tool === 'sticky'
      ? { x: w.x - 100, y: w.y - 100, w: 200, h: 200 }
      : { x: w.x, y: w.y - 20, w: 260, h: 44 },
  )
  setTool('select')
  setSelection([id])
  setTimeout(() => edit(id), 0)
}

function shapeDown(w, e) {
  const def = shapeDef(shared.shapeId)
  const targets = snapTargets(new Set())
  const s = softSnap(w, e, targets)
  const props = {
    x: s.x,
    y: s.y,
    w: 1,
    h: 1,
    ...(def.type === 'rect' ? { r: def.r } : {}),
    ...(def.type === 'poly' ? { k: def.k } : {}),
  }
  shared.drag = { kind: 'shape', id: create(def.type, props), start: s, targets }
}

function frameDown(w, e) {
  const targets = snapTargets(new Set())
  const s = softSnap(w, e, targets)
  const z = Math.min(Date.now(), ...[...elements.values()].map((x) => num(x.z, Date.now()))) - 1
  shared.drag = {
    kind: 'shape',
    id: create('frame', {
      x: s.x,
      y: s.y,
      w: 1,
      h: 1,
      z,
      color: '#868e96',
      fm: 'none',
      text: 'Section',
      b: true,
      fs: 16,
      ta: 'left',
      va: 'middle',
    }),
    start: s,
    targets,
  }
}

function segDown(w, e) {
  const targets = snapTargets(new Set())
  const s = resolvePoint(w, e, { targets })
  shared.drag = {
    kind: 'seg',
    id: create(shared.tool, {
      x: s.x,
      y: s.y,
      x2: s.x,
      y2: s.y,
      ...(s.bind ? { b1: s.bind } : {}),
    }),
    start: s,
    targets,
  }
}

function eraserDown(w, e) {
  shared.drag = {
    kind: 'erase',
    hit: new Set(),
    lx: e.clientX,
    ly: e.clientY,
    lw: w,
    started: false,
  }
  eraseStep(shared.drag, e.clientX, e.clientY, w)
}

function penDown(w) {
  const brush = shared.tool === 'brush'
  const props =
    shared.tool === 'highlighter'
      ? {
          hl: true,
          sw: cur.hlsw,
          color: cur.colors.highlighter,
          ds: 'solid',
          sh: false,
          ...cur.ex.highlighter,
        }
      : brush
        ? { sw: cur.bsw, color: cur.colors.brush, ds: 'solid', ...cur.ex.brush, pw: [cur.bsw] }
        : {}
  shared.drag = {
    kind: 'pen',
    id: create('pen', { x: w.x, y: w.y, points: [0, 0], ...props }),
    ox: w.x,
    oy: w.y,
    pts: [0, 0],
    sm: cur.smooth * 0.07,
  }
  if (brush)
    Object.assign(shared.drag, {
      pw: [cur.bsw],
      base: cur.bsw,
      cw: cur.bsw,
      t: performance.now(),
    })
}

svg.addEventListener('pointerdown', (e) => {
  try {
    svg.setPointerCapture(e.pointerId)
  } catch {}
  if ($('#props').contains(document.activeElement)) document.activeElement.blur()
  if (e.pointerType !== 'mouse') {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (ptrs.size === 2) {
      endDrag(true)
      startPinch()
      return
    }
    if (ptrs.size > 2) return
  } else if (shared.drag) endDrag(true)

  const w = pointerWorld(e)
  if (shared.tool === 'hand' || e.button === 1 || e.button === 2 || shared.spaceDown) {
    shared.drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y }
    svg.classList.add('grabbing')
    return
  }
  if (e.button !== 0) return
  undoManager.stopCapturing()

  const tool = shared.tool
  if (tool === 'select') selectDown(e, w)
  else if (tool === 'sticky' || tool === 'text') noteOrTextDown(w)
  else if (tool === 'shape') shapeDown(w, e)
  else if (tool === 'mindmap') createMindRoot(w)
  else if (tool === 'frame') frameDown(w, e)
  else if (tool === 'laser') laserPoint(w)
  else if (tool === 'line' || tool === 'arrow') segDown(w, e)
  else if (tool === 'eraser') eraserDown(w, e)
  else if (tool === 'pen' || tool === 'highlighter' || tool === 'brush') penDown(w)
})

function panMove(e) {
  const d = shared.drag
  view.x = d.vx + (e.clientX - d.sx)
  view.y = d.vy + (e.clientY - d.sy)
  applyView()
}

function pinchMove() {
  if (ptrs.size < 2) return
  const d = shared.drag
  const [a, b] = [...ptrs.values()]
  const r = svg.getBoundingClientRect()
  const z = clamp((d.z0 * (Math.hypot(a.x - b.x, a.y - b.y) || 1)) / d.d0, 0.1, 8)
  view.z = z
  view.x = (a.x + b.x) / 2 - r.left - d.w0.x * z
  view.y = (a.y + b.y) / 2 - r.top - d.w0.y * z
  applyView()
}

function marqueeMove(_e, w) {
  const d = shared.drag
  if (Math.hypot(w.x - d.start.x, w.y - d.start.y) * view.z > 3) d.moved = true
  shared.marquee = {
    x: Math.min(d.start.x, w.x),
    y: Math.min(d.start.y, w.y),
    w: Math.abs(w.x - d.start.x),
    h: Math.abs(w.y - d.start.y),
  }
  const hit = [...elements.entries()]
    .filter(
      ([, el]) =>
        !isHid(el) &&
        !isLk(el) &&
        (el.type === 'frame' ? contains(shared.marquee, abox(el)) : hits(abox(el), shared.marquee)),
    )
    .map(([id]) => id)
  setSelection(d.add ? [...d.base, ...hit] : hit)
}

function moveMove(e, w) {
  const d = shared.drag
  if (!d.origins.size) return
  if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 3) return
  if (!d.moved) {
    d.moved = true
    d.box = union([...d.origins.values()].map(abox))
    d.targets = snapTargets(new Set(d.origins.keys()))
  }
  let dx = w.x - d.start.x
  let dy = w.y - d.start.y
  if (gridOn(e)) {
    dx = gsnap(d.box.x + dx) - d.box.x
    dy = gsnap(d.box.y + dy) - d.box.y
    shared.guides = []
  } else if (snapOn(e)) {
    const s = snapBox({ x: d.box.x + dx, y: d.box.y + dy, w: d.box.w, h: d.box.h }, d.targets)
    dx += s.dx
    dy += s.dy
    shared.guides = s.guides
  } else shared.guides = []
  moveElements(d.origins, dx, dy)
  renderOverlay()
}

function rotateMove(e, w) {
  const d = shared.drag
  let delta = ((Math.atan2(w.y - d.pivot.y, w.x - d.pivot.x) - d.a0) * 180) / Math.PI
  if (d.single !== null) delta = snapAngle(d.single + delta, e) - d.single
  else delta = snapAngle(delta, e)
  d.delta = delta
  applyRotation(d.origins, delta, d.pivot)
  renderOverlay()
}

function resizeCorners(d, q) {
  const o = d.box
  let x1 = o.x,
    y1 = o.y,
    x2 = o.x + o.w,
    y2 = o.y + o.h
  if (d.h.includes('w')) x1 = Math.min(q.x, x2 - 40)
  else x2 = Math.max(q.x, x1 + 40)
  if (d.h.includes('n')) y1 = Math.min(q.y, y2 - 30)
  else y2 = Math.max(q.y, y1 + 30)
  return { x1, y1, x2, y2 }
}

function resizeMove(e, w) {
  const d = shared.drag
  const o = d.box
  let q
  if (d.rot) {
    q = rotPt(w.x, w.y, d.c0.x, d.c0.y, -d.rot)
    shared.guides = []
  } else q = softSnap(w, e, d.targets)
  let { x1, y1, x2, y2 } = resizeCorners(d, q)
  const cur_ = safe(elements.get(d.id))
  if ((cur_.lr || e.shiftKey) && o.w > 0 && o.h > 0) {
    const k = Math.max((x2 - x1) / o.w, (y2 - y1) / o.h, 40 / o.w, 30 / o.h)
    const nw = o.w * k,
      nh = o.h * k
    if (d.h.includes('w')) {
      x2 = o.x + o.w
      x1 = x2 - nw
    } else {
      x1 = o.x
      x2 = x1 + nw
    }
    if (d.h.includes('n')) {
      y2 = o.y + o.h
      y1 = y2 - nh
    } else {
      y1 = o.y
      y2 = y1 + nh
    }
  }
  let extra = {}
  if (cur_.type === 'text') {
    const need = measureH({ ...cur_, w: x2 - x1 })
    if (y2 - y1 < need) {
      if (d.h.includes('n')) y1 = y2 - need
      else y2 = y1 + need
    }
    extra = { hm: y2 - y1 > need + 1 }
  }
  const cl = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 }
  const cw = d.rot ? rotPt(cl.x, cl.y, d.c0.x, d.c0.y, d.rot) : cl
  const nw = x2 - x1,
    nh = y2 - y1
  doc.transact(() => {
    patch(d.id, { x: cw.x - nw / 2, y: cw.y - nh / 2, w: nw, h: nh, ...extra })
    syncBound(new Set([d.id]))
  })
}

function endpointMove(e, w) {
  const d = shared.drag
  const el = safe(elements.get(d.id))
  const fixed = d.ep === '1' ? { x: el.x2, y: el.y2 } : { x: el.x, y: el.y }
  const p = resolvePoint(w, e, { fixed, selfId: d.id, targets: d.targets })
  if (d.ep === '1') setEnd(d.id, { x: p.x, y: p.y }, 'b1', p.bind)
  else setEnd(d.id, { x2: p.x, y2: p.y }, 'b2', p.bind)
}

function shapeMove(e, w) {
  const d = shared.drag
  const q = softSnap(w, e, d.targets)
  let dx = q.x - d.start.x
  let dy = q.y - d.start.y
  if (e.shiftKey) {
    const m = Math.max(Math.abs(dx), Math.abs(dy))
    dx = (dx < 0 ? -1 : 1) * m
    dy = (dy < 0 ? -1 : 1) * m
  }
  patch(d.id, {
    x: Math.min(d.start.x, d.start.x + dx),
    y: Math.min(d.start.y, d.start.y + dy),
    w: Math.abs(dx),
    h: Math.abs(dy),
  })
}

function segMove(e, w) {
  const d = shared.drag
  const p = resolvePoint(w, e, { fixed: d.start, selfId: d.id, targets: d.targets })
  setEnd(d.id, { x2: p.x, y2: p.y }, 'b2', p.bind)
}

function penMove(e, w) {
  const d = shared.drag
  const n = d.pts.length
  let px = w.x - d.ox,
    py = w.y - d.oy
  if (d.sm) {
    px = d.pts[n - 2] + (px - d.pts[n - 2]) * (1 - d.sm)
    py = d.pts[n - 1] + (py - d.pts[n - 1]) * (1 - d.sm)
  }
  const dist = Math.hypot(px - d.pts[n - 2], py - d.pts[n - 1])
  if (dist * view.z < 2) return
  d.pts.push(px, py)
  if (d.pw) {
    const now = performance.now()
    const speed = (dist * view.z) / Math.max(1, now - d.t)
    d.t = now
    const target =
      e.pointerType === 'pen' && e.pressure > 0
        ? d.base * (0.25 + 1.6 * e.pressure)
        : d.base * (1.45 - Math.min(1, speed / 1.6))
    d.cw += (target - d.cw) * 0.35
    d.pw.push(+clamp(d.cw, 0.5, 80).toFixed(2))
  }
  if (!d.raf) {
    d.raf = requestAnimationFrame(() => {
      d.raf = 0
      patch(d.id, { points: d.pts.slice(), ...(d.pw ? { pw: d.pw.slice() } : {}) })
    })
  }
}

const dragMoves = {
  pan: panMove,
  pinch: pinchMove,
  marquee: marqueeMove,
  move: moveMove,
  erase: (e, w) => eraseStep(shared.drag, e.clientX, e.clientY, w),
  rotate: rotateMove,
  resize: resizeMove,
  endpoint: endpointMove,
  shape: shapeMove,
  seg: segMove,
  pen: penMove,
}

svg.addEventListener('pointermove', (e) => {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY })
  const w = pointerWorld(e)
  shared.lastWorld = w
  shared.lastWorldT = Date.now()
  sendCursor(w)
  if (shared.tool === 'eraser') renderOverlay()
  if (shared.tool === 'laser') laserPoint(w)
  if (!shared.drag && (shared.tool === 'line' || shared.tool === 'arrow')) {
    if (snapOn(e)) anchorAt(w, null)
    else shared.hint = null
    renderOverlay()
  }
  if (!shared.drag) return
  dragMoves[shared.drag.kind]?.(e, w)
})

function endDrag(cancelled = false) {
  const d = shared.drag
  shared.drag = null
  svg.classList.remove('grabbing')
  if (shared.guides.length || shared.hint) {
    shared.guides = []
    shared.hint = null
    renderOverlay()
  }
  if (!d) return
  if (d.kind === 'erase') {
    const ids = [...d.hit]
    if (cancelled)
      ids.forEach((id) => {
        const g = nodes.get(id)
        if (g) g.style.opacity = ''
      })
    else if (ids.length) trashDelete(ids)
    return
  }
  if (d.kind === 'marquee') {
    shared.marquee = null
    renderOverlay()
    if (d.dbl && !d.moved && !cancelled) {
      const id = create('text', { x: d.start.x, y: d.start.y - 20, w: 260, h: 44 })
      setSelection([id])
      setTimeout(() => edit(id), 0)
    }
    return
  }
  if (d.kind === 'move' && !d.moved && !cancelled) {
    if (d.dbl) {
      setSelection([d.clickId], true)
      setTimeout(() => edit(d.clickId, { at: d.clickW }), 0)
      return
    }
    if (!d.shift && shared.selection.size > 1) setSelection([d.clickId])
  }
  if (d.kind === 'shape' || d.kind === 'seg' || d.kind === 'pen') {
    if (d.raf) cancelAnimationFrame(d.raf)
    if (d.kind === 'pen')
      patch(d.id, { points: d.pts.slice(), ...(d.pw ? { pw: d.pw.slice() } : {}) })
    const el = elements.get(d.id)
    if (!el) return
    const b = bbox(el)
    if (d.kind === 'shape' && b.w < 6 && b.h < 6) {
      const [dw, dh] = el.type === 'frame' ? [480, 320] : defaultSize(safe(el))
      patch(d.id, { x: d.start.x - dw / 2, y: d.start.y - dh / 2, w: dw, h: dh })
    } else if (d.kind === 'seg' && b.w < 3 && b.h < 3) {
      elements.delete(d.id)
      return
    }
    if (d.kind !== 'pen') {
      setTool('select')
      setSelection([d.id])
    }
    if (el.type === 'frame') setTimeout(() => edit(d.id), 0)
  }
}

const releasePointer = (cancelled) => (e) => {
  ptrs.delete(e.pointerId)
  if (shared.drag?.kind === 'pinch') {
    if (ptrs.size < 2) shared.drag = null
    return
  }
  endDrag(cancelled)
}

svg.addEventListener('pointerleave', () => {
  sendCursor(null)
  if (shared.tool === 'eraser' && !shared.drag) {
    shared.lastWorld = null
    renderOverlay()
  }
  if (!shared.drag && shared.hint) {
    shared.hint = null
    renderOverlay()
  }
})

svg.addEventListener('contextmenu', (e) => e.preventDefault())

svg.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault()
    const r = svg.getBoundingClientRect()
    const m = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1
    const dx = e.deltaX * m,
      dy = e.deltaY * m
    if (e.ctrlKey || e.metaKey) zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-dy * 0.01))
    else {
      view.x -= e.shiftKey && !dx ? dy : dx
      view.y -= e.shiftKey && !dx ? 0 : dy
      applyView()
    }
  },
  { passive: false },
)

export function init() {
  svg.addEventListener('pointerup', releasePointer(false))
  svg.addEventListener('pointercancel', releasePointer(true))
}

export { endDrag, pointerWorld }
