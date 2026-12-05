import { esc } from '../util.js'
import { polyPts, cylinderPath } from '../shapes.js'
import { iconSvg } from '../library.js'
import { shared } from './core.js'
import { stickyInfo } from './arrange.js'
import {
  ACCENT,
  FRAME_H,
  awareness,
  doc,
  elements,
  isHid,
  isLk,
  overlay,
  profile,
  safe,
  world,
  zCmp,
} from './core.js'
import { commentPills } from './discussion.js'
import { cur, updateHiddenBtn } from './docops.js'
import { scheduleThumb } from './exporter.js'
import { votePills } from './live.js'
import { presMaskPath } from './meeting.js'
import { NODE_TYPES } from './mindmap.js'
import { mmSchedule } from './minimap.js'
import { showCursors } from './presence.js'
import { search, searchRefresh } from './search.js'
import { view } from './view.js'
import { INK, lum, mix, txtColor } from '../lib/color.js'
import { BOXY, FONTS, cssColor, isSeg, normAngle } from '../lib/model.js'
import { abox, bbox, centerOf, rotPt, union } from '../lib/geometry.js'

const nodes = new Map()

const BOX =
  'width:100%;height:100%;box-sizing:border-box;overflow:hidden;padding:12px;display:flex;' +
  'flex-direction:column;'

const TXT = 'white-space:pre-wrap;word-break:break-word;flex:none;'

function fontCss(e, z = 1) {
  const col = txtColor(e)
  let c =
    `font-family:${FONTS[e.ff].css};font-size:${e.fs * z}px;line-height:${e.lh}` +
    `;font-weight:${e.b ? 700 : 400};` +
    (`font-style:${e.i ? 'italic' : 'normal'};text-decoration:` +
      (e.rt.length
        ? 'none'
        : e.u || e.s
          ? (e.u ? 'underline ' : '') + (e.s ? 'line-through' : '')
          : 'none') +
      `;text-align:${e.ta};color:${col};`)
  if (e.to > 0)
    c +=
      `-webkit-text-stroke:${2 * e.to * z}px ${e.toc || (lum(col) > 150 ? INK : '#ffffff')}` +
      `;paint-order:stroke fill;stroke-linejoin:round;`
  return c
}

function textHtml(e) {
  let t
  if (e.rt && e.rt.length) {
    const piece = (a, b, r) => {
      if (a >= b) return ''
      const txt = esc(e.text.slice(a, b))
      const has = (k) => r && k in r
      const u = has('u') ? r.u : e.u,
        k = has('k') ? r.k : e.s
      let st = ''
      if (has('b')) st += `font-weight:${r.b ? 700 : 400};`
      if (has('i')) st += `font-style:${r.i ? 'italic' : 'normal'};`
      if (u || k) st += `text-decoration:${u ? 'underline ' : ''}${k ? 'line-through' : ''};`
      if (r && r.c) st += `color:${r.c};`
      if (r && r.h)
        st += `background:${r.h};-webkit-box-decoration-break:clone;box-decoration-break:clone;`
      return st ? `<span style="${st}">${txt}</span>` : txt
    }
    t = ''
    let at = 0
    for (const r of e.rt) {
      t += piece(at, r.s, null) + piece(r.s, r.e, r)
      at = r.e
    }
    t += piece(at, e.text.length, null)
  } else t = esc(e.text)
  if (e.text.endsWith('\n') || !e.text) t += '\u200b'
  return e.th
    ? `<span style="background:${e.th}` +
        `;-webkit-box-decoration-break:clone;box-decoration-break:clone;">${t}</span>`
    : t
}

const vmargin = (va) => (va === 'middle' ? 'auto 0' : va === 'bottom' ? 'auto 0 0' : '0 0 auto')

// safari et ios, html tourné dans foreignobject cassé, donc texte svg
const IS_WEBKIT =
  typeof navigator !== 'undefined' &&
  (/iP(hone|ad|od)/.test(navigator.userAgent) ||
    /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent))

let wrapCtx

function wrapLines(e, maxW) {
  wrapCtx = wrapCtx || document.createElement('canvas').getContext('2d')
  wrapCtx.font = `${e.i ? 'italic ' : ''}${e.b ? 700 : 400} ${e.fs}px ${FONTS[e.ff].css}`
  const out = []
  for (const para of e.text.split('\n')) {
    let line = ''
    for (const word of para.split(/(?<= )/)) {
      if (line && wrapCtx.measureText((line + word).trimEnd()).width > maxW) {
        out.push(line.trimEnd())
        line = ''
      }
      let w = word
      while (wrapCtx.measureText(w.trimEnd()).width > maxW && w.length > 1) {
        let n = w.length - 1
        while (n > 1 && wrapCtx.measureText(w.slice(0, n)).width > maxW) n--
        out.push((line + w.slice(0, n)).trimEnd())
        line = ''
        w = w.slice(n)
      }
      line += w
    }
    out.push(line.trimEnd())
  }
  return out
}

