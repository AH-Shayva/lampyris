import { esc } from '../util.js'
import { icon } from '../icons.js'
import { SHAPES, shapeIcon, defaultSize } from '../shapes.js'
import { iconPreview, ICON_LIB, LIB_TABS, ICON_CATS } from '../library.js'
import { shared } from './core.js'
import { csvInput } from './clipboard.js'
import {
  $,
  activeLy,
  doc,
  elements,
  hiddenLayers,
  layerInfo,
  layerOf,
  toast,
  undoManager,
} from './core.js'
import { create, layerAction, setSelection } from './docops.js'
import { setTool } from './eraser.js'
import { exportMenu } from './exporter.js'
import { bgMenu } from './menus.js'
import { normTxt } from './search.js'
import { createTable, openGenerator } from './tables.js'
import { trashMenu } from './trash.js'
import { viewCenter } from './view.js'

const LIB = []
const addLib = (tab, id, label, svg, spec, cat) => LIB.push({ tab, id, label, svg, spec, cat })

const lsvg = (inner) =>
  `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" ` +
  `stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
  `${inner}</svg>`

for (const dd of SHAPES)
  addLib('shapes', 'sh-' + dd.id, dd.label, shapeIcon(dd, 30), {
    kind: 'shape',
    props: {
      type: dd.type,
      ...(dd.k ? { k: dd.k } : {}),
      ...(dd.r !== undefined ? { r: dd.r } : {}),
    },
  })

addLib('shapes', 'sh-callout', 'Bulle', shapeIcon({ type: 'poly', k: 'callout' }, 30), {
  kind: 'shape',
  props: { type: 'poly', k: 'callout' },
})

for (const [id, label, props, size, text] of [
  ['fl-term', 'Début / Fin', { type: 'rect', r: 40 }, [160, 60], 'Début'],
  ['fl-proc', 'Processus', { type: 'rect', r: 8 }, [160, 80], 'Étape'],
  ['fl-dec', 'Décision', { type: 'poly', k: 'diamond' }, [170, 120], 'Condition ?'],
  ['fl-data', 'Données', { type: 'poly', k: 'parallelogram' }, [170, 80], 'Entrée'],
  ['fl-db', 'Base de données', { type: 'poly', k: 'cylinder' }, [110, 120], 'Base'],
  ['fl-prep', 'Préparation', { type: 'poly', k: 'hexagon' }, [170, 80], ''],
  ['fl-man', 'Saisie manuelle', { type: 'poly', k: 'manual' }, [170, 80], ''],
  ['fl-off', 'Renvoi', { type: 'poly', k: 'offpage' }, [80, 90], 'A'],
  ['fl-conn', 'Connecteur', { type: 'ellipse' }, [56, 56], 'A'],
])
  addLib(
    'flow',
    id,
    label,
    shapeIcon(props.k ? { type: props.type, k: props.k } : { type: props.type, r: props.r }, 30),
    { kind: 'shape', props, size, text },
  )

for (const [id, label, k] of [
  ['ar-r', 'Flèche →', 'arrowr'],
  ['ar-l', 'Flèche ←', 'arrowl'],
  ['ar-u', 'Flèche ↑', 'arrowu'],
  ['ar-d', 'Flèche ↓', 'arrowd'],
  ['ar-lr', 'Double flèche', 'arrowlr'],
  ['ar-ch', 'Chevron', 'chevron'],
  ['ar-hp', 'Pentagone fléché', 'homeplate'],
])
  addLib('arrows', id, label, shapeIcon({ type: 'poly', k }, 30), {
    kind: 'shape',
    props: { type: 'poly', k },
  })

for (const [id, label, inner, type, cn] of [
  ['cn-s', 'Flèche droite', '<path d="M3 12h16M15 8l4 4-4 4"/>', 'arrow', 'straight'],
  ['cn-e', 'Flèche coudée', '<path d="M3 17h7V7h8M14 3l4 4-4 4"/>', 'arrow', 'elbow'],
  ['cn-c', 'Flèche courbe', '<path d="M3 18C12 18 10 6 19 6M15 3l4 3-3 4"/>', 'arrow', 'curve'],
  ['cn-l', 'Ligne', '<path d="M3 12h18"/>', 'line', 'straight'],
])
  addLib('arrows', id, label, lsvg(inner), { kind: 'conn', type, cn })

for (const [k, v] of Object.entries(ICON_LIB))
  addLib('icons', 'ic-' + k, v.label, iconPreview(k, 30), { kind: 'icon', ic: k }, v.cat)

const TBL = lsvg(
    '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 9h18M3 14h18M9 4v16M15 4v16"/>',
  ),
  CRD = lsvg(
    '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M6.5 13h8M6.5 16.5h5"/>',
  )

const blank = (r, c) => Array.from({ length: r }, () => Array(c).fill(''))

addLib('data', 'tb-3', 'Tableau 3 × 3', TBL, {
  kind: 'table',
  matrix: [['Colonne 1', 'Colonne 2', 'Colonne 3'], ...blank(2, 3)],
})

addLib('data', 'tb-4', 'Tableau 4 × 5', TBL, {
  kind: 'table',
  matrix: [['Colonne 1', 'Colonne 2', 'Colonne 3', 'Colonne 4'], ...blank(4, 4)],
})

addLib('data', 'tb-plan', 'Planning', TBL, {
  kind: 'table',
  matrix: [
    ['Tâche', 'Responsable', 'Échéance', 'Statut'],
    ['', '', '', 'À faire'],
    ['', '', '', 'À faire'],
    ['', '', '', 'À faire'],
  ],
})

addLib('data', 'tb-2', 'Liste à 2 colonnes', TBL, {
  kind: 'table',
  matrix: [['Élément', 'Détail'], ...blank(5, 2)],
})

for (const [id, label, text] of [
  ['cd-gen', 'Carte', 'Titre de la carte\nChamp: valeur\nChamp: valeur'],
  ['cd-ct', 'Contact', 'Nom Prénom\nPoste: \nCourriel: \nTéléphone: '],
  ['cd-tk', 'Tâche', 'Titre de la tâche\nResponsable: \nÉchéance: \nPriorité: '],
  ['cd-pj', 'Projet', 'Nom du projet\nObjectif: \nÉquipe: \nStatut: '],
])
  addLib('data', id, label, CRD, { kind: 'card', text })

const tplCols = (titles, colors, notes) => ({
  size: [titles.length * 304 - 24, 520],
  build: (o, put) => {
    titles.forEach((t, i) =>
      put('frame', {
        x: o.x + i * 304,
        y: o.y,
        w: 280,
        h: 520,
        color: colors[i],
        fm: 'none',
        text: t,
        b: true,
        fs: 16,
        ta: 'left',
        va: 'middle',
      }),
    )
    notes.forEach(([c, r, text]) =>
      put('sticky', {
        x: o.x + c * 304 + 40,
        y: o.y + 70 + r * 130,
        w: 200,
        h: 110,
        text,
        color: '#ffd966',
      }),
    )
  },
})

const tplGrid = (cells) => ({
  size: [740, 580],
  build: (o, put) =>
    cells.forEach(([title, color], i) =>
      put('frame', {
        x: o.x + (i % 2) * 380,
        y: o.y + Math.floor(i / 2) * 300,
        w: 360,
        h: 280,
        color,
        fm: 'none',
        text: title,
        b: true,
        fs: 16,
        ta: 'left',
        va: 'middle',
      }),
    ),
})

const TEMPLATES = {
  kanban: {
    label: 'Kanban',
    ic:
      '<rect x="3" y="4" width="5.5" height="16" rx="1"/>' +
      '<rect x="9.5" y="4" width="5.5" height="16" rx="1"/>' +
      '<rect x="16" y="4" width="5" height="16" rx="1"/>' +
      '<path d="M5 8h1.5M11.5 8h1.5M18 8h1"/>',
    ...tplCols(
      ['À faire', 'En cours', 'Terminé'],
      ['#868e96', '#4f6bed', '#2f9e44'],
      [
        [0, 0, 'Tâche 1'],
        [0, 1, 'Tâche 2'],
        [1, 0, 'Tâche 3'],
      ],
    ),
  },
  roadmap: {
    label: 'Roadmap',
    ic:
      '<path d="M3 12h18"/><path d="M17 8l4 4-4 4"/><circle cx="7" cy="12" r="1.6"/>' +
      '<circle cx="13" cy="12" r="1.6"/>',
    ...tplCols(
      ['Maintenant', 'Ensuite', 'Plus tard'],
      ['#e03131', '#f08c00', '#4f6bed'],
      [
        [0, 0, 'Objectif 1'],
        [1, 0, 'Objectif 2'],
        [2, 0, 'Idée'],
      ],
    ),
  },
  retro: {
    label: 'Rétrospective',
    ic:
      '<rect x="3" y="4" width="5.5" height="16" rx="1"/>' +
      '<rect x="9.5" y="4" width="5.5" height="16" rx="1"/>' +
      '<rect x="16" y="4" width="5" height="16" rx="1"/><path d="M5.7 12l.8.8 1.5-1.8"/>',
    ...tplCols(
      ['Ce qui a bien marché', 'À améliorer', 'Actions'],
      ['#2f9e44', '#f08c00', '#4f6bed'],
      [
        [0, 0, 'Bonne surprise'],
        [1, 0, 'Point de blocage'],
        [2, 0, 'Action + responsable'],
      ],
    ),
  },
  eisenhower: {
    label: 'Matrice Eisenhower',
    ic:
      '<rect x="3" y="3" width="8" height="8" rx="1"/>' +
      '<rect x="13" y="3" width="8" height="8" rx="1"/>' +
      '<rect x="3" y="13" width="8" height="8" rx="1"/>' +
      '<rect x="13" y="13" width="8" height="8" rx="1"/>',
    ...tplGrid([
      ['Urgent et important — À faire tout de suite', '#e03131'],
      ['Important, pas urgent — À planifier', '#4f6bed'],
      ['Urgent, pas important — À déléguer', '#f08c00'],
      ['Ni urgent ni important — À éliminer', '#868e96'],
    ]),
  },
  impact: {
    label: 'Matrice impact / effort',
    ic: '<path d="M4 20V4M4 20h16"/><circle cx="9" cy="9" r="2"/><circle cx="16" cy="14" r="2"/>',
    ...tplGrid([
      ['Impact fort, effort faible — Gains rapides', '#2f9e44'],
      ['Impact fort, effort fort — Projets majeurs', '#4f6bed'],
      ['Impact faible, effort faible — Si le temps le permet', '#f08c00'],
      ['Impact faible, effort fort — À éviter', '#e03131'],
    ]),
  },
  timeline: {
    label: 'Frise chronologique',
    ic: '<path d="M3 12h18"/><path d="M17 8l4 4-4 4"/><path d="M7 12V7M12 12v5M16 12V8"/>',
    size: [1040, 260],
    build: (o, put) => {
      put('arrow', {
        x: o.x,
        y: o.y + 130,
        x2: o.x + 1040,
        y2: o.y + 130,
        cn: 'straight',
        ah: 'end',
        sw: 4,
        color: '#868e96',
      })
      for (let i = 0; i < 5; i++) {
        const cx = o.x + 100 + i * 200
        put('ellipse', { x: cx - 11, y: o.y + 119, w: 22, h: 22, color: '#4f6bed', fm: 'opaque' })
        put('sticky', {
          x: cx - 85,
          y: i % 2 ? o.y + 160 : o.y + 10,
          w: 170,
          h: 90,
          text: `Jalon ${i + 1}\nDate`,
          color: i % 2 ? '#a5d8ff' : '#ffd966',
        })
      }
    },
  },
}

for (const [id, t] of Object.entries(TEMPLATES))
  addLib('tpl', 'tp-' + id, t.label, lsvg(t.ic), { kind: 'tpl', tpl: id })

let libTab = 'shapes',
  libQ = '',
  libCount = 0

const libPanel = document.createElement('div')
libPanel.id = 'library'
libPanel.className = 'panel pop'
libPanel.hidden = true

libPanel.innerHTML =
  `<input type="search" id="libq" aria-label="Rechercher dans la bibliothèque" ` +
  `autocomplete="off"><div class="libtabs" role="tablist">` +
  `${LIB_TABS.map(([v, t]) => `<button class="txt" data-libtab="${v}">${t}</button>`).join('')}` +
  `</div><div id="libgrid"></div>` +
  (`<div class="libfoot">` +
    `<button class="txt" data-libact="gen" title="Créer un flowchart, un organigramme ou une ` +
    `carte mentale à partir d'un texte">Générer un diagramme…</button>` +
    `<button class="txt" data-libact="mind" title="Poser une idée centrale">Carte ` +
    `mentale</button>` +
    `<button class="txt" data-libact="csv" title="Créer un tableau à partir d'un fichier CSV ` +
    `(séparateur détecté automatiquement)">Importer un CSV…</button></div>`)

