import { store } from '../util.js'
import { shared } from './core.js'
import { $, cursorsLayer, elements, fxLayer, isHid, overlay, toast, world } from './core.js'
import { meetViewSync } from './meeting.js'
import { renderBgMenu } from './menus.js'
import { mmSchedule } from './minimap.js'
import { renderOverlay } from './render.js'
import { editor } from './textedit.js'
import { HEX, clamp } from '../lib/model.js'
import { lum } from '../lib/color.js'
import { abox, union } from '../lib/geometry.js'

const view = { x: 0, y: 0, z: 1 }

const navHist = [],
  NAV_MAX = 30

let navIdx = -1,
  navTimer = 0,
  navSkip = false

// deux vues proches > une
const navClose = (a, b) =>
  Math.abs(Math.log(a.z / b.z)) < 0.15 &&
  Math.hypot((a.x - b.x) / a.z, (a.y - b.y) / a.z) * a.z < innerWidth * 0.3

function navFlush() {
  clearTimeout(navTimer)
  navTimer = 0
  const v = { x: view.x, y: view.y, z: view.z },
    last = navHist[navIdx]
  if (last && navClose(last, v)) {
    navHist[navIdx] = v
    return
  }
  navHist.splice(navIdx + 1)
  navHist.push(v)
  if (navHist.length > NAV_MAX) navHist.shift()
  navIdx = navHist.length - 1
  navButtons()
}

function navNote() {
  if (navSkip) return
  clearTimeout(navTimer)
  // vue enregistrée si immobile 0.7 s
  navTimer = setTimeout(navFlush, 700)
}

function navGo(d) {
  if (navTimer) navFlush()
  const i = navIdx + d
  if (i < 0 || i >= navHist.length) return
  navIdx = i
  navSkip = true
  Object.assign(view, navHist[i])
  applyView()
  navSkip = false
  navButtons()
}

function navButtons() {
  const b = document.getElementById('navBack'),
    f = document.getElementById('navFwd')
  if (b) {
    b.disabled = navIdx <= 0
    f.disabled = navIdx >= navHist.length - 1
  }
}

shared.tool = 'select'

shared.selection = new Set()

shared.drag = null

shared.marquee = null

shared.spaceDown = false

shared.lastWorld = null
shared.lastWorldT = 0

const ptrs = new Map()

shared.lastTap = null

shared.guides = []

shared.hint = null

shared.snapEnabled = store.get('pb-snap') !== '0'

const SNAP_PX = 6
const ANCHOR_PX = 12

const toWorld = (sx, sy) => ({ x: (sx - view.x) / view.z, y: (sy - view.y) / view.z })
const toScreen = (wx, wy) => ({ x: wx * view.z + view.x, y: wy * view.z + view.y })
const viewCenter = () => toWorld(innerWidth / 2, innerHeight / 2)

let bg = (() => {
  const d = { t: 'dots', c: null, snap: false, sp: 40, gc: null, go: 100, gw: 1 }
  try {
    const o = JSON.parse(store.get('pb-bg') || '{}')
    return {
      t: ['dots', 'grid', 'cross', 'none'].includes(o.t) ? o.t : 'dots',
      c: HEX.test(o.c) ? o.c : null,
      snap: o.snap === true,
      sp: Number.isFinite(o.sp) ? clamp(Math.round(o.sp), 5, 200) : 40,
      gc: HEX.test(o.gc) ? o.gc : null,
      go: Number.isFinite(o.go) ? clamp(o.go, 15, 100) : 100,
      gw: Number.isFinite(o.gw) ? clamp(o.gw, 0.5, 3) : 1,
    }
  } catch {
    return d
  }
})()

shared.lastGrid = bg.t === 'none' ? 'dots' : bg.t

const bgDefault = () =>
  getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#f5f6fa'

const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
bgRect.setAttribute('width', '100%')
bgRect.setAttribute('height', '100%')
$('#bg').before(bgRect)

