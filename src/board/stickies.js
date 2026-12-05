import { shared } from './core.js'
import { doc, elements, isLk, safe, toast, undoManager } from './core.js'
import { create, patch, syncBound } from './docops.js'
import { HEX } from '../lib/model.js'
import { abox, union } from '../lib/geometry.js'

shared.stBy = 'color'

const COLOR_NAMES = [
  ['Jaune', '#ffd966'],
  ['Orange', '#f08c00'],
  ['Rouge', '#e03131'],
  ['Rose', '#ffa8a8'],
  ['Vert', '#2f9e44'],
  ['Vert clair', '#b2f2bb'],
  ['Bleu', '#1971c2'],
  ['Bleu clair', '#a5d8ff'],
  ['Violet', '#7048e8'],
  ['Mauve', '#eebefa'],
  ['Gris', '#868e96'],
  ['Blanc', '#ffffff'],
  ['Noir', '#1f2430'],
]

function colorName(hex) {
  const rgb = (h) => {
    const n = parseInt(h.slice(1), 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const a = rgb(HEX.test(hex) ? hex : '#ffffff')
  let best = COLOR_NAMES[0],
    d = Infinity
  for (const c of COLOR_NAMES) {
    const b = rgb(c[1]),
      dd = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
    if (dd < d) {
      d = dd
      best = c
    }
  }
  return best[0]
}

const dayOf = (t) =>
  t
    ? new Date(t).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : 'Sans date'

function stickyGroup(e, by) {
  if (by === 'color') return [colorName(e.color), colorName(e.color)]
  if (by === 'author') return [(e.au || '~').toLowerCase(), e.au || 'Sans auteur']
  if (by === 'tag') return [(e.tg || '~').toLowerCase(), e.tg || 'Sans étiquette']
  return [String(e.ct ? new Date(e.ct).toISOString().slice(0, 10) : '~'), dayOf(e.ct)]
}

function arrangeStickies(mode) {
  const items = [...shared.selection]
    .map((id) => [id, elements.get(id)])
    .filter(([, el]) => el && el.type === 'sticky' && !isLk(el))
    .map(([id, el]) => [id, safe(el)])
  if (items.length < 2)
    return toast('Sélectionnez au moins deux post-it (Maj + clic ou cadre de sélection)')
  const by = shared.stBy
  items.sort(
    (a, b) =>
      stickyGroup(a[1], by)[0].localeCompare(stickyGroup(b[1], by)[0], 'fr') || a[1].ct - b[1].ct,
  )
  const b = union(items.map(([, e]) => abox(e)))
  const cw = Math.max(...items.map(([, e]) => e.w)) + 16,
    ch = Math.max(...items.map(([, e]) => e.h)) + 16
  undoManager.stopCapturing()
  doc.transact(() => {
    if (mode === 'cols') {
      const groups = new Map()
      for (const it of items) {
        const [k, l] = stickyGroup(it[1], by)
        if (!groups.has(k)) groups.set(k, { l, list: [] })
        groups.get(k).list.push(it)
      }
      let ci = 0
      for (const g of groups.values()) {
        create('text', {
          x: b.x + ci * cw,
          y: b.y - 44,
          w: cw - 16,
          h: 32,
          text: g.l,
          fs: 20,
          b: true,
        })
        g.list.forEach(([id], r) =>
          patch(id, { x: Math.round(b.x + ci * cw), y: Math.round(b.y + r * ch) }),
        )
        ci++
      }
    } else {
      const cols = Math.ceil(Math.sqrt(items.length))
      items.forEach(([id], i) =>
        patch(id, {
          x: Math.round(b.x + (i % cols) * cw),
          y: Math.round(b.y + Math.floor(i / cols) * ch),
        }),
      )
    }
    syncBound(new Set(items.map(([id]) => id)))
  })
  toast(
    mode === 'cols'
      ? `${items.length} post-it regroupés en colonnes`
      : `${items.length} post-it rangés`,
  )
}

export { arrangeStickies }
