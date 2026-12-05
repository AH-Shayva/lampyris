import { rnd, esc, store } from '../util.js'
import { shared } from './core.js'
import { say } from './a11y.js'
import {
  $,
  RO,
  awareness,
  doc,
  elements,
  hands,
  isHid,
  meta,
  params,
  profile,
  snaps,
  toast,
  votes,
} from './core.js'
import { loadedAt, toggleSide } from './discussion.js'
import { histEvent, histRender, snapList } from './history.js'
import { voteIdx } from './live.js'
import { gotoFrame, startPresent } from './minimap.js'
import { renderCursors } from './presence.js'
import { renderProps } from './props.js'
import { renderOverlay } from './render.js'
import { TYPE_FR } from './trash.js'
import { applyView, view } from './view.js'
import { clamp, num } from '../lib/model.js'
import { abox } from '../lib/geometry.js'

const hostInfo = () => {
  const h = meta.get('host')
  return h && typeof h === 'object' && typeof h.pid === 'string' && h.pid
    ? { pid: h.pid.slice(0, 40), n: String(h.n || '?').slice(0, 24) }
    : null
}

const iAmHost = () => hostInfo()?.pid === profile.id

function hostState() {
  const h = hostInfo()
  let f = null
  if (h)
    awareness.getStates().forEach((st) => {
      if (st.user && st.user.id === h.pid) f = st
    })
  return f
}

const navLocked = () => meta.get('lock') === true && !!hostInfo() && !iAmHost() && !!hostState()

var lastHv = '',
  hvSnap = 0

function applyHostView() {
  const st = hostState(),
    hv = st && st.hv
  if (!hv) return false
  const w = num(hv.w),
    h = num(hv.h)
  if (w < 1 || h < 1) return false
  const z = clamp(Math.min(innerWidth / w, innerHeight / h), 0.02, 8)
  shared.followApplying = true
  try {
    view.z = z
    view.x = innerWidth / 2 - num(hv.cx) * z
    view.y = innerHeight / 2 - num(hv.cy) * z
    applyView()
  } finally {
    shared.followApplying = false
  }
  return true
}

function meetViewSync() {
  if (shared.followApplying) return
  if (navLocked()) {
    if (!hvSnap)
      hvSnap = requestAnimationFrame(() => {
        hvSnap = 0
        applyHostView()
      })
    return
  }
  // vue bougée, on arrête de suivre
  if (shared.following && Date.now() - shared.followSince > 400) {
    shared.following = false
    meetRender()
    toast('Suivi arrêté : vous avez repris la main')
  }
  // vue de l'animateur toutes les 120 ms max
  if (iAmHost() && !shared.hvTimer)
    shared.hvTimer = setTimeout(() => {
      shared.hvTimer = 0
      sendView()
    }, 120)
}

function sendView() {
  if (!iAmHost()) return
  awareness.setLocalStateField('hv', {
    cx: Math.round((innerWidth / 2 - view.x) / view.z),
    cy: Math.round((innerHeight / 2 - view.y) / view.z),
    w: Math.round(innerWidth / view.z),
    h: Math.round(innerHeight / view.z),
  })
}

function followTick() {
  if (!(shared.following || navLocked())) return
  const st = hostState(),
    hv = st && st.hv
  if (!hv) return
  const s = JSON.stringify(hv)
  if (s === lastHv) return
  lastHv = s
  applyHostView()
}

function startFollow() {
  if (!hostInfo()) return toast("Personne n'anime pour l'instant")
  if (iAmHost()) return
  const st = hostState()
  if (!st || !st.hv)
    return toast("L'animateur n'a pas encore partagé sa vue (il doit bouger ou zoomer)")
  shared.following = true
  shared.followSince = Date.now()
  lastHv = ''
  followTick()
  meetRender()
}

function stopFollow() {
  shared.following = false
  meetRender()
}

function takeHost() {
  if (RO) return toast("Lecture seule : vous pouvez suivre l'animateur et lever la main")
  doc.transact(() =>
    meta.set('host', { pid: profile.id, n: shared.myName || 'Anonyme', t: Date.now() }),
  )
  shared.following = false
  sendView()
  histEvent('host', `${shared.myName || 'Anonyme'} anime la séance`)
}

function dropHost() {
  doc.transact(() => {
    meta.delete('host')
    meta.delete('lock')
  })
  awareness.setLocalStateField('hv', null)
  histEvent('host', `${shared.myName || 'Anonyme'} ne présente plus`)
}

function sendAnnounce(x) {
  x = String(x || '')
    .trim()
    .slice(0, 160)
  if (!x || !iAmHost()) return
  doc.transact(() =>
    meta.set('announce', {
      id: rnd(8),
      pid: profile.id,
      n: shared.myName || 'Anonyme',
      x,
      t: Date.now(),
    }),
  )
  histEvent('announce', x)
}

