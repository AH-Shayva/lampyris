import { esc, store } from '../util.js'
import { $, awareness, cursorsLayer, doc, profile, provider, toast } from './core.js'
import { exportMenu } from './exporter.js'
import { hostInfo } from './meeting.js'
import { bgMenu } from './menus.js'
import { view } from './view.js'
import { cssColor, num } from '../lib/model.js'

function renderCursors() {
  const out = []
  const people = new Map()
  const k = 1 / view.z
  awareness.getStates().forEach((st, clientId) => {
    if (!st.user) return
    // une personne > un id, même plusieurs onglet
    const pid = typeof st.user.id === 'string' ? st.user.id : 'c' + clientId
    const name = String(st.user.name || '?').slice(0, 24)
    const c = cssColor(st.user.color)
    people.set(pid, { name, color: c, me: pid === profile.id, host: pid === hostInfo()?.pid })
    if (clientId === doc.clientID || pid === profile.id || !st.cursor || !showCursors) return
    const x = num(st.cursor.x),
      y = num(st.cursor.y)
    // largeur estimé, pas mesurée
    const shown = (pid === hostInfo()?.pid ? '🎤 ' : '') + name,
      tw = shown.length * 6.6 + 14
    out.push(
      `<g transform="translate(${x} ${y}) scale(${k})">` +
        `<path d="M0 0L0 17L4.5 13 8 21 11 19.7 7.6 12H14Z" fill="${c}` +
        `" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>` +
        `<rect x="12" y="18" width="${tw}" height="19" rx="9.5" fill="${c}"/>` +
        `<text x="19" y="31.5" font-size="11" font-weight="600" ` +
        `font-family="system-ui,sans-serif" fill="#fff">${esc(shown)}</text></g>`,
    )
  })
  cursorsLayer.innerHTML = out.join('')

  const list = [...people.values()].sort((a, b) => b.me - a.me)
  const shown = list.slice(0, 4)
  $('#peers').innerHTML = showAvatars
    ? shown
        .map(
          (p) =>
            `<span class="avatar${p.me ? ' me' : ''}${p.host ? ' host' : ''}` +
            `" style="background:${p.color}" title="${esc(p.name)}${p.me ? ' (vous)' : ''}` +
            `${p.host ? ' · animateur' : ''}">${esc(p.name.slice(0, 1).toUpperCase())}` +
            `</span>`,
        )
        .join('') + (list.length > 4 ? `<span class="avatar more">+${list.length - 4}</span>` : '')
    : `<span class="avatar more" title="${list.length} participant` +
      `${list.length > 1 ? 's' : ''}">${list.length}</span>`
  notifyPresence(people)
  if (!peopleMenu.hidden) renderPeopleMenu(list)
}

let prevPeople = null
// pas d'annonce les 2.5 premières s, arrivée en bloc
const presenceSince = Date.now()

function notifyPresence(people) {
  if (prevPeople && Date.now() - presenceSince > 2500) {
    for (const [pid, p] of people)
      if (!prevPeople.has(pid) && !p.me) toast(`${p.name} a rejoint le tableau`)
    for (const [pid, p] of prevPeople)
      if (!people.has(pid) && !p.me) toast(`${p.name} a quitté le tableau`)
  }
  prevPeople = people
}

let showCursors = store.get('pb-curs') !== '0'
let showAvatars = store.get('pb-avatars') !== '0'
const peopleMenu = document.createElement('div')
peopleMenu.id = 'peopleMenu'
peopleMenu.className = 'panel pop'
peopleMenu.hidden = true
$('#boardView').append(peopleMenu)

