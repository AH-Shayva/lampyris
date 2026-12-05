import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BOXY,
  FONTS,
  SHAPE_TYPES,
  TYPES,
  bind,
  clamp,
  cleanCells,
  cleanPw,
  cleanRuns,
  cssColor,
  isSeg,
  normAngle,
  num,
  okSrc,
  sanitize,
  COORD_MAX,
  tableDims,
  tdef,
} from '../../src/lib/model.js'

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

test('num ne laisse passer que les nombres finis', () => {
  assert.equal(num(3), 3)
  assert.equal(num(-0.5), -0.5)
  for (const v of ['3', NaN, Infinity, -Infinity, null, undefined, {}, []]) assert.equal(num(v), 0)
  assert.equal(num('x', 7), 7)
})

test('clamp borne dans les deux sens', () => {
  assert.equal(clamp(5, 0, 10), 5)
  assert.equal(clamp(-5, 0, 10), 0)
  assert.equal(clamp(50, 0, 10), 10)
})

test('cssColor refuse tout ce qui n’est pas #rrggbb', () => {
  assert.equal(cssColor('#A1b2C3'), '#A1b2C3')
  for (const v of [
    'red',
    '#fff',
    '#12345g',
    'url(javascript:1)',
    '#123456;x',
    '',
    undefined,
    null,
  ]) {
    assert.equal(cssColor(v), '#000000')
  }
})

test('isSeg : lignes et flèches seulement', () => {
  assert.ok(isSeg('line') && isSeg('arrow'))
  assert.ok(!isSeg('rect') && !isSeg('pen') && !isSeg(undefined))
})

test('normAngle ramène dans [-180, 180) avec une décimale', () => {
  assert.equal(normAngle(0), 0)
  assert.equal(normAngle(90), 90)
  assert.equal(normAngle(270), -90)
  assert.equal(normAngle(360), 0)
  assert.equal(normAngle(-181), 179)
  assert.equal(normAngle(180), -180)
  assert.equal(normAngle(12.34), 12.3)
})

test('okSrc accepte les images en base64 et rien d’autre', () => {
  assert.equal(okSrc(PNG), true)
  assert.equal(okSrc('data:image/svg+xml;base64,PHN2Zz4='), false)
  assert.equal(okSrc('data:text/html;base64,PGgxPg=='), false)
  assert.equal(okSrc('https://exemple.org/a.png'), false)
  assert.equal(okSrc('javascript:alert(1)'), false)
  assert.equal(okSrc(42), false)
  assert.equal(okSrc(undefined), false)
})

test('okSrc refuse une image trop grosse', () => {
  assert.equal(okSrc('data:image/png;base64,' + 'A'.repeat(600001)), false)
})

test('okSrc répond de la même façon au second appel (cache)', () => {
  assert.equal(okSrc(PNG), okSrc(PNG))
  assert.equal(okSrc('data:image/png;base64,@@'), okSrc('data:image/png;base64,@@'))
})

test('cleanRuns : ignore ce qui est invalide, borne et ordonne', () => {
  const runs = [
    { s: 0, e: 3, b: true },
    { s: 2, e: 5, i: true },
    { s: 'x', e: 4, b: true },
    { s: 4, e: 99, c: '#ff0000' },
    { s: 1, e: 2 },
    null,
  ]
  assert.deepEqual(cleanRuns(runs, 8), [
    { s: 0, e: 3, b: true },
    { s: 3, e: 5, i: true },
    { s: 5, e: 8, c: '#ff0000' },
  ])
})

test('cleanRuns : couleur invalide retirée, texte vide ou liste absente', () => {
  assert.deepEqual(cleanRuns([{ s: 0, e: 2, c: 'red' }], 5), [])
  assert.deepEqual(cleanRuns([{ s: 0, e: 2, b: true }], 0), [])
  assert.deepEqual(cleanRuns('pas une liste', 5), [])
})

test('cleanRuns : au plus 200 plages lues', () => {
  const many = Array.from({ length: 500 }, (_, i) => ({ s: i, e: i + 1, b: true }))
  assert.ok(cleanRuns(many, 1000).length <= 200)
})

