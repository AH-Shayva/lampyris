import * as Y from 'yjs'
import { WebrtcProvider } from 'y-webrtc'
import { IndexeddbPersistence } from 'y-indexeddb'
import { store } from '../util.js'
import { getProfile } from '../identity.js'
import { upsertProject, touchProject, getSig, getNet } from '../store.js'
import { shapeDef } from '../shapes.js'

import { num, sanitize } from '../lib/model.js'

export const shared = {}

const $ = (s) => document.querySelector(s)
const svg = $('#board')
const world = $('#world')
const overlay = $('#overlay')
const cursorsLayer = $('#cursors')
const fxLayer = $('#fx')
$('#boardView').hidden = false

{
  const need = [
    '#toolbar',
    '#props',
    '#zoom',
    '#tools2',
    '#toast',
    '#status',
    '#peers',
    '#exportMenu',
    '#topleft',
    '#shapeMenu',
  ]
  const miss = need.filter((s) => !$(s))
  if (miss.length)
    throw new Error("index.html n'est pas à jour (éléments manquants : " + miss.join(', ') + ')')
}

const ACCENT = '#3b55e6'

const params = new URLSearchParams(location.hash.slice(1))
const room = params.get('room')
// clé dans le hash
const key = params.get('key') || undefined
// ro coté interface seulement, pair avec clé peut écrire
const RO = params.get('ro') === '1'
const net = getNet()
// serveur par priorité, lien > réglages > dernier utilisé > build
const sig = params.get('sig') || net.sig.join(',') || getSig() || import.meta.env.VITE_SIGNALING
// password chiffre signalisation
const providerOpts = { password: key }
if (sig) providerOpts.signaling = sig.split(',')
if (net.ice.length) providerOpts.peerOpts = { config: { iceServers: net.ice } }

const doc = new Y.Doc()
const elements = doc.getMap('elements')
// préfixe peerboard gardé, sinon anciens tableaux perdu
const idb = new IndexeddbPersistence('peerboard:' + room, doc)
const provider = new WebrtcProvider('peerboard:' + room, doc, providerOpts)
const awareness = provider.awareness
// modifs < 500 ms > un undo
const undoManager = new Y.UndoManager(elements, { captureTimeout: 500 })
const meta = doc.getMap('meta')
const chat = doc.getArray('chat')
const comments = doc.getMap('comments')
const votes = doc.getMap('votes')
const trash = doc.getMap('trash')
const hist = doc.getArray('hist')
const snaps = doc.getMap('snaps')
const hands = doc.getMap('hands')

shared.presFrameId = null
shared.presMask = store.get('pb-presfocus') === '1'
shared.hvTimer = 0
shared.followApplying = false
shared.following = false
shared.followSince = 0
shared.histPend = null
shared.histTimer = 0
shared.histKind = null

// ro, écritures neutralisées
if (RO) {
  document.body.classList.add('ro')
  for (const m of [elements, meta, trash, votes, comments, hist, snaps]) {
    m.set = (_k, v) => v
    m.delete = () => {}
    m.clear = () => {}
  }
}

shared.layerCache = null

function layerInfo() {
  if (!shared.layerCache) {
    let list = []
    const v = meta.get('layers')
    if (Array.isArray(v))
      list = v
        .filter((l) => l && typeof l.id === 'string' && l.id)
        .slice(0, 30)
        .map((l) => ({
          id: l.id.slice(0, 20),
          name: String(l.name || '').slice(0, 30) || 'Calque',
          lk: l.lk === true,
        }))
    if (!list.length) list = [{ id: 'base', name: 'Calque 1', lk: false }]
    shared.layerCache = { list, byId: new Map(list.map((l, i) => [l.id, { ...l, idx: i }])) }
  }
  return shared.layerCache
}

const layerOf = (el) => {
  const L = layerInfo()
  return L.byId.get(el && el.ly) || L.byId.get(L.list[0].id)
}

// calques masqués en local
const hiddenLayers = new Set(
  (() => {
    try {
      const a = JSON.parse(store.get('pb-hl') || '[]')
      return Array.isArray(a) ? a : []
    } catch {
      return []
    }
  })(),
)

const isLk = (el) => el.lk === true || layerOf(el).lk === true
const isHid = (el) => el.hid === true || hiddenLayers.has(layerOf(el).id)

// calque > z > id, empilement pareil pour tous
const zCmp = (a, b) =>
  layerOf(a[1]).idx - layerOf(b[1]).idx || num(a[1].z) - num(b[1].z) || (a[0] < b[0] ? -1 : 1)

shared.activeLayer = ''

const activeLy = () =>
  layerInfo().byId.has(shared.activeLayer)
    ? shared.activeLayer
    : layerInfo().list[layerInfo().list.length - 1].id

const profile = getProfile()
const project = upsertProject({ room, key, ro: RO })
touchProject(room)

shared.myName = project.name || ''

// tout élément lu passe ici
function safe(el) {
  el = el || {}
  return sanitize(el, isLk(el), isHid(el))
}

const announce = () =>
  awareness.setLocalStateField(
    'user',
    shared.myName ? { id: profile.id, name: shared.myName, color: profile.color } : null,
  )

announce()

const FRAME_H = 34

// taille visée après compression
const IMG_TARGET = 170000

const EXKEYS = ['op', 'ds', 'sh', 'sd', 'ah', 'cn', 'lc']

const TEXTY = new Set([
  'rect',
  'ellipse',
  'poly',
  'sticky',
  'text',
  'shape',
  'frame',
  'line',
  'arrow',
  'table',
  'card',
])

const TKEYS = ['ff', 'fs', 'b', 'i', 'u', 's', 'ta', 'va', 'lh', 'tc', 'to', 'toc', 'th']
const FIT_KEYS = ['ff', 'fs', 'b', 'i', 'lh']

shared.shapeId = shapeDef(store.get('pb-shape')).id

let toastTimer

function toast(msg) {
  const t = $('#toast')
  t.textContent = msg
  t.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200)
}

const PALETTE = [
  '#1f2430',
  '#e03131',
  '#f08c00',
  '#2f9e44',
  '#1971c2',
  '#7048e8',
  '#ffd966',
  '#ffa8a8',
  '#a5d8ff',
  '#b2f2bb',
]

export {
  $,
  ACCENT,
  EXKEYS,
  FIT_KEYS,
  FRAME_H,
  IMG_TARGET,
  PALETTE,
  RO,
  TEXTY,
  TKEYS,
  activeLy,
  announce,
  awareness,
  chat,
  comments,
  cursorsLayer,
  doc,
  elements,
  fxLayer,
  hands,
  hiddenLayers,
  hist,
  idb,
  isHid,
  isLk,
  key,
  layerInfo,
  layerOf,
  meta,
  overlay,
  params,
  profile,
  project,
  provider,
  room,
  safe,
  snaps,
  svg,
  toast,
  trash,
  undoManager,
  votes,
  world,
  zCmp,
}
