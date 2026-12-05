import { shared } from './core.js'
import { listEnter } from './arrange.js'
import { RO, TEXTY, doc, elements, isLk, safe, toast, undoManager } from './core.js'
import { patch, syncBound, unbind } from './docops.js'
import { applyStyle, renderProps } from './props.js'
import { fitH, fontCss, labelBox, measureH } from './render.js'
import { nextNote, tableOp } from './tables.js'
import { toScreen, view } from './view.js'
import { RUN_FLAGS, RUN_KEYS, clamp } from '../lib/model.js'
import { lum, txtColor } from '../lib/color.js'

let editor = null

const cellBox = (e, i) => {
  const cw = e.w / e.cols,
    rh = e.h / e.rows
  return { x: e.x + (i % e.cols) * cw, y: e.y + Math.floor(i / e.cols) * rh, w: cw, h: rh }
}

const cellAt = (e, p) =>
  clamp(Math.floor((p.y - e.y) / (e.h / e.rows)), 0, e.rows - 1) * e.cols +
  clamp(Math.floor((p.x - e.x) / (e.w / e.cols)), 0, e.cols - 1)

function edit(id, opt = {}) {
  if (RO) return
  const el = elements.get(id)
  if (!el || !TEXTY.has(el.type)) return
  const isTable = el.type === 'table'
  const cell = isTable
    ? Number.isInteger(opt.cell)
      ? opt.cell
      : opt.at
        ? cellAt(safe(el), opt.at)
        : 0
    : -1
  if (isLk(el)) return toast('Élément verrouillé : déverrouille-le pour modifier le texte')
  if (editor) editor.ta.blur()
  undoManager.stopCapturing()
  if (shared.selection.size === 1 && shared.selection.has(id)) {
    shared.propsTab = 'text'
    renderProps(true)
  }
  const ta = document.createElement('textarea')
  ta.className = 'editor'
  ta.value = isTable ? (safe(el).cells[cell] ?? '') : safe(el).text
  const restyle = () => {
    const cur_ = elements.get(id)
    if (!cur_) return
    const e = safe(cur_)
    const z = view.z
    const bx = isTable ? cellBox(e, cell) : labelBox(e)
    const p = toScreen(bx.x, bx.y)
    const free = Math.max(
      0,
      bx.h - measureH({ ...e, w: bx.w, ...(isTable ? { text: ta.value, rt: [] } : {}) }),
    )
    const top = 12 + (e.va === 'middle' ? free / 2 : e.va === 'bottom' ? free : 0)
    const bg = e.type === 'sticky' ? e.color : lum(txtColor(e)) > 150 ? '#2b3040' : '#ffffff'
    ta.style.cssText =
      `left:${p.x}px;top:${p.y}px;width:${bx.w * z}px;height:${Math.max(bx.h, 40) * z}` +
      `px;transform:rotate(${e.rot}deg);transform-origin:center;` +
      (`padding:${Math.max(0, top * z - 2)}px ${Math.max(0, 12 * z - 2)}px ` +
        `${Math.max(0, 12 * z - 2)}px;background:${bg};`) +
      fontCss(e, z)
  }
  editor = { id, ta, restyle, cell }
  restyle()
  document.body.append(ta)
  ta.focus()
  ta.setSelectionRange(ta.value.length, ta.value.length)
  ta.oninput = () => {
    const base = safe(elements.get(id))
    if (isTable) {
      const cells = base.cells.slice()
      cells[cell] = ta.value.slice(0, 300)
      patch(id, { cells })
      restyle()
      return
    }
    const upd = { text: ta.value }
    if (base.rt.length) upd.rt = shiftRuns(base.rt, base.text, ta.value)
    if (base.type === 'text') upd.h = fitH({ ...base, text: ta.value })
    else if (base.type === 'sticky') {
      const need = measureH({ ...base, text: ta.value }) + (base.h - labelBox(base).h)
      if (need > base.h) upd.h = Math.ceil(need)
    }
    doc.transact(() => {
      patch(id, upd)
      if (upd.h) syncBound(new Set([id]))
    })
    restyle()
  }
  ta.onblur = () => {
    ta.remove()
    if (editor && editor.ta === ta) editor = null
    const cur_ = elements.get(id)
    if (cur_ && cur_.type === 'text' && !(cur_.text || '').trim())
      doc.transact(() => {
        unbind(new Set([id]))
        elements.delete(id)
      })
  }
  const base0 = () => safe(elements.get(id))
  ta.onkeydown = (ev) => {
    const note = elements.get(id)?.type === 'sticky'
    const mod = ev.ctrlKey || ev.metaKey
    if (note && ev.key === 'Tab' && !mod && !ev.altKey) {
      ev.preventDefault()
      nextNote(id, 'right')
    } else if (note && ev.key === 'Enter' && mod) {
      ev.preventDefault()
      nextNote(id, 'down')
    } else if (mod && !ev.altKey && ['b', 'i', 'u'].includes(ev.key.toLowerCase())) {
      ev.preventDefault()
      const k = ev.key.toLowerCase()
      if (!partialFormat(k)) applyStyle({ [k]: !safe(elements.get(id))[k] })
    } else if (isTable && ev.key === 'Tab') {
      ev.preventDefault()
      const cnt = base0().rows * base0().cols
      let n = cell + (ev.shiftKey ? -1 : 1)
      if (n >= cnt) {
        tableOp('addRow')
        n = cell + 1
      } else if (n < 0) n = 0
      edit(id, { cell: n })
    } else if (isTable && ev.key === 'Enter' && !ev.shiftKey && !mod) {
      ev.preventDefault()
      const n = cell + base0().cols
      if (n < base0().rows * base0().cols) edit(id, { cell: n })
      else ta.blur()
    } else if (ev.key === 'Escape' || (ev.key === 'Enter' && mod)) ta.blur()
    else if (!isTable && ev.key === 'Enter' && !ev.shiftKey && !ev.altKey && listEnter(ta))
      ev.preventDefault()
    ev.stopPropagation()
  }
}

