import { esc } from '../util.js'
import { confirmBox } from '../dialogs.js'
import { $, doc, elements, safe, trash } from './core.js'
import { TRASH_MAX, setSelection } from './docops.js'
import { exportMenu } from './exporter.js'
import { layersMenu } from './libpanel.js'
import { bgMenu } from './menus.js'

const trashMenu = document.createElement('div')
trashMenu.id = 'trashMenu'
trashMenu.className = 'panel pop'
trashMenu.hidden = true
$('#boardView').append(trashMenu)

const TYPE_FR = {
  rect: 'Rectangle',
  ellipse: 'Ellipse',
  diamond: 'Losange',
  poly: 'Forme',
  sticky: 'Note',
  text: 'Texte',
  table: 'Tableau',
  card: 'Carte',
  line: 'Ligne',
  arrow: 'Flèche',
  pen: 'Dessin',
  frame: 'Cadre',
  image: 'Image',
  icon: 'Icône',
}

const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60000)
  return m < 1
    ? "à l'instant"
    : m < 60
      ? `il y a ${m} min`
      : m < 1440
        ? `il y a ${Math.round(m / 60)} h`
        : `il y a ${Math.round(m / 1440)} j`
}

function trashList() {
  return [...trash.entries()].sort((a, b) => b[1].t - a[1].t)
}

function restoreTrash(ids) {
  doc.transact(() => {
    for (const id of ids) {
      const v = trash.get(id)
      if (!v) continue
      if (!elements.has(id)) elements.set(id, safe(v.el))
      trash.delete(id)
    }
  })
  if (ids.length === 1 && elements.has(ids[0])) setSelection([ids[0]])
}

function renderTrash() {
  const list = trashList()
  const b = $('#trashBtn span')
  b.hidden = !list.length
  b.textContent = list.length > 99 ? '99+' : list.length
  if (trashMenu.hidden) return
  trashMenu.innerHTML =
    `<h3>Corbeille</h3>` +
    (list.length
      ? `<p class="meta" style="margin:0 0 8px">Partagée avec les participants. Les plus ` +
        `anciens éléments sont effacés au-delà de ${TRASH_MAX}.</p>` +
        list
          .slice(0, 60)
          .map(([id, v]) => {
            const txt = String(v.el?.text || '')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 28)
            return (
              `<div class="trow"><span class="tname">` +
              `${esc(TYPE_FR[v.el?.type] || 'Élément')}${txt ? ' · ' + esc(txt) : ''}` +
              `<small>${ago(v.t)}${v.by ? ' · ' + esc(v.by) : ''}</small></span>` +
              `<button class="ghost" data-restore="${esc(id)}">Restaurer</button></div>`
            )
          })
          .join('') +
        (list.length > 60 ? `<p class="meta">… et ${list.length - 60} autres</p>` : '') +
        (`<div class="row"><button class="ghost" data-tact="all">Tout restaurer</button>` +
          `<button class="ghost" data-tact="empty">Vider</button></div>`)
      : `<p class="meta" style="margin:0">La corbeille est vide.</p>`)
}

trashMenu.onclick = async (e) => {
  const r = e.target.closest('[data-restore]'),
    a = e.target.closest('[data-tact]')
  if (r) restoreTrash([r.dataset.restore])
  else if (a?.dataset.tact === 'all') restoreTrash(trashList().map(([id]) => id))
  else if (a?.dataset.tact === 'empty') {
    if (
      await confirmBox({
        title: 'Vider la corbeille ?',
        message:
          'Les éléments supprimés ne pourront plus être restaurés (pour tous les participants).',
        ok: 'Vider',
      })
    )
      doc.transact(() => trash.clear())
  }
}

$('#trashBtn').onclick = (e) => {
  e.stopPropagation()
  exportMenu.hidden = true
  bgMenu.hidden = true
  layersMenu.hidden = true
  trashMenu.hidden = !trashMenu.hidden
  renderTrash()
}

addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#trashMenu, #trashBtn')) trashMenu.hidden = true
})

export function init() {
  trash.observe(renderTrash)
  renderTrash()
}

export { TYPE_FR, trashMenu }