function svgText(e) {
  const pad = 12,
    lines = wrapLines(e, Math.max(1, e.w - 2 * pad)),
    lh = e.fs * e.lh
  const total = lines.length * lh
  const top =
    e.va === 'middle'
      ? e.y + (e.h - total) / 2
      : e.va === 'bottom'
        ? e.y + e.h - pad - total
        : e.y + pad
  const anchor = e.ta === 'center' ? 'middle' : e.ta === 'right' ? 'end' : 'start'
  const x = e.ta === 'center' ? e.x + e.w / 2 : e.ta === 'right' ? e.x + e.w - pad : e.x + pad
  const deco = [e.u ? 'underline' : '', e.s ? 'line-through' : ''].filter(Boolean).join(' ')
  const attrs =
    `font-family="${FONTS[e.ff].css}" font-size="${e.fs}" font-weight="${e.b ? 700 : 400}` +
    `" font-style="${e.i ? 'italic' : 'normal'}" fill="${txtColor(e)}" text-anchor="` +
    `${anchor}" xml:space="preserve"${deco ? ` text-decoration="${deco}"` : ''}`
  return (
    `<g clip-path="inset(0)">` +
    lines
      .map((l, i) =>
        l
          ? `<text x="${+x.toFixed(2)}" y="` +
            `${+(top + i * lh + (lh - e.fs) / 2 + e.fs * 0.8).toFixed(2)}" ${attrs}>` +
            `${esc(l)}</text>`
          : '',
      )
      .join('') +
    '</g>'
  )
}

const fo = (e) =>
  IS_WEBKIT && e.rot && e.text
    ? svgText(e)
    : `<foreignObject x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}">` +
      `<div xmlns="http://www.w3.org/1999/xhtml" style="${BOX}${fontCss(e)}"><div style="` +
      `${TXT}margin:${vmargin(e.va)};">${textHtml(e)}</div></div></foreignObject>`

let measurer
const fitH = (e) => (e.hm ? Math.max(e.h, measureH(e)) : measureH(e))

function measureH(e) {
  if (!measurer) {
    measurer = document.createElement('div')
    measurer.setAttribute('aria-hidden', 'true')
    measurer.style.cssText =
      'position:fixed;left:-99999px;top:0;visibility:hidden;pointer-events:none;'
    document.body.append(measurer)
  }
  measurer.innerHTML =
    `<div style="width:${e.w}px;box-sizing:border-box;padding:12px;${fontCss(e)}">` +
    `<div style="${TXT}">${textHtml(e)}</div></div>`
  return Math.ceil(measurer.firstChild.getBoundingClientRect().height)
}

function fillAttrs(e) {
  if (e.fm === 'none') return 'fill="none"'
  if (e.fc) return `fill="${e.fc}" fill-opacity="${e.fm === 'opaque' ? 1 : 0.4}"`
  return e.fm === 'opaque'
    ? `fill="${mix(e.color, '#ffffff', 0.86)}"`
    : `fill="${e.color}" fill-opacity="0.13"`
}

function penPath(e) {
  const p = e.points
  const n = p.length / 2
  if (n < 1) return ''
  const X = (i) => e.x + p[2 * i]
  const Y_ = (i) => e.y + p[2 * i + 1]
  if (n === 1) return `M${X(0)} ${Y_(0)}l0.01 0`
  let d = `M${X(0)} ${Y_(0)}`
  for (let i = 1; i < n - 1; i++)
    d += `Q${X(i)} ${Y_(i)} ${(X(i) + X(i + 1)) / 2} ${(Y_(i) + Y_(i + 1)) / 2}`
  return d + `L${X(n - 1)} ${Y_(n - 1)}`
}

const dashAttr = (e) =>
  e.ds === 'dashed'
    ? `stroke-dasharray="${+Math.max(e.sw * 3, 6).toFixed(2)} ${+Math.max(e.sw * 2, 4).toFixed(2)}"`
    : e.ds === 'dotted'
      ? `stroke-dasharray="0.01 ${+Math.max(e.sw * 2, 4).toFixed(2)}"`
      : ''

const DIRS = [
  [0, -1],
  [0.7071, -0.7071],
  [1, 0],
  [0.7071, 0.7071],
  [0, 1],
  [-0.7071, 0.7071],
  [-1, 0],
  [-0.7071, -0.7071],
]

function dirOf(bd) {
  const d = bd && DIRS[bd.i]
  if (!d) return null
  const t = elements.get(bd.id)
  const r = t ? safe(t).rot : 0
  const q = r ? rotPt(d[0], d[1], 0, 0, r) : { x: d[0], y: d[1] }
  return Math.abs(q.x) >= Math.abs(q.y)
    ? { x: Math.sign(q.x) || 1, y: 0 }
    : { x: 0, y: Math.sign(q.y) || 1 }
}

const axisOf = (dx, dy) =>
  Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx) || 1, y: 0 } : { x: 0, y: Math.sign(dy) || 1 }

