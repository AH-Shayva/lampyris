import { esc, store } from '../util.js'
import { icon } from '../icons.js'
import { shared } from './core.js'
import {
  alignSelection,
  applyList,
  distributeSelection,
  flipSelection,
  groupSelection,
  rotateSelection,
  selectionUnits,
  toggleStickyInfo,
  ungroupSelection,
} from './arrange.js'
import {
  $,
  EXKEYS,
  FIT_KEYS,
  PALETTE,
  RO,
  TEXTY,
  TKEYS,
  doc,
  elements,
  isLk,
  layerInfo,
  layerOf,
  profile,
  safe,
  toast,
  undoManager,
} from './core.js'
import { cmCount, openComments } from './discussion.js'
import {
  DRAW,
  STROKY,
  ckey,
  copiedStyle,
  copyStyle,
  cur,
  deleteSelection,
  duplicate,
  moveElements,
  moveToLayer,
  painter,
  pasteStyle,
  patch,
  reorder,
  saveDraw,
  saveEraser,
  setPainter,
  syncBound,
  toggleFlag,
} from './docops.js'
import { exportSelection } from './exporter.js'
import { myVote, toggleVote, voteIdx } from './live.js'
import { frameLink, voteCfg } from './meeting.js'
import {
  addChild,
  addSibling,
  autoLayout,
  colorBranches,
  isNode,
  mmLayout,
  rootOf,
  treeUnder,
} from './mindmap.js'
import { fitH, fmtDate, measureH, renderOverlay } from './render.js'
import { arrangeStickies } from './stickies.js'
import { exportTableCsv, tableOp } from './tables.js'
import { editor, editorSel, partialClick, partialFormat } from './textedit.js'
import {
  BOXY,
  FONTS,
  HEX,
  SHAPE_TYPES,
  clamp,
  isSeg,
  isShapeT,
  normAngle,
  tdef,
} from '../lib/model.js'
import { INK, lum, txtColor } from '../lib/color.js'
import { bbox } from '../lib/geometry.js'

function propsTypes() {
  if (shared.selection.size)
    return new Set(
      [...shared.selection]
        .map((id) => {
          const el = elements.get(id)
          return (
            el &&
            (el.type === 'pen' && el.hl
              ? 'highlighter'
              : el.type === 'pen' && el.pw && el.pw.length
                ? 'brush'
                : el.type)
          )
        })
        .filter(Boolean),
    )
  return DRAW.has(shared.tool) ? new Set([shared.tool]) : new Set()
}

const TPAL = [
  '#1f2430',
  '#ffffff',
  '#e03131',
  '#f08c00',
  '#ffd966',
  '#2f9e44',
  '#1971c2',
  '#7048e8',
  '#e64980',
  '#868e96',
]

const HPAL = ['#ffd966', '#b2f2bb', '#a5d8ff', '#ffa8a8', '#eebefa', '#ffffff']

shared.propsTab = 'style'

const favs = () => {
  try {
    const a = JSON.parse(store.get('pb-favs') || '[]')
    return Array.isArray(a)
      ? a
          .filter((c) => HEX.test(c))
          .map((c) => c.toLowerCase())
          .slice(0, 10)
      : []
  } catch {
    return []
  }
}

const toggleFav = (c) => {
  if (!HEX.test(c)) return
  c = c.toLowerCase()
  const f = favs()
  store.set(
    'pb-favs',
    JSON.stringify(f.includes(c) ? f.filter((x) => x !== c) : [c, ...f].slice(0, 10)),
  )
}

const favBlock = (sel, attr, now) => {
  const cl = String(now).toLowerCase()
  return (
    `<span class="favhead">Favoris</span>` +
    favs()
      .map(
        (c) =>
          `<button class="swatch${c === String(sel).toLowerCase() ? ' on' : ''}" ${attr}` +
          `="${c}" style="--c:${c}" title="${c}" aria-label="Favori ${c}"></button>`,
      )
      .join('') +
    (`<button class="favbtn" data-favt="${cl}">` +
      `${favs().includes(cl) ? 'Retirer des favoris' : 'Ajouter aux favoris'}</button>`)
  )
}

const swatches = (sel, attr, customAttr, value, pal = PALETTE, fav = false) =>
  pal
    .map(
      (c) =>
        `<button class="swatch${c === sel ? ' on' : ''}" ${attr}="${c}" style="--c:${c}` +
        `" title="${c}" aria-label="${c}"></button>`,
    )
    .join('') +
  (`<label class="swatch custom" title="Autre couleur"><input type="color" value="${value}` +
    `" ${customAttr}></label>`) +
  (fav ? favBlock(sel, attr, value) : '')

const sliderRow = (name, min, max, step, v, unit, label) =>
  `<div class="swrow"><input type="range" min="${min}" max="${max}" step="${step}` +
  `" value="${v}" data-${name}r aria-label="${label}">` +
  (`<label class="num"><input type="number" min="${min}" max="${max}" step="${step}` +
    `" value="${v}" data-${name}n aria-label="${label}"><span>${unit}</span></label></div>`)

const seg = (items, cls = '') => `<div class="seg ${cls}">${items.join('')}</div>`

const tbtn = (attr, val, on, title, inner) =>
  `<button class="${on ? 'on' : ''}" ${attr}="${val}" title="${title}" aria-label="` +
  `${title}">${inner}</button>`

