import { knownNames, rememberName } from '../identity.js'
import { setProjectName, setProjectTitle, hashFor, inviteCode } from '../store.js'
import { askName, askInvite } from '../dialogs.js'
import { icon } from '../icons.js'
import { shared } from './core.js'
import { imgInput } from './clipboard.js'
import {
  $,
  RO,
  announce,
  awareness,
  doc,
  elements,
  idb,
  key,
  meta,
  params,
  profile,
  project,
  room,
  undoManager,
} from './core.js'
import { setTool } from './eraser.js'
import { renderLayersMenu } from './libpanel.js'
import { endDrag } from './pointer.js'
import { renderCursors, renderStatus } from './presence.js'
import { renderProps } from './props.js'
import { renderAll, renderOverlay } from './render.js'
import { editor } from './textedit.js'
import { P, TOOLS } from './toolbar.js'
import { applyView, fit, homeView, navGo, ptrs, view, zoomAt } from './view.js'

document
  .querySelectorAll('[data-tool]')
  .forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)))

$('#boardView').addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (b) setTimeout(() => b.blur(), 0)
})

$('#undo').onclick = () => undoManager.undo()
$('#redo').onclick = () => undoManager.redo()
$('#zin').onclick = () => zoomAt(innerWidth / 2, innerHeight / 2, 1.25)
$('#zout').onclick = () => zoomAt(innerWidth / 2, innerHeight / 2, 0.8)
$('#zval').onclick = () => zoomAt(innerWidth / 2, innerHeight / 2, 1 / view.z)
$('#fit').onclick = () => fit()

{
  const tl = $('#topleft')
  tl.insertAdjacentHTML(
    'beforeend',
    `<button id="navBack" title="Vue précédente (Alt+←)" aria-label="Vue précédente" ` +
      `disabled>${icon('navback', 16)}</button>` +
      `<button id="navFwd" title="Vue suivante (Alt+→)" aria-label="Vue suivante" disabled>` +
      `${icon('navfwd', 16)}</button>`,
  )
}

$('#navBack').onclick = () => navGo(-1)
$('#navFwd').onclick = () => navGo(1)
$('#imgBtn').onclick = () => imgInput.click()

$('#share').onclick = async () => {
  const link = (ro) =>
    location.origin +
    location.pathname +
    '#' +
    hashFor({ room, key, ro, sig: params.get('sig') || undefined })
  askInvite({
    edit: RO ? null : { link: link(false), code: inviteCode({ room, key }) },
    ro: { link: link(true), code: inviteCode({ room, key, ro: true }) },
  })
}

const saveEl = $('#saveState')

let saveTimer = 0,
  saveSeq = 0

function showSave(state) {
  saveEl.className = state
  saveEl.textContent = { saving: 'Enregistrement…', saved: 'Enregistré', error: 'Non enregistré' }[
    state
  ]
  saveEl.title =
    state === 'error'
      ? 'Le stockage local est indisponible (navigation privée ?) : exportez une sauvegarde ' +
        'JSON pour ne rien perdre'
      : 'Le tableau est enregistré sur cet appareil à chaque modification'
}

function confirmSave() {
  const n = ++saveSeq
  try {
    if (!idb.db) return showSave('error')
    const tx = idb.db.transaction(['updates'], 'readonly')
    tx.oncomplete = () => {
      if (n === saveSeq) showSave('saved')
    }
    tx.onerror = tx.onabort = () => {
      if (n === saveSeq) showSave('error')
    }
  } catch {
    showSave('saved')
  }
}

// écritures d'indexeddb ignorées
doc.on('update', (_u, origin) => {
  if (origin === idb) return
  showSave('saving')
  clearTimeout(saveTimer)
  // délai puis vérif qu'indexeddb a fini
  saveTimer = setTimeout(confirmSave, 350)
})

idb.whenSynced.then(() => showSave(idb.db ? 'saved' : 'error'))

elements.observe(() => {
  renderAll()
  renderOverlay()
  renderProps()
  editor?.restyle()
})

// perte de focus, drag lâché
addEventListener('blur', () => {
  ptrs.clear()
  shared.spaceDown = false
  endDrag(true)
})

$('#homeBtn').onclick = () => {
  location.hash = ''
}

const titleInput = $('#title')

const showTitle = (t) => {
  titleInput.value = t || ''
  document.title = (t ? t + ' — ' : '') + 'Lampyris'
}

const adoptRemoteTitle = () => {
  const t = meta.get('title')
  if (!t) return false
  showTitle(t)
  setProjectTitle(room, t)
  return true
}

showTitle(project.title)
meta.observe(adoptRemoteTitle)

meta.observe((ev) => {
  if (!ev.keysChanged.has('layers')) return
  shared.layerCache = null
  renderAll()
  renderOverlay()
  renderLayersMenu()
  renderProps(true)
})

// premier chargement, cadrage et vue d'accueil
let firstSync = true

idb.whenSynced.then(() => {
  if (!adoptRemoteTitle() && project.title) meta.set('title', project.title)
  if (firstSync && elements.size) fit()
  if (firstSync) shared.homeV = { ...view }
  firstSync = false
})

titleInput.onchange = () => {
  const t = titleInput.value.trim().slice(0, 80)
  setProjectTitle(room, t)
  meta.set('title', t)
  showTitle(t)
}

titleInput.onkeydown = (e) => {
  if (e.key === 'Enter' || e.key === 'Escape') titleInput.blur()
}

const meBtn = $('#me')

function refreshMe() {
  meBtn.textContent = shared.myName || 'Choisir un pseudo'
  meBtn.style.setProperty('--dot', profile.color)
}

async function chooseName(first) {
  const n = await askName({
    names: knownNames(),
    current: shared.myName,
    cancelable: !first,
    title: first ? 'Bienvenue dans ce projet' : 'Changer de pseudo',
  })
  if (!n) return
  shared.myName = n
  rememberName(n)
  setProjectName(room, n)
  announce()
  refreshMe()
  renderCursors()
}

meBtn.onclick = () => chooseName(false)

refreshMe()

export function init() {
  $('#homeView').onclick = homeView
  awareness.on('change', () => {
    renderCursors()
    renderOverlay()
  })
  addEventListener('resize', applyView)
  setTool('select')
  if (P.tool0 !== 'select' && TOOLS.some((t) => t && t[0] === P.tool0)) setTool(P.tool0)
  applyView()
  renderAll()
  renderCursors()
  renderStatus()
  if (!shared.myName) chooseName(true)
}

export { titleInput }
