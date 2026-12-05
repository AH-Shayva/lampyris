import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WIN1252, makePdf, pdfStr } from '../../src/lib/pdf.js'

const texte = (octets) => Buffer.from(octets).toString('latin1')

test('pdfStr : chaîne entre parenthèses, ASCII inchangé', () => {
  assert.equal(texte(pdfStr('Bonjour')), '(Bonjour)')
})

test('pdfStr : parenthèses et barre oblique inverse échappées', () => {
  assert.equal(texte(pdfStr('a(b)c\\d')), '(a\\(b\\)c\\\\d)')
})

test('pdfStr : lettres accentuées en Windows-1252', () => {
  assert.deepEqual([...pdfStr('é')], [0x28, 0xe9, 0x29])
  assert.deepEqual([...pdfStr('à ç')], [0x28, 0xe0, 0x20, 0xe7, 0x29])
})

test('pdfStr : euro, guillemets typographiques et tiret long', () => {
  assert.deepEqual([...pdfStr('€')], [0x28, 0x80, 0x29])
  assert.deepEqual([...pdfStr('“”')], [0x28, 0x93, 0x94, 0x29])
  assert.deepEqual([...pdfStr('—')], [0x28, 0x97, 0x29])
})

test('pdfStr : un caractère hors Windows-1252 est ignoré', () => {
  assert.equal(texte(pdfStr('a日b')), '(ab)')
  assert.equal(texte(pdfStr('😀')), '()')
})

test('WIN1252 : toutes les valeurs tiennent sur un octet', () => {
  for (const v of Object.values(WIN1252)) assert.ok(v >= 0x80 && v <= 0x9f)
})

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9])
const page = (extra = {}) => ({ ptW: 200, ptH: 100, pxW: 4, pxH: 2, jpeg, texts: [], ...extra })
const mesure = () => 50

test('makePdf : en-tête, fin de fichier et nombre de pages', () => {
  const pdf = texte(makePdf([page(), page()], mesure))
  assert.ok(pdf.startsWith('%PDF-1.4\n'))
  assert.ok(pdf.trimEnd().endsWith('%%EOF'))
  assert.match(pdf, /\/Count 2 >>/)
  assert.equal((pdf.match(/\/Type \/Page /g) || []).length, 2)
})

test('makePdf : la table xref pointe sur le début de chaque objet', () => {
  const octets = makePdf(
    [page({ texts: [{ t: 'Salut', left: 10, top: 10, right: 60, h: 12, fs: 12 }] })],
    mesure,
  )
  const pdf = texte(octets)
  const xref = Number(/startxref\n(\d+)\n%%EOF/.exec(pdf)[1])
  assert.equal(pdf.slice(xref, xref + 4), 'xref')
  const total = Number(/xref\n0 (\d+)\n/.exec(pdf)[1])
  const lignes = pdf
    .slice(xref)
    .split('\n')
    .slice(3, 3 + total - 1)
  assert.equal(lignes.length, total - 1)
  lignes.forEach((l, i) => {
    const off = Number(l.slice(0, 10))
    assert.ok(pdf.slice(off).startsWith(`${i + 1} 0 obj`), `objet ${i + 1} mal placé`)
  })
})

test('makePdf : le texte invisible est ajouté et mis à l’échelle avec la mesure fournie', () => {
  const appels = []
  const pdf = texte(
    makePdf(
      [page({ texts: [{ t: 'Salut', left: 0, top: 0, right: 100, h: 10, fs: 20 }], k: 1 })],
      (f, t) => {
        appels.push([f, t])
        return 50
      },
    ),
  )
  assert.deepEqual(appels, [['20px Helvetica, Arial, sans-serif', 'Salut']])
  assert.match(pdf, /200\.0 Tz/)
  assert.match(pdf, /\(Salut\) Tj/)
})

test('makePdf : sans texte, la fonction de mesure n’est pas appelée', () => {
  makePdf([page()], () => assert.fail('ne devrait pas être appelée'))
})

test('makePdf : l’image JPEG est insérée telle quelle', () => {
  const octets = makePdf([page()], mesure)
  const brut = Buffer.from(octets)
  assert.ok(brut.includes(Buffer.from(jpeg)))
  assert.match(texte(octets), /\/Filter \/DCTDecode \/Length 4 >>/)
})