function textPanel(s, onlyText) {
  const col = txtColor(s)
  const body_ = tdef(s.type).fs
  let h = editor
    ? `<div class="seg fill">` +
      `<button class="txt" data-pf="clear" title="Retirer les formats locaux de la ` +
      `sélection">Effacer le format de la sélection</button></div>` +
      `<p class="meta" style="margin:6px 0 0">Pendant l'édition, G / I / S / B, la couleur ` +
      `et le surlignage s'appliquent aux mots sélectionnés.</p>`
    : ''
  h +=
    `<h3>Préréglages</h3>` +
    seg(
      [
        ['h1', 'Titre', s.fs === 48 && s.b],
        ['h2', 'Sous-titre', s.fs === 32 && s.b],
        ['body', 'Corps', s.fs === body_ && !s.b],
      ].map(
        ([v, t, on]) => `<button class="txt ${on ? 'on' : ''}" data-preset="${v}">${t}</button>`,
      ),
    )
  h +=
    `<h3>Police</h3><select data-ffs aria-label="Police">` +
    Object.entries(FONTS)
      .map(([k, f]) => `<option value="${k}"${k === s.ff ? ' selected' : ''}>${f.label}</option>`)
      .join('') +
    `</select>`
  h += `<h3>Taille</h3>` + sliderRow('fs', 6, 200, 1, Math.round(s.fs), 'px', 'Taille du texte')
  h +=
    `<h3>Style</h3>` +
    seg([
      tbtn('data-tf', 'b', s.b, 'Gras (Ctrl+B)', '<b>G</b>'),
      tbtn('data-tf', 'i', s.i, 'Italique (Ctrl+I)', '<em>I</em>'),
      tbtn('data-tf', 'u', s.u, 'Souligné (Ctrl+U)', '<u>S</u>'),
      tbtn('data-tf', 's', s.s, 'Barré', '<s>B</s>'),
    ])
  h +=
    `<h3>Alignement</h3>` +
    seg([
      tbtn('data-ta', 'left', s.ta === 'left', 'Aligner à gauche', icon('alignL', 18)),
      tbtn('data-ta', 'center', s.ta === 'center', 'Centrer', icon('alignC', 18)),
      tbtn('data-ta', 'right', s.ta === 'right', 'Aligner à droite', icon('alignR', 18)),
    ]) +
    seg(
      [
        tbtn('data-va', 'top', s.va === 'top', 'En haut', icon('valT', 18)),
        tbtn('data-va', 'middle', s.va === 'middle', 'Au milieu', icon('valM', 18)),
        tbtn('data-va', 'bottom', s.va === 'bottom', 'En bas', icon('valB', 18)),
      ],
      'second',
    )
  h +=
    `<h3>Liste</h3>` +
    seg([
      `<button class="txt" data-list="bullet" title="Liste à puces">• Puces</button>`,
      `<button class="txt" data-list="num" title="Liste numérotée">1. Numérotée</button>`,
    ])
  h += `<h3>Interligne</h3>` + sliderRow('lh', 0.8, 3, 0.1, +s.lh.toFixed(1), '×', 'Interligne')
  h += `<h3>Couleur du texte</h3>`
  if (!onlyText)
    h +=
      `<div class="seg"><button class="txt ${s.tc ? '' : 'on'}` +
      `" data-tcauto="1">Automatique</button></div><div class="swatches fill">`
  else h += `<div class="swatches">`
  h +=
    swatches(
      s.tc || (onlyText ? s.color : col),
      onlyText ? 'data-color' : 'data-tcolor',
      onlyText ? 'data-custom' : 'data-tcustom',
      col,
      TPAL,
      true,
    ) + `</div>`
  h +=
    `<h3>Contour des lettres</h3>` +
    sliderRow('ow', 0, 12, 0.5, s.to, 'px', 'Épaisseur du contour du texte')
  h +=
    `<div data-ocwrap${s.to > 0 ? '' : ' hidden'}><div class="swatches fill">` +
    swatches(
      s.toc,
      'data-ocolor',
      'data-ocustom',
      s.toc || (lum(col) > 150 ? INK : '#ffffff'),
      TPAL,
    ) +
    `</div>` +
    (`<div class="seg fill"><button class="txt ${s.toc ? '' : 'on'}` +
      `" data-ocauto="1">Couleur automatique</button></div></div>`)
  h +=
    `<h3>Surlignage</h3><div class="seg"><button class="txt ${s.th ? '' : 'on'}` +
    `" data-hnone="1">Aucun</button></div>` +
    (`<div class="swatches fill">` +
      `${swatches(s.th, 'data-hcolor', 'data-hcustom', s.th || '#ffd966', HPAL)}</div>`)
  return h
}

const DASH_ICONS = {
  solid: '<path d="M2 5h26" stroke-width="2.2"/>',
  dashed: '<path d="M2 5h6M12 5h6M22 5h6" stroke-width="2.2"/>',
  dotted: '<path d="M3 5h.1M10 5h.1M17 5h.1M24 5h.1" stroke-width="3.2"/>',
}

const dashBtn = (v, t, on) =>
  tbtn(
    'data-ds',
    v,
    on,
    t,
    `<svg width="30" height="10" viewBox="0 0 30 10" fill="none" stroke="currentColor" ` +
      `stroke-linecap="round">${DASH_ICONS[v]}</svg>`,
  )

function multiBlock() {
  const n = selectionUnits().length
  let h =
    `<h3>Rotation</h3><div class="dims"><span class="rotbtns">` +
    `<button data-rotby="-90" title="Tourner de 90° à gauche" aria-label="Tourner de 90° à ` +
    `gauche">${icon('rotl', 16)}</button>` +
    `<button data-rotby="90" title="Tourner de 90° à droite" aria-label="Tourner de 90° à ` +
    `droite">${icon('rotr', 16)}</button></span></div>`
  if (n >= 2) {
    const btn = (a, v, i, t) =>
      `<button data-${a}="${v}" title="${t}" aria-label="${t}">${icon(i, 18)}</button>`
    h +=
      `<h3>Alignement</h3>` +
      seg(
        [
          ['left', 'alignl', 'Aligner à gauche'],
          ['hcenter', 'alignch', 'Centrer horizontalement'],
          ['right', 'alignr', 'Aligner à droite'],
          ['top', 'alignt', 'Aligner en haut'],
          ['vcenter', 'aligncv', 'Centrer verticalement'],
          ['bottom', 'alignb', 'Aligner en bas'],
        ].map(([v, i, t]) => btn('al', v, i, t)),
      )
    h +=
      `<h3>Répartition</h3>` +
      seg([
        btn(
          'dist',
          'h',
          'disth',
          n >= 3 ? 'Répartir horizontalement' : 'Répartir horizontalement (3 éléments minimum)',
        ),
        btn(
          'dist',
          'v',
          'distv',
          n >= 3 ? 'Répartir verticalement' : 'Répartir verticalement (3 éléments minimum)',
        ),
      ])
  }
  return h
}

