import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INK, lum, mix, textOn, txtColor } from '../../src/lib/color.js'

test('lum : noir, blanc et gris', () => {
  assert.equal(lum('#000000'), 0)
  assert.ok(Math.abs(lum('#ffffff') - 255) < 1e-9)
  assert.ok(lum('#808080') > 127 && lum('#808080') < 129)
})

test('lum : le vert pèse plus que le bleu', () => {
  assert.ok(lum('#00ff00') > lum('#0000ff'))
})

test('textOn : texte clair sur fond foncé, foncé sur fond clair', () => {
  assert.equal(textOn('#000000'), '#ffffff')
  assert.equal(textOn('#1f2430'), '#ffffff')
  assert.equal(textOn('#ffffff'), INK)
  assert.equal(textOn('#ffd966'), INK)
})

test('mix : bornes et milieu', () => {
  assert.equal(mix('#000000', '#ffffff', 0), '#000000')
  assert.equal(mix('#000000', '#ffffff', 1), '#ffffff')
  assert.equal(mix('#000000', '#ffffff', 0.5), '#808080')
  assert.equal(mix('#ff0000', '#0000ff', 0.5), '#800080')
})

test('mix renvoie toujours #rrggbb', () => {
  assert.match(mix('#010203', '#fafbfc', 0.37), /^#[0-9a-f]{6}$/)
})

test('txtColor : texte libre, note adhésive, autres formes', () => {
  assert.equal(txtColor({ type: 'text', color: '#e03131' }), '#e03131')
  assert.equal(txtColor({ type: 'sticky', color: '#000000' }), '#ffffff')
  assert.equal(txtColor({ type: 'sticky', color: '#ffd966' }), INK)
  assert.equal(txtColor({ type: 'rect', color: '#000000' }), INK)
  assert.equal(txtColor({ type: 'rect', tc: '#2f9e44' }), '#2f9e44')
})