function renderBg() {
  bgRect.setAttribute('fill', bg.c || 'transparent')
  const col = bg.gc || (lum(bg.c || bgDefault()) < 140 ? '#4a5163' : '#cfd3dc')
  $('#bg').setAttribute('fill', bg.t === 'none' ? 'none' : 'url(#grid)')
  $('#bg').setAttribute('opacity', bg.go / 100)
  $('#grid').innerHTML =
    bg.t === 'grid'
      ? `<path d="" fill="none" stroke="${col}" stroke-width="1"/>`
      : bg.t === 'cross'
        ? `<path d="" fill="none" stroke="${col}" stroke-width="1" stroke-linecap="round"/>`
        : `<circle r="1" cx="1" cy="1" fill="${col}"/>`
  applyGrid()
}

const saveBg = () => store.set('pb-bg', JSON.stringify(bg))

function gridStep() {
  let m = 1
  while (bg.sp * m * view.z < 12) m *= 2
  return bg.sp * m * view.z
}

function applyGrid() {
  const p = $('#grid')
  const step = gridStep()
  p.setAttribute('width', step)
  p.setAttribute('height', step)
  const off = bg.t === 'cross' ? step / 2 : 0
  p.setAttribute('x', view.x - off)
  p.setAttribute('y', view.y - off)
  const c = p.firstElementChild
  if (!c) return
  if (bg.t === 'dots') {
    const r = clamp(view.z, 0.7, 1.4) * bg.gw
    c.setAttribute('r', r)
    c.setAttribute('cx', r)
    c.setAttribute('cy', r)
  } else if (bg.t === 'cross') {
    const L = clamp(step * 0.12, 2.5, 6),
      m = step / 2
    c.setAttribute('d', `M${m - L} ${m}H${m + L}M${m} ${m - L}V${m + L}`)
    c.setAttribute('stroke-width', bg.gw)
  } else {
    c.setAttribute('d', `M${step} 0H0V${step}`)
    c.setAttribute('stroke-width', bg.gw)
  }
}

function toggleGrid() {
  if (bg.t === 'none') bg.t = shared.lastGrid
  else {
    shared.lastGrid = bg.t
    bg.t = 'none'
  }
  saveBg()
  renderBg()
  renderBgMenu()
  toast(bg.t === 'none' ? 'Grille masquée' : 'Grille affichée')
}

function applyView() {
  navNote()
  const t = `translate(${view.x} ${view.y}) scale(${view.z})`
  world.setAttribute('transform', t)
  overlay.setAttribute('transform', t)
  cursorsLayer.setAttribute('transform', t)
  fxLayer.setAttribute('transform', t)
  applyGrid()
  $('#zval').textContent = Math.round(view.z * 100) + '%'
  renderOverlay()
  editor?.restyle()
  mmSchedule()
  meetViewSync()
}

shared.homeV = { x: 0, y: 0, z: 1 }

function homeView() {
  Object.assign(view, shared.homeV)
  applyView()
  toast('Vue initiale')
}

function zoomAt(sx, sy, factor) {
  const z = clamp(view.z * factor, 0.1, 8)
  const w = toWorld(sx, sy)
  view.z = z
  view.x = sx - w.x * z
  view.y = sy - w.y * z
  applyView()
}

function fit(ids) {
  const list = (ids && ids.size ? [...ids] : [...elements.keys()])
    .map((id) => elements.get(id))
    .filter((el) => el && !isHid(el))
  if (!list.length) {
    Object.assign(view, { x: innerWidth / 2, y: innerHeight / 2, z: 1 })
    return applyView()
  }
  const b = union(list.map(abox))
  const m = 90
  const z = clamp(
    Math.min((innerWidth - 2 * m) / Math.max(b.w, 1), (innerHeight - 2 * m) / Math.max(b.h, 1)),
    0.1,
    1.5,
  )
  view.z = z
  view.x = innerWidth / 2 - (b.x + b.w / 2) * z
  view.y = innerHeight / 2 - (b.y + b.h / 2) * z
  applyView()
}

export {
  ANCHOR_PX,
  SNAP_PX,
  applyView,
  bg,
  bgDefault,
  fit,
  homeView,
  navGo,
  ptrs,
  renderBg,
  saveBg,
  toScreen,
  toWorld,
  toggleGrid,
  view,
  viewCenter,
  zoomAt,
}
