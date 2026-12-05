import { rnd } from '../util.js'
import { shared } from './core.js'
import { say } from './a11y.js'
import { RO, awareness, doc, elements, isHid, isLk, safe, svg } from './core.js'
import { cur, setSelection } from './docops.js'
import { renderProps } from './props.js'
import { TOOLS } from './toolbar.js'
import { view } from './view.js'
import { abox, bbox, centerOf, rotPt } from '../lib/geometry.js'
import { num } from '../lib/model.js'

const r2 = (v) => Math.round(v * 100) / 100

function penAbs(el) {
  const e = safe(el)
  const out = []
  for (let i = 0; i + 1 < e.points.length; i += 2)
    out.push({
      x: e.x + e.points[i],
      y: e.y + e.points[i + 1],
      ...(e.pw.length ? { w: e.pw[i / 2] } : {}),
    })
  if (!e.rot) return out
  const c = centerOf(bbox(e))
  return out.map((q) => ({ ...q, ...rotPt(q.x, q.y, c.x, c.y, e.rot) }))
}

function segCircle(A, B, C, R) {
  const dx = B.x - A.x,
    dy = B.y - A.y
  const a = dx * dx + dy * dy
  const fx = A.x - C.x,
    fy = A.y - C.y
  const c = fx * fx + fy * fy - R * R
  if (a < 1e-9) return c <= 0 ? [0, 1] : null
  const b = 2 * (dx * fx + dy * fy)
  const disc = b * b - 4 * a * c
  if (disc < 0) return null
  const sq = Math.sqrt(disc)
  const t0 = (-b - sq) / (2 * a),
    t1 = (-b + sq) / (2 * a)
  return t1 < 0 || t0 > 1 ? null : [Math.max(0, t0), Math.min(1, t1)]
}

function cutRun(run, C, R) {
  const lerp = (A, B, t) => ({
    x: A.x + (B.x - A.x) * t,
    y: A.y + (B.y - A.y) * t,
    ...(A.w !== undefined ? { w: A.w + (B.w - A.w) * t } : {}),
  })
  const inside = (p) => Math.hypot(p.x - C.x, p.y - C.y) <= R
  if (run.length === 1)
    return inside(run[0]) ? { runs: [], hit: true } : { runs: [run], hit: false }
  const runs = []
  let hit = false
  let cur_ = []
  if (inside(run[0])) hit = true
  else cur_ = [run[0]]
  for (let i = 1; i < run.length; i++) {
    const A = run[i - 1],
      B = run[i]
    const iv = segCircle(A, B, C, R)
    if (!iv) {
      cur_.push(B)
      continue
    }
    hit = true
    if (iv[0] > 0) {
      cur_.push(lerp(A, B, iv[0]))
      runs.push(cur_)
    }
    cur_ = iv[1] < 1 ? [lerp(A, B, iv[1]), B] : []
  }
  if (cur_.length) runs.push(cur_)
  return { runs, hit }
}

function erasePens(centers, R) {
  const changes = []
  for (const [id, el] of elements) {
    if (el.type !== 'pen' || isHid(el) || isLk(el)) continue
    const reach = R + num(el.sw, 3) / 2
    const ab = abox(el)
    if (
      !centers.some(
        (c) =>
          c.x >= ab.x - reach &&
          c.x <= ab.x + ab.w + reach &&
          c.y >= ab.y - reach &&
          c.y <= ab.y + ab.h + reach,
      )
    )
      continue
    let runs = [penAbs(el)]
    let hit = false
    for (const c of centers) {
      const next = []
      for (const run of runs) {
        const r = cutRun(run, c, reach)
        hit = hit || r.hit
        next.push(...r.runs)
      }
      runs = next
      if (!runs.length) break
    }
    if (hit) changes.push([id, el, runs])
  }
  if (!changes.length) return
  doc.transact(() => {
    for (const [id, el, runs] of changes) {
      if (!runs.length) {
        elements.delete(id)
        continue
      }
      runs.forEach((run, i) => {
        const o = run[0]
        elements.set(i === 0 ? id : rnd(10), {
          ...el,
          rot: 0,
          x: r2(o.x),
          y: r2(o.y),
          points: run.flatMap((q) => [r2(q.x - o.x), r2(q.y - o.y)]),
          ...(el.pw && el.pw.length ? { pw: run.map((q) => r2(q.w)) } : {}),
          mt: Date.now(),
          mb: shared.myName,
        })
      })
    }
  })
}

function eraseStep(d, cx, cy, w) {
  if (cur.er.mode === 'full') {
    const n = Math.max(1, Math.ceil(Math.hypot(cx - d.lx, cy - d.ly) / 6))
    for (let i = n === 1 && d.started ? 1 : 0; i <= n; i++) {
      const x = d.lx + ((cx - d.lx) * i) / n,
        y = d.ly + ((cy - d.ly) * i) / n
      const t = document.elementFromPoint(x, y)?.closest?.('#world > [data-id]')
      const id = t?.dataset.id
      const el = id && elements.get(id)
      if (el && !isLk(el) && !isHid(el) && !d.hit.has(id)) {
        d.hit.add(id)
        t.style.opacity = '.3'
      }
    }
  } else {
    const R = cur.er.size / 2 / view.z
    const n = Math.max(
      1,
      Math.ceil(Math.hypot(w.x - d.lw.x, w.y - d.lw.y) / Math.max(R / 2, 0.5 / view.z)),
    )
    const centers = []
    for (let i = d.started ? 1 : 0; i <= n; i++)
      centers.push({ x: d.lw.x + ((w.x - d.lw.x) * i) / n, y: d.lw.y + ((w.y - d.lw.y) * i) / n })
    erasePens(centers, R)
  }
  d.started = true
  d.lx = cx
  d.ly = cy
  d.lw = w
}

function setTool(t) {
  if (RO && t !== 'select' && t !== 'hand' && t !== 'laser') t = 'select'
  if (shared.tool === 'laser' && t !== 'laser') awareness.setLocalStateField('laser', null)
  shared.tool = t
  shared.hint = null
  document
    .querySelectorAll('[data-tool]')
    .forEach((b) => b.classList.toggle('active', b.dataset.tool === t))
  svg.classList.toggle('hand', t === 'hand')
  svg.classList.toggle('crosshair', !['select', 'hand'].includes(t))
  if (t !== 'select' && t !== 'hand' && shared.selection.size) setSelection([])
  else renderProps()
  say('Outil : ' + (TOOLS.find((x) => x && x[0] === t)?.[1] || t))
}

export { eraseStep, setTool }