function dimsBlock(e) {
  const b = bbox(e)
  const boxy = BOXY.has(e.type)
  const f = (k, label, v, off) =>
    `<label class="dim"><span>${label}</span><input type="number" step="1" value="` +
    `${Math.round(v)}" data-dim="${k}" aria-label="${label}"${off ? ' disabled' : ''}>` +
    `</label>`
  const rotBtns =
    `<span class="rotbtns">` +
    `<button data-rotby="-90" title="Tourner de 90° à gauche" aria-label="Tourner de 90° à ` +
    `gauche">${icon('rotl', 16)}</button>` +
    `<button data-rotby="90" title="Tourner de 90° à droite" aria-label="Tourner de 90° à ` +
    `droite">${icon('rotr', 16)}</button></span>`
  return (
    `<h3>Position et taille</h3><div class="dims">${f('x', 'X', b.x)}${f('y', 'Y', b.y)}` +
    `${f('w', 'L', b.w, !boxy)}${f('h', 'H', b.h, !boxy)}` +
    (isSeg(e.type) || e.type === 'frame' ? '' : `${f('r', '°', e.rot)}${rotBtns}`) +
    `</div>` +
    (boxy
      ? `<div class="seg fill"><button class="txt ${e.lr ? 'on' : ''}` +
        `" data-lr="1" title="Garder le rapport largeur / hauteur (Maj : temporairement)">` +
        `${icon(e.lr ? 'lock' : 'unlock', 15)} Proportions</button></div>`
      : '')
  )
}

function eraserPanel() {
  return (
    `<h3>Gomme</h3>` +
    seg(
      [
        ['full', 'Objet entier'],
        ['part', 'Partielle'],
      ].map(
        ([v, t]) =>
          `<button class="txt ${cur.er.mode === v ? 'on' : ''}" data-em="${v}">${t}</button>`,
      ),
    ) +
    (cur.er.mode === 'part'
      ? `<h3>Taille</h3>` + sliderRow('er', 4, 100, 1, cur.er.size, 'px', 'Taille de la gomme')
      : '') +
    (`<p class="meta">` +
      (cur.er.mode === 'full'
        ? 'Passez sur un objet pour le supprimer en entier (annulable avec Ctrl+Z).'
        : 'Effacez une partie des traits de crayon et de surligneur. Les autres objets ne ' +
          'sont pas touchés.') +
      `</p>`)
  )
}

function propsContext(types) {
  const sel = shared.selection.size
    ? [...shared.selection].map((id) => elements.get(id)).filter(Boolean)
    : []
  const allLocked = sel.length > 0 && sel.every((el) => isLk(el))
  const sample = sel.length ? safe(sel[0]) : null
  const filly = [...types].some(isShapeT)
  const shapeSample = sel.length ? safe(sel.find((el) => SHAPE_TYPES.has(el.type))) : null
  const color = sample ? sample.color : cur.colors[ckey(shared.tool)]
  const sw = sample
    ? sample.sw
    : shared.tool === 'highlighter'
      ? cur.hlsw
      : shared.tool === 'brush'
        ? cur.bsw
        : cur.sw
  const fm = shapeSample ? shapeSample.fm : cur.fm
  const fc = shapeSample ? shapeSample.fc : cur.fc
  const stroky = [...types].some((t) => STROKY.has(t))
  const exs =
    sample ||
    safe({
      type:
        shared.tool === 'highlighter' || shared.tool === 'brush'
          ? 'pen'
          : shared.tool === 'shape'
            ? 'rect'
            : shared.tool,
      ...(cur.ex[ckey(shared.tool)] || {}),
    })

  const texty = [...types].some((t) => TEXTY.has(t))
  const onlyText = texty && [...types].every((t) => t === 'text')
  const hasTabs = texty && !onlyText
  if (!hasTabs && shared.propsTab !== 'style' && !onlyText) shared.propsTab = 'style'
  let tsample = null
  if (texty) {
    const el = sel.find((x) => TEXTY.has(x.type))
    const t0 = el ? el.type : [...types].find((t) => TEXTY.has(t))
    tsample = el
      ? safe(el)
      : safe({ type: t0 === 'shape' ? 'rect' : t0, color, ...(cur.tx[ckey(t0)] || {}) })
    if (!el) tsample.color = cur.colors[ckey(t0)]
  }
  return {
    types,
    sel,
    allLocked,
    sample,
    filly,
    color,
    sw,
    fm,
    fc,
    stroky,
    exs,
    onlyText,
    hasTabs,
    tsample,
  }
}

function lockedNote(sel) {
  let h = ''
  h +=
    `<p class="lockednote">${icon('lock', 15)} ` +
    `${sel.length > 1 ? 'Éléments verrouillés' : 'Élément verrouillé'} : ` +
    `${sel.length > 1 ? 'ils ne peuvent' : 'il ne peut'} plus être déplacé` +
    `${sel.length > 1 ? 's' : ''}, modifié${sel.length > 1 ? 's' : ''} ni supprimé` +
    `${sel.length > 1 ? 's' : ''}.</p>`
  return h
}

function tabsBar(hasTabs) {
  let h = ''
  if (hasTabs)
    h +=
      `<div class="seg tabs"><button class="txt ` +
      `${shared.propsTab === 'style' ? 'on' : ''}" data-tab="style">Style</button>` +
      `<button class="txt ${shared.propsTab === 'text' ? 'on' : ''}` +
      `" data-tab="text">Texte</button></div>`
  return h
}

function colorBlock({ types, filly, color }) {
  let h = ''
  if (![...types].every((t) => t === 'image'))
    h +=
      `<h3>${filly ? 'Contour' : 'Couleur'}</h3><div class="swatches">` +
      `${swatches(color, 'data-color', 'data-custom', color, PALETTE, true)}</div>`
  return h
}

function strokeBlock({ types, stroky, sw, exs }) {
  let h = ''
  if (stroky) {
    h +=
      `<h3>Épaisseur</h3><div class="swrow">` +
      `<input type="range" min="1" max="40" step="0.5" value="${sw}` +
      `" data-swr aria-label="Épaisseur">` +
      (`<label class="num"><input type="number" min="1" max="40" step="0.5" value="` +
        `${sw}" data-swn aria-label="Épaisseur en pixels"><span>px</span></label></div>`)
    if (![...types].every((t) => t === 'brush'))
      h +=
        `<h3>Type de trait</h3>` +
        seg(
          [
            ['solid', 'Continu'],
            ['dashed', 'Tirets'],
            ['dotted', 'Points'],
          ].map(([v, t]) => dashBtn(v, t, exs.ds === v)),
        )
    h +=
      `<h3>Ombre</h3>` +
      seg(
        [
          ['0', 'Aucune', !exs.sh],
          ['1', 'Ombre', exs.sh],
        ].map(([v, t, on]) => `<button class="txt ${on ? 'on' : ''}" data-sh="${v}">${t}</button>`),
      )
    if (exs.sh)
      h += seg(
        [
          [1, 'Légère'],
          [2, 'Moyenne'],
          [3, 'Forte'],
        ].map(
          ([v, t]) =>
            `<button class="txt ${exs.sd === v ? 'on' : ''}" data-sd="${v}">${t}</button>`,
        ),
      )
    if ([...types].some((t) => t === 'pen' || t === 'highlighter' || t === 'line' || t === 'arrow'))
      h +=
        `<h3>Extrémités du trait</h3>` +
        seg(
          [
            ['round', 'Arrondies'],
            ['butt', 'Plates'],
            ['square', 'Carrées'],
          ].map(
            ([v, t]) =>
              `<button class="txt ${exs.lc === v ? 'on' : ''}" data-lc="${v}">${t}</button>`,
          ),
        )
  }
  return h
}