function route(e) {
  const p1 = { x: e.x, y: e.y },
    p2 = { x: e.x2, y: e.y2 }
  if (e.cn === 'curve') {
    const d1 = dirOf(e.b1) || axisOf(p2.x - p1.x, p2.y - p1.y),
      d2 = dirOf(e.b2) || axisOf(p1.x - p2.x, p1.y - p2.y)
    const k = Math.max(30, Math.hypot(p2.x - p1.x, p2.y - p1.y) * 0.4)
    const c1 = { x: p1.x + d1.x * k, y: p1.y + d1.y * k },
      c2 = { x: p2.x + d2.x * k, y: p2.y + d2.y * k }
    return {
      d: `M${p1.x} ${p1.y}C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${p2.x} ${p2.y}`,
      mid: {
        x: (p1.x + 3 * c1.x + 3 * c2.x + p2.x) / 8,
        y: (p1.y + 3 * c1.y + 3 * c2.y + p2.y) / 8,
      },
      sFrom: c1,
      sTo: p1,
      eFrom: c2,
      eTo: p2,
    }
  }
  let pts = [p1, p2]
  if (e.cn === 'elbow') {
    const d1 = dirOf(e.b1) || axisOf(p2.x - p1.x, p2.y - p1.y),
      d2 = dirOf(e.b2) || axisOf(p1.x - p2.x, p1.y - p2.y)
    const S1 = e.b1 ? 22 : 0,
      S2 = e.b2 ? 22 : 0
    const s1 = { x: p1.x + d1.x * S1, y: p1.y + d1.y * S1 },
      s2 = { x: p2.x + d2.x * S2, y: p2.y + d2.y * S2 }
    const h1 = d1.x !== 0,
      h2 = d2.x !== 0
    let mid
    if (h1 && h2) {
      const mx = (s1.x + s2.x) / 2
      mid = [
        { x: mx, y: s1.y },
        { x: mx, y: s2.y },
      ]
    } else if (!h1 && !h2) {
      const my = (s1.y + s2.y) / 2
      mid = [
        { x: s1.x, y: my },
        { x: s2.x, y: my },
      ]
    } else if (h1) mid = [{ x: s2.x, y: s1.y }]
    else mid = [{ x: s1.x, y: s2.y }]
    pts = [p1, s1, ...mid, s2, p2]
  }
  const q = pts.filter(
    (p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 0.01,
  )
  let total = 0
  for (let i = 1; i < q.length; i++) total += Math.hypot(q[i].x - q[i - 1].x, q[i].y - q[i - 1].y)
  let half = total / 2,
    mid = q[0]
  for (let i = 1; i < q.length; i++) {
    const L = Math.hypot(q[i].x - q[i - 1].x, q[i].y - q[i - 1].y)
    if (half <= L) {
      const t = L ? half / L : 0
      mid = { x: q[i - 1].x + (q[i].x - q[i - 1].x) * t, y: q[i - 1].y + (q[i].y - q[i - 1].y) * t }
      break
    }
    half -= L
  }
  const last = q.length - 1
  return {
    d: 'M' + q.map((p) => `${p.x} ${p.y}`).join('L'),
    mid,
    sFrom: q[1] || p2,
    sTo: q[0],
    eFrom: q[last - 1] || p1,
    eTo: q[last],
  }
}

function labelBox(e) {
  if (e.type === 'frame') return { x: e.x, y: e.y, w: e.w, h: Math.min(FRAME_H, e.h) }
  if (isSeg(e.type)) {
    const m = route(e).mid
    return { x: m.x - 100, y: m.y - 20, w: 200, h: 40 }
  }
  return e
}

const connLabel = (e, m) =>
  `<foreignObject x="${m.x - 100}" y="${m.y - 24}" width="200" height="48">` +
  `<div xmlns="http://www.w3.org/1999/xhtml" ` +
  `style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;` +
  `${fontCss(e)}">` +
  (`<span ` +
    (`style="max-width:100%;max-height:100%;overflow:hidden;white-space:pre-wrap;` +
      `word-break:break-word;background:rgba(255,255,255,.93);padding:1px 8px;` +
      `border-radius:6px;">`) +
    `${textHtml(e)}</span></div></foreignObject>`)

const frameTitle = (e, h) =>
  `<foreignObject x="${e.x}" y="${e.y}" width="${e.w}" height="${h}">` +
  `<div xmlns="http://www.w3.org/1999/xhtml" ` +
  `style="width:100%;height:100%;box-sizing:border-box;padding:0 ` +
  `12px;display:flex;align-items:center;overflow:hidden;${fontCss(e)}">` +
  (`<div style="width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">` +
    `${textHtml(e)}</div></div></foreignObject>`)

function penVar(e) {
  const p = e.points,
    n = p.length / 2
  const P = (i) => ({ x: e.x + p[2 * i], y: e.y + p[2 * i + 1] })
  const f = (q) => `${+q.x.toFixed(2)} ${+q.y.toFixed(2)}`
  const c = `fill="${e.color}"`
  if (n < 1) return ''
  if (n === 1) return `<circle cx="${P(0).x}" cy="${P(0).y}" r="${e.pw[0] / 2}" ${c}/>`
  const L = [],
    R = []
  for (let i = 0; i < n; i++) {
    const a = P(Math.max(0, i - 1)),
      b = P(Math.min(n - 1, i + 1)),
      q = P(i)
    let tx = b.x - a.x,
      ty = b.y - a.y
    const l = Math.hypot(tx, ty) || 1
    tx /= l
    ty /= l
    const h = e.pw[i] / 2
    L.push({ x: q.x - ty * h, y: q.y + tx * h })
    R.push({ x: q.x + ty * h, y: q.y - tx * h })
  }
  const curve = (pts) => {
    let d = ''
    for (let i = 1; i < pts.length - 1; i++)
      d += `Q${f(pts[i])} ${(pts[i].x + pts[i + 1].x) / 2} ${(pts[i].y + pts[i + 1].y) / 2}`
    return d + `L${f(pts[pts.length - 1])}`
  }
  const Rr = R.slice().reverse()
  return (
    `<path d="M${f(L[0])}${curve(L)}L${f(Rr[0])}${curve(Rr)}Z" ${c} stroke="${e.color}` +
    `" stroke-width="0.6" stroke-linejoin="round"/>` +
    (`<circle cx="${P(0).x}" cy="${P(0).y}" r="${e.pw[0] / 2}" ${c}/><circle cx="` +
      `${P(n - 1).x}" cy="${P(n - 1).y}" r="${e.pw[n - 1] / 2}" ${c}/>`)
  )
}

const capOf = (e) => (e.ds === 'dotted' ? 'round' : e.lc)

function rectBody(e, { stroke, dash, cap, label }) {
  return (
    `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="` +
    `${Math.min(e.r, e.w / 2, e.h / 2)}" ${fillAttrs(e)} ${stroke} ${dash}${cap}` +
    ` stroke-linejoin="round"/>` +
    label
  )
}

function ellipseBody(e, { stroke, dash, cap, label }) {
  return (
    `<ellipse cx="${e.x + e.w / 2}" cy="${e.y + e.h / 2}" rx="${e.w / 2}" ry="` +
    `${e.h / 2}" ${fillAttrs(e)} ${stroke} ${dash}${cap}/>` +
    label
  )
}

function polyBody(e, { stroke, dash, cap, label }) {
  const common = `${fillAttrs(e)} ${stroke} ${dash}${cap} stroke-linejoin="round"`
  return (
    (e.k === 'cylinder'
      ? `<path d="${cylinderPath(e)}" ${common}/>`
      : `<polygon points="${polyPts(e)
          .map((p) => p.join(','))
          .join(' ')}" ${common}/>`) + label
  )
}

function segmentBody(e, { stroke, dash }) {
  const r = route(e)
  let s =
    e.cn === 'straight'
      ? `<line x1="${e.x}" y1="${e.y}" x2="${e.x2}" y2="${e.y2}` +
        `" stroke="transparent" stroke-width="${Math.max(16, e.sw + 10)}"/>` +
        (`<line x1="${e.x}" y1="${e.y}" x2="${e.x2}" y2="${e.y2}" ${stroke} ${dash}` +
          ` stroke-linecap="${capOf(e)}"/>`)
      : `<path d="${r.d}" fill="none" stroke="transparent" stroke-width="` +
        `${Math.max(16, e.sw + 10)}" stroke-linejoin="round"/>` +
        (`<path d="${r.d}" fill="none" ${stroke} ${dash} stroke-linecap="${capOf(e)}` +
          `" stroke-linejoin="round"/>`)
  if (e.x !== e.x2 || e.y !== e.y2) {
    const L = 9 + e.sw * 2.5
    const head = (f, t) => {
      const a = Math.atan2(t.y - f.y, t.x - f.x)
      const pt = (d) => `${t.x - L * Math.cos(a + d)} ${t.y - L * Math.sin(a + d)}`
      return (
        `<path d="M${pt(-0.45)}L${t.x} ${t.y}L${pt(0.45)}" fill="none" ${stroke}` +
        ` stroke-linecap="round" stroke-linejoin="round"/>`
      )
    }
    if (e.ah === 'end' || e.ah === 'both') s += head(r.eFrom, r.eTo)
    if (e.ah === 'start' || e.ah === 'both') s += head(r.sFrom, r.sTo)
  }
  return s + (e.text ? connLabel(e, r.mid) : '')
}

function frameBody(e, { c, stroke, dash, cap }) {
  const h = Math.min(FRAME_H, e.h)
  return (
    `<rect class="fbody" x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="6" ` +
    `${fillAttrs(e)} ${stroke} ${dash}${cap} stroke-linejoin="round"/>` +
    (`<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${h}" rx="6" fill="${c}` +
      `" fill-opacity="0.16"/>`) +
    (e.text ? frameTitle(e, h) : '')
  )
}

function imageBody(e) {
  return e.src
    ? `<image href="${e.src}" x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}` +
        `" preserveAspectRatio="none"` +
        `${e.fx ? ` transform="translate(${2 * e.x + e.w} 0) scale(-1 1)"` : ''}/>`
    : `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}` +
        `" fill="#eef0f5" stroke="#aab" stroke-dasharray="6 4"/>`
}

function penBody(e, { stroke, dash }) {
  const d = penPath(e)
  if (e.pw.length)
    return (
      `<path d="${d}" fill="none" stroke="transparent" stroke-width="` +
      `${Math.max(14, e.sw + 10)}" stroke-linecap="round" stroke-linejoin="round"/>` +
      penVar(e)
    )
  return (
    `<path d="${d}" fill="none" stroke="transparent" stroke-width="` +
    `${Math.max(14, e.sw + 10)}" stroke-linecap="round" stroke-linejoin="round"/>` +
    (`<path d="${d}" fill="none" ${stroke} ${dash} stroke-linecap="${capOf(e)}` +
      `" stroke-linejoin="round"/>`)
  )
}

function tableBody(e, { c, stroke, dash, cap }) {
  const cw = e.w / e.cols,
    rh = e.h / e.rows
  let g = ''
  for (let k = 1; k < e.cols; k++) g += `M${+(e.x + k * cw).toFixed(2)} ${e.y}V${e.y + e.h}`
  for (let k = 1; k < e.rows; k++) g += `M${e.x} ${+(e.y + k * rh).toFixed(2)}H${e.x + e.w}`
  let s =
    `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="4" ${fillAttrs(e)} ` +
    `${stroke} ${dash}${cap}/>`
  if (e.hd)
    s +=
      `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${+rh.toFixed(2)}` +
      `" rx="4" fill="${c}" fill-opacity="0.22"/>`
  if (g)
    s +=
      `<path d="${g}" fill="none" stroke="${c}" stroke-width="` +
      `${Math.max(1, e.sw * 0.6)}" stroke-opacity="0.7"/>`
  const ai = e.va === 'top' ? 'flex-start' : e.va === 'bottom' ? 'flex-end' : 'center'
  e.cells.forEach((t, i) => {
    if (!t) return
    const r = Math.floor(i / e.cols),
      k = i % e.cols
    s +=
      `<foreignObject x="${+(e.x + k * cw).toFixed(2)}" y="` +
      `${+(e.y + r * rh).toFixed(2)}" width="${+cw.toFixed(2)}" height="` +
      `${+rh.toFixed(2)}"><div xmlns="http://www.w3.org/1999/xhtml" ` +
      `style="width:100%;height:100%;box-sizing:border-box;padding:2px ` +
      `8px;display:flex;align-items:${ai};overflow:hidden;${fontCss(e)}` +
      `${e.hd && r === 0 ? 'font-weight:700;' : ''}">` +
      `<div style="width:100%;white-space:pre-wrap;overflow-wrap:anywhere;">${esc(t)}` +
      `</div></div></foreignObject>`
  })
  return s
}

function cardBody(e, { c, stroke, dash, cap }) {
  const H = Math.min(40, e.h),
    x = e.x,
    y = e.y,
    w = e.w,
    r = 10
  const lines = e.text.split('\n')
  const onHead = lum(c) > 150 ? INK : '#ffffff'
  const body_ = lines
    .slice(1)
    .map((l) => {
      const m = /^([^:\n]{1,32}):\s?(.*)$/.exec(l)
      return m
        ? `<div><span style="opacity:.62;font-weight:600;">${esc(m[1])} :</span> ` +
            `${esc(m[2])}</div>`
        : `<div>${l ? esc(l) : '&nbsp;'}</div>`
    })
    .join('')
  return (
    `<rect x="${x}" y="${y}" width="${w}" height="${e.h}" rx="${r}" ${fillAttrs(e)} ` +
    `${stroke} ${dash}${cap}/>` +
    (`<path d="M${x} ${y + H}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}H${x + w - r}A${r}` +
      ` ${r} 0 0 1 ${x + w} ${y + r}V${y + H}Z" fill="${c}"/>`) +
    (`<foreignObject x="${x}" y="${y}" width="${w}" height="${H}">` +
      `<div xmlns="http://www.w3.org/1999/xhtml" ` +
      `style="width:100%;height:100%;box-sizing:border-box;padding:0 ` +
      `12px;display:flex;align-items:center;overflow:hidden;` +
      fontCss({ ...e, tc: onHead, b: true, ta: 'left', rt: [], u: false, s: false, to: 0 }) +
      `"><div ` +
      `style="width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">` +
      `${esc(lines[0])}</div></div></foreignObject>`) +
    (e.h > H + 6
      ? `<foreignObject x="${x}" y="${y + H}" width="${w}" height="${e.h - H}">` +
        `<div xmlns="http://www.w3.org/1999/xhtml" ` +
        `style="width:100%;height:100%;box-sizing:border-box;padding:8px ` +
        `12px;overflow:hidden;${fontCss({ ...e, ta: 'left', rt: [], to: 0 })}">${body_}` +
        `</div></foreignObject>`
      : '')
  )
}

function iconBody(e, { c, dash }) {
  const m = iconSvg(e.ic)
  if (!m)
    return (
      `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}` +
      `" fill="#eef0f5" stroke="#aab" stroke-dasharray="6 4"/>`
    )
  const sx = e.w / 24,
    sy = e.h / 24
  const fill = e.fm === 'none' ? 'none' : `${e.fc || c}`
  return (
    `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" fill="transparent"/>` +
    (`<g transform="translate(${e.fx ? e.x + e.w : e.x} ${e.y}) scale(` +
      `${e.fx ? -+sx.toFixed(4) : +sx.toFixed(4)} ${+sy.toFixed(4)})" fill="${fill}` +
      `" fill-opacity="${e.fm === 'opaque' ? 1 : 0.18}" stroke="${c}" stroke-width="` +
      `${+(e.sw / ((sx + sy) / 2)).toFixed(3)}` +
      `" stroke-linecap="round" stroke-linejoin="round" ` +
      (dash
        ? dash.replace(
            /stroke-dasharray="([\d.]+) ([\d.]+)"/,
            (_, a, b) =>
              `stroke-dasharray="${+(a / ((sx + sy) / 2)).toFixed(2)} ` +
              `${+(b / ((sx + sy) / 2)).toFixed(2)}"`,
          )
        : '') +
      `>${m}</g>`)
  )
}

function stickyBody(e, { c, label }) {
  return (
    `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="4" fill="${c}` +
    `\" style="filter:drop-shadow(0 3px 6px rgba(20,30,60,.22))"/>` +
    label +
    (e.inf && (e.au || e.ct) ? stickyInfo(e) : '') +
    (e.tg ? stickyTag(e) : '')
  )
}

function textBody(e, { label }) {
  return `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" fill="transparent"/>` + label
}

function bodyRaw(el) {
  const e = safe(el)
  const c = e.color
  const stroke = `stroke="${c}" stroke-width="${e.sw}"`
  const dash = dashAttr(e)
  const cap = e.ds === 'dotted' ? ' stroke-linecap="round"' : ''
  const label = e.text ? fo(e) : ''
  const style = { c, stroke, dash, cap, label }
  switch (e.type) {
    case 'rect':
      return rectBody(e, style)
    case 'ellipse':
      return ellipseBody(e, style)
    case 'poly':
      return polyBody(e, style)
    case 'line':
    case 'arrow':
      return segmentBody(e, style)
    case 'frame':
      return frameBody(e, style)
    case 'image':
      return imageBody(e)
    case 'pen':
      return penBody(e, style)
    case 'table':
      return tableBody(e, style)
    case 'card':
      return cardBody(e, style)
    case 'icon':
      return iconBody(e, style)
    case 'sticky':
      return stickyBody(e, style)
    case 'text':
      return textBody(e, style)
  }
  return ''
}

const stickyTag = (e) => {
  const tw = Math.min(e.w - 8, e.tg.length * 6.4 + 16)
  return (
    `<g pointer-events="none"><rect x="${e.x + 6}" y="${e.y - 9}" width="${tw}` +
    `" height="18" rx="9" fill="#1f2430" fill-opacity=".88"/><text x="${e.x + 14}" y="` +
    `${e.y + 3.6}` +
    `" font-size="11" font-weight="600" font-family="system-ui,sans-serif" fill="#fff">` +
    `${esc(e.tg.slice(0, Math.max(1, Math.floor((tw - 16) / 6.4))))}</text></g>`
  )
}

const fmtDate = (t) =>
  t
    ? new Date(t).toLocaleString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : ''

function authorTip(e) {
  const l = []
  if (e.au || e.ct) l.push(`Créé par ${e.au || '?'}${e.ct ? ' · ' + fmtDate(e.ct) : ''}`)
  if (e.mt && Math.abs(e.mt - e.ct) > 1500) l.push(`Modifié par ${e.mb || '?'} · ${fmtDate(e.mt)}`)
  return l.join('\n')
}

function body(el) {
  const e = safe(el)
  const inner = bodyRaw(el)
  if (!inner) return ''
  const shadow = e.sh && e.type !== 'sticky' && e.type !== 'text'
  const tip = e.type === 'sticky' ? authorTip(e) : e.type === 'image' ? e.alt : ''
  let out = inner
  if (e.op < 1 || shadow || tip)
    out =
      `<g${e.op < 1 ? ` opacity="${+e.op.toFixed(3)}"` : ''}${
        shadow
          ? ` style="filter:drop-shadow(${[
              ['0 2px 3px', '.28'],
              ['0 4px 7px', '.35'],
              ['0 9px 16px', '.45'],
            ][e.sd - 1]
              .join(' ')
              .replace(/ ([^ ]+)$/, ' rgba(20,30,60,$1)')})"`
          : ''
      }>` +
      (tip ? `<title>${esc(tip)}</title>` : '') +
      inner +
      '</g>'
  if (e.rot) {
    const c = centerOf(bbox(e))
    out = `<g transform="rotate(${e.rot} ${c.x} ${c.y})">${out}</g>`
  }
  return out
}

function renderAll() {
  const list = [...elements.entries()].sort(zCmp)
  const seen = new Set()
  list.forEach(([id, el], i) => {
    seen.add(id)
    let g = nodes.get(id)
    if (!g) {
      g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
      g.dataset.id = id
      nodes.set(id, g)
    }
    let html = g._html
    if (el.type !== 'image' || g._el !== el) html = body(el)
    g._el = el
    if (g._html !== html) {
      g.innerHTML = html
      g._html = html
    }
    g.style.display = isHid(el) === true ? 'none' : ''
    if (world.children[i] !== g) world.insertBefore(g, world.children[i] || null)
  })
  for (const [id, g] of nodes) {
    if (!seen.has(id)) {
      g.remove()
      nodes.delete(id)
      shared.selection.delete(id)
    }
  }
  updateHiddenBtn()
  mmSchedule()
  searchRefresh()
  scheduleThumb()
}

function frame(b, color, width, dash, pad) {
  const k = 1 / view.z
  const p = pad * k
  return (
    `<rect x="${b.x - p}" y="${b.y - p}" width="${b.w + 2 * p}" height="${b.h + 2 * p}` +
    `" rx="${3 * k}" fill="none" stroke="${color}" stroke-width="${width * k}"` +
    `${dash ? ` stroke-dasharray="${dash * k} ${dash * k}"` : ''}/>`
  )
}

