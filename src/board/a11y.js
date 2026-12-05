import { getPrefs, onTheme } from '../theme.js'
import { shared } from './core.js'
import { $, PALETTE, elements, isHid, safe } from './core.js'
import { setSelection } from './docops.js'
import { setTool } from './eraser.js'
import { renderProps } from './props.js'
import { TYPE_FR } from './trash.js'
import { applyView, view } from './view.js'
import { abox } from '../lib/geometry.js'

// texte vidé puis remis, relu même si identique
function say(msg) {
  const r = $('#a11y')
  if (!r) return
  r.textContent = ''
  setTimeout(() => {
    r.textContent = String(msg).slice(0, 300)
  }, 30)
}

function describeEl(el) {
  const e = safe(el)
  const raw =
    e.type === 'image'
      ? e.alt
      : e.type === 'table'
        ? e.cells.filter(Boolean).slice(0, 3).join(', ')
        : e.text
  const txt = String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
  return (
    (TYPE_FR[e.type] || 'Élément') +
    (txt ? ' : ' + txt : e.type === 'image' ? ' sans description' : '') +
    (e.tg ? ', étiquette ' + e.tg : '') +
    (e.lk ? ', verrouillé' : '')
  )
}

function a11ySel() {
  if (!shared.selection.size) return
  if (shared.selection.size > 1) return say(`${shared.selection.size} éléments sélectionnés`)
  const el = elements.get([...shared.selection][0])
  if (el) say(describeEl(el))
}

function ensureVisible(b) {
  const m = 80,
    x1 = b.x * view.z + view.x,
    y1 = b.y * view.z + view.y,
    x2 = x1 + b.w * view.z,
    y2 = y1 + b.h * view.z
  if (x1 >= m && y1 >= m && x2 <= innerWidth - m && y2 <= innerHeight - m) return
  view.x = innerWidth / 2 - (b.x + b.w / 2) * view.z
  view.y = innerHeight / 2 - (b.y + b.h / 2) * view.z
  applyView()
}

const readOrder = () =>
  [...elements]
    .filter(([, el]) => !isHid(el))
    .sort(([, a], [, b]) => {
      const A = abox(a),
        B = abox(b)
      return Math.round(A.y / 60) - Math.round(B.y / 60) || A.x - B.x
    })
    .map(([id]) => id)

function cycleElements(dir) {
  const list = readOrder()
  if (!list.length) return false
  const cur_ = shared.selection.size === 1 ? list.indexOf([...shared.selection][0]) : -1
  const i = cur_ < 0 ? (dir > 0 ? 0 : list.length - 1) : (cur_ + dir + list.length) % list.length
  setTool('select')
  setSelection([list[i]], true)
  ensureVisible(abox(elements.get(list[i])))
  say(`${describeEl(elements.get(list[i]))}. ${i + 1} sur ${list.length}`)
  return true
}

const ZONES = [
  ['#toolbar', "Barre d'outils"],
  ['#tools2', 'Outils de droite'],
  ['#zoom', 'Zoom et historique'],
  ['#topleft', 'Titre du projet'],
  ['#topbar', 'Participants et invitation'],
  ['#props', 'Propriétés'],
]

function cycleZone(dir) {
  const zs = ZONES.map(([s, n]) => [$(s), n]).filter(
    ([z]) => z && !z.hidden && z.getClientRects().length,
  )
  zs.push([null, 'Canevas'])
  const a = document.activeElement
  let i = zs.findIndex(([z]) => z && z.contains(a))
  if (i < 0) i = zs.length - 1
  const [z, name] = zs[(i + dir + zs.length) % zs.length]
  if (!z) {
    a?.blur?.()
    say('Canevas : Tab pour parcourir les éléments')
    return
  }
  z.querySelector('button:not([disabled]), input, select')?.focus()
  say(name)
}

addEventListener(
  'keydown',
  (e) => {
    if (!['ArrowDown', 'ArrowUp', 'Escape'].includes(e.key)) return
    const m = e.target.closest?.('.pop:not([hidden]), #shapeMenu:not([hidden])')
    if (!m) return
    if (e.key === 'Escape') {
      m.hidden = true
      return
    }
    if (e.target.matches('input, textarea, select')) return
    const bs = [...m.querySelectorAll('button:not([disabled])')],
      i = bs.indexOf(e.target.closest('button'))
    if (i < 0) return
    e.preventDefault()
    bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus()
  },
  true,
)

const PALETTE_STD = PALETTE.slice()

// palette daltoniens okabe-ito
const PALETTE_CB = [
  '#1f2430',
  '#D55E00',
  '#E69F00',
  '#009E73',
  '#0072B2',
  '#CC79A7',
  '#F0E442',
  '#f7c9a0',
  '#9bd4f5',
  '#a8e0cc',
]

function applyPalette() {
  PALETTE.splice(0, PALETTE.length, ...(getPrefs().cb ? PALETTE_CB : PALETTE_STD))
}

applyPalette()

onTheme(() => {
  applyPalette()
  if (typeof renderProps === 'function') renderProps(true)
})

export { a11ySel, cycleElements, cycleZone, say }