function lineBlock({ types, exs }) {
  let h = ''
  if ([...types].some((t) => t === 'line' || t === 'arrow'))
    h +=
      `<h3>Forme</h3>` +
      seg(
        [
          ['straight', 'Droit'],
          ['elbow', 'Coudé'],
          ['curve', 'Courbe'],
        ].map(
          ([v, t]) =>
            `<button class="txt ${exs.cn === v ? 'on' : ''}" data-cn="${v}">${t}</button>`,
        ),
      )
  if ([...types].some((t) => t === 'line' || t === 'arrow'))
    h +=
      `<h3>Extrémités</h3>` +
      seg(
        [
          ['none', '—', 'Aucune pointe'],
          ['end', '→', 'Pointe à la fin'],
          ['start', '←', 'Pointe au début'],
          ['both', '↔', 'Pointes aux deux bouts'],
        ].map(([v, t, tt]) => tbtn('data-ah', v, exs.ah === v, tt, t)),
      )
  return h
}

function fillBlock({ filly, fm, fc }) {
  let h = ''
  if (filly) {
    h +=
      `<h3>Remplissage</h3><div class="seg">` +
      [
        ['opaque', 'Opaque'],
        ['transparent', 'Transparent'],
        ['none', 'Aucun'],
      ]
        .map(([v, t]) => `<button class="txt ${fm === v ? 'on' : ''}" data-fm="${v}">${t}</button>`)
        .join('') +
      `</div>`
    if (fm !== 'none') {
      h +=
        `<h3>Couleur intérieure</h3><div class="seg"><button class="txt ` +
        `${fc ? '' : 'on'}" data-fauto="1">Automatique</button><button class="txt ` +
        `${fc ? 'on' : ''}" data-fauto="0">Manuel</button></div>`
      if (fc)
        h +=
          `<div class="swatches fill">` +
          `${swatches(fc, 'data-fcolor', 'data-fcustom', fc, PALETTE, true)}</div>`
    }
  }
  return h
}

function smoothBlock() {
  let h = ''
  if (!shared.selection.size && ['pen', 'brush', 'highlighter'].includes(shared.tool))
    h += `<h3>Lissage du trait</h3>` + sliderRow('sm', 0, 10, 1, cur.smooth, '', 'Lissage du trait')
  return h
}

function opacityBlock({ sel, sample, exs }) {
  let h = ''
  h += `<h3>Opacité</h3>` + sliderRow('op', 5, 100, 1, Math.round(exs.op * 100), '%', 'Opacité')
  if (sel.length === 1) h += dimsBlock(sample)
  else if (sel.length > 1) h += multiBlock()
  return h
}

function styleTab(c) {
  const { types, onlyText, hasTabs, tsample } = c
  let h = tabsBar(hasTabs)
  const textTab = onlyText || (hasTabs && shared.propsTab === 'text')
  if (textTab) h += textPanel(tsample, onlyText)
  else h += colorBlock(c) + strokeBlock(c) + lineBlock(c) + fillBlock(c)
  h += smoothBlock()
  if (!textTab || onlyText) h += opacityBlock(c)
  return h
}

function actionsBlock(sel, allLocked) {
  let h = ''
  const acts = [
    ['dup', 'copy', 'Dupliquer (Ctrl+D)'],
    ['front', 'front', 'Premier plan (])'],
    ['back', 'back', 'Arrière-plan (['],
    [
      'lock',
      allLocked ? 'unlock' : 'lock',
      allLocked ? 'Déverrouiller (Ctrl+Maj+L)' : 'Verrouiller (Ctrl+Maj+L)',
    ],
    ['hide', 'eyeoff', 'Masquer (Ctrl+Maj+H)'],
    ['fliph', 'fliph', 'Retourner horizontalement (Maj+H)'],
    ['flipv', 'flipv', 'Retourner verticalement (Maj+V)'],
  ]
  if (!allLocked) acts.push(['del', 'trash', 'Supprimer (Suppr)'])
  if (sel.length > 1 || sel.some((el) => el.g)) {
    const ok = !allLocked && sel.length > 1
    h +=
      `<h3>Groupe</h3><div class="seg">` +
      `<button class="txt" data-act="group" title="Grouper (Ctrl+G)"` +
      `${ok ? '' : ' disabled'}>${icon('group', 16)} Grouper</button>` +
      (`<button class="txt" data-act="ungroup" title="Dégrouper (Ctrl+Maj+G)"` +
        `${sel.some((el) => el.g) ? '' : ' disabled'}>${icon('ungroup', 16)}` +
        ` Dégrouper</button></div>`)
  }
  h +=
    `<h3>Actions</h3><div class="seg">` +
    acts
      .map(
        ([a, i, t]) =>
          `<button data-act="${a}" title="${t}" aria-label="${t}">${icon(i, 18)}</button>`,
      )
      .join('') +
    `</div>`
  return h
}

function tableBlock(sel, allLocked) {
  let h = ''
  if (sel.length === 1 && sel[0].type === 'table' && !allLocked) {
    const t = safe(sel[0])
    h +=
      `<h3>Tableau ${t.rows} × ${t.cols}</h3>` +
      seg(
        [
          ['addRow', '+ Ligne'],
          ['delRow', '− Ligne'],
          ['addCol', '+ Colonne'],
          ['delCol', '− Colonne'],
        ].map(([v, l]) => `<button class="txt" data-tb="${v}">${l}</button>`),
      ) +
      (`<div class="seg" style="margin-top:6px"><button class="txt ${t.hd ? 'on' : ''}` +
        `" data-tb="hd">En-tête</button>` +
        `<button class="txt" data-tb="sortUp" title="Trier les lignes selon la colonne de ` +
        `la cellule en cours (ou la première)">A → Z</button>` +
        `<button class="txt" data-tb="sortDown">Z → A</button>` +
        `<button class="txt" data-tb="csv" title="Exporter en CSV">CSV</button></div>`) +
      (`<p class="meta" style="margin:6px 0 0">Double-clic : modifier une cellule. Tab / ` +
        `Entrée : cellule suivante / du dessous. Les boutons agissent à partir de la ` +
        `cellule en cours d'édition.</p>`)
  }
  return h
}

