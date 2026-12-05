import { rnd, store } from './util.js'

const KEY = 'pb-profile'

function hslToHex(h, s, l) {
  s /= 100
  l /= 100
  const k = (n) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return (
    '#' +
    [f(0), f(8), f(4)]
      .map((x) =>
        Math.round(x * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}

// couleur tirée de l'id
function colorFromId(id) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return hslToHex(h % 360, 65, 48)
}

let profile = null

function save() {
  store.set(KEY, JSON.stringify({ id: profile.id, names: profile.names }))
}

export function getProfile() {
  if (profile) return profile
  let p = null
  try {
    p = JSON.parse(store.get(KEY))
  } catch {}
  if (!p || typeof p.id !== 'string' || !p.id) p = { id: rnd(16), names: [] }
  if (!Array.isArray(p.names)) p.names = []
  profile = {
    id: p.id,
    names: p.names.filter((n) => typeof n === 'string'),
    color: colorFromId(p.id),
  }
  save()
  return profile
}

export const knownNames = () => getProfile().names.slice()

export function rememberName(name) {
  const p = getProfile()
  p.names = [name, ...p.names.filter((n) => n !== name)].slice(0, 30)
  save()
}

export function identityBlob() {
  const p = getProfile()
  return new Blob(
    [
      JSON.stringify(
        { format: 'lampyris-identity', version: 1, id: p.id, names: p.names },
        null,
        1,
      ),
    ],
    { type: 'application/json' },
  )
}
export async function importIdentity(file) {
  if (file.size > 1e5) return false
  let o
  try {
    o = JSON.parse(await file.text())
  } catch {
    return false
  }
  if (
    !o ||
    // ancien nom aussi
    !['lampyris-identity', 'peerboard-identity'].includes(o.format) ||
    typeof o.id !== 'string' ||
    !/^[\w-]{8,64}$/.test(o.id)
  )
    return false
  const names = (Array.isArray(o.names) ? o.names : [])
    .filter((n) => typeof n === 'string' && n.trim())
    .map((n) => n.slice(0, 80))
    .slice(0, 30)
  store.set(KEY, JSON.stringify({ id: o.id, names }))
  profile = null
  return true
}
