import { KINDS } from '../shapes.js'
import { hasIcon } from '../library.js'

export const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

// limite a 10 000 000 par prudence pour éviter de figer si c'est trop grand
export const COORD_MAX = 1e7
const coord = (v) => clamp(num(v), -COORD_MAX, COORD_MAX)
const size = (v) => clamp(num(v), 0, COORD_MAX)
export const cssColor = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#000000')
export const isSeg = (t) => t === 'line' || t === 'arrow'

export const normAngle = (a) => Math.round(((((a % 360) + 540) % 360) - 180) * 10) / 10

export const HEX = /^#[0-9a-f]{6}$/i
// raster en base64 seulement, format strict pour pas sortir de l'attribut
// + pas de svg car scripts possibles
export const SRC_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/
export const SRC_MAX = 600000

export const srcCache = new Map()

export function okSrc(v) {
  if (typeof v !== 'string' || v.length > SRC_MAX) return false
  let r = srcCache.get(v)
  if (r === undefined) {
    r = SRC_RE.test(v)
    if (srcCache.size > 60) srcCache.clear()
    srcCache.set(v, r)
  }
  return r
}

export const RUN_FLAGS = ['b', 'i', 'u', 'k']
export const RUN_KEYS = [...RUN_FLAGS, 'c', 'h']

export function cleanRuns(rt, len) {
  if (!Array.isArray(rt) || !len) return []
  const out = []
  let last = 0
  for (const r of rt.slice(0, 200)) {
    if (!r || !Number.isInteger(r.s) || !Number.isInteger(r.e)) continue
    const s = Math.max(r.s, last),
      e = Math.min(r.e, len)
    if (s >= e) continue
    const o = { s, e }
    for (const k of RUN_FLAGS) if (typeof r[k] === 'boolean') o[k] = r[k]
    if (HEX.test(r.c)) o.c = r.c
    if (HEX.test(r.h)) o.h = r.h
    if (Object.keys(o).length > 2) {
      out.push(o)
      last = e
    }
  }
  return out
}

export function cleanPw(pw, pts) {
  if (
    !Array.isArray(pw) ||
    !Array.isArray(pts) ||
    pw.length !== Math.floor(pts.length / 2) ||
    pw.length > 6000
  )
    return []
  return pw.map((v) => Math.round(clamp(num(v, 1), 0.1, 80) * 100) / 100)
}

export const tableDims = (el) => [
  clamp(Math.round(num(el.rows, 3)), 1, 30),
  clamp(Math.round(num(el.cols, 3)), 1, 12),
]

export function cleanCells(cells, [r, c]) {
  const out = new Array(r * c)
  for (let i = 0; i < out.length; i++)
    out[i] = Array.isArray(cells) && typeof cells[i] === 'string' ? cells[i].slice(0, 300) : ''
  return out
}

export const DASHES = new Set(['solid', 'dashed', 'dotted'])
export const HEADS = new Set(['none', 'end', 'start', 'both'])

export const CONNS = new Set(['straight', 'elbow', 'curve'])

export const FILL_MODES = new Set(['opaque', 'transparent', 'none'])

export const ALIGN_H = new Set(['left', 'center', 'right'])
export const ALIGN_V = new Set(['top', 'middle', 'bottom'])

export const FONTS = {
  sans: { label: 'Sans-serif', css: "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif" },
  serif: { label: 'Serif', css: "Georgia,'Times New Roman',Times,serif" },
  mono: {
    label: 'Monospace',
    css: "ui-monospace,'SF Mono',Menlo,Consolas,'Courier New',monospace",
  },
  hand: {
    label: 'Manuscrite',
    css: "'Segoe Print','Bradley Hand','Marker Felt','Comic Sans MS',cursive",
  },
  title: {
    label: 'Titre',
    css: "Impact,'Arial Narrow Bold','Haettenschweiler','Arial Black',sans-serif",
  },
}

export const TYPES = new Set([
  'rect',
  'ellipse',
  'poly',
  'sticky',
  'text',
  'image',
  'frame',
  'table',
  'card',
  'icon',
  'line',
  'arrow',
  'pen',
])

export const BOXY = new Set([
  'rect',
  'ellipse',
  'poly',
  'sticky',
  'text',
  'image',
  'frame',
  'table',
  'card',
  'icon',
])

export const SHAPE_TYPES = new Set(['rect', 'ellipse', 'poly', 'frame', 'table', 'card', 'icon'])
export const isShapeT = (t) => SHAPE_TYPES.has(t) || t === 'shape'

