import { store } from '../util.js'
import { askDiagram } from '../dialogs.js'
import { shared } from './core.js'
import { moveEach, reveal } from './arrange.js'
import { TKEYS, doc, elements, isHid, isLk, safe, toast, undoManager } from './core.js'
import { create, patch, setSelection, syncBound } from './docops.js'
import { setTool } from './eraser.js'
import { download, fileBase } from './exporter.js'
import { autoLayout, colorBranches, linkNodes, mmLayout } from './mindmap.js'
import { edit, editor } from './textedit.js'
import { fit, viewCenter } from './view.js'
import { csvOf } from '../lib/csv.js'
import { abox, hits, union } from '../lib/geometry.js'
import { clamp } from '../lib/model.js'

function tableOp(op) {
  const id = shared.selection.size === 1 ? [...shared.selection][0] : editor && editor.id
  const el = id && elements.get(id)
  if (!el || el.type !== 'table' || isLk(el)) return
  const e = safe(el)
  let R = e.rows,
    C = e.cols,
    w = e.w,
    h = e.h
  let cells = e.cells.slice()
  const act = editor && editor.id === id && editor.cell >= 0 ? editor.cell : -1
  const ar = act >= 0 ? Math.floor(act / C) : R - 1,
    ac = act >= 0 ? act % C : C - 1
  const rh = h / R,
    cw = w / C
  const byCol = (fn) => {
    const o = []
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) fn(r, c, cells[r * C + c], o)
    return o
  }
  if (op === 'hd') {
    undoManager.stopCapturing()
    patch(id, { hd: !e.hd })
    return
  }
  if (op === 'addRow') {
    if (R >= 30) return toast('30 lignes au maximum')
    cells.splice((ar + 1) * C, 0, ...Array(C).fill(''))
    R++
    h += rh
  } else if (op === 'delRow') {
    if (R <= 1) return
    cells.splice(ar * C, C)
    R--
    h -= rh
  } else if (op === 'addCol') {
    if (C >= 12) return toast('12 colonnes au maximum')
    cells = byCol((r, c, v, o) => {
      o.push(v)
      if (c === ac) o.push('')
    })
    C++
    w += cw
  } else if (op === 'delCol') {
    if (C <= 1) return
    cells = byCol((r, c, v, o) => {
      if (c !== ac) o.push(v)
    })
    C--
    w -= cw
  } else if (op === 'sortUp' || op === 'sortDown') {
    const col = act >= 0 ? ac : 0
    const rows = Array.from({ length: R }, (_, r) => cells.slice(r * C, r * C + C))
    const start = e.hd ? 1 : 0
    const num_ = (t) => (/^\s*-?\d+([.,]\d+)?\s*$/.test(t) ? parseFloat(t.replace(',', '.')) : NaN)
    const sorted = rows.slice(start).sort((a, b) => {
      const x = num_(a[col]),
        y = num_(b[col])
      return Number.isFinite(x) && Number.isFinite(y)
        ? x - y
        : a[col].localeCompare(b[col], 'fr', { numeric: true, sensitivity: 'base' })
    })
    if (op === 'sortDown') sorted.reverse()
    cells = [...rows.slice(0, start), ...sorted].flat()
  } else return
  if (editor) editor.ta.blur()
  undoManager.stopCapturing()
  doc.transact(() => {
    patch(id, { rows: R, cols: C, cells, w, h })
    syncBound(new Set([id]))
  })
}

function exportTableCsv() {
  const el = elements.get([...shared.selection][0])
  if (!el || el.type !== 'table') return
  download(
    new Blob([csvOf(safe(el))], { type: 'text/csv;charset=utf-8' }),
    fileBase() + '_tableau.csv',
  )
}

// utf-8 puis windows-1252 pour vieux excel
async function readText(file) {
  const buf = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    return new TextDecoder('windows-1252').decode(buf)
  }
}

