import { test } from 'node:test'
import assert from 'node:assert/strict'
import { diffMaps, fnv, parseSnap, stripT } from '../../src/lib/snapshot.js'

test('fnv : valeurs de référence FNV-1a 32 bits', () => {
  assert.equal(fnv(''), '811c9dc5')
  assert.equal(fnv('a'), 'e40c292c')
  assert.equal(fnv('foobar'), 'bf9cf968')
})

test('fnv : toujours 8 caractères hexadécimaux', () => {
  for (const s of ['', 'x', 'é', 'long '.repeat(1000)]) assert.match(fnv(s), /^[0-9a-f]{8}$/)
})

test('fnv : une modification d’un caractère change l’empreinte', () => {
  assert.notEqual(fnv('{"a":1}'), fnv('{"a":2}'))
})

const snap = (items) => {
  const d = JSON.stringify(items)
  return { d, h: fnv(d) }
}

test('parseSnap : lit une sauvegarde valide en Map identifiant → élément', () => {
  const m = parseSnap(
    snap([
      { id: 'a', type: 'rect', x: 1 },
      { id: 'b', type: 'text' },
    ]),
  )
  assert.deepEqual([...m.keys()], ['a', 'b'])
  assert.deepEqual(m.get('a'), { type: 'rect', x: 1 })
})

test('parseSnap : empreinte fausse, absente ou JSON cassé', () => {
  assert.equal(parseSnap(null), null)
  assert.equal(parseSnap({ d: '[]', h: '00000000' }), null)
  const faux = '{pas du json'
  assert.equal(parseSnap({ d: faux, h: fnv(faux) }), null)
  assert.equal(parseSnap({ d: '{}', h: fnv('{}') }), null)
})

test('parseSnap : écarte les éléments sans identifiant ou de type inconnu', () => {
  const m = parseSnap(
    snap([
      { id: 'a', type: 'rect' },
      { type: 'rect' },
      { id: 'c', type: 'inconnu' },
      null,
      { id: 5, type: 'rect' },
    ]),
  )
  assert.deepEqual([...m.keys()], ['a'])
})

test('stripT ignore les dates de modification', () => {
  assert.equal(stripT({ a: 1, mt: 5, mb: 'x' }), stripT({ a: 1, mt: 99 }))
  assert.notEqual(stripT({ a: 1 }), stripT({ a: 2 }))
})

test('diffMaps : ajoutés, supprimés et modifiés', () => {
  const a = new Map([
    ['1', { x: 1 }],
    ['2', { x: 2 }],
    ['3', { x: 3 }],
  ])
  const b = new Map([
    ['1', { x: 1 }],
    ['2', { x: 20 }],
    ['4', { x: 4 }],
  ])
  assert.deepEqual(diffMaps(a, b), { added: ['4'], removed: ['3'], changed: ['2'] })
})

test('diffMaps : un simple changement de date n’est pas une modification', () => {
  const a = new Map([['1', { x: 1, mt: 1 }]])
  const b = new Map([['1', { x: 1, mt: 2 }]])
  assert.deepEqual(diffMaps(a, b), { added: [], removed: [], changed: [] })
})

test('diffMaps : deux Map identiques ou vides', () => {
  assert.deepEqual(diffMaps(new Map(), new Map()), { added: [], removed: [], changed: [] })
})