test('cleanPw : une épaisseur par point, bornée', () => {
  assert.deepEqual(cleanPw([1, 2], [0, 0, 1, 1]), [1, 2])
  assert.deepEqual(cleanPw([0, 1000, 'x'], [0, 0, 1, 1, 2, 2]), [0.1, 80, 1])
  assert.deepEqual(cleanPw([1], [0, 0, 1, 1]), [])
  assert.deepEqual(cleanPw(null, [0, 0]), [])
})

test('tableDims borne lignes (1-30) et colonnes (1-12)', () => {
  assert.deepEqual(tableDims({ rows: 3, cols: 4 }), [3, 4])
  assert.deepEqual(tableDims({ rows: 1000, cols: 1000 }), [30, 12])
  assert.deepEqual(tableDims({ rows: -5, cols: 0 }), [1, 1])
  assert.deepEqual(tableDims({}), [3, 3])
})

test('cleanCells : toujours r × c chaînes, tronquées à 300 caractères', () => {
  const out = cleanCells(['a', 5, 'b'.repeat(500)], [2, 2])
  assert.equal(out.length, 4)
  assert.deepEqual([out[0], out[1], out[3]], ['a', '', ''])
  assert.equal(out[2].length, 300)
  assert.deepEqual(cleanCells(undefined, [1, 2]), ['', ''])
})

test('bind : identifiant texte et point d’accroche entre 0 et 7', () => {
  assert.deepEqual(bind({ id: 'abc', i: 3 }), { id: 'abc', i: 3 })
  for (const v of [
    null,
    {},
    { id: 1, i: 0 },
    { id: 'a', i: 8 },
    { id: 'a', i: -1 },
    { id: 'a', i: 1.5 },
  ]) {
    assert.equal(bind(v), null)
  }
})

test('tdef : valeurs par défaut selon le type', () => {
  assert.deepEqual(tdef('text'), { fs: 24, ta: 'left', va: 'top' })
  assert.deepEqual(tdef('sticky'), { fs: 18, ta: 'left', va: 'top' })
  assert.deepEqual(tdef('arrow'), { fs: 16, ta: 'center', va: 'middle' })
  assert.deepEqual(tdef('rect'), { fs: 18, ta: 'center', va: 'middle' })
})

test('les ensembles de types sont cohérents', () => {
  for (const t of BOXY) assert.ok(TYPES.has(t), `${t} devrait être un type connu`)
  for (const t of SHAPE_TYPES) assert.ok(TYPES.has(t), `${t} devrait être un type connu`)
  for (const t of ['line', 'arrow', 'pen']) assert.ok(TYPES.has(t) && !BOXY.has(t))
  for (const f of Object.values(FONTS)) assert.ok(f.label && f.css)
})

test('sanitize : un élément vide devient un élément complet et valide', () => {
  const e = sanitize(undefined)
  assert.equal(e.x, 0)
  assert.equal(e.color, '#000000')
  assert.equal(e.ff, 'sans')
  assert.equal(e.fm, 'transparent')
  assert.deepEqual(e.points, [])
})

test('sanitize : couleurs, nombres et énumérations hors norme sont remplacés', () => {
  const e = sanitize({
    type: 'rect',
    x: 'abc',
    w: -50,
    color: 'url(javascript:1)',
    sw: 9999,
    ff: 'inconnue',
    ta: 'diagonal',
    ds: 'zigzag',
    cn: 'spirale',
    k: 'inconnue',
    fc: 'rouge',
  })
  assert.equal(e.x, 0)
  assert.equal(e.w, 0)
  assert.equal(e.color, '#000000')
  assert.equal(e.sw, 40)
  assert.equal(e.ff, 'sans')
  assert.equal(e.ta, 'center')
  assert.equal(e.ds, 'solid')
  assert.equal(e.cn, 'straight')
  assert.equal(e.k, 'triangle')
  assert.equal(e.fc, null)
})

test('sanitize : texte tronqué à 4000 caractères, champs texte bornés', () => {
  const e = sanitize({
    type: 'sticky',
    text: 'x'.repeat(10000),
    tg: 'y'.repeat(100),
    ly: 'z'.repeat(50),
  })
  assert.equal(e.text.length, 4000)
  assert.equal(e.tg.length, 24)
  assert.equal(e.ly.length, 20)
})

