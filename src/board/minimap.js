import { esc, store } from '../util.js'
import { polyPts } from '../shapes.js'
import { shared } from './core.js'
import { $, elements, isHid, safe, toast, zCmp } from './core.js'
import { setSelection } from './docops.js'
import { setTool } from './eraser.js'
import { togglePanels } from './menus.js'
import { renderOverlay } from './render.js'
import { P } from './toolbar.js'
import { applyView, fit, view } from './view.js'
import { abox, bbox, centerOf, union } from '../lib/geometry.js'
import { mix } from '../lib/color.js'
import { clamp, isSeg } from '../lib/model.js'

const mm = document.createElement('div')
mm.id = 'minimap'
mm.className = 'panel'
mm.hidden = store.get('pb-mm') !== '1'

mm.innerHTML =
  `<canvas width="252" height="168" aria-label="Mini-carte du tableau (clic ou glisser ` +
  `pour naviguer)"></canvas>` +
  (`<div class="mmrow"><select id="mmFrames" aria-label="Aller à une section"></select>` +
    `<button id="presBtn" title="Présenter les cadres comme des diapositives" ` +
    `aria-label="Présenter les cadres">▶</button></div>`)

$('#boardView').append(mm)

const mmCanvas = mm.querySelector('canvas'),
  mmFrames = mm.querySelector('select')

let mmMap = null,
  mmDrag = false,
  mmSig = '',
  mmRaf = 0

function mmSchedule() {
  if (!mm.hidden && !mmRaf) mmRaf = requestAnimationFrame(drawMinimap)
}

const frameList = () =>
  [...elements]
    .filter(([, el]) => el.type === 'frame' && !isHid(el))
    .sort((a, b) => Math.round(a[1].y / 40) - Math.round(b[1].y / 40) || a[1].x - b[1].x)

const tint = (e) => e.fc || mix(e.color, '#ffffff', 0.78)

const fillOf = (e) => (e.fm === 'none' ? null : tint(e))

const paint = (ctx, fillCol, stroke = true) => {
  if (fillCol) {
    ctx.fillStyle = fillCol
    ctx.fill()
  }
  if (stroke) ctx.stroke()
}

function mmDot(ctx, e, bb, k) {
  ctx.fillStyle = e.color
  ctx.fillRect(bb.x, bb.y, 1 / k, 1 / k)
}

function mmBox(ctx, e, bb, k) {
  ctx.beginPath()
  if (e.type === 'frame') {
    ctx.rect(bb.x, bb.y, bb.w, bb.h)
    ctx.strokeStyle = '#868e96'
    ctx.setLineDash([6 / k, 4 / k])
    ctx.stroke()
  } else {
    const r = Math.min(e.type === 'rect' ? e.r : 6, bb.w / 2, bb.h / 2)
    ctx.roundRect(bb.x, bb.y, bb.w, bb.h, r)
    if (e.type === 'image') {
      ctx.fillStyle = '#ced4da'
      ctx.fill()
    } else if (e.type === 'icon') {
      ctx.fillStyle = e.color
      ctx.globalAlpha = e.op * 0.55
      ctx.fill()
    } else paint(ctx, fillOf(e))
  }
}

function mmEllipse(ctx, e, bb) {
  ctx.beginPath()
  ctx.ellipse(bb.x + bb.w / 2, bb.y + bb.h / 2, bb.w / 2, bb.h / 2, 0, 0, 2 * Math.PI)
  paint(ctx, fillOf(e))
}

function mmPoly(ctx, e, bb) {
  ctx.beginPath()
  if (e.k === 'cylinder') ctx.roundRect(bb.x, bb.y, bb.w, bb.h, Math.min(bb.w, bb.h) * 0.25)
  else
    polyPts({ ...e, x: bb.x, y: bb.y, w: bb.w, h: bb.h }).forEach(([px, py], i) =>
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py),
    )
  ctx.closePath()
  paint(ctx, fillOf(e))
}

function mmSticky(ctx, e, bb) {
  ctx.beginPath()
  ctx.roundRect(bb.x, bb.y, bb.w, bb.h, 6)
  ctx.fillStyle = e.color
  ctx.fill()
}

