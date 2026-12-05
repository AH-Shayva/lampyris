import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  KINDS,
  SHAPES,
  UNIT,
  cylinderPath,
  defaultSize,
  polyAnchors,
  polyPts,
  shapeDef,
} from '../../src/shapes.js'

test('chaque forme du catalogue est connue, sans doublon d’identifiant', () => {
  const ids = SHAPES.map((s) => s.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const s of SHAPES.filter((x) => x.type === 'poly')) assert.ok(KINDS.has(s.k), s.id)
})

test('les points de chaque polygone sont dans le carré unité', () => {
  for (const [nom, pts] of Object.entries(UNIT)) {
    assert.ok(pts.length >= 3, nom)
    for (const [x, y] of pts) assert.ok(x >= 0 && x <= 1 && y >= 0 && y <= 1, `${nom} (${x}, ${y})`)
  }
})

test('aucun polygone n’a deux sommets consécutifs identiques', () => {
  for (const [nom, pts] of Object.entries(UNIT)) {
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length]
      assert.ok(p[0] !== q[0] || p[1] !== q[1], `${nom} : sommet ${i} en double`)
    })
  }
})

test('shapeDef : repli sur le rectangle quand l’identifiant est inconnu', () => {
  assert.equal(shapeDef('hexagon').id, 'hexagon')
  assert.equal(shapeDef('nimporte').id, 'rect')
  assert.equal(shapeDef(null).id, 'rect')
})

test('polyPts : mise à l’échelle et position', () => {
  assert.deepEqual(polyPts({ k: 'diamond', x: 10, y: 20, w: 100, h: 50 }), [
    [60, 20],
    [110, 45],
    [60, 70],
    [10, 45],
  ])
})

test('polyPts : le miroir horizontal retourne les abscisses', () => {
  const pts = polyPts({ k: 'rtriangle', x: 0, y: 0, w: 10, h: 10, fx: true })
  assert.deepEqual(pts, [
    [10, 0],
    [0, 10],
    [10, 10],
  ])
})

test('polyPts : forme inconnue = triangle', () => {
  assert.deepEqual(
    polyPts({ k: 'inconnue', x: 0, y: 0, w: 2, h: 2 }),
    polyPts({ k: 'triangle', x: 0, y: 0, w: 2, h: 2 }),
  )
})

test('cylinderPath : chemin SVG fermé avec la hauteur des ellipses bornée', () => {
  const d = cylinderPath({ x: 0, y: 0, w: 100, h: 100 })
  assert.match(d, /^M0 16A50 16 0 0 1 100 16V84A50 16 0 0 1 0 84Z/)
  assert.match(cylinderPath({ x: 0, y: 0, w: 8, h: 100 }), /A4 2 /)
})

test('defaultSize renvoie une taille strictement positive pour chaque forme', () => {
  for (const s of SHAPES) {
    const [w, h] = defaultSize({ k: s.k })
    assert.ok(w > 0 && h > 0, s.id)
  }
})

test('polyAnchors : huit ancres, toutes dans la boîte de la forme', () => {
  for (const k of Object.keys(UNIT)) {
    const anchors = polyAnchors({ k, x: 0, y: 0, w: 100, h: 60 })
    assert.equal(anchors.length, 8, k)
    for (const [x, y] of anchors) {
      assert.ok(x >= -1e-9 && x <= 100 + 1e-9 && y >= -1e-9 && y <= 60 + 1e-9, `${k} (${x}, ${y})`)
    }
  }
})
