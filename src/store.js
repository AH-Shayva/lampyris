import { rnd, store } from './util.js'

const KEY = 'pb-projects'
const SIG_KEY = 'pb-sig'

const load = () => {
  try {
    const a = JSON.parse(store.get(KEY))
    return Array.isArray(a) ? a : []
  } catch {
    return []
  }
}
const save = (all) => store.set(KEY, JSON.stringify(all))

export const listProjects = () => load().sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0))
export const getProject = (room) => load().find((p) => p.room === room)

export function upsertProject({ room, key, title, ro }) {
  const all = load()
  let p = all.find((x) => x.room === room)
  if (!p) {
    const now = Date.now()
    p = {
      room,
      key,
      title: title || '',
      name: '',
      createdAt: now,
      lastOpened: now,
      ...(ro ? { ro: true } : {}),
    }
    all.push(p)
  } else {
    if (key && p.key !== key) p.key = key
    if (title && !p.title) p.title = title
    if (ro !== undefined) {
      if (ro) p.ro = true
      else delete p.ro
    }
  }
  save(all)
  return p
}

function patch(room, fields) {
  const all = load()
  const p = all.find((x) => x.room === room)
  if (!p) return
  Object.assign(p, fields)
  save(all)
}

export const updateProject = (room, fields) => patch(room, fields)
export const touchProject = (room) => patch(room, { lastOpened: Date.now() })
export const setProjectName = (room, name) => patch(room, { name })
export const setProjectTitle = (room, title) => patch(room, { title })
export const removeProject = (room) => save(load().filter((p) => p.room !== room))

export const newProject = (title) => upsertProject({ room: rnd(12), key: rnd(20), title })

export const rememberSig = (sig) => store.set(SIG_KEY, sig)
export const getSig = () => store.get(SIG_KEY) || ''

const NET_KEY = 'pb-net'
// ws/wss seulement
const SIG_RE = /^wss?:\/\/[^\s,]{3,200}$/i
// stun/turn seulement
const ICE_RE = /^(stun|stuns|turn|turns):[^\s|]{3,200}$/i
// revalidé a chaque lecture, localstorage modifiable
export function getNet() {
  let o = {}
  try {
    o = JSON.parse(store.get(NET_KEY) || '{}') || {}
  } catch {}
  const sig = Array.isArray(o.sig)
    ? o.sig.filter((u) => typeof u === 'string' && SIG_RE.test(u)).slice(0, 5)
    : []
  const ice = Array.isArray(o.ice)
    ? o.ice
        .filter((x) => x && typeof x.urls === 'string' && ICE_RE.test(x.urls))
        .slice(0, 10)
        .map((x) => ({
          urls: x.urls,
          ...(x.username ? { username: String(x.username).slice(0, 200) } : {}),
          ...(x.credential ? { credential: String(x.credential).slice(0, 200) } : {}),
        }))
    : []
  return { sig, ice }
}
export const setNet = (n) =>
  store.set(NET_KEY, JSON.stringify({ sig: n.sig || [], ice: n.ice || [] }))
export function parseSigText(text) {
  const list = []
  for (const l of String(text || '')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)) {
    if (!SIG_RE.test(l))
      return {
        error:
          `Serveur de signalisation invalide : « ${l.slice(0, 60)}` +
          ` » (attendu : ws://… ou wss://…).`,
      }
    list.push(l)
  }
  return list.length > 5 ? { error: '5 serveurs de signalisation au maximum.' } : { list }
}
export function parseIceText(text) {
  const list = []
  for (const l of String(text || '')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)) {
    const [urls, username, credential] = l.split('|').map((x) => x.trim())
    if (!ICE_RE.test(urls || ''))
      return {
        error:
          `Serveur STUN/TURN invalide : « ${l.slice(0, 60)}` +
          ` » (attendu : stun:hôte:port ou turn:hôte:port|utilisateur|mot de passe).`,
      }
    if (/^turns?:/i.test(urls) && !(username && credential))
      return {
        error: `Un serveur TURN demande un utilisateur et un mot de passe : « ${l.slice(0, 60)} ».`,
      }
    list.push({ urls, ...(username ? { username } : {}), ...(credential ? { credential } : {}) })
  }
  return list.length > 10 ? { error: '10 serveurs STUN/TURN au maximum.' } : { list }
}
export const sigToText = (n) => n.sig.join('\n')
export const iceToText = (n) =>
  n.ice
    .map((x) => [x.urls, x.username, x.credential].filter((v, i) => v || i === 0).join('|'))
    .join('\n')

export function hashFor({ room, key, sig, ro }) {
  const q = new URLSearchParams({ room })
  if (key) q.set('key', key)
  if (ro) q.set('ro', '1')
  const s = sig || getNet().sig.join(',') || getSig()
  if (s) q.set('sig', s)
  return q.toString()
}

export const inviteCode = ({ room, key, ro }) => `${room}.${key || ''}${ro ? '.ro' : ''}`
// room.key ou lien entier
export function parseInvite(text) {
  const t = String(text || '').trim()
  const code = /^([\w-]{4,64})\.([\w-]{1,128})(?:\.(ro))?$/.exec(t)
  if (code) return { room: code[1], key: code[2], sig: undefined, ro: !!code[3] }
  const i = t.indexOf('#')
  const q = new URLSearchParams(i >= 0 ? t.slice(i + 1) : t)
  const room = q.get('room')
  if (!room || !/^[\w-]{4,64}$/.test(room)) return null
  const key = q.get('key')
  return {
    room,
    key: key && /^[\w-]{1,128}$/.test(key) ? key : undefined,
    sig: q.get('sig') || undefined,
    ro: q.get('ro') === '1',
  }
}