function peerSelections(out, k) {
  awareness.getStates().forEach((st, clientId) => {
    if (
      clientId === doc.clientID ||
      !st.user ||
      st.user.id === profile.id ||
      !Array.isArray(st.selection)
    )
      return
    const col = cssColor(st.user.color),
      boxes = []
    for (const id of st.selection) {
      const el = elements.get(id)
      if (el && !isHid(el)) {
        const b = abox(el)
        boxes.push(b)
        out.push(frame(b, col, 1.5, 5, 5))
      }
    }
    if (boxes.length && showCursors) {
      const u = union(boxes),
        name = String(st.user.name || '?').slice(0, 20),
        tw = name.length * 6.4 + 12
      out.push(
        `<g transform="translate(${u.x - 5 * k} ${u.y - 5 * k - 17 * k}) scale(${k}` +
          `)" pointer-events="none"><rect width="${tw}" height="16" rx="4" fill="${col}"/>` +
          `<text x="6" y="11.5" font-size="10.5" fill="#fff" font-family="system-ui, ` +
          `sans-serif">${esc(name)}</text></g>`,
      )
    }
  })
}

function rotHandle(b, attr, k) {
  const cx = b.x + b.w / 2,
    hy = b.y - 28 * k
  return (
    `<line x1="${cx}" y1="${b.y}" x2="${cx}" y2="${hy}" stroke="${ACCENT}` +
    `" stroke-width="${1.5 * k}"/>` +
    (`<circle class="handle" ${attr} cx="${cx}" cy="${hy}" r="${6.5 * k}` +
      `" fill="#fff" stroke="${ACCENT}" stroke-width="${1.5 * k}" style="cursor:grab"/>`)
  )
}