const annBanner = document.createElement('div')
annBanner.id = 'annBanner'
annBanner.className = 'panel'
annBanner.setAttribute('role', 'status')
annBanner.hidden = true
$('#boardView').append(annBanner)

let annTimer = 0,
  annSeen = '',
  spkSeen = 0

function showAnn(a) {
  annBanner.textContent = `${a.n} : ${a.x}`
  annBanner.hidden = false
  say(`Annonce de ${a.n} : ${a.x}`)
  clearTimeout(annTimer)
  // annonce 12 s
  annTimer = setTimeout(() => {
    annBanner.hidden = true
  }, 12000)
}

meta.observe((ev) => {
  if (ev.keysChanged.has('announce')) {
    const a = meta.get('announce')
    // annonces d'avant chargement ignorée
    if (a && typeof a.x === 'string' && a.id !== annSeen && num(a.t) > loadedAt) {
      annSeen = a.id
      showAnn({ n: String(a.n || '?').slice(0, 24), x: a.x.slice(0, 160) })
    }
  }
  if (ev.keysChanged.has('speaker')) {
    const s = meta.get('speaker')
    if (s && s.pid && num(s.t) > loadedAt && num(s.t) !== spkSeen) {
      spkSeen = num(s.t)
      const msg =
        s.pid === profile.id
          ? "C'est à vous de parler"
          : `Parole à ${String(s.n || '?').slice(0, 24)}`
      toast(msg)
      say(msg)
    }
  }
  if (ev.keysChanged.has('host') || ev.keysChanged.has('lock')) {
    if (!iAmHost()) awareness.setLocalStateField('hv', null)
    else sendView()
    if (hostInfo() == null) shared.following = false
    lastHv = ''
    followTick()
    renderCursors()
  }
  if (
    ev.keysChanged.has('host') ||
    ev.keysChanged.has('lock') ||
    ev.keysChanged.has('speaker') ||
    ev.keysChanged.has('vote')
  ) {
    meetRender()
    renderProps()
    renderOverlay()
  }
})

const handsList = () =>
  [...hands]
    .filter(([, v]) => v && typeof v === 'object')
    .map(([pid, v]) => ({ pid, n: String(v.n || '?').slice(0, 24), t: num(v.t) }))
    .sort((a, b) => a.t - b.t)

const myHand = () => hands.has(profile.id)

const canRun = () => {
  const h = hostInfo()
  return !h || iAmHost()
}

function toggleHand() {
  if (myHand()) hands.delete(profile.id)
  else hands.set(profile.id, { n: shared.myName || 'Anonyme', t: Date.now() })
}

function nextSpeaker() {
  if (RO) return toast('Lecture seule')
  if (!canRun()) return toast("Seul l'animateur donne la parole")
  const q = handsList()
  doc.transact(() => {
    if (q.length) {
      meta.set('speaker', { pid: q[0].pid, n: q[0].n, t: Date.now() })
      hands.delete(q[0].pid)
    } else meta.delete('speaker')
  })
}

hands.observe(() => meetRender())

const voteCfg = () => {
  const v = meta.get('vote')
  return {
    max: clamp(Math.round(num(v && v.max, 0)), 0, 99),
    anon: !!v && v.anon === true,
    closed: !!v && v.closed === true,
  }
}

function setVoteCfg(p) {
  if (RO) return toast('Lecture seule')
  doc.transact(() => meta.set('vote', { ...voteCfg(), ...p, t: Date.now() }))
  histEvent('vote', 'Réglages du vote modifiés')
}

const myVoteCount = () => {
  let n = 0
  votes.forEach((_, k) => {
    if (
      typeof k === 'string' &&
      k.endsWith('|' + profile.id) &&
      elements.has(k.slice(0, k.indexOf('|')))
    )
      n++
  })
  return n
}

const elLabel = (el) => {
  const t = String(el.text || '')
    .replace(/\s+/g, ' ')
    .trim()
  return t ? t.slice(0, 44) : TYPE_FR[el.type] || 'Élément'
}

function voteRanking() {
  return [...voteIdx]
    .map(([id, list]) => [id, list, elements.get(id)])
    .filter(([, l, el]) => el && !isHid(el) && l.length)
    .sort((a, b) => b[1].length - a[1].length || elLabel(a[2]).localeCompare(elLabel(b[2]), 'fr'))
}

const meetPanel = document.createElement('div')
meetPanel.id = 'meetPanel'
meetPanel.className = 'panel side wide'
meetPanel.hidden = true
meetPanel.setAttribute('aria-label', 'Réunion')
$('#boardView').append(meetPanel)

