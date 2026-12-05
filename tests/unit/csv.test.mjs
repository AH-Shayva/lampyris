import { test } from 'node:test'
import assert from 'node:assert/strict'
import { csvOf, parseCsv } from '../../src/lib/csv.js'

test('parseCsv : séparateur point-virgule (Excel français)', () => {
  assert.deepEqual(parseCsv('a;b;c\n1;2;3'), [
    ['a', 'b', 'c'],
    ['1', '2', '3'],
  ])
})

test('parseCsv : virgule et tabulation détectées', () => {
  assert.deepEqual(parseCsv('a,b\n1,2'), [
    ['a', 'b'],
    ['1', '2'],
  ])
  assert.deepEqual(parseCsv('a\tb\n1\t2'), [
    ['a', 'b'],
    ['1', '2'],
  ])
})

test('parseCsv : guillemets, séparateur et guillemets doublés dans une cellule', () => {
  assert.deepEqual(parseCsv('"a;b";"il dit ""oui"""\n1;2'), [
    ['a;b', 'il dit "oui"'],
    ['1', '2'],
  ])
})

test('parseCsv : saut de ligne dans une cellule entre guillemets', () => {
  assert.deepEqual(parseCsv('"ligne 1\nligne 2";x\n1;2'), [
    ['ligne 1\nligne 2', 'x'],
    ['1', '2'],
  ])
})

test('parseCsv : BOM ignoré, fins de ligne Windows, lignes vides retirées', () => {
  assert.deepEqual(parseCsv('﻿a;b\r\n\r\n1;2\r\n'), [
    ['a', 'b'],
    ['1', '2'],
  ])
})

test('parseCsv : dernière ligne sans saut de ligne, cellules vides conservées', () => {
  assert.deepEqual(parseCsv('a;;c'), [['a', '', 'c']])
})

test('parseCsv : le séparateur est choisi hors guillemets', () => {
  assert.deepEqual(parseCsv('"a,b,c,d";x\n1;2'), [
    ['a,b,c,d', 'x'],
    ['1', '2'],
  ])
})

test('parseCsv : texte vide', () => {
  assert.deepEqual(parseCsv(''), [])
  assert.deepEqual(parseCsv('\n\n  \n'), [])
})

test('csvOf : BOM, séparateur point-virgule, fins de ligne Windows', () => {
  const t = csvOf({ rows: 2, cols: 2, cells: ['a', 'b', 'c', 'd'] })
  assert.equal(t, '﻿a;b\r\nc;d\r\n')
})

test('csvOf : guillemets quand la cellule contient ; " ou un saut de ligne', () => {
  const t = csvOf({ rows: 1, cols: 3, cells: ['a;b', 'il dit "x"', 'l1\nl2'] })
  assert.equal(t, '﻿"a;b";"il dit ""x""";"l1\nl2"\r\n')
})

test('csvOf puis parseCsv : aller-retour', () => {
  const cells = ['Nom', 'Note', 'Zoé; "z"', '12', 'multi\nligne', '']
  const back = parseCsv(csvOf({ rows: 3, cols: 2, cells }))
  assert.deepEqual(back.flat(), cells.slice(0, 4).concat(['multi\nligne', '']))
})