function multiSelection(out, els, k) {
  const boxes = els.map(abox)
  boxes.forEach((b) => out.push(frame(b, ACCENT, 1, 0, 3)))
  const u = union(boxes)
  out.push(frame(u, ACCENT, 1.5, 5, 7))
  if (els.some((x) => !isLk(x)))
    out.push(
      rotHandle({ x: u.x - 7 * k, y: u.y - 7 * k, w: u.w + 14 * k, h: u.h }, 'data-rotm="1"', k),
    )
}

function cornerHandles(inner, b, k) {
  const hs = 10 * k
  const corners = [
    ['nw', b.x, b.y, 'nwse'],
    ['ne', b.x + b.w, b.y, 'nesw'],
    ['sw', b.x, b.y + b.h, 'nesw'],
    ['se', b.x + b.w, b.y + b.h, 'nwse'],
  ]
  for (const [n, cx, cy, cur] of corners)
    inner.push(
      `<rect class="handle" data-handle="${n}" x="${cx - hs / 2}" y="${cy - hs / 2}` +
        `" width="${hs}" height="${hs}" rx="${2 * k}" fill="#fff" stroke="${ACCENT}` +
        `" stroke-width="${1.5 * k}" style="cursor:${cur}-resize"/>`,
    )
}

function endpointHandles(inner, e, k) {
  for (const [n, cx, cy, bd] of [
    [1, e.x, e.y, e.b1],
    [2, e.x2, e.y2, e.b2],
  ])
    inner.push(
      `<circle class="handle" data-ep="${n}" cx="${cx}" cy="${cy}" r="${6 * k}` +
        `" fill="${bd ? ACCENT : '#fff'}" stroke="${ACCENT}" stroke-width="${1.5 * k}` +
        `" style="cursor:move"/>`,
    )
}