function mmText(ctx, e, bb, k) {
  ctx.beginPath()
  ctx.roundRect(bb.x, bb.y + bb.h * 0.3, bb.w, Math.max(bb.h * 0.4, 2 / k), 3 / k)
  ctx.fillStyle = e.color
  ctx.globalAlpha = e.op * 0.45
  ctx.fill()
}

function mmGrid(ctx, e, bb, k) {
  ctx.beginPath()
  ctx.roundRect(bb.x, bb.y, bb.w, bb.h, e.type === 'card' ? 10 : 3)
  paint(ctx, e.fm === 'none' ? null : '#ffffff')
  ctx.beginPath()
  if (e.type === 'table') {
    for (let r = 1; r < e.rows; r++) {
      const yy = bb.y + (bb.h * r) / e.rows
      ctx.moveTo(bb.x, yy)
      ctx.lineTo(bb.x + bb.w, yy)
    }
    for (let c = 1; c < e.cols; c++) {
      const xx = bb.x + (bb.w * c) / e.cols
      ctx.moveTo(xx, bb.y)
      ctx.lineTo(xx, bb.y + bb.h)
    }
    ctx.lineWidth = Math.max(0.8 / k, 1)
    ctx.stroke()
  } else {
    ctx.rect(bb.x, bb.y, bb.w, Math.min(40, bb.h))
    ctx.fillStyle = e.color
    ctx.globalAlpha = e.op * 0.85
    ctx.fill()
  }
}

function mmSegment(ctx, e, k) {
  ctx.beginPath()
  ctx.moveTo(e.x, e.y)
  if (e.cn === 'curve') {
    const mx = (e.x + e.x2) / 2
    ctx.bezierCurveTo(mx, e.y, mx, e.y2, e.x2, e.y2)
  } else if (e.cn === 'elbow') {
    const mx = (e.x + e.x2) / 2
    ctx.lineTo(mx, e.y)
    ctx.lineTo(mx, e.y2)
    ctx.lineTo(e.x2, e.y2)
  } else ctx.lineTo(e.x2, e.y2)
  ctx.stroke()
  if (
    (e.ah !== 'none' && e.type === 'arrow') ||
    e.ah === 'both' ||
    e.ah === 'start' ||
    e.ah === 'end'
  ) {
    ctx.fillStyle = e.color
    const r = Math.max(2.5 / k, e.sw * 1.6)
    if (e.ah === 'end' || e.ah === 'both') {
      ctx.beginPath()
      ctx.arc(e.x2, e.y2, r, 0, 2 * Math.PI)
      ctx.fill()
    }
    if (e.ah === 'start' || e.ah === 'both') {
      ctx.beginPath()
      ctx.arc(e.x, e.y, r, 0, 2 * Math.PI)
      ctx.fill()
    }
  }
}

function mmPen(ctx, e, k) {
  const pts = e.points,
    n = pts.length / 2,
    step = Math.max(1, Math.floor(n / 60))
  if (n >= 1) {
    ctx.beginPath()
    ctx.moveTo(e.x + pts[0], e.y + pts[1])
    let px = e.x + pts[0],
      py = e.y + pts[1]
    for (let i = step; i < n; i += step) {
      const qx = e.x + pts[2 * i],
        qy = e.y + pts[2 * i + 1]
      ctx.quadraticCurveTo(px, py, (px + qx) / 2, (py + qy) / 2)
      px = qx
      py = qy
    }
    ctx.lineTo(e.x + pts[2 * n - 2], e.y + pts[2 * n - 1])
    if (e.hl) ctx.globalAlpha = e.op * 0.4
    ctx.lineWidth = Math.max(1.2 / k, e.hl ? e.sw * 3 : e.sw)
    ctx.stroke()
  }
}

function mmOther(ctx, e, bb) {
  ctx.beginPath()
  ctx.rect(bb.x, bb.y, bb.w, bb.h)
  ctx.fillStyle = e.color
  ctx.globalAlpha = 0.5
  ctx.fill()
}