function meetRender() {
  const mb = $('#meetBtn')
  if (mb) mb.classList.toggle('active', !!hostInfo())
  if (meetPanel.hidden) return
  const host = hostInfo(),
    me = iAmHost(),
    cfg = voteCfg(),
    q = handsList(),
    spk = meta.get('speaker'),
    run = canRun()
  const ae = document.activeElement
  const keep =
    ae && meetPanel.contains(ae) && ae.dataset.k ? { k: ae.dataset.k, v: ae.value } : null
  const scroll = meetPanel.querySelector('.mbody')?.scrollTop || 0
  const rank = voteRanking()
  let h =
    `<h3>Réunion</h3><div class="mbody"><h4>Animateur</h4>` +
    (host
      ? `<p class="meta">🎤 <b>${esc(host.n)}</b>${me ? ' (vous)' : ''}` +
        `${hostState() ? '' : " — absent pour l'instant"}</p>`
      : `<p class="meta">Personne n'anime pour l'instant. L'animateur partage sa vue, peut ` +
        `verrouiller la navigation et annoncer les activités.</p>`) +
    `<div class="seg fill">` +
    (me
      ? `<button class="txt" data-m="drop">Quitter l'animation</button>`
      : `<button class="txt" data-m="take">` +
        `${host ? "Reprendre l'animation" : "Devenir l'animateur"}</button>`) +
    `</div>`
  if (me) {
    h +=
      `<label class="kind chk"><input type="checkbox" data-m="lock"` +
      `${meta.get('lock') === true ? ' checked' : ''}` +
      `> Verrouiller la navigation des participants</label>` +
      (`<form class="cform" data-m="annform">` +
        `<input data-k="ann" maxlength="160" aria-label="Annonce">` +
        `<button class="txt on" type="submit">Annoncer</button></form>`)
  } else if (host) {
    h +=
      `<div class="seg fill"><button class="txt ${shared.following ? 'on' : ''}` +
      `" data-m="follow">${shared.following ? 'Arrêter de suivre' : "Suivre l'animateur"}` +
      `</button></div>` +
      (meta.get('lock') === true
        ? `<p class="meta">Navigation verrouillée par l'animateur.</p>`
        : '')
  }
  h +=
    `<h4>Présentation</h4><div class="seg fill">` +
    `<button class="txt" data-m="present" title="Les cadres deviennent des diapositives ` +
    `(flèches, Échap pour quitter)">Présenter les cadres</button></div>` +
    (`<label class="kind chk"><input type="checkbox" data-m="presmask"` +
      `${shared.presMask ? ' checked' : ''}` +
      `> Masquer le reste du tableau pendant la présentation</label>`) +
    (`<h4>Tour de parole</h4><p class="meta">` +
      (spk && spk.pid
        ? `Parole à <b>${esc(String(spk.n || '?').slice(0, 24))}</b>` +
          `${spk.pid === profile.id ? ' (vous)' : ''}`
        : "Personne n'a la parole.") +
      `</p>`) +
    (q.length
      ? `<ol class="hq">` +
        q
          .map(
            (p) =>
              `<li>${esc(p.n)}${p.pid === profile.id ? ' (vous)' : ''}` +
              (run || p.pid === profile.id
                ? ` <button class="txt" data-m="unhand" data-pid="${esc(p.pid)}` +
                  `" aria-label="Retirer ${esc(p.n)} de la file">✕</button>`
                : '') +
              `</li>`,
          )
          .join('') +
        `</ol>`
      : `<p class="meta">Aucune main levée.</p>`) +
    (`<div class="seg"><button class="txt ${myHand() ? 'on' : ''}" data-m="hand">` +
      `${myHand() ? 'Baisser la main' : 'Lever la main'}</button>`) +
    (run
      ? `<button class="txt" data-m="next">` +
        `${q.length ? 'Donner la parole' : 'Fin de parole'}</button>`
      : '') +
    `</div>` +
    (`<h4>Votes</h4><div class="vcfg">` +
      `<label>Votes par personne <input type="number" min="0" max="99" data-m="vmax" ` +
      `value="${cfg.max}" aria-label="Nombre de votes par personne (0 = illimité)"></label>` +
      `</div>`) +
    (`<label class="kind chk"><input type="checkbox" data-m="vanon"` +
      `${cfg.anon ? ' checked' : ''}> Vote anonyme (les noms ne sont pas affichés)</label>`) +
    (`<div class="seg fill"><button class="txt ${cfg.closed ? 'on' : ''}" data-m="vclose">` +
      `${cfg.closed ? 'Vote clôturé : rouvrir' : 'Clôturer le vote'}</button></div>`) +
    (`<p class="meta">` +
      (cfg.max
        ? `Vos votes : ${myVoteCount()} / ${cfg.max}`
        : `Vos votes : ${myVoteCount()} (sans limite)`) +
      `. Sélectionnez un objet puis « Voter » dans ses propriétés.</p>`) +
    (rank.length
      ? `<ol class="hrank" aria-label="Classement des idées">` +
        rank
          .map(
            ([id, l, el]) =>
              `<li data-id="${esc(id)}" tabindex="0" role="button"><b>${l.length}</b> ` +
              `${esc(elLabel(el))}` +
              (cfg.anon
                ? ''
                : `<br><span class="meta">${esc(l.map((v) => v.n || 'anonyme').join(', '))}` +
                  `</span>`) +
              `</li>`,
          )
          .join('') +
        `</ol>`
      : `<p class="meta">Aucun vote pour l'instant.</p>`) +
    `</div>`
  meetPanel.innerHTML = h
  const mb2 = meetPanel.querySelector('.mbody')
  if (mb2) mb2.scrollTop = scroll
  if (keep) {
    const n = meetPanel.querySelector(`[data-k="${keep.k}"]`)
    if (n) {
      n.value = keep.v
      n.focus()
    }
  }
}