function quickConnectHandles(inner, b, k) {
  const q = 24 * k,
    cx = b.x + b.w / 2,
    cy = b.y + b.h / 2
  for (const [d, x, y] of [
    ['r', b.x + b.w + q, cy],
    ['b', cx, b.y + b.h + q],
    ['l', b.x - q, cy],
    ['t', cx - 30 * k, b.y - 16 * k],
  ])
    inner.push(
      `<g data-qc="${d}" style="cursor:pointer">` +
        `<title>Ajouter un nœud relié</title><circle class="handle" cx="${x}" cy="` +
        `${y}" r="${9 * k}" fill="#fff" stroke="${ACCENT}" stroke-width="${1.2 * k}` +
        `"/>` +
        (`<path d="M${x - 4 * k} ${y}H${x + 4 * k}M${x} ${y - 4 * k}V${y + 4 * k}` +
          `" stroke="${ACCENT}" stroke-width="${1.6 * k}` +
          `" stroke-linecap="round" style="pointer-events:none"/></g>`),
    )
}

function singleSelection(out, el, k) {
  const e = safe(el)
  const b = bbox(el)
  const inner = []
  inner.push(frame(b, isLk(e) ? '#868e96' : ACCENT, 1.5, isLk(e) ? 5 : 0, BOXY.has(e.type) ? 0 : 6))
  if (!isLk(e)) {
    if (BOXY.has(e.type)) cornerHandles(inner, b, k)
    else if (isSeg(e.type)) endpointHandles(inner, e, k)
  }
  if (!isLk(e) && NODE_TYPES.has(e.type) && !e.rot && shared.tool === 'select' && !shared.drag)
    quickConnectHandles(inner, b, k)
  if (!isLk(e) && !isSeg(e.type) && e.type !== 'frame')
    inner.push(
      rotHandle(
        {
          x: b.x - (BOXY.has(e.type) ? 0 : 6 * k),
          y: b.y - (BOXY.has(e.type) ? 0 : 6 * k),
          w: b.w + (BOXY.has(e.type) ? 0 : 12 * k),
          h: b.h,
        },
        'data-rot="1"',
        k,
      ),
    )
  const c = centerOf(b)
  out.push(
    e.rot ? `<g transform="rotate(${e.rot} ${c.x} ${c.y})">${inner.join('')}</g>` : inner.join(''),
  )
}

