import { esc } from '../util.js'
import { shared } from './core.js'
import { cycleElements, cycleZone } from './a11y.js'
import { flipSelection, groupSelection, ungroupSelection } from './arrange.js'
import { imgInput, inField } from './clipboard.js'
import { elements, isHid, isLk, svg, undoManager } from './core.js'
import {
  copyStyle,
  deleteSelection,
  duplicate,
  nudge,
  painter,
  pasteStyle,
  reorder,
  setPainter,
  setSelection,
  toggleFlag,
} from './docops.js'
import { setTool } from './eraser.js'
import { setShape, toggleFs, togglePanels } from './menus.js'
import { addChild, addSibling } from './mindmap.js'
import {
  presIndex,
  presentGo,
  presenting,
  stepFrame,
  stopPresent,
  toggleMinimap,
} from './minimap.js'
import { applyStyle, tsel } from './props.js'
import { openSearch } from './search.js'
import { edit } from './textedit.js'
import { AK, keys } from './toolbar.js'
import { fit, homeView, navGo, toggleGrid, view, zoomAt } from './view.js'

const HELP = [
  ['V', 'Sélection'],
  ['H', 'Déplacer la vue (ou maintenir Espace)'],
  ['N', 'Note adhésive'],
  ['R', "Rectangle (menu ▾ de la barre d'outils : autres formes)"],
  ['O', 'Ellipse'],
  ['L', 'Ligne'],
  ['A', 'Flèche (pointes réglables dans le panneau : début, fin ou les deux)'],
  ['P', 'Dessin libre'],
  ['J', 'Surligneur'],
  ['T', 'Texte'],
  ['Tab / Ctrl + Entrée', "Pendant l'édition d'une note : nouvelle note à droite / en dessous"],
  [
    'Ctrl + G / Ctrl + Maj + G',
    'Grouper / dégrouper (double-clic : modifier un seul élément du groupe)',
  ],
  ['Poignée ronde au-dessus', 'Faire tourner (Maj : pas de 15°, Alt : sans aimantation)'],
  ['E', 'Gomme (objet entier ou partielle)'],
  ['I', 'Importer une image (ou la coller / la déposer)'],
  [
    'Ctrl + F',
    'Rechercher dans le tableau (texte, type, auteur, couleur) : Entrée = résultat suivant',
  ],
  ['M', 'Mini-carte'],
  ['Page suivante / précédente', 'Aller à la section (cadre) suivante / précédente'],
  ['C', 'Cadre / section'],
  [
    'Inser / Ctrl + Entrée',
    'Diagramme : ajouter un nœud enfant / frère au nœud sélectionné (ou cliquer sur un « ' +
      '+ » autour de lui)',
  ],
  [
    'Ctrl + Alt + C / V',
    "Copier / coller le style d'un objet (le bouton Pinceau l'applique par clics)",
  ],
  ['K', "Carte mentale : cliquez pour poser l'idée centrale, puis Inser pour les branches"],
  [
    'Bibliothèque',
    'Bouton en bas à droite : formes, flowchart, flèches, icônes, tableaux et cartes ' +
      '(clic ou glisser)',
  ],
  ['Clic droit + glisser', 'Déplacer la vue'],
  ['Début', 'Revenir à la vue initiale'],
  ['F', 'Plein écran'],
  ['G', 'Afficher / masquer la grille'],
  [
    'Tab / Maj + Tab',
    "Parcourir les éléments du tableau (lu par les lecteurs d'écran) ; tableau vide : " +
      'masquer / afficher les panneaux',
  ],
  ['F6', "Passer d'une zone de l'interface à l'autre (outils, propriétés, canevas…)"],
  ['F10', 'Masquer / afficher les panneaux'],
  ['Ctrl + Maj + L', 'Verrouiller / déverrouiller la sélection'],
  ['Ctrl + Maj + H', 'Masquer la sélection (bouton œil pour réafficher)'],
  ['Double-clic', 'Écrire (dans le vide) ou modifier un texte, une note, une forme'],
  ['Entrée', 'Modifier le texte de la sélection'],
  ['Alt (maintenu)', "Désactiver temporairement l'aimantation"],
  ['Ctrl + Z', 'Annuler'],
  ['Ctrl + Maj + Z', 'Rétablir'],
  [
    'Ctrl + B / I / U',
    'Gras / italique / souligné sur la sélection (le panneau « Texte » règle police, ' +
      'taille, couleur, contour…)',
  ],
  ['Ctrl + C / X / V', 'Copier / couper / coller (même entre projets)'],
  ['Ctrl + D', 'Dupliquer'],
  ['Ctrl + A', 'Tout sélectionner'],
  ['Maj + clic', 'Ajouter à la sélection'],
  ['Maj + tracé', 'Ligne à 45° ou forme carrée'],
  [
    'Lignes / flèches',
    "S'accrochent aux 8 points clés des formes (départ et arrivée) et les suivent quand " +
      'elles bougent',
  ],
  ['Flèches', 'Déplacer la sélection (Maj : 10 px)'],
  ['[ / ]', 'Arrière-plan / premier plan'],
  ['Suppr', 'Supprimer'],
  ['Ctrl + molette', 'Zoom (ou pincement sur tactile)'],
  ['+ / −', 'Zoom'],
  ['Maj + 0', 'Zoom 100 %'],
  ['Maj + 1', 'Tout afficher'],
]

function showHelp() {
  const d = document.createElement('dialog')
  d.className = 'modal wide'
  d.innerHTML =
    `<h2>Raccourcis clavier</h2><div class="keys">` +
    `${HELP.map(([k, t]) => `<kbd>${esc(k)}</kbd><span>${esc(t)}</span>`).join('')}</div>` +
    `<div class="row"><button class="primary" data-x>Fermer</button></div>`
  document.body.append(d)
  d.showModal()
  d.addEventListener('close', () => d.remove())
  d.querySelector('[data-x]').onclick = () => d.close()
}