$('#boardView').append(libPanel)
const libGrid = libPanel.querySelector('#libgrid')

function renderLibrary() {
  const q = normTxt(libQ.trim())
  libPanel
    .querySelectorAll('[data-libtab]')
    .forEach((b) => b.classList.toggle('on', !q && b.dataset.libtab === libTab))
  const items = LIB.filter((it) =>
    q ? normTxt(it.label + ' ' + it.id).includes(q) : it.tab === libTab,
  )
  const cell = (it) =>
    `<button class="libitem" draggable="true" data-lib="${it.id}" title="${esc(it.label)}` +
    ` : clic pour ajouter, ou glisser sur le tableau">${it.svg}<span>${esc(it.label)}` +
    `</span></button>`
  if (!q && libTab === 'icons')
    libGrid.innerHTML = ICON_CATS.map(
      ([c, t]) =>
        `<h4>${t}</h4>` +
        items
          .filter((it) => it.cat === c)
          .map(cell)
          .join(''),
    ).join('')
  else
    libGrid.innerHTML = items.length
      ? items.map(cell).join('')
      : '<p class="meta" style="grid-column:1/-1">Aucun résultat.</p>'
}

function addLibItem(id, pos) {
  const it = LIB.find((x) => x.id === id)
  if (!it) return
  const sp = it.spec
  pos = pos || { x: viewCenter().x + (libCount % 6) * 26, y: viewCenter().y + (libCount % 6) * 26 }
  libCount++
  undoManager.stopCapturing()
  if (sp.kind === 'tpl') {
    const T = TEMPLATES[sp.tpl],
      ids = []
    let z = Date.now()
    doc.transact(() =>
      T.build(
        { x: Math.round(pos.x - T.size[0] / 2), y: Math.round(pos.y - T.size[1] / 2) },
        (type, props) => {
          const id = create(type, { z: z++, ...props })
          ids.push(id)
          return id
        },
      ),
    )
    setTool('select')
    setSelection(ids, true)
    return
  }
  let nid
  if (sp.kind === 'shape') {
    const [w, h] = sp.size || defaultSize(sp.props)
    nid = create(sp.props.type, {
      ...sp.props,
      ...(sp.text ? { text: sp.text } : {}),
      x: pos.x - w / 2,
      y: pos.y - h / 2,
      w,
      h,
    })
  } else if (sp.kind === 'icon')
    nid = create('icon', {
      ic: sp.ic,
      x: pos.x - 36,
      y: pos.y - 36,
      w: 72,
      h: 72,
      lr: true,
      fm: 'none',
      sw: 2,
    })
  else if (sp.kind === 'conn')
    nid = create(sp.type, {
      x: pos.x - 100,
      y: pos.y,
      x2: pos.x + 100,
      y2: sp.cn === 'straight' ? pos.y : pos.y - 70,
      cn: sp.cn,
      ...(sp.type === 'line' ? { ah: 'none' } : {}),
    })
  else if (sp.kind === 'table') nid = createTable(sp.matrix, pos)
  else if (sp.kind === 'card')
    nid = create('card', {
      x: pos.x - 120,
      y: pos.y - 75,
      w: 240,
      h: 150,
      text: sp.text,
      fm: 'opaque',
    })
  if (!nid) return
  setTool('select')
  setSelection([nid], true)
}