function dragFeedback(out, k) {
  if (shared.drag?.kind === 'rotate') {
    const a =
      shared.drag.single !== null
        ? normAngle(shared.drag.single + shared.drag.delta)
        : normAngle(shared.drag.delta)
    out.push(
      `<text x="${shared.drag.pivot.x}" y="${shared.drag.pivot.y}` +
        `" text-anchor="middle" dominant-baseline="middle" font-size="${14 * k}` +
        `" font-weight="600" fill="${ACCENT}" stroke="#fff" stroke-width="${3.5 * k}` +
        `" paint-order="stroke" style="pointer-events:none">${a}°</text>`,
    )
  }
  if (shared.hint) {
    for (const a of shared.hint.list)
      out.push(
        `<circle cx="${a.x}" cy="${a.y}" r="${4 * k}" fill="#fff" stroke="${ACCENT}` +
          `" stroke-width="${1.5 * k}"/>`,
      )
    if (shared.hint.hit)
      out.push(
        `<circle cx="${shared.hint.hit.x}" cy="${shared.hint.hit.y}" r="${8 * k}" fill="` +
          `${ACCENT}33" stroke="${ACCENT}" stroke-width="${2 * k}"/><circle cx="` +
          `${shared.hint.hit.x}" cy="${shared.hint.hit.y}" r="${3.5 * k}" fill="${ACCENT}` +
          `"/>`,
      )
  }
  for (const g of shared.guides)
    out.push(
      `<line x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}` +
        `" stroke="#f0457a" stroke-width="${1.5 * k}"/><circle cx="${g.x1}" cy="${g.y1}` +
        `" r="${2.5 * k}" fill="#f0457a"/><circle cx="${g.x2}" cy="${g.y2}" r="${2.5 * k}` +
        `" fill="#f0457a"/>`,
    )
  if (shared.marquee)
    out.push(
      `<rect x="${shared.marquee.x}" y="${shared.marquee.y}" width="${shared.marquee.w}` +
        `" height="${shared.marquee.h}" fill="${ACCENT}18" stroke="${ACCENT}` +
        `" stroke-width="${k}"/>`,
    )
}