function shiftRuns(runs, oldT, newT) {
  let p = 0
  const max = Math.min(oldT.length, newT.length)
  while (p < max && oldT[p] === newT[p]) p++
  let sfx = 0
  while (sfx < max - p && oldT[oldT.length - 1 - sfx] === newT[newT.length - 1 - sfx]) sfx++
  const oldEnd = oldT.length - sfx,
    newEnd = newT.length - sfx,
    delta = newEnd - oldEnd
  const out = []
  for (const r of runs) {
    if (r.e <= p) out.push(r)
    else if (r.s >= oldEnd) out.push({ ...r, s: r.s + delta, e: r.e + delta })
    else if (r.s < p && r.e > oldEnd) out.push({ ...r, e: r.e + delta })
    else {
      if (r.s < p) out.push({ ...r, e: p })
      if (r.e > oldEnd) out.push({ ...r, s: newEnd, e: r.e + delta })
    }
  }
  return out.filter((r) => r.s < r.e && r.e <= newT.length)
}

const editorSel = () =>
  editor && editor.ta.selectionStart !== editor.ta.selectionEnd
    ? [editor.ta.selectionStart, editor.ta.selectionEnd]
    : null

function partialFormat(key, val) {
  const sl = editorSel()
  if (!sl) return false
  const el = elements.get(editor.id)
  if (!el || isLk(el)) return false
  const [a, b] = sl
  const e = safe(el)
  const n = e.text.length
  if (b > n) return false
  const ov = Array.from({ length: n }, () => ({}))
  for (const r of e.rt)
    for (let i = r.s; i < r.e; i++) for (const k of RUN_KEYS) if (k in r) ov[i][k] = r[k]
  const base = { b: e.b, i: e.i, u: e.u, k: e.s }
  let target = val
  if (RUN_FLAGS.includes(key) && val === undefined) {
    let all = true
    for (let i = a; i < b; i++)
      if (!(key in ov[i] ? ov[i][key] : base[key])) {
        all = false
        break
      }
    target = !all
  }
  for (let i = a; i < b; i++) {
    if (key === '*') ov[i] = {}
    else if (target === null) delete ov[i][key]
    else ov[i][key] = target
  }
  const runs = []
  let run = null
  for (let i = 0; i < n; i++) {
    const ks = Object.keys(ov[i]).sort()
    if (!ks.length) {
      run = null
      continue
    }
    const sig = ks.map((k) => k + ov[i][k]).join(',')
    if (run && run.sig === sig) run.e = i + 1
    else {
      run = { sig, s: i, e: i + 1, o: ov[i] }
      runs.push(run)
    }
  }
  undoManager.stopCapturing()
  patch(editor.id, { rt: runs.map((r) => ({ s: r.s, e: r.e, ...r.o })) })
  return true
}

function partialClick(d) {
  if (d.tf) return partialFormat(d.tf === 's' ? 'k' : d.tf)
  if (d.tcolor) return partialFormat('c', d.tcolor)
  if (d.color && editor && elements.get(editor.id)?.type === 'text')
    return partialFormat('c', d.color)
  if (d.tcauto !== undefined) return partialFormat('c', null)
  if (d.hcolor) return partialFormat('h', d.hcolor)
  if (d.hnone !== undefined) return partialFormat('h', null)
  return false
}

export { edit, editor, editorSel, partialClick, partialFormat }