libPanel.addEventListener('click', (e) => {
  const t = e.target.closest('[data-libtab]'),
    it = e.target.closest('[data-lib]'),
    a = e.target.closest('[data-libact]')
  if (t) {
    libTab = t.dataset.libtab
    libQ = ''
    libPanel.querySelector('#libq').value = ''
    renderLibrary()
  } else if (it) addLibItem(it.dataset.lib)
  else if (a) {
    libPanel.hidden = true
    a.dataset.libact === 'gen'
      ? openGenerator()
      : a.dataset.libact === 'csv'
        ? csvInput.click()
        : (setTool('mindmap'), toast("Cliquez sur le tableau pour poser l'idée centrale"))
  }
})

libPanel.querySelector('#libq').addEventListener('input', (e) => {
  libQ = e.target.value
  renderLibrary()
})

libPanel.addEventListener('keydown', (e) => e.stopPropagation())

libPanel.addEventListener('dragstart', (e) => {
  const it = e.target.closest?.('[data-lib]')
  if (!it) return
  e.dataTransfer.setData('application/x-lampyris-lib', it.dataset.lib)
  e.dataTransfer.effectAllowed = 'copy'
})

$('#libBtn').onclick = (e) => {
  e.stopPropagation()
  exportMenu.hidden = true
  bgMenu.hidden = true
  layersMenu.hidden = true
  libPanel.hidden = !libPanel.hidden
  if (!libPanel.hidden) {
    renderLibrary()
    libPanel.querySelector('#libq').focus()
  }
}

addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#library, #libBtn')) libPanel.hidden = true
})

const layersMenu = document.createElement('div')
layersMenu.id = 'layersMenu'
layersMenu.className = 'panel pop'
layersMenu.hidden = true
$('#boardView').append(layersMenu)

function renderLayersMenu() {
  if (layersMenu.hidden) return
  const L = layerInfo()
  const counts = new Map()
  for (const el of elements.values()) {
    const id = layerOf(el).id
    counts.set(id, (counts.get(id) || 0) + 1)
  }
  const act = activeLy()
  layersMenu.innerHTML =
    `<h3>Calques</h3>` +
    `<p class="meta" style="margin:0 0 8px">Du plus haut au plus bas. Les nouveaux ` +
    `éléments vont dans le calque choisi.</p>` +
    [...L.list]
      .reverse()
      .map((l) => {
        const hid = hiddenLayers.has(l.id)
        return (
          `<div class="lrow ${l.id === act ? 'on' : ''}" data-lid="${esc(l.id)}">` +
          (`<button data-lact="eye" title="` +
            `${hid ? 'Afficher ce calque (pour moi)' : 'Masquer ce calque (pour moi)'}` +
            `" aria-label="Afficher ou masquer le calque">` +
            `${icon(hid ? 'eyeoff' : 'eye', 16)}</button>`) +
          (`<button data-lact="lock" title="` +
            `${l.lk ? 'Déverrouiller pour tous' : 'Verrouiller pour tous'}` +
            `" aria-label="Verrouiller ou déverrouiller le calque">` +
            `${icon(l.lk ? 'lock' : 'unlock', 16)}</button>`) +
          (`<input class="lname" value="${esc(l.name)}` +
            `" maxlength="30" aria-label="Nom du calque">` +
            `<span class="lcount" title="Éléments">${counts.get(l.id) || 0}</span>`) +
          (`<button data-lact="up" title="Monter" aria-label="Monter le calque">▲</button>` +
            `<button data-lact="down" title="Descendre" aria-label="Descendre le ` +
            `calque">▼</button>`) +
          (`<button data-lact="del" title="Supprimer" aria-label="Supprimer le calque">` +
            `${icon('trash', 16)}</button></div>`)
        )
      })
      .join('') +
    (`<div class="seg fill" style="margin-top:8px">` +
      `<button class="txt" data-lact="add">+ Nouveau calque</button></div>`) +
    (`<div class="seg fill" style="margin-top:6px"><button class="txt" data-lact="tosel"` +
      `${shared.selection.size ? '' : ' disabled'}>Y mettre la sélection</button></div>`)
}

layersMenu.addEventListener('click', (e) => {
  const row = e.target.closest('[data-lid]')
  const b = e.target.closest('button[data-lact]')
  if (b) {
    layerAction(b.dataset.lact, row ? row.dataset.lid : act0(), undefined)
    return
  }
  if (row && !e.target.closest('input')) {
    layerAction('active', row.dataset.lid)
    renderLayersMenu()
  }
})

const act0 = () => activeLy()

layersMenu.addEventListener('change', (e) => {
  if (e.target.matches('.lname'))
    layerAction('rename', e.target.closest('[data-lid]').dataset.lid, e.target.value)
})

layersMenu.addEventListener('keydown', (e) => {
  e.stopPropagation()
  if (e.key === 'Enter') e.target.blur()
})

$('#layersBtn').onclick = (e) => {
  e.stopPropagation()
  exportMenu.hidden = true
  bgMenu.hidden = true
  trashMenu.hidden = true
  layersMenu.hidden = !layersMenu.hidden
  renderLayersMenu()
}

addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#layersMenu, #layersBtn')) layersMenu.hidden = true
})

export { addLibItem, layersMenu, renderLayersMenu }