function searchMarks(out) {
  if (search.open) {
    search.hits.slice(0, 400).forEach((id, i) => {
      const el = elements.get(id)
      if (el)
        out.push(frame(abox(el), '#f59f00', i === search.i ? 3.5 : 1.5, i === search.i ? 0 : 4, 5))
    })
  }
}

function eraserCursor(out, k) {
  if (shared.tool === 'eraser' && cur.er.mode === 'part' && shared.lastWorld)
    out.push(
      `<circle cx="${shared.lastWorld.x}" cy="${shared.lastWorld.y}" r="` +
        `${cur.er.size / 2 / view.z}` +
        `" fill="rgba(240,69,122,.12)" stroke="#f0457a" stroke-width="${1.5 * k}` +
        `" style="pointer-events:none"/>`,
    )
}

function renderOverlay() {
  const k = 1 / view.z
  const out = []
  peerSelections(out, k)

  if (shared.presFrameId) {
    const mk = presMaskPath()
    if (mk) out.unshift(mk)
  }
  out.push(...votePills(k), ...commentPills(k))
  const els = [...shared.selection].map((id) => elements.get(id)).filter((el) => el && !isHid(el))
  if (els.length > 1) multiSelection(out, els, k)
  else if (els.length) singleSelection(out, els[0], k)
  dragFeedback(out, k)
  searchMarks(out)
  eraserCursor(out, k)
  overlay.innerHTML = out.join('')
}

export { DIRS, body, fitH, fmtDate, fontCss, labelBox, measureH, nodes, renderAll, renderOverlay }
