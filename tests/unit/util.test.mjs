import { test } from 'node:test'
import assert from 'node:assert/strict'
import { esc, rnd, store } from '../../src/util.js'

test('esc échappe les caractères HTML dangereux', () => {
  assert.equal(esc('<img src=x onerror="a()">'), '&lt;img src=x onerror=&quot;a()&quot;&gt;')
  assert.equal(esc('a & b'), 'a &amp; b')
})

test('esc accepte null, undefined et les nombres', () => {
  assert.equal(esc(null), '')
  assert.equal(esc(undefined), '')
  assert.equal(esc(42), '42')
})

test('esc ne double pas un échappement déjà fait par un autre appel', () => {
  assert.equal(esc(esc('<')), '&amp;lt;')
})

test('rnd renvoie la longueur demandée, en minuscules et chiffres', () => {
  for (const n of [1, 12, 20]) assert.match(rnd(n), new RegExp(`^[a-z0-9]{${n}}$`))
})

test('rnd ne renvoie pas deux fois la même valeur', () => {
  const seen = new Set(Array.from({ length: 200 }, () => rnd(12)))
  assert.equal(seen.size, 200)
})

test('store garde les valeurs en mémoire quand localStorage est absent', () => {
  store.set('test-k', 'v')
  assert.equal(store.get('test-k'), 'v')
  store.del('test-k')
  assert.equal(store.get('test-k'), null)
})
