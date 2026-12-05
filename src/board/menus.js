import { store } from '../util.js'
import { getNet, setNet } from '../store.js'
import { askPrefs } from '../dialogs.js'
import {
  getPrefs,
  savePrefs,
  applyTheme,
  onTheme,
  cycleTheme,
  prefsBlob,
  importPrefs,
  resetPrefs,
} from '../theme.js'
import { icon } from '../icons.js'
import { SHAPES, shapeDef, shapeIcon } from '../shapes.js'
import { shared } from './core.js'
import { $, toast } from './core.js'
import { showHidden } from './docops.js'
import { setTool } from './eraser.js'
import { download, exportMenu } from './exporter.js'
import { layersMenu } from './libpanel.js'
import { mm, mmSchedule, presFs, presenting, stopPresent, toggleMinimap } from './minimap.js'
import { seg } from './props.js'
import { AK, DEFKEY, TOOLS, refreshShapeBtn } from './toolbar.js'
import { bg, bgDefault, renderBg, saveBg, toggleGrid } from './view.js'
import { HEX } from '../lib/model.js'

const shapeMenu = $('#shapeMenu')

function setShape(id) {
  shared.shapeId = shapeDef(id).id
  store.set('pb-shape', shared.shapeId)
  refreshShapeBtn()
  renderShapeMenu()
}

function renderShapeMenu() {
  shapeMenu.innerHTML = SHAPES.map(
    (s) =>
      `<button class="shp${s.id === shared.shapeId ? ' active' : ''}" data-shape="${s.id}` +
      `" title="${s.label}" aria-label="${s.label}">${shapeIcon(s, 24)}</button>`,
  ).join('')
}

function toggleShapeMenu(open = shapeMenu.hidden) {
  if (!open) {
    shapeMenu.hidden = true
    return
  }
  renderShapeMenu()
  shapeMenu.hidden = false
  const r = $('#toolbar .split').getBoundingClientRect()
  shapeMenu.style.left =
    Math.max(
      8,
      Math.min(
        innerWidth - shapeMenu.offsetWidth - 8,
        r.left + r.width / 2 - shapeMenu.offsetWidth / 2,
      ),
    ) + 'px'
  shapeMenu.style.bottom = innerHeight - r.top + 12 + 'px'
}

$('#shapeCaret').onclick = (e) => {
  e.stopPropagation()
  toggleShapeMenu()
}

shapeMenu.onclick = (e) => {
  const b = e.target.closest('[data-shape]')
  if (!b) return
  setShape(b.dataset.shape)
  setTool('shape')
  toggleShapeMenu(false)
}

addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#shapeMenu, #shapeCaret')) shapeMenu.hidden = true
})

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') shapeMenu.hidden = true
})

const fsBtn = $('#fsBtn')
if (!document.fullscreenEnabled) fsBtn.hidden = true

function toggleFs() {
  if (!document.fullscreenEnabled) return toast('Plein écran indisponible sur cet appareil')
  if (document.fullscreenElement) document.exitFullscreen?.()
  else
    document.documentElement
      .requestFullscreen?.()
      .catch(() => toast('Plein écran refusé par le navigateur'))
}

fsBtn.onclick = toggleFs

document.addEventListener('fullscreenchange', () => {
  const on = !!document.fullscreenElement
  if (!on && presenting && presFs) stopPresent()
  fsBtn.innerHTML = icon(on ? 'shrink' : 'expand')
  fsBtn.title = on ? 'Quitter le plein écran (F)' : 'Plein écran (F)'
})

let uiHidden = false
const uiShow = document.createElement('button')
uiShow.id = 'uiShow'
uiShow.className = 'panel keep'
uiShow.hidden = true
uiShow.title = 'Afficher les panneaux (Tab)'
uiShow.setAttribute('aria-label', 'Afficher les panneaux')
uiShow.innerHTML = icon('panels')
$('#boardView').append(uiShow)

function togglePanels(force) {
  uiHidden = force ?? !uiHidden
  $('#boardView').classList.toggle('nopanels', uiHidden)
  uiShow.hidden = !uiHidden
  if (uiHidden) toast('Panneaux masqués : F10 pour les réafficher')
}

$('#uiBtn').onclick = () => togglePanels(true)
uiShow.onclick = () => togglePanels(false)

