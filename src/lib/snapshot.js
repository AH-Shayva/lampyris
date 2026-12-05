import { TYPES } from './model.js'

// hash sur 32 bits pour détecter une corruption + synchrone et sans dependances
export const fnv = (str) => {
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

// on ignore la date et auteur pour ne pas trigger un changement inutile
export const stripT = (el) => {
  const { mt, mb, ...r } = el
  return JSON.stringify(r)
}

export function diffMaps(a, b) {
  const added = [],
    removed = [],
    changed = []
  b.forEach((el, id) => {
    if (!a.has(id)) added.push(id)
    else if (stripT(a.get(id)) !== stripT(el)) changed.push(id)
  })
  a.forEach((_, id) => {
    if (!b.has(id)) removed.push(id)
  })
  return { added, removed, changed }
}

export function parseSnap(s) {
  if (!s || fnv(s.d) !== s.h) return null
  try {
    const a = JSON.parse(s.d)
    return Array.isArray(a)
      ? new Map(
          a
            .filter((i) => i && typeof i.id === 'string' && TYPES.has(i.type))
            .map((i) => {
              const { id, ...el } = i
              return [id, el]
            }),
        )
      : null
  } catch {
    return null
  }
}