test('sanitize : l’image n’est gardée que si c’est un type image avec une source valide', () => {
  assert.equal(sanitize({ type: 'image', src: PNG }).src, PNG)
  assert.equal(sanitize({ type: 'image', src: 'https://exemple.org/x.png' }).src, '')
  assert.equal(sanitize({ type: 'rect', src: PNG }).src, '')
})

test('sanitize : ancien remplissage booléen (fill: false) devient « aucun »', () => {
  assert.equal(sanitize({ type: 'rect', fill: false }).fm, 'none')
  assert.equal(sanitize({ type: 'rect', fm: 'opaque' }).fm, 'opaque')
})

test('sanitize : flèche avec pointe par défaut, ligne sans pointe', () => {
  assert.equal(sanitize({ type: 'arrow' }).ah, 'end')
  assert.equal(sanitize({ type: 'line' }).ah, 'none')
})

test('sanitize : tableau aux dimensions bornées, autres types sans cellules', () => {
  const t = sanitize({ type: 'table', rows: 500, cols: 500, cells: ['a'] })
  assert.equal(t.rows, 30)
  assert.equal(t.cols, 12)
  assert.equal(t.cells.length, 360)
  assert.deepEqual(sanitize({ type: 'rect', rows: 5 }).cells, [])
})

test('sanitize : trait à main levée, épaisseurs alignées sur les points', () => {
  const p = sanitize({ type: 'pen', points: [0, 0, 1, 1, 'x', 2], pw: [1, 2, 3] })
  assert.deepEqual(p.points, [0, 0, 1, 1, 0, 2])
  assert.deepEqual(p.pw, [1, 2, 3])
  assert.deepEqual(sanitize({ type: 'pen', points: [0, 0, 1, 1], pw: [1] }).pw, [])
})

test('sanitize : rotation ignorée pour les segments et les cadres', () => {
  assert.equal(sanitize({ type: 'line', rot: 45 }).rot, 0)
  assert.equal(sanitize({ type: 'frame', rot: 45 }).rot, 0)
  assert.equal(sanitize({ type: 'rect', rot: 45 }).rot, 45)
})

test('sanitize : verrou et masquage viennent des arguments', () => {
  const e = sanitize({ type: 'rect', lk: false }, true, true)
  assert.equal(e.lk, true)
  assert.equal(e.hid, true)
  assert.equal(sanitize({ type: 'rect' }).lk, false)
})

test('sanitize est idempotent', () => {
  const brut = {
    type: 'sticky',
    x: 10.5,
    y: 'a',
    w: 100,
    text: 'Bonjour',
    rt: [{ s: 0, e: 3, b: true }],
    color: '#ffd966',
    b1: { id: 'x', i: 2 },
  }
  const une = sanitize(brut)
  assert.deepEqual(sanitize(une), une)
})

test('sanitize ne modifie pas l’objet reçu', () => {
  const brut = { type: 'rect', x: 'a', text: 'x'.repeat(5000) }
  const copie = structuredClone(brut)
  sanitize(brut)
  assert.deepEqual(brut, copie)
})

test('sanitize : positions et tailles démesurées sont ramenées à la limite', () => {
  const e = sanitize({ type: 'rect', x: 1e308, y: -1e308, w: 1e308, h: 5e9, x2: 1e30, y2: -1e30 })
  assert.equal(e.x, COORD_MAX)
  assert.equal(e.y, -COORD_MAX)
  assert.equal(e.w, COORD_MAX)
  assert.equal(e.h, COORD_MAX)
  assert.equal(e.x2, COORD_MAX)
  assert.equal(e.y2, -COORD_MAX)
})

test('sanitize : les valeurs normales ne sont pas touchées par les limites', () => {
  const e = sanitize({ type: 'rect', x: -250.5, y: 4000, w: 1200, h: 0.5 })
  assert.deepEqual([e.x, e.y, e.w, e.h], [-250.5, 4000, 1200, 0.5])
})

test('sanitize : les points d’un tracé et le z sont bornés', () => {
  const e = sanitize({ type: 'pen', points: [0, 1e308, -1e308, 5, 12], z: 1e300 })
  assert.deepEqual(e.points, [0, COORD_MAX, -COORD_MAX, 5, 12])
  assert.equal(e.z, 1e9)
})