function createTable(matrix, pos, opts = {}) {
  let R = Math.min(matrix.length, 30),
    C = Math.min(Math.max(...matrix.map((r) => r.length)), 12)
  if (matrix.length > 30 || Math.max(...matrix.map((r) => r.length)) > 12)
    toast('Tableau limité à 30 lignes et 12 colonnes : le reste est ignoré')
  const cells = []
  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++) cells.push(String((matrix[r] && matrix[r][c]) || '').slice(0, 300))
  const w = Math.max(240, C * 130),
    h = R * 40
  const id = create('table', {
    x: pos.x - w / 2,
    y: pos.y - h / 2,
    w,
    h,
    rows: R,
    cols: C,
    cells,
    hd: opts.hd !== false,
    fm: 'opaque',
    sw: 2,
  })
  setTool('select')
  setSelection([id], true)
  return id
}

const GEN_EXAMPLES = {
  flow:
    'Début -> Saisir la commande -> Stock disponible ?\nStock disponible ? -oui-> Préparer ' +
    'le colis -> Expédier -> Fin\nStock disponible ? -non-> Informer le client -> Fin',
  org:
    'Direction\n  Technique\n    Développement\n    Infrastructure\n  Commercial\n    ' +
    'France\n    International\n  Administration',
  mind:
    'Projet\n  Objectifs\n    Qualité\n    Délais\n  Équipe\n    Développeurs\n    ' +
    'Designers\n  Risques\n  Budget',
}

function parseOutline(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\t/g, '  '))
    .filter((l) => l.trim())
  const unit = Math.min(...lines.map((l) => l.match(/^ */)[0].length).filter((n) => n > 0), 8) || 2
  const out = [],
    stack = []
  for (const l of lines.slice(0, 200)) {
    const depth = Math.floor(l.match(/^ */)[0].length / unit)
    while (stack.length && stack[stack.length - 1].depth >= depth) stack.pop()
    const node = {
      label: l.trim().slice(0, 120),
      depth,
      parent: stack.length ? stack[stack.length - 1] : null,
    }
    out.push(node)
    stack.push(node)
  }
  return out
}

// a -> b ou a -label-> b, 80 noeuds et 200 liens max
function parseFlow(text) {
  const nodes = new Map(),
    edges = []
  for (const line of text.split(/\r?\n/).slice(0, 200)) {
    if (!line.trim()) continue
    const parts = line.split(/\s*-(?:([^\->]+)-)?>\s*/)
    const names = []
    for (let i = 0; i < parts.length; i += 2) names.push(parts[i].trim())
    names.forEach((n) => {
      if (n && !nodes.has(n)) nodes.set(n, null)
    })
    for (let i = 0; i + 1 < names.length; i++)
      if (names[i] && names[i + 1])
        edges.push({ from: names[i], to: names[i + 1], label: (parts[2 * i + 1] || '').trim() })
  }
  return { nodes: [...nodes.keys()].slice(0, 80), edges: edges.slice(0, 200) }
}

function recenter(ids, pos) {
  const b = union(ids.map((i) => abox(elements.get(i))))
  const dx = pos.x - (b.x + b.w / 2),
    dy = pos.y - (b.y + b.h / 2)
  moveEach(ids.map((i) => [i, elements.get(i), dx, dy]))
}