function commentBlock() {
  let h = ''
  if (!RO && shared.selection.size === 1) {
    const n = cmCount([...shared.selection][0])
    h +=
      `<h3>Commentaires</h3><div class="seg fill"><button class="txt" data-act="comment">` +
      `${icon('cmt', 16)} ${n ? `Commentaires (${n})` : 'Commenter'}</button></div>`
  }
  return h
}

function voteBlock() {
  let h = ''
  if (!RO) {
    const mine = [...shared.selection].every(myVote),
      vl = shared.selection.size === 1 ? voteIdx.get([...shared.selection][0]) || [] : []
    h +=
      `<h3>Vote</h3><div class="seg fill"><button class="txt ${mine ? 'on' : ''}` +
      `" data-act="vote" title="Un vote par personne et par élément">` +
      `${icon('thumb', 16)} ${mine ? 'Retirer mon vote' : 'Voter'}</button></div>` +
      (vl.length
        ? `<p class="meta">${vl.length} vote${vl.length > 1 ? 's' : ''}` +
          (voteCfg().anon
            ? vl.some((v) => v.pid === profile.id)
              ? ' (dont le tien)'
              : ''
            : ' : ' +
              esc(vl.map((v) => (v.pid === profile.id ? 'vous' : v.n || 'anonyme')).join(', '))) +
          `</p>`
        : '')
  }
  return h
}

function styleCopyBlock(sel) {
  let h = ''
  h +=
    `<h3>Style</h3><div class="seg">` +
    `<button class="txt" data-act="cpstyle\" title="Copier le style ` +
    `(Ctrl+Alt+C)">Copier</button>` +
    `<button class="txt" data-act="pastestyle" title="Coller le style (Ctrl+Alt+V)"` +
    `${copiedStyle ? '' : ' disabled'}>Coller</button><button class="txt ` +
    `${painter ? 'on' : ''}` +
    `" data-act="painter" title="Pinceau de style : applique le style copié aux objets ` +
    `cliqués">Pinceau</button></div>`
  h +=
    `<div class="seg fill" style="margin-top:8px">` +
    `<button class="txt" data-act="exportsel" title="Exporter en PNG">` +
    `${icon('image', 16)} ` +
    (sel.length === 1 && sel[0].type === 'frame' ? 'Exporter ce cadre' : 'Exporter la sélection') +
    `</button></div>`
  return h
}

function diagramBlock(sel, allLocked) {
  let h = ''
  if (sel.some((el) => isNode(el)) && !allLocked) {
    h +=
      `<h3>Diagramme</h3><div class="seg">` +
      `<button class="txt" data-dg="child" title="Nœud enfant (Inser)"` +
      `${sel.length === 1 ? '' : ' disabled'}>+ Enfant</button>` +
      `<button class="txt" data-dg="sib" title="Nœud frère (Ctrl+Entrée)"` +
      `${sel.length === 1 ? '' : ' disabled'}>+ Frère</button></div>` +
      (`<div class="seg" style="margin-top:6px">` +
        `<button class="txt" data-dg="lh" title="Organiser en arbre, de gauche à ` +
        `droite">Arbre →</button>` +
        `<button class="txt" data-dg="lv" title="Organiser en arbre, de haut en ` +
        `bas">Arbre ↓</button></div>`) +
      (`<div class="seg" style="margin-top:6px">` +
        `<button class="txt" data-dg="mm" title="Organiser ce nœud et ses descendants en ` +
        `carte mentale (branches à droite et à gauche)">Carte mentale</button>` +
        `<button class="txt" data-dg="mmc" title="Une couleur par ` +
        `branche">Couleurs</button></div>`) +
      (`<div class="seg" style="margin-top:6px"><button class="txt ` +
        `${shared.autoGrow ? 'on' : ''}` +
        `" data-dg="auto" title="Réorganise le diagramme à chaque nœud ajouté (toujours ` +
        `actif dans une carte mentale)">Organisation auto : ` +
        `${shared.autoGrow ? 'oui' : 'non'}</button></div>`)
  }
  return h
}

function layerBlock(sel) {
  let h = ''
  if (layerInfo().list.length > 1) {
    const cl = new Set(sel.map((el) => layerOf(el).id))
    h +=
      `<h3>Calque</h3><select data-lys aria-label="Calque">` +
      (cl.size > 1 ? '<option value="">(plusieurs)</option>' : '') +
      [...layerInfo().list]
        .reverse()
        .map(
          (l) =>
            `<option value="${esc(l.id)}"` +
            `${cl.size === 1 && cl.has(l.id) ? ' selected' : ''}>${esc(l.name)}` +
            `</option>`,
        )
        .join('') +
      `</select>`
  }
  return h
}

function stickyBlock(sel, allLocked) {
  let h = ''
  if (sel.some((el) => el.type === 'sticky') && !allLocked) {
    const all = sel.filter((el) => el.type === 'sticky').every((el) => el.inf)
    h +=
      `<div class="seg fill" style="margin-top:8px"><button class="txt ${all ? 'on' : ''}` +
      `" data-act="stinfo" title="Afficher l'auteur et la date au bas du post-it">Auteur ` +
      `et date sur la note</button></div>`
    const tgs = new Set(sel.filter((el) => el.type === 'sticky').map((el) => safe(el).tg))
    h +=
      `<h3>Étiquette</h3><input data-tg maxlength="24" ` +
      `${tgs.size > 1 ? 'placeholder="(plusieurs)"' : ''} value="` +
      `${tgs.size === 1 ? esc([...tgs][0]) : ''}` +
      `" aria-label="Étiquette du post-it" list="tglist"><datalist id="tglist">` +
      `${[
        ...new Set(
          [...elements.values()]
            .filter((el) => el.type === 'sticky' && el.tg)
            .map((el) => String(el.tg).slice(0, 24)),
        ),
      ]
        .slice(0, 30)
        .map((t) => `<option value="${esc(t)}">`)
        .join('')}` +
      `</datalist>`
    if (sel.filter((el) => el.type === 'sticky').length > 1)
      h +=
        `<h3>Ranger les post-it</h3><select data-stby aria-label="Critère de tri">${[
          ['color', 'Par couleur'],
          ['author', 'Par auteur'],
          ['date', 'Par date de création'],
          ['tag', 'Par étiquette'],
        ]
          .map(
            ([v, t]) => `<option value="${v}"${shared.stBy === v ? ' selected' : ''}>${t}</option>`,
          )
          .join('')}</select>` +
        (`<div class="seg" style="margin-top:6px">` +
          `<button class="txt" data-act="stgrid" title="Aligner les post-it choisis dans ` +
          `une grille triée">Grille triée</button>` +
          `<button class="txt" data-act="stcols" title="Une colonne par groupe, avec un ` +
          `titre">En colonnes</button></div>`)
  }
  return h
}