export const tdef = (t) =>
  t === 'text'
    ? { fs: 24, ta: 'left', va: 'top' }
    : t === 'sticky'
      ? { fs: 18, ta: 'left', va: 'top' }
      : t === 'frame' || t === 'table'
        ? { fs: 16, ta: 'left', va: 'middle' }
        : t === 'card'
          ? { fs: 16, ta: 'left', va: 'top' }
          : t === 'line' || t === 'arrow'
            ? { fs: 16, ta: 'center', va: 'middle' }
            : { fs: 18, ta: 'center', va: 'middle' }

export const bind = (v) =>
  v && typeof v.id === 'string' && Number.isInteger(v.i) && v.i >= 0 && v.i < 8
    ? { id: v.id, i: v.i }
    : null

// limites larges a augmenter si besoin
// lock et masques a l'extérieur (element ou son calque)
export function sanitize(el, lk = false, hid = false) {
  el = el || {}
  return {
    type: el.type,
    x: coord(el.x),
    y: coord(el.y),
    w: size(el.w),
    h: size(el.h),
    x2: coord(el.x2),
    y2: coord(el.y2),
    color: cssColor(el.color),
    sw: clamp(num(el.sw, 3), 1, 40),
    // ancienne version
    fm: FILL_MODES.has(el.fm) ? el.fm : el.fill === false ? 'none' : 'transparent',
    fc: HEX.test(el.fc) ? el.fc : null,
    r: el.r === undefined ? 8 : clamp(num(el.r, 8), 0, 200),
    k: KINDS.has(el.k) ? el.k : 'triangle',
    text: typeof el.text === 'string' ? el.text.slice(0, 4000) : '',
    rt: cleanRuns(el.rt, typeof el.text === 'string' ? Math.min(el.text.length, 4000) : 0),
    ff: FONTS[el.ff] ? el.ff : 'sans',
    fs: clamp(num(el.fs, tdef(el.type).fs), 6, 300),
    hm: el.hm === true,
    b: el.b === true,
    i: el.i === true,
    u: el.u === true,
    s: el.s === true,
    ta: ALIGN_H.has(el.ta) ? el.ta : tdef(el.type).ta,
    va: ALIGN_V.has(el.va) ? el.va : tdef(el.type).va,
    lh: clamp(num(el.lh, 1.3), 0.8, 3),
    tc: HEX.test(el.tc) ? el.tc : null,
    to: clamp(num(el.to, 0), 0, 12),
    toc: HEX.test(el.toc) ? el.toc : null,
    th: HEX.test(el.th) ? el.th : null,
    op: clamp(num(el.op, 1), 0.05, 1),
    ds: DASHES.has(el.ds) ? el.ds : 'solid',
    sh: el.sh === true,
    sd: clamp(Math.round(num(el.sd, 2)), 1, 3),
    lc: ['round', 'butt', 'square'].includes(el.lc) ? el.lc : 'round',
    ah: HEADS.has(el.ah) ? el.ah : el.type === 'arrow' ? 'end' : 'none',
    lr: el.lr === true,
    lk: lk === true,
    hid: hid === true,
    ly: typeof el.ly === 'string' ? el.ly.slice(0, 20) : '',
    hl: el.hl === true,
    cn: CONNS.has(el.cn) ? el.cn : 'straight',
    rows: el.type === 'table' ? tableDims(el)[0] : 0,
    cols: el.type === 'table' ? tableDims(el)[1] : 0,
    cells: el.type === 'table' ? cleanCells(el.cells, tableDims(el)) : [],
    mm: el.mm === true,
    inf: el.inf === true,
    tg: el.type === 'sticky' && typeof el.tg === 'string' ? el.tg.slice(0, 24) : '',
    alt: el.type === 'image' && typeof el.alt === 'string' ? el.alt.slice(0, 200) : '',
    fx: el.fx === true,
    mv: el.mv === 't' || el.mv === 'b' ? el.mv : '',
    hd: el.hd !== false,
    ic: el.type === 'icon' && hasIcon(el.ic) ? el.ic : '',
    pw: el.type === 'pen' ? cleanPw(el.pw, el.points) : [],
    // lignes ou flèches, pas de rotation car on bouge les points
    // / cadres : non plus car contenu rectangle
    rot: isSeg(el.type) || el.type === 'frame' ? 0 : normAngle(num(el.rot)),
    g: typeof el.g === 'string' ? el.g.slice(0, 20) : '',
    src: el.type === 'image' && okSrc(el.src) ? el.src : '',
    au: typeof el.au === 'string' ? el.au.slice(0, 40) : '',
    mb: typeof el.mb === 'string' ? el.mb.slice(0, 40) : '',
    ct: num(el.ct),
    mt: num(el.mt),
    points: Array.isArray(el.points) ? el.points.slice(0, 12000).map(coord) : [],
    b1: bind(el.b1),
    b2: bind(el.b2),
    z: clamp(num(el.z), -1e9, 1e9),
  }
}
