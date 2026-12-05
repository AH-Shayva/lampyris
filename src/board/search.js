import { esc, store } from '../util.js'
import { shared } from './core.js'
import { $, TEXTY, elements, isHid, safe, toast } from './core.js'
import { setSelection } from './docops.js'
import { setTool } from './eraser.js'
import { renderOverlay } from './render.js'
import { applyView, view } from './view.js'
import { SHAPE_TYPES, clamp, isSeg } from '../lib/model.js'
import { abox } from '../lib/geometry.js'

const search = { open: false, q: '', type: '', au: '', col: '', hits: [], i: -1, cur: null }

const normTxt = (t) =>
  String(t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

const TYPE_FILTERS = [
  ['', 'Tous les types'],
  ['sticky', 'Notes'],
  ['text', 'Textes libres'],
  ['shape', 'Formes'],
  ['frame', 'Cadres'],
  ['conn', 'Connecteurs'],
  ['image', 'Images'],
  ['pen', 'Dessins'],
]

const typeOk = (el, f) =>
  !f ||
  (f === 'shape'
    ? SHAPE_TYPES.has(el.type) && el.type !== 'frame'
    : f === 'conn'
      ? isSeg(el.type)
      : el.type === f)

const searchBar = document.createElement('div')
searchBar.id = 'searchBar'
searchBar.className = 'panel'
searchBar.hidden = true

searchBar.innerHTML =
  `<div class="srow">` +
  `<input id="sq" type="search" aria-label="Rechercher dans le tableau" ` +
  `autocomplete="off"><span id="scount" class="scount" aria-live="polite"></span>` +
  (`<button id="sprev" title="Résultat précédent (Maj+Entrée)" aria-label="Résultat ` +
    `précédent">▲</button>` +
    `<button id="snext" title="Résultat suivant (Entrée)" aria-label="Résultat ` +
    `suivant">▼</button>` +
    `<button id="sx" title="Fermer (Échap)" aria-label="Fermer la recherche">×</button>` +
    `</div>`) +
  (`<div class="srow sfilters"><select id="stype" aria-label="Type d'objet">` +
    `${TYPE_FILTERS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}` +
    `</select><select id="sau" aria-label="Auteur"></select>` +
    `<select id="scol" aria-label="Couleur"></select></div>`)

$('#boardView').append(searchBar)

const sqEl = $('#sq'),
  scountEl = $('#scount'),
  stypeEl = $('#stype'),
  sauEl = $('#sau'),
  scolEl = $('#scol')

let sigFilters = ''

function refreshFilters() {
  const au = [...new Set([...elements.values()].map((el) => el.au).filter(Boolean))].sort()
  const col = [
    ...new Set(
      [...elements.values()]
        .filter((el) => !isHid(el) && el.type !== 'image')
        .map((el) => safe(el).color.toLowerCase()),
    ),
  ].sort()
  const sig = au.join('|') + '#' + col.join('|')
  if (sig === sigFilters) return
  sigFilters = sig
  sauEl.innerHTML =
    `<option value="">Tous les auteurs</option>` +
    au
      .map(
        (a) => `<option value="${esc(a)}"${a === search.au ? ' selected' : ''}>${esc(a)}</option>`,
      )
      .join('')
  scolEl.innerHTML =
    `<option value="">Toutes les couleurs</option>` +
    col
      .map(
        (c) =>
          `<option value="${c}" style="color:${c}"${c === search.col ? ' selected' : ''}` +
          `>● ${c}</option>`,
      )
      .join('')
}

function runSearch() {
  const q = normTxt(search.q.trim())
  const hits = []
  if (q || search.type || search.au || search.col) {
    for (const [id, el] of elements) {
      if (isHid(el) || !typeOk(el, search.type)) continue
      if (search.au && el.au !== search.au) continue
      if (search.col && safe(el).color.toLowerCase() !== search.col) continue
      if (
        q &&
        !(
          (TEXTY.has(el.type) && normTxt(el.text).includes(q)) ||
          (el.tg && normTxt(el.tg).includes(q)) ||
          (el.alt && normTxt(el.alt).includes(q))
        )
      )
        continue
      hits.push([id, abox(el)])
    }
  }
  hits.sort((a, b) => Math.round(a[1].y / 40) - Math.round(b[1].y / 40) || a[1].x - b[1].x)
  search.hits = hits.map((h) => h[0])
  const k = search.cur ? search.hits.indexOf(search.cur) : -1
  search.i = k >= 0 ? k : search.hits.length ? 0 : -1
  if (search.i < 0) search.cur = null
  updateScount()
}

function updateScount() {
  const n = search.hits.length
  const any = search.q.trim() || search.type || search.au || search.col
  scountEl.textContent = !any ? '' : n ? `${search.i + 1} / ${n}` : 'aucun résultat'
}

function searchGo(i) {
  const n = search.hits.length
  if (!n) return
  search.i = ((i % n) + n) % n
  const id = search.hits[search.i]
  search.cur = id
  const el = elements.get(id)
  if (!el) return
  setTool('select')
  setSelection([id], true)
  const b = abox(el)
  view.z = clamp(
    Math.min(1.2, (innerWidth * 0.5) / Math.max(b.w, 1), (innerHeight * 0.5) / Math.max(b.h, 1)),
    0.15,
    1.2,
  )
  view.x = innerWidth / 2 - (b.x + b.w / 2) * view.z
  view.y = innerHeight / 2 - (b.y + b.h / 2) * view.z
  applyView()
  updateScount()
}

function openSearch() {
  search.open = true
  searchBar.hidden = false
  refreshFilters()
  runSearch()
  renderOverlay()
  sqEl.focus()
  sqEl.select()
}

function closeSearch() {
  search.open = false
  searchBar.hidden = true
  renderOverlay()
}

function searchRefresh() {
  if (search.open) {
    refreshFilters()
    runSearch()
    renderOverlay()
  }
}

sqEl.addEventListener('input', () => {
  search.q = sqEl.value
  search.cur = null
  runSearch()
  if (search.hits.length) searchGo(0)
  renderOverlay()
})

for (const [el, key_] of [
  [stypeEl, 'type'],
  [sauEl, 'au'],
  [scolEl, 'col'],
])
  el.addEventListener('change', () => {
    search[key_] = el.value
    search.cur = null
    runSearch()
    if (search.hits.length) searchGo(0)
    renderOverlay()
  })

searchBar.addEventListener('keydown', (e) => {
  e.stopPropagation()
  if (e.key === 'Escape') {
    closeSearch()
    sqEl.blur()
  } else if (e.key === 'Enter') {
    e.preventDefault()
    searchGo(search.i + (e.shiftKey ? -1 : 1))
  }
})

$('#snext').onclick = () => searchGo(search.i + 1)
$('#sprev').onclick = () => searchGo(search.i - 1)

$('#searchBtn').onclick = () => (search.open ? closeSearch() : openSearch())

const snapBtn = $('#snapBtn')
snapBtn.classList.toggle('active', shared.snapEnabled)

snapBtn.onclick = () => {
  shared.snapEnabled = !shared.snapEnabled
  store.set('pb-snap', shared.snapEnabled ? '1' : '0')
  snapBtn.classList.toggle('active', shared.snapEnabled)
  shared.hint = null
  shared.guides = []
  renderOverlay()
  toast(shared.snapEnabled ? 'Aimantation activée' : 'Aimantation désactivée')
}

export function init() {
  $('#sx').onclick = closeSearch
}

export { normTxt, openSearch, search, searchRefresh }
