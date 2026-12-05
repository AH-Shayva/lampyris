import { getPrefs } from '../theme.js'
import { icon } from '../icons.js'
import { shapeDef, shapeIcon } from '../shapes.js'
import { shared } from './core.js'
import { $ } from './core.js'

const TOOLS = [
  ['select', 'Sélection', 'V'],
  ['hand', 'Déplacer la vue', 'H'],
  null,
  ['sticky', 'Note adhésive', 'N'],
  ['shape', 'Formes (R : rectangle, O : ellipse)', 'R'],
  ['line', 'Ligne', 'L'],
  ['arrow', 'Flèche', 'A'],
  ['pen', 'Dessin libre', 'P'],
  ['brush', 'Pinceau', 'B'],
  ['highlighter', 'Surligneur', 'J'],
  ['eraser', 'Gomme', 'E'],
  ['laser', "Pointeur laser : les autres voient votre pointeur, rien n'est dessiné", 'Q'],
  ['frame', 'Cadre / section', 'C'],
  ['mindmap', "Carte mentale (cliquez pour poser l'idée centrale)", 'K'],
  ['text', 'Texte', 'T'],
]

const P = getPrefs()
const DEFKEY = Object.fromEntries(TOOLS.filter(Boolean).map((t) => [t[0], t[2]]))
for (const t of TOOLS) if (t && P.keys[t[0]]) t[2] = P.keys[t[0]].toUpperCase()

const AK = {
  fullscreen: P.keys.fullscreen || 'f',
  grid: P.keys.grid || 'g',
  minimap: P.keys.minimap || 'm',
  image: P.keys.image || 'i',
}

const keys = Object.fromEntries(TOOLS.filter(Boolean).map((t) => [t[2].toLowerCase(), t[0]]))

$('#toolbar').innerHTML = TOOLS.filter(
  (t) => !t || !P.hidden.includes(t[0]) || ['select', 'hand', 'shape'].includes(t[0]),
)
  .map((t) => {
    if (!t) return '<span class="sep"></span>'
    if (t[0] === 'shape')
      return (
        `<span class="split"><button data-tool="shape" title="${t[1]}` +
        `" aria-label="Formes"></button>` +
        (`<button id="shapeCaret" class="caret" title="Choisir une forme" ` +
          `aria-label="Choisir une forme" aria-haspopup="true">${icon('chevron', 12)}` +
          `</button></span>`)
      )
    return (
      `<button data-tool="${t[0]}" title="${t[1]} (${t[2]})" aria-label="${t[1]}">` +
      `${icon(t[0])}<kbd>${t[2]}</kbd></button>`
    )
  })
  .join('')

const refreshShapeBtn = () => {
  const d = shapeDef(shared.shapeId)
  const b = $('[data-tool="shape"]')
  b.innerHTML = shapeIcon(d, 20) + '<kbd>R</kbd>'
  b.title = `${d.label} (R : rectangle, O : ellipse)`
}

refreshShapeBtn()

$('#zoom').innerHTML =
  `<button id="undo" title="Annuler (Ctrl+Z)" aria-label="Annuler">${icon('undo')}</button>` +
  (`<button id="redo" title="Rétablir (Ctrl+Maj+Z)" aria-label="Rétablir">${icon('redo')}` +
    `</button><span class="sep"></span>`) +
  `<button id="zout" title="Zoom arrière (-)" aria-label="Zoom arrière">${icon('minus')}</button>` +
  `<button id="zval" title="Revenir à 100 % (Maj+0)">100%</button>` +
  `<button id="zin" title="Zoom avant (+)" aria-label="Zoom avant">${icon('plus')}</button>` +
  (`<button id="fit" title="Tout afficher (Maj+1)" aria-label="Tout afficher">` +
    `${icon('fit')}</button>`) +
  (`<button id="homeView" title="Revenir à la vue initiale (Début)" aria-label="Vue ` +
    `initiale">${icon('target')}</button>`) +
  `<button id="mmBtn" title="Mini-carte (M)" aria-label="Mini-carte">${icon('map')}</button>`

$('#tools2').innerHTML =
  `<button id="snapBtn" title="Aimantation : repères d'alignement et ancres des formes ` +
  `(Alt : désactiver momentanément)" aria-label="Aimantation">${icon('magnet')}</button>` +
  `<span class="sep"></span>` +
  (`<button id="hiddenBtn" title="Éléments masqués" aria-label="Réafficher les éléments ` +
    `masqués" hidden>${icon('eye')}<span></span></button>`) +
  (`<button id="imgBtn" title="Importer une image (I) : on peut aussi la coller ou la ` +
    `déposer sur le tableau" aria-label="Importer une image">${icon('image')}</button>`) +
  (`<button id="libBtn" title="Bibliothèque : formes, flowchart, flèches, icônes, tableaux ` +
    `et cartes" aria-label="Bibliothèque">${icon('library')}</button>`) +
  (`<button id="searchBtn" title="Rechercher dans le tableau (Ctrl+F)" ` +
    `aria-label="Rechercher">${icon('search')}</button>`) +
  `<button id="layersBtn" title="Calques" aria-label="Calques">${icon('layers')}</button>` +
  (`<button id="chatBtn" title="Discussion : chat de l'équipe, avec mentions @" ` +
    `aria-label="Discussion">${icon('chat')}<span hidden></span></button>`) +
  (`<button id="meetBtn" title="Réunion : animateur, tour de parole, votes" ` +
    `aria-label="Réunion">${icon('meet')}</button>`) +
  (`<button id="histBtn" title="Historique : journal des modifications, points de ` +
    `restauration" aria-label="Historique">${icon('hist')}</button>`) +
  (`<button id="timerBtn" title="Minuteur partagé : compte à rebours ou chronomètre" ` +
    `aria-label="Minuteur">${icon('timer')}</button>`) +
  (`<button id="reactBtn" title="Réactions : envoyer un emoji aux autres participants" ` +
    `aria-label="Réactions">${icon('smile')}</button>`) +
  (`<button id="trashBtn" title="Corbeille : retrouver un élément supprimé" ` +
    `aria-label="Corbeille">${icon('trash')}<span hidden></span></button>`) +
  (`<button id="bgBtn" title="Fond du tableau : points, quadrillé, uni, couleur (G : ` +
    `afficher / masquer la grille)" aria-label="Fond du tableau">${icon('grid')}</button>`) +
  `<button id="fsBtn" title="Plein écran (F)" aria-label="Plein écran">${icon('expand')}</button>` +
  `<button id="themeBtn" aria-label="Thème"></button>` +
  (`<button id="prefsBtn" title="Préférences : thème, outils, raccourcis…" ` +
    `aria-label="Préférences">${icon('settings')}</button>`) +
  (`<button id="uiBtn" title="Masquer les panneaux (F10)" aria-label="Masquer les ` +
    `panneaux">${icon('panels')}</button><span class="sep"></span>`) +
  `<button id="exportBtn" title="Exporter" aria-label="Exporter">${icon('download')}</button>` +
  `<button id="helpBtn" title="Raccourcis (?)" aria-label="Raccourcis">${icon('help')}</button>`

$('#homeBtn').innerHTML = icon('home')
$('#share').innerHTML = `${icon('link', 16)}<span>Inviter</span>`

export { AK, DEFKEY, P, TOOLS, keys, refreshShapeBtn }