function imageAltBlock(sel, allLocked) {
  let h = ''
  if (sel.length === 1 && sel[0].type === 'image' && !allLocked)
    h +=
      `<h3>Description (accessibilité)</h3><input data-alt maxlength="200" value="` +
      `${esc(safe(sel[0]).alt)}" aria-label="Description alternative de l'image">`
  return h
}

function frameLinkBlock(sel) {
  let h = ''
  if (sel.length === 1 && sel[0].type === 'frame')
    h +=
      `<div class="seg fill" style="margin-top:8px">` +
      `<button class="txt" data-act="framelink" title="Copier un lien qui ouvre le tableau ` +
      `directement sur ce cadre">${icon('link', 16)} Copier le lien de ce cadre</button>` +
      `</div>`
  return h
}

function authorBlock(sel, sample) {
  let h = ''
  if (sel.length === 1 && (sample.au || sample.ct)) {
    h +=
      `<p class="meta">Créé par <b>${esc(sample.au || '?')}</b>` +
      `${sample.ct ? ' · ' + esc(fmtDate(sample.ct)) : ''}`
    if (sample.mt && Math.abs(sample.mt - sample.ct) > 1500)
      h += `<br>Modifié par <b>${esc(sample.mb || '?')}</b> · ${esc(fmtDate(sample.mt))}`
    h += `</p>`
  }
  return h
}

function selectionBlocks(sel, allLocked, sample) {
  return (
    actionsBlock(sel, allLocked) +
    tableBlock(sel, allLocked) +
    commentBlock() +
    voteBlock() +
    styleCopyBlock(sel) +
    diagramBlock(sel, allLocked) +
    layerBlock(sel) +
    stickyBlock(sel, allLocked) +
    imageAltBlock(sel, allLocked) +
    frameLinkBlock(sel) +
    authorBlock(sel, sample)
  )
}

function renderProps(force = false) {
  const box = $('#props')
  const ae = document.activeElement
  if (!force && box.contains(ae) && ae.matches?.('input, select')) return
  if (shared.tool === 'eraser' && !shared.selection.size) {
    box.innerHTML = eraserPanel()
    box.hidden = false
    return
  }
  const types = propsTypes()
  if (!types.size) {
    box.hidden = true
    return
  }
  const c = propsContext(types)
  let h = c.allLocked ? lockedNote(c.sel) : styleTab(c)
  if (shared.selection.size) h += selectionBlocks(c.sel, c.allLocked, c.sample)
  const keep = box.scrollTop
  box.innerHTML = h
  box.scrollTop = keep
  box.hidden = false
}

function applyStyle(p, rerender = true) {
  const types = propsTypes()
  const touchesText = TKEYS.some((k) => k in p)
  if (shared.selection.size)
    doc.transact(() => {
      const moved = new Set()
      shared.selection.forEach((id) => {
        const el = elements.get(id)
        if (!el || isLk(el)) return
        const q = { ...p }
        if (!SHAPE_TYPES.has(el.type)) {
          delete q.fm
          delete q.fc
        }
        if (!STROKY.has(el.type)) {
          delete q.sw
          delete q.ds
          delete q.sh
          delete q.sd
        }
        if (!['pen', 'line', 'arrow'].includes(el.type)) delete q.lc
        if (!isSeg(el.type)) {
          delete q.ah
          delete q.cn
        }
        if (!BOXY.has(el.type)) delete q.lr
        if (!TEXTY.has(el.type)) for (const k of TKEYS) delete q[k]
        if (el.type === 'text') delete q.tc
        if (!Object.keys(q).length) return
        if (el.type === 'text' && FIT_KEYS.some((k) => k in q)) {
          q.h = fitH(safe({ ...el, ...q }))
          moved.add(id)
        }
        if (el.rt && el.rt.length) {
          const drop = { b: 'b', i: 'i', u: 'u', s: 'k', tc: 'c', th: 'h' }
          q.rt = el.rt
            .map((r) => {
              const n = { ...r }
              for (const [pk, rk] of Object.entries(drop)) if (pk in p) delete n[rk]
              return n
            })
            .filter((r) => Object.keys(r).length > 2)
        }
        patch(id, q)
      })
      if (moved.size) syncBound(moved)
    })
  if (p.color) for (const t of types) cur.colors[ckey(t)] = p.color
  if (p.sw) {
    if (types.has('highlighter')) cur.hlsw = p.sw
    if (types.has('brush')) cur.bsw = p.sw
    if ([...types].some((t) => t !== 'highlighter' && t !== 'brush')) cur.sw = p.sw
  }
  const exq = {}
  for (const k of EXKEYS) if (k in p) exq[k] = p[k]
  if (Object.keys(exq).length)
    for (const t of types) cur.ex[ckey(t)] = { ...cur.ex[ckey(t)], ...exq }
  saveDraw()
  if ([...types].some(isShapeT)) {
    if (p.fm) cur.fm = p.fm
    if ('fc' in p) cur.fc = p.fc
  }
  if (touchesText) {
    const q = {}
    for (const k of TKEYS) if (k in p) q[k] = p[k]
    for (const t of types) if (TEXTY.has(t)) cur.tx[ckey(t)] = { ...cur.tx[ckey(t)], ...q }
  }
  if (rerender) renderProps(true)
}

const roundPx = (v) => Math.round(clamp(v, 1, 40) * 10) / 10

