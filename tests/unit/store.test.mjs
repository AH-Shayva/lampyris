import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  getNet,
  getProject,
  hashFor,
  inviteCode,
  listProjects,
  newProject,
  parseIceText,
  parseInvite,
  parseSigText,
  removeProject,
  setNet,
  touchProject,
  upsertProject,
} from '../../src/store.js'

test('inviteCode puis parseInvite : aller-retour', () => {
  const code = inviteCode({ room: 'salle1234', key: 'cle42', ro: false })
  assert.equal(code, 'salle1234.cle42')
  assert.deepEqual(parseInvite(code), {
    room: 'salle1234',
    key: 'cle42',
    sig: undefined,
    ro: false,
  })
})

test('inviteCode : le suffixe .ro donne la lecture seule', () => {
  const code = inviteCode({ room: 'salle1234', key: 'cle42', ro: true })
  assert.equal(code, 'salle1234.cle42.ro')
  assert.equal(parseInvite(code).ro, true)
})

test('parseInvite lit un lien complet avec fragment', () => {
  const r = parseInvite('https://exemple.org/#room=abcd1234&key=k9&ro=1&sig=wss://s.example')
  assert.deepEqual(r, { room: 'abcd1234', key: 'k9', sig: 'wss://s.example', ro: true })
})

test('parseInvite refuse ce qui ressemble à une salle invalide', () => {
  assert.equal(parseInvite(''), null)
  assert.equal(parseInvite(null), null)
  assert.equal(parseInvite('#room=a'), null)
  assert.equal(parseInvite('#room=<script>alert(1)</script>'), null)
  assert.equal(parseInvite('pas un lien'), null)
})

test('parseInvite ignore une clé aux caractères suspects', () => {
  const r = parseInvite('#room=abcd1234&key=<b>')
  assert.equal(r.room, 'abcd1234')
  assert.equal(r.key, undefined)
})

test('hashFor produit un fragment relisible par parseInvite', () => {
  const h = hashFor({ room: 'abcd1234', key: 'k9', ro: true, sig: 'wss://s.example' })
  assert.deepEqual(parseInvite(h), {
    room: 'abcd1234',
    key: 'k9',
    sig: 'wss://s.example',
    ro: true,
  })
})

test('hashFor omet la clé et la lecture seule quand ils sont absents', () => {
  assert.equal(hashFor({ room: 'abcd1234' }), 'room=abcd1234')
})

test('parseSigText accepte ws:// et wss://, une adresse par ligne', () => {
  assert.deepEqual(parseSigText('wss://a.example\n  ws://localhost:4444 \n\n'), {
    list: ['wss://a.example', 'ws://localhost:4444'],
  })
  assert.deepEqual(parseSigText(''), { list: [] })
})

test('parseSigText refuse une adresse invalide ou plus de cinq serveurs', () => {
  assert.match(parseSigText('http://a.example').error, /invalide/)
  assert.match(parseSigText('a\nb').error, /invalide/)
  const six = Array.from({ length: 6 }, (_, i) => `wss://s${i}.example`).join('\n')
  assert.match(parseSigText(six).error, /5 serveurs/)
})

test('parseIceText : STUN seul, TURN avec identifiants', () => {
  const r = parseIceText('stun:stun.example:3478\nturn:t.example:3478|alice|secret')
  assert.deepEqual(r.list, [
    { urls: 'stun:stun.example:3478' },
    { urls: 'turn:t.example:3478', username: 'alice', credential: 'secret' },
  ])
})

test('parseIceText refuse un TURN sans identifiants et une adresse invalide', () => {
  assert.match(parseIceText('turn:t.example:3478').error, /utilisateur/)
  assert.match(parseIceText('http://x').error, /invalide/)
})

test('setNet puis getNet : valeurs filtrées et bornées', () => {
  setNet({
    sig: ['wss://ok.example', 'javascript:alert(1)'],
    ice: [{ urls: 'stun:s.example:1' }, { urls: 'file:///etc/passwd' }],
  })
  assert.deepEqual(getNet(), { sig: ['wss://ok.example'], ice: [{ urls: 'stun:s.example:1' }] })
  setNet({ sig: [], ice: [] })
})

test('projets : création, ouverture, retrait', () => {
  const p = newProject('Titre')
  assert.equal(p.title, 'Titre')
  assert.equal(p.room.length, 12)
  assert.equal(getProject(p.room).key, p.key)
  touchProject(p.room)
  assert.ok(getProject(p.room).lastOpened > 0)
  assert.ok(listProjects().some((x) => x.room === p.room))
  removeProject(p.room)
  assert.equal(getProject(p.room), undefined)
})

test('upsertProject met à jour sans dupliquer', () => {
  const a = upsertProject({ room: 'room-unique-1', key: 'k', title: 'A' })
  upsertProject({ room: 'room-unique-1', key: 'k', title: 'B' })
  assert.equal(listProjects().filter((x) => x.room === 'room-unique-1').length, 1)
  assert.equal(a.room, 'room-unique-1')
  removeProject('room-unique-1')
})
