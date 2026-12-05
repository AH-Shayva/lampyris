import './style.css'
import './theme.js'
import { rememberSig } from './store.js'

function fatal(err) {
  console.error(err)
  if (document.getElementById('fatal')) return
  const d = document.createElement('div')
  d.id = 'fatal'
  d.innerHTML =
    '<strong>Lampyris a rencontré une erreur.</strong> <code>' +
    '</code> <button onclick="location.reload()">Recharger</button>'
  d.querySelector('code').textContent = String((err && err.message) || err)
  document.body.append(d)
}
// erreur ResizeObserver ignoré
addEventListener('error', (e) => {
  if (!/ResizeObserver/.test(e.message || '')) fatal(e.error || e.message)
})
addEventListener('unhandledrejection', (e) => fatal(e.reason))

const params = new URLSearchParams(location.hash.slice(1))
if (params.get('sig')) rememberSig(params.get('sig'))

// hash changé > autre tableau
addEventListener('hashchange', () => location.reload())

if (params.get('room')) import('./board.js').catch(fatal)
else import('./home.js').then((m) => m.startHome()).catch(fatal)

// sw en prod + https seulement
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext)
  addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        const urls = [
          location.href.split('#')[0],
          ...performance
            .getEntriesByType('resource')
            .map((r) => r.name)
            .filter((u) => u.startsWith(location.origin)),
        ]
        // liste hors ligne envoyé au sw
        reg.active?.postMessage({ type: 'precache', urls })
      })
      .catch(() => {})
  })