const bgMenu = document.createElement('div')
bgMenu.id = 'bgMenu'
bgMenu.className = 'panel pop'
bgMenu.hidden = true
$('#boardView').append(bgMenu)
const BG_PAL = [null, '#ffffff', '#fff8e1', '#e8f4ff', '#eaf7ee', '#fdecec', '#1f2430']
const GRID_PAL = [null, '#868e96', '#adb5bd', '#3b55e6', '#2f9e44', '#e03131']

function renderBgMenu() {
  const sl = (name, label, min, max, step, v, unit) =>
    `<div class="swrow"><input type="range" min="${min}" max="${max}" step="${step}` +
    `" value="${v}" data-bg${name} aria-label="${label}"><label class="num">` +
    `<input type="number" min="${min}" max="${max}" step="${step}" value="${v}" data-bg` +
    `${name}n aria-label="${label}"><span>${unit}</span></label></div>`
  bgMenu.innerHTML =
    `<h3>Fond</h3>` +
    seg(
      [
        ['dots', 'Points'],
        ['grid', 'Lignes'],
        ['cross', 'Croix'],
        ['none', 'Uni'],
      ].map(
        ([v, t]) => `<button class="txt ${bg.t === v ? 'on' : ''}" data-bgt="${v}">${t}</button>`,
      ),
    ) +
    `<h3>Couleur du fond</h3><div class="swatches">` +
    BG_PAL.map(
      (c) =>
        `<button class="swatch${(bg.c || null) === c ? ' on' : ''}" data-bgc="${c || ''}` +
        `" style="--c:${c || bgDefault()}" title="${c || 'Par défaut'}" aria-label="` +
        `${c || 'Fond par défaut'}"></button>`,
    ).join('') +
    (`<label class="swatch custom" title="Autre couleur"><input type="color" value="` +
      `${bg.c || '#ffffff'}" data-bgcustom></label></div>`) +
    (`<div class="seg fill">` +
      `<button class="txt" data-bgt="toggle">Afficher / masquer la grille (G)</button>` +
      `</div>`) +
    `<h3>Espacement</h3>` +
    seg(
      [10, 20, 25, 40, 50, 100].map(
        (n) => `<button class="txt ${bg.sp === n ? 'on' : ''}" data-bgsp="${n}">${n}</button>`,
      ),
    ) +
    sl('sp', 'Espacement de la grille', 5, 200, 1, bg.sp, 'px') +
    `<h3>Apparence de la grille</h3><div class="swatches">` +
    GRID_PAL.map(
      (c) =>
        `<button class="swatch${(bg.gc || null) === c ? ' on' : ''}" data-bggc="` +
        `${c || ''}" style="--c:${c || '#cfd3dc'}" title="${c || 'Automatique'}` +
        `" aria-label="${c || 'Couleur automatique'}"></button>`,
    ).join('') +
    (`<label class="swatch custom" title="Autre couleur"><input type="color" value="` +
      `${bg.gc || '#cfd3dc'}" data-bggcustom></label></div>`) +
    sl('gw', 'Épaisseur', 0.5, 3, 0.5, bg.gw, 'px') +
    sl('go', 'Opacité de la grille', 15, 100, 5, Math.round(bg.go), '%') +
    `<h3>Grille magnétique</h3>` +
    seg([
      `<button class="txt ${bg.snap ? 'on' : ''}` +
        `" data-bgs="1" title="Les éléments se posent sur la grille, au pas choisi ` +
        `ci-dessus (Alt : suspendre)">${bg.snap ? 'Activée' : 'Désactivée'}</button>`,
    ])
}

$('#bgBtn').onclick = (e) => {
  e.stopPropagation()
  exportMenu.hidden = true
  layersMenu.hidden = true
  if (!bgMenu.hidden) {
    bgMenu.hidden = true
    return
  }
  renderBgMenu()
  bgMenu.hidden = false
}