meetPanel.addEventListener('keydown', (e) => {
  e.stopPropagation()
  if (e.key === 'Escape') toggleSide(meetPanel, false)
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('li[data-id]')) {
    e.preventDefault()
    e.target.click()
  }
})

meetPanel.addEventListener('submit', (e) => {
  e.preventDefault()
  if (e.target.matches('[data-m="annform"]')) {
    const i = e.target.querySelector('input')
    sendAnnounce(i.value)
    i.value = ''
  }
})

meetPanel.addEventListener('click', (e) => {
  const li = e.target.closest('li[data-id]')
  if (li && !e.target.closest('[data-m]')) {
    gotoFrame(li.dataset.id)
    return
  }
  const b = e.target.closest('button[data-m]')
  if (!b) return
  const a = b.dataset.m
  if (a === 'take') takeHost()
  else if (a === 'drop') dropHost()
  else if (a === 'follow') shared.following ? stopFollow() : startFollow()
  else if (a === 'present') {
    toggleSide(meetPanel, false)
    startPresent()
  } else if (a === 'hand') toggleHand()
  else if (a === 'unhand') hands.delete(b.dataset.pid)
  else if (a === 'next') nextSpeaker()
  else if (a === 'vclose') setVoteCfg({ closed: !voteCfg().closed })
})

meetPanel.addEventListener('change', (e) => {
  const t = e.target,
    a = t.dataset.m
  if (a === 'lock') {
    if (iAmHost()) doc.transact(() => (t.checked ? meta.set('lock', true) : meta.delete('lock')))
  } else if (a === 'presmask') {
    shared.presMask = t.checked
    store.set('pb-presfocus', shared.presMask ? '1' : '0')
    renderOverlay()
  } else if (a === 'vanon') setVoteCfg({ anon: t.checked })
  else if (a === 'vmax') setVoteCfg({ max: clamp(Math.round(parseFloat(t.value) || 0), 0, 99) })
})

votes.observe(() => meetRender())

elements.observe(() => {
  if (!meetPanel.hidden) meetRender()
})

function presMaskPath() {
  const el = elements.get(shared.presFrameId)
  if (!el || el.type !== 'frame') return ''
  const b = abox(el),
    // grand rectangle moins cadre en evenodd, grise autour
    B = 1e6
  return (
    `<path class="presmask" fill-rule="evenodd" d="M${-B} ${-B}H${B}V${B}H${-B}Z M${b.x} ` +
    `${b.y}h${b.w}v${b.h}h${-b.w}Z" pointer-events="none"/>`
  )
}

function frameLink(id) {
  const p = new URLSearchParams(location.hash.slice(1))
  p.set('frame', id)
  return location.origin + location.pathname + '#' + p.toString()
}

{
  const want = params.get('frame')
  if (want) {
    let tries = 0
    // cadre peut arriver après synchro, retry 20 s max
    const iv = setInterval(() => {
      const el = elements.get(want)
      if (el && el.type === 'frame') {
        clearInterval(iv)
        gotoFrame(want)
      } else if (++tries > 40) clearInterval(iv)
    }, 500)
  }
}

// hook tests
addEventListener('pb-test-hist', (e) => {
  if (e.detail === 'corrupt') {
    const x = snapList()[0],
      raw = x && snaps.get(x.id)
    if (raw) doc.transact(() => snaps.set(x.id, { ...raw, d: raw.d.slice(0, -3) + '   ' }))
  } else if (e.detail === 'badel')
    doc.transact(() => elements.set('bad1', { type: 'nope', x: 0, y: 0, z: 1 }))
})

setTimeout(() => {
  meetRender()
  histRender()
}, 0)

export function init() {
  awareness.on('change', followTick)
}

export {
  frameLink,
  hostInfo,
  meetPanel,
  meetRender,
  meetViewSync,
  myVoteCount,
  presMaskPath,
  voteCfg,
}
