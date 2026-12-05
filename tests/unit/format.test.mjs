import { test } from 'node:test'
import assert from 'node:assert/strict'
import { baseName, fmtClock, frameName, isSaveFormat, jsonText } from '../../src/lib/format.js'

test('fmtClock : minutes et secondes', () => {
  assert.equal(fmtClock(0), '00:00')
  assert.equal(fmtClock(1000), '00:01')
  assert.equal(fmtClock(59999), '00:59')
  assert.equal(fmtClock(60000), '01:00')
  assert.equal(fmtClock(5 * 60000 + 7000), '05:07')
})

test('fmtClock : au-delà d’une heure', () => {
  assert.equal(fmtClock(3600000), '1:00:00')
  assert.equal(fmtClock(3600000 + 61000), '1:01:01')
})

test('baseName : nom de fichier sûr, borné, avec valeur par défaut', () => {
  assert.equal(baseName(''), 'lampyris')
  assert.equal(baseName('   '), 'lampyris')
  assert.equal(baseName('Réunion / équipe : bilan'), 'R_union_quipe_bilan')
  assert.equal(baseName('a'.repeat(100)).length, 40)
  assert.ok(!/[\\/:*?"<>|\s]/.test(baseName('a b/c\\d:e*f?g"h<i>j|k')))
})

test('frameName : première ligne, caractères sûrs, valeur par défaut', () => {
  assert.equal(frameName({}), 'cadre')
  assert.equal(frameName({ text: 'Idées\nsuite' }), 'Id_es')
  assert.equal(frameName({ text: 'x'.repeat(80) }).length, 30)
  assert.equal(frameName({ text: '???' }), '_')
})

test('isSaveFormat : nouveau nom et ancien nom acceptés', () => {
  assert.equal(isSaveFormat('lampyris'), true)
  assert.equal(isSaveFormat('peerboard'), true)
  assert.equal(isSaveFormat('autre'), false)
  assert.equal(isSaveFormat(undefined), false)
})

test('jsonText produit un JSON valide, un élément par ligne', () => {
  const head = { format: 'lampyris', version: 1, title: 'T "q"' }
  const items = [
    { id: 'a', type: 'rect', x: 1 },
    { id: 'b', type: 'text', text: 'é\nx' },
  ]
  const t = jsonText(head, items)
  assert.deepEqual(JSON.parse(t), { ...head, elements: items })
  assert.equal(t.split('\n').filter((l) => l.startsWith('{"id"')).length, 2)
})

test('jsonText sans élément reste valide', () => {
  assert.deepEqual(JSON.parse(jsonText({ format: 'lampyris' }, [])).elements, [])
})
