// crypto, pas Math.random
export const rnd = (n) =>
  Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => (b % 36).toString(36)).join('')

// attributs toujours en guillemets doubles
export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  )

// localstorage bloqué > mémoire
const mem = new Map()
export const store = {
  get(k) {
    try {
      return localStorage.getItem(k)
    } catch {
      return mem.get(k) ?? null
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, v)
    } catch {
      mem.set(k, v)
    }
  },
  del(k) {
    try {
      localStorage.removeItem(k)
    } catch {}
    mem.delete(k)
  },
}