function paintElement(ctx, e, bb, k, ox, oy) {
  const w = bb.w * k,
    h = bb.h * k
  ctx.save()
  ctx.translate(ox, oy)
  ctx.scale(k, k)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.globalAlpha = e.op
  if (e.rot && !isSeg(e.type)) {
    const c = centerOf(bb)
    ctx.translate(c.x, c.y)
    ctx.rotate((e.rot * Math.PI) / 180)
    ctx.translate(-c.x, -c.y)
  }
  const lw = Math.max(1.2 / k, e.sw)
  ctx.lineWidth = lw
  ctx.strokeStyle = e.color
  if (w < 1 && h < 1 && !isSeg(e.type) && e.type !== 'pen') mmDot(ctx, e, bb, k)
  else if (e.type === 'rect' || e.type === 'icon' || e.type === 'image' || e.type === 'frame')
    mmBox(ctx, e, bb, k)
  else if (e.type === 'ellipse') mmEllipse(ctx, e, bb)
  else if (e.type === 'poly') mmPoly(ctx, e, bb)
  else if (e.type === 'sticky') mmSticky(ctx, e, bb)
  else if (e.type === 'text') mmText(ctx, e, bb, k)
  else if (e.type === 'table' || e.type === 'card') mmGrid(ctx, e, bb, k)
  else if (isSeg(e.type)) mmSegment(ctx, e, k)
  else if (e.type === 'pen') mmPen(ctx, e, k)
  else mmOther(ctx, e, bb)
  ctx.restore()
}

function syncFrameSelect() {
  const fr = frameList()
  const sig = fr.map(([id, el]) => id + (el.text || '')).join('|')
  if (sig !== mmSig) {
    mmSig = sig
    mmFrames.innerHTML =
      `<option value="">${fr.length ? 'Aller à une section…' : 'Aucune section'}</option>` +
      fr
        .map(
          ([id, el]) =>
            `<option value="${esc(id)}">` +
            `${esc((el.text || 'Section sans titre').split('\n')[0].slice(0, 40))}` +
            `</option>`,
        )
        .join('')
    mmFrames.disabled = !fr.length
  }
}

function drawMinimap() {
  mmRaf = 0
  if (mm.hidden) return
  const ctx = mmCanvas.getContext('2d'),
    W = mmCanvas.width,
    H = mmCanvas.height
  ctx.clearRect(0, 0, W, H)
  const vw = {
    x: -view.x / view.z,
    y: -view.y / view.z,
    w: innerWidth / view.z,
    h: innerHeight / view.z,
  }
  const list = [...elements.values()].filter((el) => !isHid(el))
  if (!mmDrag || !mmMap) {
    const b = union([...list.map(abox), vw])
    const pad = Math.max(b.w, b.h) * 0.04
    const k = Math.min(W / (b.w + 2 * pad), H / (b.h + 2 * pad))
    mmMap = { k, ox: (W - b.w * k) / 2 - b.x * k, oy: (H - b.h * k) / 2 - b.y * k }
  }
  const { k, ox, oy } = mmMap
  const inView = {
    x1: -ox / k - 20,
    y1: -oy / k - 20,
    x2: (W - ox) / k + 20,
    y2: (H - oy) / k + 20,
  }
  for (const [, el] of [...elements].filter(([, o]) => !isHid(o)).sort(zCmp)) {
    const e = safe(el),
      b = abox(e)
    if (b.x > inView.x2 || b.y > inView.y2 || b.x + b.w < inView.x1 || b.y + b.h < inView.y1)
      continue
    paintElement(ctx, e, bbox(e), k, ox, oy)
  }
  ctx.globalAlpha = 1
  ctx.fillStyle = 'rgba(59,85,230,.10)'
  ctx.strokeStyle = '#3b55e6'
  ctx.lineWidth = 1.5
  ctx.fillRect(vw.x * k + ox, vw.y * k + oy, vw.w * k, vw.h * k)
  ctx.strokeRect(vw.x * k + ox, vw.y * k + oy, vw.w * k, vw.h * k)
  syncFrameSelect()
}

const mmGo = (e) => {
  const r = mmCanvas.getBoundingClientRect()
  const x = ((e.clientX - r.left) / r.width) * mmCanvas.width,
    y = ((e.clientY - r.top) / r.height) * mmCanvas.height
  const wx = (x - mmMap.ox) / mmMap.k,
    wy = (y - mmMap.oy) / mmMap.k
  view.x = innerWidth / 2 - wx * view.z
  view.y = innerHeight / 2 - wy * view.z
  applyView()
}

mmCanvas.addEventListener('pointerdown', (e) => {
  if (!mmMap) return
  mmDrag = true
  mmCanvas.setPointerCapture(e.pointerId)
  mmGo(e)
})