bgMenu.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.dataset.bgt === 'toggle') return toggleGrid()
  if (b.dataset.bgs) {
    bg.snap = !bg.snap
    saveBg()
    renderBgMenu()
    return toast(bg.snap ? 'Grille magnétique activée' : 'Grille magnétique désactivée')
  }
  if (b.dataset.bgsp) {
    bg.sp = +b.dataset.bgsp
    saveBg()
    renderBg()
    renderBgMenu()
    return
  }
  if ('bggc' in b.dataset) {
    bg.gc = HEX.test(b.dataset.bggc) ? b.dataset.bggc : null
    saveBg()
    renderBg()
    renderBgMenu()
    return
  }
  if (b.dataset.bgt) {
    bg.t = b.dataset.bgt
    if (bg.t !== 'none') shared.lastGrid = bg.t
  } else if ('bgc' in b.dataset) bg.c = HEX.test(b.dataset.bgc) ? b.dataset.bgc : null
  saveBg()
  renderBg()
  renderBgMenu()
})

bgMenu.addEventListener('input', (e) => {
  const t = e.target
  if (t.matches('[data-bgcustom]')) {
    bg.c = t.value
    saveBg()
    renderBg()
    return
  }
  if (t.matches('[data-bggcustom]')) {
    bg.gc = t.value
    saveBg()
    renderBg()
    return
  }
  const m = /^data-bg(spn?|gwn?|gon?)$/.exec(
    [...t.attributes].map((a) => a.name).find((n) => /^data-bg(sp|gw|go)n?$/.test(n)) || '',
  )
  if (!m) return
  const k = m[1].slice(0, 2),
    v = parseFloat(t.value)
  const lim = { sp: [5, 200], gw: [0.5, 3], go: [15, 100] }[k]
  if (!Number.isFinite(v) || v < lim[0] || v > lim[1]) return
  bg[k] = k === 'sp' ? Math.round(v) : v
  const o = t
    .closest('.swrow')
    .querySelector(t.type === 'range' ? 'input[type=number]' : 'input[type=range]')
  if (o) o.value = v
  saveBg()
  renderBg()
})

bgMenu.addEventListener('change', (e) => {
  if (e.target.matches('[data-bgcustom], [data-bggcustom], input[type=number]')) renderBgMenu()
})

addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#bgMenu, #bgBtn')) bgMenu.hidden = true
})

function refreshThemeBtn() {
  const t = getPrefs().theme,
    b = $('#themeBtn')
  b.innerHTML = icon(t === 'dark' ? 'moon' : t === 'light' ? 'sun' : 'auto')
  b.title =
    `Thème : ` +
    `${{ auto: 'automatique (celui du système)', light: 'clair', dark: 'sombre' }[t]}` +
    ` : cliquer pour changer`
}

$('#themeBtn').onclick = () => {
  cycleTheme()
  toast(`Thème ${{ auto: 'automatique', light: 'clair', dark: 'sombre' }[getPrefs().theme]}`)
}

onTheme(() => {
  refreshThemeBtn()
  renderBg()
  if (!bgMenu.hidden) renderBgMenu()
  mmSchedule()
})

refreshThemeBtn()

async function openPrefsBoard() {
  const tools = TOOLS.filter(Boolean).map((t) => ({
    id: t[0],
    label: t[1],
    key: t[2],
    fixed: ['select', 'hand', 'shape'].includes(t[0]),
    nokey: t[0] === 'shape',
  }))
  const actions = [
    ['fullscreen', 'Plein écran', AK.fullscreen],
    ['grid', 'Afficher / masquer la grille', AK.grid],
    ['minimap', 'Mini-carte', AK.minimap],
    ['image', 'Importer une image', AK.image],
  ].map(([id, label, key]) => ({ id, label, key }))
  const r = await askPrefs({
    prefs: getPrefs(),
    net: getNet(),
    tools,
    actions,
    minimap: !mm.hidden,
    reserved: { o: 'Ellipse (outil Forme)' },
    defKeys: { ...DEFKEY, fullscreen: 'f', grid: 'g', minimap: 'm', image: 'i' },
    preview: (t) => applyTheme({ ...getPrefs(), theme: t }),
    exportPrefs: () => download(prefsBlob(), 'lampyris-preferences.json'),
    importPrefs,
    reset: resetPrefs,
  })
  if (!r) {
    applyTheme()
    return
  }
  savePrefs(r.prefs)
  setNet(r.net)
  applyTheme(r.prefs)
  toggleMinimap(r.minimap)
  if (r.reload) location.reload()
  else toast('Préférences enregistrées')
}

export function init() {
  $('#hiddenBtn').onclick = showHidden
  renderBg()
  $('#prefsBtn').onclick = openPrefsBoard
}

export { bgMenu, renderBgMenu, setShape, toggleFs, togglePanels }