function setDim(id, k, v) {
  const el = elements.get(id)
  if (!el || isLk(el) || !Number.isFinite(v)) return
  const e = safe(el)
  if (k === 'r') {
    if (isSeg(e.type)) return
    doc.transact(() => {
      patch(id, { rot: normAngle(v) })
      syncBound(new Set([id]))
    })
    return
  }
  if (!BOXY.has(e.type)) {
    const b = bbox(el)
    if (k === 'x') moveElements(new Map([[id, el]]), v - b.x, 0)
    else if (k === 'y') moveElements(new Map([[id, el]]), 0, v - b.y)
    return
  }
  let { x, y, w, h } = e
  const ratio = e.h > 0 ? e.w / e.h : 1
  let extra = {}
  if (k === 'x') x = v
  else if (k === 'y') y = v
  else {
    if (k === 'w') {
      w = Math.max(4, v)
      if (e.lr) h = Math.max(4, w / ratio)
    } else {
      h = Math.max(4, v)
      if (e.lr) w = Math.max(4, h * ratio)
    }
    if (e.type === 'text') {
      const need = measureH({ ...e, w })
      if (h < need) h = need
      extra = { hm: h > need + 1 }
    }
    w = Math.round(w * 10) / 10
    h = Math.round(h * 10) / 10
  }
  doc.transact(() => {
    patch(id, { x, y, w, h, ...extra })
    syncBound(new Set([id]))
  })
}

$('#props').addEventListener('pointerdown', () => undoManager.stopCapturing())

$('#props').addEventListener('mousedown', (e) => {
  if (editor && !e.target.closest('input, select, label')) e.preventDefault()
})

const tsel = () =>
  shared.selection.size
    ? safe(
        [...shared.selection].map((id) => elements.get(id)).find((el) => el && TEXTY.has(el.type)),
      )
    : null

function fillAutoClick(d) {
  const s = shared.selection.size
    ? safe(
        [...shared.selection]
          .map((id) => elements.get(id))
          .find((el) => el && SHAPE_TYPES.has(el.type)),
      )
    : null
  applyStyle({ fc: d.fauto === '1' ? null : s ? s.fc || s.color : cur.fc || cur.colors.shape })
}

function presetClick(d) {
  const s0 = tsel() || safe({ type: shared.tool === 'shape' ? 'rect' : shared.tool })
  applyStyle(
    d.preset === 'h1'
      ? { fs: 48, b: true, lh: 1.2 }
      : d.preset === 'h2'
        ? { fs: 32, b: true, lh: 1.25 }
        : { fs: tdef(s0.type).fs, b: false, lh: 1.3 },
  )
}

function diagramClick(d) {
  const one = [...shared.selection][0]
  if (d.dg === 'child') addChild(one)
  else if (d.dg === 'sib') addSibling(one)
  else if (d.dg === 'auto') {
    shared.autoGrow = !shared.autoGrow
    store.set('pb-autolayout', shared.autoGrow ? '1' : '0')
    renderProps(true)
  } else if (d.dg === 'mm' || d.dg === 'mmc') {
    const root = rootOf(one)
    if (!treeUnder(root).children.get(root)?.length)
      toast("Reliez d'abord des nœuds avec des flèches (ou ajoutez des enfants avec Inser)")
    else {
      undoManager.stopCapturing()
      if (d.dg === 'mm') {
        patch(root, { mm: true })
        mmLayout(root)
      }
      colorBranches(root)
    }
  } else autoLayout(d.dg === 'lh' ? 'h' : 'v')
}

function copyFrameLink() {
  const f = [...shared.selection][0]
  navigator.clipboard?.writeText(frameLink(f)).then(
    () => toast('Lien du cadre copié'),
    () => toast(frameLink(f)),
  )
}

$('#props').addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  undoManager.stopCapturing()
  const d = b.dataset
  if (d.tab) {
    shared.propsTab = d.tab
    renderProps(true)
  } else if (d.em) {
    cur.er.mode = d.em
    saveEraser()
    renderProps(true)
    renderOverlay()
  } else if (d.pf === 'clear') {
    if (!partialFormat('*', null)) toast("Sélectionnez du texte pendant l'édition")
  } else if (editorSel() && partialClick(d)) {
  } else if (d.tf) {
    const s =
      tsel() ||
      safe({
        type: shared.tool === 'shape' ? 'rect' : shared.tool,
        ...(cur.tx[ckey(shared.tool)] || {}),
      })
    applyStyle({ [d.tf]: !s[d.tf] })
  } else if (d.ta) applyStyle({ ta: d.ta })
  else if (d.va) applyStyle({ va: d.va })
  else if (d.tcolor) applyStyle({ tc: d.tcolor })
  else if (d.tcauto !== undefined) applyStyle({ tc: null })
  else if (d.ocolor) applyStyle({ toc: d.ocolor })
  else if (d.ocauto !== undefined) applyStyle({ toc: null })
  else if (d.hcolor) applyStyle({ th: d.hcolor })
  else if (d.hnone !== undefined) applyStyle({ th: null })
  else if (d.color) applyStyle({ color: d.color })
  else if (d.fm) applyStyle({ fm: d.fm })
  else if (d.fauto !== undefined) fillAutoClick(d)
  else if (d.fcolor) applyStyle({ fc: d.fcolor })
  else if (d.preset) presetClick(d)
  else if (d.list) {
    applyList(d.list)
    renderProps(true)
  } else if (d.ds) applyStyle({ ds: d.ds })
  else if (d.sh !== undefined) applyStyle({ sh: d.sh === '1' })
  else if (d.sd) applyStyle({ sd: +d.sd })
  else if (d.lc) applyStyle({ lc: d.lc })
  else if (d.ah) applyStyle({ ah: d.ah })
  else if (d.cn) applyStyle({ cn: d.cn })
  else if (d.lr !== undefined) {
    const el0 = elements.get([...shared.selection][0])
    if (el0) applyStyle({ lr: !el0.lr })
  } else if (d.favt) {
    toggleFav(d.favt)
    renderProps(true)
  } else if (d.rotby) rotateSelection(+d.rotby)
  else if (d.al) alignSelection(d.al)
  else if (d.dist) distributeSelection(d.dist)
  else if (d.act === 'exportsel') exportSelection()
  else if (d.act === 'cpstyle') copyStyle()
  else if (d.tb) {
    d.tb === 'csv' ? exportTableCsv() : tableOp(d.tb)
  } else if (d.act === 'pastestyle') pasteStyle(shared.selection)
  else if (d.act === 'painter') setPainter(!painter)
  else if (d.dg) diagramClick(d)
  else if (d.act === 'group') groupSelection()
  else if (d.act === 'ungroup') ungroupSelection()
  else if (d.act === 'comment') openComments()
  else if (d.act === 'vote') toggleVote()
  else if (d.act === 'stinfo') toggleStickyInfo()
  else if (d.act === 'stgrid') arrangeStickies('grid')
  else if (d.act === 'stcols') arrangeStickies('cols')
  else if (d.act === 'framelink') copyFrameLink()
  else if (d.act === 'fliph') flipSelection('h')
  else if (d.act === 'flipv') flipSelection('v')
  else if (d.act === 'lock') toggleFlag('lk')
  else if (d.act === 'hide') toggleFlag('hid')
  else if (d.act === 'dup') duplicate()
  else if (d.act === 'front') reorder(true)
  else if (d.act === 'back') reorder(false)
  else if (d.act === 'del') deleteSelection()
})