mmCanvas.addEventListener('pointermove', (e) => {
  if (mmDrag) mmGo(e)
})

const mmEnd = () => {
  mmDrag = false
  mmSchedule()
}

function gotoFrame(id) {
  if (!elements.get(id)) return
  setTool('select')
  setSelection([id], true)
  fit(new Set([id]))
}

mmFrames.onchange = () => {
  if (mmFrames.value) gotoFrame(mmFrames.value)
  mmFrames.value = ''
  mmFrames.blur()
}

let presenting = false
const presInfo = document.createElement('div')
presInfo.id = 'presInfo'
presInfo.hidden = true
document.body.append(presInfo)

// pas d'animation si reduced motion
function animateView(t, ms = 450) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || P.reduceMotion) ms = 0
  const a = { ...view },
    t0 = performance.now()
  const step = (now) => {
    const k = ms ? Math.min(1, (now - t0) / ms) : 1
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
    view.x = a.x + (t.x - a.x) * e
    view.y = a.y + (t.y - a.y) * e
    view.z = a.z + (t.z - a.z) * e
    applyView()
    if (k < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

function presentGo(i) {
  const fr = frameList()
  if (!fr.length) return stopPresent()
  presIndex = ((i % fr.length) + fr.length) % fr.length
  const [id, el] = fr[presIndex]
  shared.presFrameId = id
  renderOverlay()
  const b = abox(el),
    m = 30
  const z = clamp(Math.min((innerWidth - 2 * m) / b.w, (innerHeight - 2 * m) / b.h), 0.05, 4)
  animateView({
    z,
    x: innerWidth / 2 - (b.x + b.w / 2) * z,
    y: innerHeight / 2 - (b.y + b.h / 2) * z,
  })
  const sectionName = (el.text || '').split('\n')[0] || 'Section'
  presInfo.textContent = `${presIndex + 1} / ${fr.length} · ${sectionName}`
}

let presIndex = 0

function startPresent() {
  if (!frameList().length) return toast("Aucun cadre : créez des sections avec l'outil Cadre (C)")
  presenting = true
  setSelection([])
  togglePanels(true)
  presInfo.hidden = false
  presentGo(0)
  if (document.fullscreenEnabled && !document.fullscreenElement)
    document.documentElement
      .requestFullscreen()
      .then(() => {
        presFs = true
      })
      .catch(() => {})
}

let presFs = false

function stopPresent() {
  if (!presenting) return
  presenting = false
  shared.presFrameId = null
  renderOverlay()
  if (presFs && document.fullscreenElement) document.exitFullscreen?.()
  presFs = false
  presInfo.hidden = true
  togglePanels(false)
}

function stepFrame(dir) {
  const fr = frameList()
  if (!fr.length) return toast("Aucune section : créez un cadre avec l'outil Cadre (C)")
  const cur_ = shared.selection.size === 1 ? fr.findIndex(([id]) => shared.selection.has(id)) : -1
  const i = cur_ < 0 ? (dir > 0 ? 0 : fr.length - 1) : (cur_ + dir + fr.length) % fr.length
  gotoFrame(fr[i][0])
}

function toggleMinimap(force) {
  mm.hidden = force === undefined ? !mm.hidden : !force
  store.set('pb-mm', mm.hidden ? '0' : '1')
  syncMmBtn()
  mmMap = null
  mmSchedule()
}

const syncMmBtn = () => {
  const b = $('#mmBtn')
  b.classList.toggle('active', !mm.hidden)
  b.setAttribute('aria-pressed', String(!mm.hidden))
  b.title = mm.hidden ? 'Afficher la mini-carte (M)' : 'Réduire la mini-carte (M)'
}

$('#mmBtn').onclick = () => toggleMinimap()
syncMmBtn()

export function init() {
  mmCanvas.addEventListener('pointerup', mmEnd)
  mmCanvas.addEventListener('pointercancel', mmEnd)
  $('#presBtn').onclick = startPresent
}

export {
  frameList,
  gotoFrame,
  mm,
  mmSchedule,
  presFs,
  presIndex,
  presentGo,
  presenting,
  startPresent,
  stepFrame,
  stopPresent,
  toggleMinimap,
}
