import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as Y from 'yjs'
import { fnv } from '../../src/lib/snapshot.js'
import { sanitize } from '../../src/lib/model.js'

const sync = (a, b) => {
  Y.applyUpdate(b, Y.encodeStateAsUpdate(a))
  Y.applyUpdate(a, Y.encodeStateAsUpdate(b))
}
const empreinte = (doc) =>
  fnv(
    JSON.stringify(
      [...doc.getMap('elements')]
        .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))
        .map(([id, el]) => ({ id, ...el })),
    ),
  )

test('deux participants hors ligne puis synchronisés obtiennent le même tableau', () => {
  const a = new Y.Doc()
  const b = new Y.Doc()
  a.getMap('elements').set('r1', { type: 'rect', x: 0, y: 0, w: 10, h: 10 })
  b.getMap('elements').set('t1', { type: 'text', x: 5, y: 5, text: 'bonjour' })
  sync(a, b)
  assert.equal(a.getMap('elements').size, 2)
  assert.equal(empreinte(a), empreinte(b))
})

test('modifications concurrentes du même élément : même résultat chez tous', () => {
  const a = new Y.Doc()
  const b = new Y.Doc()
  a.getMap('elements').set('r1', { type: 'rect', x: 0, y: 0, w: 10, h: 10 })
  sync(a, b)
  a.getMap('elements').set('r1', { type: 'rect', x: 50, y: 0, w: 10, h: 10 })
  b.getMap('elements').set('r1', { type: 'rect', x: 0, y: 70, w: 10, h: 10 })
  sync(a, b)
  assert.deepEqual(a.getMap('elements').get('r1'), b.getMap('elements').get('r1'))
  assert.equal(empreinte(a), empreinte(b))
})

test('une suppression et une modification concurrentes convergent', () => {
  const a = new Y.Doc()
  const b = new Y.Doc()
  a.getMap('elements').set('r1', { type: 'rect', x: 0 })
  sync(a, b)
  a.getMap('elements').delete('r1')
  b.getMap('elements').set('r1', { type: 'rect', x: 9 })
  sync(a, b)
  assert.equal(empreinte(a), empreinte(b))
})

test('l’ordre de réception des mises à jour n’a pas d’importance', () => {
  const sources = [new Y.Doc(), new Y.Doc(), new Y.Doc()]
  sources.forEach((d, i) => d.getMap('elements').set(`e${i}`, { type: 'rect', x: i }))
  const maj = sources.map((d) => Y.encodeStateAsUpdate(d))
  const un = new Y.Doc()
  const deux = new Y.Doc()
  maj.forEach((u) => Y.applyUpdate(un, u))
  ;[...maj].reverse().forEach((u) => Y.applyUpdate(deux, u))
  assert.equal(empreinte(un), empreinte(deux))
})

test('un élément envoyé par un pair malveillant est assaini avant affichage', () => {
  const a = new Y.Doc()
  const b = new Y.Doc()
  a.getMap('elements').set('x', {
    type: 'image',
    src: 'javascript:alert(1)',
    color: 'url(javascript:1)',
    text: '<img src=x onerror=alert(1)>',
    w: 1e308,
  })
  sync(a, b)
  const e = sanitize(b.getMap('elements').get('x'))
  assert.equal(e.src, '')
  assert.equal(e.color, '#000000')
  assert.equal(e.text, '<img src=x onerror=alert(1)>')
})

test('l’annulation ne défait que les modifications du participant', () => {
  const a = new Y.Doc()
  const b = new Y.Doc()
  const ea = a.getMap('elements')
  const undo = new Y.UndoManager(ea, { trackedOrigins: new Set(['moi']) })
  a.transact(() => ea.set('a1', { type: 'rect' }), 'moi')
  b.getMap('elements').set('b1', { type: 'text' })
  sync(a, b)
  undo.undo()
  sync(a, b)
  assert.deepEqual([...b.getMap('elements').keys()], ['b1'])
})
