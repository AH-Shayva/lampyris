import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  abox,
  bbox,
  centerOf,
  hits,
  rotPt,
  rotatedCopy,
  shifted,
  snap45,
  union,
} from '../../src/lib/geometry.js'

const près = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`)

test('bbox d’un rectangle', () => {
  assert.deepEqual(bbox({ type: 'rect', x: 10, y: 20, w: 30, h: 40 }), {
    x: 10,
    y: 20,
    w: 30,
    h: 40,
  })
})

test('bbox d’un segment, quel que soit le sens', () => {
  const b = { x: 10, y: 5, w: 20, h: 15 }
  assert.deepEqual(bbox({ type: 'line', x: 30, y: 20, x2: 10, y2: 5 }), b)
  assert.deepEqual(bbox({ type: 'arrow', x: 10, y: 5, x2: 30, y2: 20 }), b)
})

test('bbox d’un trait à main levée : points relatifs à (x, y)', () => {
  const b = bbox({ type: 'pen', x: 100, y: 100, points: [0, 0, 10, 5, -4, 20] })
  assert.deepEqual(b, { x: 96, y: 100, w: 14, h: 20 })
})

test('bbox d’un trait sans point : boîte nulle à l’origine du trait', () => {
  assert.deepEqual(bbox({ type: 'pen', x: 7, y: 8, points: [] }), { x: 7, y: 8, w: 0, h: 0 })
})

test('bbox tolère les valeurs invalides', () => {
  assert.deepEqual(bbox({ type: 'rect', x: 'a', y: NaN, w: -4, h: null }), {
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  })
})

test('abox sans rotation égale bbox', () => {
  const e = { type: 'rect', x: 0, y: 0, w: 100, h: 50 }
  assert.deepEqual(abox(e), bbox(e))
})

test('abox : un quart de tour échange largeur et hauteur autour du centre', () => {
  const a = abox({ type: 'rect', x: 0, y: 0, w: 100, h: 50, rot: 90 })
  près(a.w, 50)
  près(a.h, 100)
  près(a.x + a.w / 2, 50)
  près(a.y + a.h / 2, 25)
})

test('abox : 45° d’un carré donne la diagonale', () => {
  const a = abox({ type: 'rect', x: 0, y: 0, w: 100, h: 100, rot: 45 })
  près(a.w, 100 * Math.SQRT2)
  près(a.h, 100 * Math.SQRT2)
})

test('rotPt : quart de tour, demi-tour, centre immobile', () => {
  const q = rotPt(10, 0, 0, 0, 90)
  près(q.x, 0)
  près(q.y, 10)
  const d = rotPt(10, 0, 0, 0, 180)
  près(d.x, -10)
  près(d.y, 0)
  assert.deepEqual(rotPt(5, 5, 5, 5, 123), { x: 5, y: 5 })
})

test('centerOf', () => {
  assert.deepEqual(centerOf({ x: 10, y: 20, w: 30, h: 40 }), { x: 25, y: 40 })
})

test('union : boîte englobante de plusieurs boîtes', () => {
  assert.deepEqual(
    union([
      { x: 0, y: 0, w: 10, h: 10 },
      { x: 20, y: -5, w: 5, h: 5 },
    ]),
    { x: 0, y: -5, w: 25, h: 15 },
  )
})

test('hits : chevauchement, contact par le bord, éloignement', () => {
  const a = { x: 0, y: 0, w: 10, h: 10 }
  assert.ok(hits(a, { x: 5, y: 5, w: 10, h: 10 }))
  assert.ok(hits(a, { x: 10, y: 0, w: 5, h: 5 }))
  assert.ok(!hits(a, { x: 11, y: 0, w: 5, h: 5 }))
  assert.ok(!hits(a, { x: 0, y: -20, w: 5, h: 5 }))
})

test('shifted déplace les deux extrémités d’un segment', () => {
  assert.deepEqual(shifted({ type: 'line', x: 1, y: 2, x2: 3, y2: 4 }, 10, 20), {
    type: 'line',
    x: 11,
    y: 22,
    x2: 13,
    y2: 24,
  })
  assert.deepEqual(shifted({ type: 'rect', x: 1, y: 2 }, -1, -2), { type: 'rect', x: 0, y: 0 })
})

test('rotatedCopy : un rectangle tourne sur place autour de son centre', () => {
  const o = { type: 'rect', x: 0, y: 0, w: 100, h: 50, rot: 0 }
  const r = rotatedCopy(o, 90, { x: 50, y: 25 })
  assert.equal(r.rot, 90)
  près(r.x, 0)
  près(r.y, 0)
})

test('rotatedCopy : un rectangle tourne autour d’un pivot extérieur', () => {
  const o = { type: 'rect', x: 100, y: 0, w: 20, h: 20, rot: 0 }
  const r = rotatedCopy(o, 90, { x: 0, y: 0 })
  assert.equal(r.rot, 90)
  const c = centerOf(bbox(r))
  près(c.x, -10)
  près(c.y, 110)
})

test('rotatedCopy : un segment tourne ses deux extrémités, sans angle propre', () => {
  const r = rotatedCopy({ type: 'line', x: 10, y: 0, x2: 20, y2: 0 }, 90, { x: 0, y: 0 })
  près(r.x, 0)
  près(r.y, 10)
  près(r.x2, 0)
  près(r.y2, 20)
  assert.equal(r.rot, undefined)
})

test('snap45 : inactif ou aimanté sur les angles de 45°', () => {
  const p = { x: 10, y: 3 }
  assert.equal(snap45(0, 0, p, false), p)
  const a = snap45(0, 0, p, true)
  près(a.y, 0, 1e-9)
  près(a.x, Math.hypot(10, 3))
  const b = snap45(0, 0, { x: 10, y: 9 }, true)
  près(b.x, b.y)
})