function generateDiagram(type, text) {
  if (!text.trim()) return toast('Décris le diagramme dans la zone de texte')
  const pos = viewCenter()
  const ids = []
  undoManager.stopCapturing()
  const link = (a, b, i1, i2, extra) => linkNodes(a, i1, b, i2, extra)
  const wOf = (label, min = 130) => clamp(label.length * 9 + 48, min, 280)
  const LEVEL = ['#3b55e6', '#1971c2', '#2f9e44', '#f08c00', '#7048e8']
  if (type === 'flow') {
    const { nodes, edges } = parseFlow(text)
    if (!nodes.length) return toast('Rien à générer : écris par exemple « A -> B -> C »')
    const idOf = new Map()
    for (const n of nodes) {
      const dec = /\?\s*$/.test(n),
        term = /^(d[ée]but|start|fin|end|stop)$/i.test(n)
      const [w, h] = dec ? [wOf(n, 160), 120] : [wOf(n), 64]
      const base = dec
        ? { type: 'poly', k: 'diamond', color: '#f08c00' }
        : term
          ? { type: 'rect', r: 40, color: '#2f9e44' }
          : { type: 'rect', r: 8 }
      const nid = create(base.type, {
        ...base,
        text: n,
        x: pos.x,
        y: pos.y,
        w,
        h,
        fm: 'opaque',
        fs: 16,
      })
      idOf.set(n, nid)
      ids.push(nid)
    }
    for (const e of edges)
      link(idOf.get(e.from), idOf.get(e.to), 4, 0, {
        cn: 'elbow',
        ...(e.label ? { text: e.label } : {}),
      })
    shared.selection = new Set(ids)
    autoLayout('v', true)
  } else {
    const tree = parseOutline(text)
    if (!tree.length) return toast('Rien à générer')
    const root = tree[0]
    for (const n of tree) {
      const mm = type === 'mind'
      const props = mm
        ? n === root
          ? {
              type: 'ellipse',
              color: '#7048e8',
              fs: 20,
              b: true,
              mm: true,
              w: wOf(n.label, 180) + 20,
              h: 90,
            }
          : { type: 'rect', r: 24, fs: 16, w: wOf(n.label, 110), h: 52 }
        : {
            type: 'rect',
            r: 8,
            color: LEVEL[n.depth % LEVEL.length],
            fs: 16,
            w: wOf(n.label),
            h: 60,
          }
      n.id = create(props.type, { ...props, text: n.label, x: pos.x, y: pos.y, fm: 'opaque' })
      ids.push(n.id)
    }
    for (const n of tree)
      if (n.parent)
        link(
          n.parent.id,
          n.id,
          mm0(type) ? 2 : 4,
          mm0(type) ? 6 : 0,
          mm0(type) ? { cn: 'curve', ah: 'none', sw: 3 } : { cn: 'elbow' },
        )
    if (type === 'mind') {
      mmLayout(root.id)
      colorBranches(root.id)
    } else {
      shared.selection = new Set(ids)
      autoLayout('v', true)
    }
  }
  recenter(ids, pos)
  setTool('select')
  setSelection(ids, true)
  fit(new Set(ids))
  toast(
    `${ids.length}` +
      ` éléments générés : vous pouvez les déplacer, les modifier ou relancer l'organisation`,
  )
}

const mm0 = (t) => t === 'mind'

async function openGenerator() {
  const r = await askDiagram({
    examples: GEN_EXAMPLES,
    value: store.get('pb-gen-text') || '',
    type: store.get('pb-gen-type') || 'flow',
  })
  if (!r) return
  store.set('pb-gen-text', r.text)
  store.set('pb-gen-type', r.type)
  generateDiagram(r.type, r.text)
}

function createMindRoot(pos) {
  undoManager.stopCapturing()
  const id = create('ellipse', {
    x: pos.x - 100,
    y: pos.y - 45,
    w: 200,
    h: 90,
    mm: true,
    color: '#7048e8',
    fm: 'opaque',
    text: 'Idée centrale',
    fs: 20,
    b: true,
  })
  setTool('select')
  setSelection([id], true)
  setTimeout(() => edit(id), 0)
}

function nextNote(id, dir) {
  const el = elements.get(id)
  if (!el) return
  const e = safe(el)
  const free = (x, y) =>
    ![...elements.values()].some(
      (o) =>
        o.type === 'sticky' &&
        !isHid(o) &&
        hits(abox(o), { x: x + 4, y: y + 4, w: e.w - 8, h: e.h - 8 }),
    )
  const sx = dir === 'right' ? e.w + 24 : 0
  const sy = dir === 'down' ? e.h + 24 : 0
  let x = e.x + sx,
    y = e.y + sy
  for (let n = 0; n < 40 && !free(x, y); n++) {
    x += sx
    y += sy
  }
  const fmt = {}
  for (const k of TKEYS) if (k in el) fmt[k] = el[k]
  undoManager.stopCapturing()
  const nid = create('sticky', { x, y, w: e.w, h: e.h, color: e.color, ...fmt })
  setSelection([nid])
  reveal(nid)
  edit(nid)
}

export { createMindRoot, createTable, exportTableCsv, nextNote, openGenerator, readText, tableOp }