$('#props').addEventListener('input', (e) => {
  const t = e.target
  if (t.matches('[data-smr], [data-smn]')) {
    const v = parseFloat(t.value)
    if (!Number.isFinite(v) || v < 0 || v > 10) return
    cur.smooth = v
    store.set('pb-smooth', String(v))
    const o = t
      .closest('.swrow')
      .querySelector(t.type === 'range' ? 'input[type=number]' : 'input[type=range]')
    if (o) o.value = v
  } else if (t.matches('[data-err], [data-ern]')) {
    const v = parseFloat(t.value)
    if (!Number.isFinite(v) || v < 4 || v > 100) return
    cur.er.size = v
    const o = t
      .closest('.swrow')
      .querySelector(t.type === 'range' ? 'input[type=number]' : 'input[type=range]')
    if (o) o.value = v
    saveEraser()
    renderOverlay()
  } else if (t.matches('[data-dim]')) {
    const v = parseFloat(t.value)
    const k = t.dataset.dim
    if (Number.isFinite(v) && !((k === 'w' || k === 'h') && v < 10))
      setDim([...shared.selection][0], k, v)
  } else if (t.matches('[data-tg]')) {
    const ids = [...shared.selection].filter((i) => {
      const el = elements.get(i)
      return el && el.type === 'sticky' && !isLk(el)
    })
    doc.transact(() => ids.forEach((i) => patch(i, { tg: t.value.slice(0, 24) })))
  } else if (t.matches('[data-alt]')) {
    const i = [...shared.selection][0],
      el = elements.get(i)
    if (el && el.type === 'image' && !isLk(el)) patch(i, { alt: t.value.slice(0, 200) })
  } else if (t.matches('[data-tcustom]')) {
    if (!(editorSel() && partialFormat('c', t.value))) applyStyle({ tc: t.value }, false)
  } else if (t.matches('[data-ocustom]')) applyStyle({ toc: t.value }, false)
  else if (t.matches('[data-hcustom]')) {
    if (!(editorSel() && partialFormat('h', t.value))) applyStyle({ th: t.value }, false)
  } else if (
    t.matches(
      '[data-fsr], [data-fsn], [data-lhr], [data-lhn], [data-owr], [data-own], ' +
        '[data-opr], [data-opn]',
    )
  ) {
    const key = t.matches('[data-fsr], [data-fsn]')
      ? 'fs'
      : t.matches('[data-lhr], [data-lhn]')
        ? 'lh'
        : t.matches('[data-opr], [data-opn]')
          ? 'op'
          : 'to'
    const [min, max, k] =
      key === 'fs'
        ? [6, 200, 1]
        : key === 'lh'
          ? [0.8, 3, 10]
          : key === 'op'
            ? [5, 100, 1]
            : [0, 12, 2]
    const v = Math.round(parseFloat(t.value) * k) / k
    if (!Number.isFinite(v) || v < min || v > max) return
    applyStyle({ [key]: key === 'op' ? v / 100 : v }, false)
    const row = t.closest('.swrow')
    const other = row.querySelector(t.type === 'range' ? 'input[type=number]' : 'input[type=range]')
    if (other) other.value = v
    if (key === 'to') $('#props [data-ocwrap]').hidden = !(v > 0)
  } else if (t.matches('[data-custom]')) applyStyle({ color: t.value }, false)
  else if (t.matches('[data-fcustom]')) applyStyle({ fc: t.value }, false)
  else if (t.matches('[data-swr]')) {
    const v = roundPx(+t.value)
    applyStyle({ sw: v }, false)
    const n = $('#props [data-swn]')
    if (n) n.value = v
  } else if (t.matches('[data-swn]')) {
    const v = parseFloat(t.value)
    if (Number.isFinite(v) && v >= 1) {
      applyStyle({ sw: roundPx(v) }, false)
      const r = $('#props [data-swr]')
      if (r) r.value = roundPx(v)
    }
  }
})

$('#props').addEventListener('change', (e) => {
  const t = e.target
  if (t.matches('[data-swn]')) {
    const v = parseFloat(t.value)
    applyStyle({ sw: roundPx(Number.isFinite(v) ? v : cur.sw) })
  } else if (t.matches('[data-lys]')) {
    if (t.value) moveToLayer(shared.selection, t.value)
    renderProps(true)
  } else if (t.matches('[data-ffs]')) applyStyle({ ff: t.value })
  else if (t.matches('[data-dim]')) {
    const v = parseFloat(t.value)
    if (Number.isFinite(v)) setDim([...shared.selection][0], t.dataset.dim, v)
    renderProps(true)
  } else if (t.matches('[data-ern], [data-err]')) renderProps(true)
  else if (t.matches('[data-fsn], [data-lhn], [data-own], [data-opn]')) renderProps(true)
  else if (
    t.matches(
      '[data-custom], [data-fcustom], [data-swr], [data-tcustom], [data-ocustom], ' +
        '[data-hcustom], [data-fsr], [data-lhr], [data-owr], [data-opr]',
    )
  )
    renderProps(true)
})

$('#props').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('input[type=number]')) e.target.blur()
})

$('#props').addEventListener('change', (e) => {
  if (e.target.matches('[data-stby]')) shared.stBy = e.target.value
})

$('#props').addEventListener('focusin', (e) => {
  if (e.target.matches('input[type=number]')) setTimeout(() => e.target.select(), 0)
})

export { applyStyle, renderProps, seg, tsel }