function renderPeopleMenu(list) {
  if (!list) {
    const m = new Map()
    awareness.getStates().forEach((st, id) => {
      if (!st.user) return
      const pid = typeof st.user.id === 'string' ? st.user.id : 'c' + id
      m.set(pid, {
        name: String(st.user.name || '?').slice(0, 24),
        color: cssColor(st.user.color),
        me: pid === profile.id,
        host: pid === hostInfo()?.pid,
      })
    })
    list = [...m.values()].sort((a, b) => b.me - a.me)
  }
  peopleMenu.innerHTML =
    `<h3>Participants (${list.length})</h3><ul>` +
    list
      .map(
        (p) =>
          `<li><span class="avatar${p.me ? ' me' : ''}" style="background:${p.color}">` +
          `${esc(p.name.slice(0, 1).toUpperCase())}</span><span class="pn">` +
          `${p.host ? '🎤 ' : ''}${esc(p.name)}${p.me ? ' <em>(vous)</em>' : ''}` +
          `${p.host ? ' <em>· animateur</em>' : ''}</span></li>`,
      )
      .join('') +
    (`</ul><h3>Affichage</h3><label class="kind chk"><input type="checkbox" data-pm="curs"` +
      `${showCursors ? ' checked' : ''}> Curseurs des autres</label>` +
      `<label class="kind chk"><input type="checkbox" data-pm="avatars"` +
      `${showAvatars ? ' checked' : ''}> Avatars dans la barre</label>`)
}

$('#peers').setAttribute('role', 'button')

$('#peers').setAttribute('tabindex', '0')

$('#peers').title = 'Participants'

const togglePeople = (e) => {
  e?.stopPropagation()
  exportMenu.hidden = true
  bgMenu.hidden = true
  peopleMenu.hidden = !peopleMenu.hidden
  if (!peopleMenu.hidden) renderPeopleMenu()
}

$('#peers').onkeydown = (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    togglePeople()
  }
}

peopleMenu.onchange = (e) => {
  const c = e.target.closest('[data-pm]')
  if (!c) return
  if (c.dataset.pm === 'curs') {
    showCursors = c.checked
    store.set('pb-curs', c.checked ? '1' : '0')
  } else {
    showAvatars = c.checked
    store.set('pb-avatars', c.checked ? '1' : '0')
  }
  renderCursors()
}

addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#peopleMenu, #peers')) peopleMenu.hidden = true
})

let nPeers = 0

let wasLinked = false,
  linkLost = false

const netBanner = document.createElement('div')
netBanner.id = 'netBanner'
netBanner.setAttribute('role', 'status')
netBanner.hidden = true

netBanner.textContent =
  'Connexion perdue — reconnexion en cours… Vos modifications sont gardées et seront synchronisées.'

$('#boardView').append(netBanner)

// perte signalée seulement après une première connexion
function applyLink(linked) {
  if (linked) {
    if (linkLost) toast('Reconnecté : synchronisation reprise')
    wasLinked = true
    linkLost = false
  } else if (wasLinked) linkLost = true
  netBanner.hidden = !linkLost
}

// hook tests
addEventListener('pb-test-link', (e) => applyLink(!!e.detail))

function renderStatus() {
  let sigOk = false
  try {
    sigOk = provider.signalingConns.some((c) => c.connected)
  } catch {}
  const el = $('#status')
  applyLink(sigOk || nPeers > 0)
  if (nPeers > 0) {
    el.className = 'ok'
    el.title =
      `Connecté en direct à ${nPeers} autre${nPeers > 1 ? 's' : ''} navigateur` +
      `${nPeers > 1 ? 's' : ''}`
  } else if (sigOk) {
    el.className = 'wait'
    el.title = "En ligne, en attente d'autres participants"
  } else {
    el.className = 'off'
    el.title = 'Hors ligne : le tableau reste modifiable et se synchronisera à la reconnexion'
  }
}

provider.on('peers', (p) => {
  nPeers = (p.webrtcPeers || []).length
  renderStatus()
})

try {
  provider.signalingConns.forEach((c) => {
    c.on('connect', renderStatus)
    c.on('disconnect', renderStatus)
  })
} catch {}

// connexion revérifiée toutes les 3 s
setInterval(renderStatus, 3000)

let curPending = null
let curRaf = 0

// un envoi de curseur par frames
function sendCursor(w) {
  curPending = w
  if (!curRaf)
    curRaf = requestAnimationFrame(() => {
      curRaf = 0
      awareness.setLocalStateField('cursor', curPending)
    })
}

export function init() {
  $('#peers').onclick = togglePeople
}

export { renderCursors, renderStatus, sendCursor, showCursors }