function presentKey(e) {
  const next = ['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key),
    prev = ['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)
  if (next || prev) {
    e.preventDefault()
    presentGo(presIndex + (next ? 1 : -1))
  } else if (e.key === 'Escape') stopPresent()
}

function ctrlKey(e, k) {
  if (k === 'z') {
    e.preventDefault()
    e.shiftKey ? undoManager.redo() : undoManager.undo()
  } else if (k === 'y') {
    e.preventDefault()
    undoManager.redo()
  } else if (k === 'a') {
    e.preventDefault()
    setTool('select')
    setSelection([...elements].filter(([, el]) => !isHid(el) && !isLk(el)).map(([id]) => id))
  } else if (k === 'd') {
    e.preventDefault()
    duplicate()
  } else if (k === 'g') {
    e.preventDefault()
    e.shiftKey ? ungroupSelection() : groupSelection()
  } else if (k === 'f' && !e.shiftKey) {
    e.preventDefault()
    openSearch()
  } else if (e.key === 'Enter' && shared.selection.size === 1) {
    e.preventDefault()
    addSibling([...shared.selection][0])
  } else if (e.shiftKey && k === 'l') {
    e.preventDefault()
    toggleFlag('lk')
  } else if (e.shiftKey && k === 'h') {
    e.preventDefault()
    toggleFlag('hid')
  } else if ((k === 'b' || k === 'i' || k === 'u') && shared.selection.size) {
    e.preventDefault()
    const el = tsel()
    if (el) {
      undoManager.stopCapturing()
      applyStyle({ [k]: !el[k] })
    }
  }
}

function plainKey(e, k) {
  const only = [...shared.selection][0]
  if (e.shiftKey && !e.altKey && (k === 'h' || k === 'v') && shared.selection.size) {
    e.preventDefault()
    flipSelection(k)
    return
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault()
    deleteSelection()
    return
  }
  if (e.key === 'Escape') {
    if (painter) setPainter(false)
    setSelection([])
    setTool('select')
    return
  }
  if (e.key === 'Enter' && shared.selection.size === 1) {
    e.preventDefault()
    edit(only)
    return
  }
  if (e.altKey && !e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault()
    navGo(e.key === 'ArrowLeft' ? -1 : 1)
    return
  }
  if (e.key.startsWith('Arrow') && shared.selection.size) {
    e.preventDefault()
    const s = e.shiftKey ? 10 : 1
    nudge(
      e.key === 'ArrowLeft' ? -s : e.key === 'ArrowRight' ? s : 0,
      e.key === 'ArrowUp' ? -s : e.key === 'ArrowDown' ? s : 0,
    )
    return
  }
  if (e.key === '+' || e.key === '=') return zoomAt(innerWidth / 2, innerHeight / 2, 1.25)
  if (e.key === '-') return zoomAt(innerWidth / 2, innerHeight / 2, 0.8)
  if (e.key === '?') return showHelp()
  if (e.key === 'Home') {
    homeView()
    return
  }
  if (e.key === 'Insert' && shared.selection.size === 1) {
    e.preventDefault()
    return addChild([...shared.selection][0])
  }
  if (e.key === 'PageDown') {
    e.preventDefault()
    return stepFrame(1)
  }
  if (e.key === 'PageUp') {
    e.preventDefault()
    return stepFrame(-1)
  }
  if (!e.altKey && k === AK.minimap) return toggleMinimap()
  if (!e.altKey && k === AK.fullscreen) return toggleFs()
  if (!e.altKey && k === AK.image) return imgInput.click()
  if (!e.altKey && k === AK.grid) return toggleGrid()
  if (e.shiftKey && e.code === 'Digit0') {
    zoomAt(innerWidth / 2, innerHeight / 2, 1 / view.z)
    return
  }
  if (e.shiftKey && e.code === 'Digit1') {
    fit(shared.selection)
    return
  }
  if (k === 'r' || k === 'o') {
    setShape(k === 'r' ? 'rect' : 'ellipse')
    setTool('shape')
    return
  }
  if (keys[k]) setTool(keys[k])
}

addEventListener('keydown', (e) => {
  if (inField(e)) return
  if (e.code === 'Space') {
    shared.spaceDown = true
    svg.classList.add('hand')
    e.preventDefault()
    return
  }
  if (presenting) return presentKey(e)
  if (e.key === 'F6') {
    e.preventDefault()
    cycleZone(e.shiftKey ? -1 : 1)
    return
  }
  if (e.key === 'F10') {
    e.preventDefault()
    togglePanels()
    return
  }
  if (
    e.key === 'Tab' &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    document.activeElement === document.body
  ) {
    e.preventDefault()
    if (!cycleElements(e.shiftKey ? -1 : 1)) togglePanels()
    return
  }
  const k = e.key.toLowerCase()
  if (e.key === '[' || e.key === ']') {
    e.preventDefault()
    reorder(e.key === ']')
    return
  }
  if ((e.ctrlKey || e.metaKey) && e.altKey && (e.code === 'KeyC' || e.code === 'KeyV')) {
    e.preventDefault()
    if (e.code === 'KeyC') copyStyle()
    else pasteStyle(shared.selection)
    return
  }
  if (e.ctrlKey || e.metaKey) return ctrlKey(e, k)
  plainKey(e, k)
})

addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    shared.spaceDown = false
    svg.classList.toggle('hand', shared.tool === 'hand')
  }
})

export { showHelp }
