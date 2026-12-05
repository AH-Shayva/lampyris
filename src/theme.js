import { store } from './util.js'

// réglages locaux exportés avec les préférence
export const PREF_KEYS = [
  'pb-prefs',
  'pb-bg',
  'pb-favs',
  'pb-er',
  'pb-mm',
  'pb-smooth',
  'pb-autolayout',
  'pb-hl',
  'pb-draw',
  'pb-net',
  'pb-curs',
  'pb-avatars',
]

const cleanKeys = (k) => {
  const out = {}
  if (k && typeof k === 'object')
    for (const [id, v] of Object.entries(k).slice(0, 60))
      if (/^[a-z0-9_]{1,20}$/i.test(id) && typeof v === 'string' && /^[a-z0-9]$/i.test(v))
        out[id] = v.toLowerCase()
  return out
}

export function getPrefs() {
  let o = {}
  try {
    o = JSON.parse(store.get('pb-prefs') || '{}') || {}
  } catch {}
  return {
    theme: ['auto', 'light', 'dark'].includes(o.theme) ? o.theme : 'auto',
    tool0: typeof o.tool0 === 'string' && /^[a-z]{1,20}$/.test(o.tool0) ? o.tool0 : 'select',
    hidden: Array.isArray(o.hidden)
      ? o.hidden.filter((x) => typeof x === 'string' && /^[a-z]{1,20}$/.test(x)).slice(0, 40)
      : [],
    keys: cleanKeys(o.keys),
    reduceMotion: o.reduceMotion === true,
    scale: [1, 1.15, 1.3].includes(o.scale) ? o.scale : 1,
    contrast: o.contrast === true,
    cb: o.cb === true,
  }
}
export const savePrefs = (p) => store.set('pb-prefs', JSON.stringify(p))

const listeners = new Set()
export const onTheme = (f) => listeners.add(f)
export const isDark = () => document.documentElement.dataset.theme === 'dark'
export function applyTheme(p = getPrefs()) {
  const dark =
    p.theme === 'dark' || (p.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.documentElement.classList.toggle('reduce-motion', p.reduceMotion)
  document.documentElement.classList.toggle('hc', p.contrast)
  document.documentElement.classList.toggle('cb', p.cb)
  document.documentElement.style.setProperty('--ui-zoom', String(p.scale))
  listeners.forEach((f) => f())
}
export function cycleTheme() {
  const p = getPrefs()
  p.theme = { auto: 'light', light: 'dark', dark: 'auto' }[p.theme]
  savePrefs(p)
  applyTheme(p)
  return p.theme
}

export function prefsBlob() {
  const data = {}
  for (const k of PREF_KEYS) {
    const v = store.get(k)
    if (v !== null && v !== undefined) data[k] = v
  }
  return new Blob([JSON.stringify({ format: 'lampyris-prefs', version: 1, data }, null, 1)], {
    type: 'application/json',
  })
}
export async function importPrefs(file) {
  if (file.size > 1e6) return false
  let o
  try {
    o = JSON.parse(await file.text())
  } catch {
    return false
  }
  // ancien nom aussi
  if (!o || !['lampyris-prefs', 'peerboard-prefs'].includes(o.format) || typeof o.data !== 'object')
    return false
  for (const k of PREF_KEYS)
    if (typeof o.data[k] === 'string' && o.data[k].length < 100000) store.set(k, o.data[k])
  return true
}
export function resetPrefs() {
  for (const k of PREF_KEYS) store.del(k)
}

applyTheme()
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
  if (getPrefs().theme === 'auto') applyTheme()
})
