import { shared } from './core.js'
import {
  $,
  ACCENT,
  RO,
  awareness,
  doc,
  elements,
  fxLayer,
  isHid,
  meta,
  profile,
  toast,
  undoManager,
  votes,
} from './core.js'
import { exportMenu } from './exporter.js'
import { layersMenu } from './libpanel.js'
import { myVoteCount, voteCfg } from './meeting.js'
import { bgMenu } from './menus.js'
import { renderProps } from './props.js'
import { renderOverlay } from './render.js'
import { trashMenu } from './trash.js'
import { view, viewCenter } from './view.js'
import { cssColor, num } from '../lib/model.js'
import { fmtClock } from '../lib/format.js'
import { abox } from '../lib/geometry.js'

// durée de vie laser et réaction
const LASER_MS = 1100,
  POP_MS = 2600,
  REACTIONS = ['👍', '❤️', '😂', '🎉', '👀', '❓']

const fxTrails = new Map()
const fxColors = new Map()
const fxPops = []
const fxSeen = new Map()

let fxRaf = 0,
  laserPending = null,
  laserRaf = 0

const startFx = () => {
  if (!fxRaf) fxRaf = requestAnimationFrame(fxFrame)
}

function addTrail(k, x, y, color) {
  let a = fxTrails.get(k)
  if (!a) fxTrails.set(k, (a = []))
  a.push({ x, y, t: Date.now() })
  if (a.length > 60) a.shift()
  fxColors.set(k, color)
  startFx()
}

function addPop(x, y, e, color) {
  if (fxPops.length > 60) return
  fxPops.push({ x, y, e, color, t: Date.now(), dx: (Math.random() - 0.5) * 24 })
  startFx()
}

function laserPoint(w) {
  addTrail('me', w.x, w.y, cssColor(profile.color))
  laserPending = w
  if (!laserRaf)
    laserRaf = requestAnimationFrame(() => {
      laserRaf = 0
      if (shared.tool === 'laser')
        awareness.setLocalStateField('laser', {
          x: Math.round(laserPending.x),
          y: Math.round(laserPending.y),
          t: Date.now(),
        })
    })
}

function fxFrame() {
  fxRaf = 0
  const now = Date.now(),
    k = 1 / view.z,
    out = []
  for (const [key, pts] of fxTrails) {
    while (pts.length && now - pts[0].t > LASER_MS) pts.shift()
    if (!pts.length) {
      fxTrails.delete(key)
      continue
    }
    const c = fxColors.get(key) || ACCENT
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1],
        b = pts[i],
        o = 1 - (now - b.t) / LASER_MS
      // pas de trait si saut trop grand
      if (Math.hypot(b.x - a.x, b.y - a.y) > 400 * k) continue
      out.push(
        `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${c}` +
          `" stroke-width="${(2 + 4 * o) * k}" stroke-linecap="round" opacity="` +
          `${(o * 0.8).toFixed(2)}"/>`,
      )
    }
    const h = pts[pts.length - 1],
      o = Math.max(0, 1 - (now - h.t) / LASER_MS)
    out.push(
      `<circle cx="${h.x}" cy="${h.y}" r="${9 * k}" fill="${c}" opacity="` +
        `${(0.35 * o).toFixed(2)}"/><circle cx="${h.x}" cy="${h.y}" r="${4.5 * k}" fill="` +
        `${c}" opacity="${o.toFixed(2)}"/><circle cx="${h.x}" cy="${h.y}" r="${1.8 * k}` +
        `" fill="#fff" opacity="${o.toFixed(2)}"/>`,
    )
  }
  for (let i = fxPops.length - 1; i >= 0; i--) {
    const p = fxPops[i],
      f = (now - p.t) / POP_MS
    if (f >= 1) {
      fxPops.splice(i, 1)
      continue
    }
    const o = f < 0.7 ? 1 : 1 - (f - 0.7) / 0.3,
      sc = f < 0.12 ? 0.4 + (f / 0.12) * 0.8 : 1.2 - Math.min(0.2, (f - 0.12) * 0.5)
    out.push(
      `<text x="${p.x + p.dx * f * k}" y="${p.y - f * 90 * k}" font-size="${32 * sc * k}` +
        `" text-anchor="middle" opacity="${o.toFixed(2)}">${p.e}</text>`,
    )
  }
  fxLayer.innerHTML = out.join('')
  if (fxTrails.size || fxPops.length) fxRaf = requestAnimationFrame(fxFrame)
}

awareness.on('change', ({ added, updated }) => {
  for (const id of [...added, ...updated]) {
    if (id === doc.clientID) continue
    const st = awareness.getStates().get(id)
    if (!st) continue
    const c = cssColor(st.user?.color)
    const L = st.laser,
      R = st.react
    // t > id, chaque laser ou réaction joué une fois
    if (L && typeof L.t === 'number' && fxSeen.get('l' + id) !== L.t) {
      fxSeen.set('l' + id, L.t)
      addTrail('c' + id, num(L.x), num(L.y), c)
    }
    if (R && REACTIONS.includes(R.e) && fxSeen.get('r' + id) !== R.t) {
      fxSeen.set('r' + id, R.t)
      addPop(num(R.x), num(R.y), R.e, c)
    }
  }
})

let reactTimer = 0

function sendReaction(e) {
  const c =
    shared.lastWorld && Date.now() - shared.lastWorldT < 4000 ? shared.lastWorld : viewCenter()
  addPop(c.x, c.y, e, cssColor(profile.color))
  awareness.setLocalStateField('react', {
    e,
    x: Math.round(c.x),
    y: Math.round(c.y),
    t: Date.now(),
  })
  clearTimeout(reactTimer)
  // réaction effacée après 3 s
  reactTimer = setTimeout(() => awareness.setLocalStateField('react', null), 3000)
}

const reactMenu = document.createElement('div')
reactMenu.id = 'reactMenu'
reactMenu.className = 'panel pop'
reactMenu.hidden = true

reactMenu.innerHTML = REACTIONS.map(
  (e) => `<button data-react="${e}" aria-label="Réaction ${e}">${e}</button>`,
).join('')

$('#boardView').append(reactMenu)

reactMenu.onclick = (e) => {
  const b = e.target.closest('[data-react]')
  if (b) {
    sendReaction(b.dataset.react)
    reactMenu.hidden = true
  }
}

$('#reactBtn').onclick = (e) => {
  e.stopPropagation()
  exportMenu.hidden = true
  bgMenu.hidden = true
  layersMenu.hidden = true
  trashMenu.hidden = true
  reactMenu.hidden = !reactMenu.hidden
}

addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#reactMenu, #reactBtn')) reactMenu.hidden = true
})

// minuteur 24 h max
const TM_MAX = 24 * 3600e3

// meta, s > départ, a > déja écoulé, r > en marche
const timerGet = () => {
  const t = meta.get('timer')
  if (!t || typeof t !== 'object') return null
  const n = (v, max) => Math.min(max, Math.max(0, num(v)))
  return {
    m: t.m === 'up' ? 'up' : 'down',
    d: n(t.d, TM_MAX) || 300e3,
    s: n(t.s, 1e14),
    a: n(t.a, TM_MAX),
    r: t.r === true,
  }
}

const timerElapsed = (t, now = Date.now()) =>
  Math.min(TM_MAX, t.a + (t.r ? Math.max(0, now - t.s) : 0))

const timerValue = (t, now = Date.now()) =>
  t.m === 'down' ? Math.max(0, t.d - timerElapsed(t, now)) : timerElapsed(t, now)

const timerSet = (patch) => {
  const t = timerGet() || { m: 'down', d: 300e3, s: 0, a: 0, r: false }
  meta.set('timer', { ...t, ...patch, by: shared.myName || '' })
}

const timerChip = document.createElement('button')
timerChip.id = 'timerChip'
timerChip.hidden = true
timerChip.title = 'Minuteur partagé'
$('#boardView').append(timerChip)
const timerMenu = document.createElement('div')
timerMenu.id = 'timerMenu'
timerMenu.className = 'panel pop'
timerMenu.hidden = true

timerMenu.innerHTML =
  `<h3>Minuteur partagé</h3><div class="tdisp" data-td>05:00</div>` +
  (`<div class="seg"><button class="txt" data-tm="down">Compte à rebours</button>` +
    `<button class="txt" data-tm="up">Chronomètre</button></div>`) +
  (`<label class="dim tdur"><span>Durée (min)</span>` +
    `<input type="number" min="1" max="999" step="1" value="5" data-tdur aria-label="Durée ` +
    `en minutes"></label>`) +
  (`<div class="seg fill" style="margin-top:8px">` +
    `<button class="txt on" data-tact="toggle">Démarrer</button>` +
    `<button class="txt" data-tact="reset">Remettre à zéro</button></div>`) +
  `<p class="meta" style="margin:8px 0 0" data-tinfo>Partagé avec tous les participants.</p>`

$('#boardView').append(timerMenu)
let timerFired = ''

function timerRender() {
  const t = timerGet(),
    now = Date.now()
  const show = !!t && (t.r || t.a > 0)
  timerChip.hidden = !show
  if (t) {
    const v = timerValue(t, now),
      done = t.m === 'down' && timerElapsed(t, now) >= t.d
    timerChip.textContent = '⏱ ' + fmtClock(v)
    timerChip.classList.toggle('done', done)
    const endAt = t.s + (t.d - t.a),
      key = t.s + ':' + t.d
    // un seul bip, pas si fini depuis longtemps
    if (t.m === 'down' && t.r && done && timerFired !== key && now - endAt < 8000) {
      timerFired = key
      timerBeep()
      toast('Temps écoulé !')
    }
    if (!timerMenu.hidden) {
      timerMenu.querySelector('[data-td]').textContent = fmtClock(v)
      timerMenu
        .querySelectorAll('[data-tm]')
        .forEach((b) => b.classList.toggle('on', b.dataset.tm === t.m))
      timerMenu.querySelector('.tdur').hidden = t.m === 'up'
      const tog = timerMenu.querySelector('[data-tact="toggle"]')
      tog.textContent = t.r ? 'Pause' : t.a > 0 && !done ? 'Reprendre' : 'Démarrer'
      const inp = timerMenu.querySelector('[data-tdur]')
      if (document.activeElement !== inp) inp.value = Math.round(t.d / 60000)
      timerMenu.querySelector('[data-tinfo]').textContent = t.by
        ? `Dernière action : ${t.by}. Partagé avec tous les participants.`
        : 'Partagé avec tous les participants.'
    }
  } else if (!timerMenu.hidden) timerMenu.querySelector('[data-td]').textContent = '05:00'
  timerMenu.querySelectorAll('button, input').forEach((c) => (c.disabled = RO))
}

function timerBeep() {
  try {
    const A = new (window.AudioContext || window.webkitAudioContext)(),
      g = A.createGain()
    g.connect(A.destination)
    g.gain.value = 0.15
    ;[0, 0.35, 0.7].forEach((d) => {
      const o = A.createOscillator()
      o.frequency.value = 880
      o.connect(g)
      o.start(A.currentTime + d)
      o.stop(A.currentTime + d + 0.2)
    })
    setTimeout(() => A.close(), 1500)
  } catch {}
}

timerMenu.onclick = (e) => {
  if (RO) return
  const m = e.target.closest('[data-tm]'),
    a = e.target.closest('[data-tact]')
  const t = timerGet() || { m: 'down', d: 300e3, s: 0, a: 0, r: false }
  if (m) timerSet({ m: m.dataset.tm, a: 0, r: false, s: 0 })
  else if (a?.dataset.tact === 'reset') timerSet({ a: 0, r: false, s: 0 })
  else if (a?.dataset.tact === 'toggle') {
    const now = Date.now(),
      done = t.m === 'down' && timerElapsed(t, now) >= t.d
    if (t.r) timerSet({ a: timerElapsed(t, now), r: false })
    else timerSet({ a: done ? 0 : t.a, r: true, s: now })
  }
  timerRender()
}

timerMenu.addEventListener('change', (e) => {
  if (RO || !e.target.matches('[data-tdur]')) return
  const v = Math.min(999, Math.max(1, Math.round(+e.target.value || 5)))
  timerSet({ d: v * 60000, a: 0, r: false, s: 0 })
  timerRender()
})

// hook tests
addEventListener('pb-test-timer', (e) => {
  timerSet(e.detail)
  timerRender()
})

timerMenu.addEventListener('keydown', (e) => {
  e.stopPropagation()
  if (e.key === 'Enter' && e.target.matches('input')) e.target.blur()
})

const toggleTimer = () => {
  exportMenu.hidden = true
  bgMenu.hidden = true
  layersMenu.hidden = true
  trashMenu.hidden = true
  reactMenu.hidden = true
  timerMenu.hidden = !timerMenu.hidden
  timerRender()
}

$('#timerBtn').onclick = (e) => {
  e.stopPropagation()
  toggleTimer()
}

timerChip.onclick = (e) => {
  e.stopPropagation()
  toggleTimer()
}

addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#timerMenu, #timerBtn, #timerChip')) timerMenu.hidden = true
})

meta.observe((ev) => {
  if (ev.keysChanged.has('timer')) timerRender()
})

setInterval(timerRender, 250)
timerRender()

const voteIdx = new Map()

function rebuildVotes() {
  voteIdx.clear()
  votes.forEach((v, k) => {
    const i = typeof k === 'string' ? k.indexOf('|') : -1
    if (i < 1) return
    const id = k.slice(0, i)
    if (!voteIdx.has(id)) voteIdx.set(id, [])
    voteIdx.get(id).push({ pid: k.slice(i + 1), n: String((v && v.n) || '').slice(0, 24) })
  })
}

// un vote par personne et élément, clé > id|personne
const voteKey = (id) => id + '|' + profile.id
const myVote = (id) => votes.has(voteKey(id))

function toggleVote() {
  const ids = [...shared.selection].filter((i) => elements.has(i))
  if (!ids.length || RO) return
  const remove = ids.every(myVote)
  if (!remove) {
    const cfg = voteCfg(),
      need = ids.filter((i) => !myVote(i)).length
    if (cfg.closed) return toast('Le vote est clôturé')
    if (cfg.max && myVoteCount() + need > cfg.max)
      return toast(
        `Limite : ${cfg.max} vote${cfg.max > 1 ? 's' : ''} par personne (il vous en reste ` +
          `${Math.max(0, cfg.max - myVoteCount())})`,
      )
  }
  undoManager.stopCapturing()
  doc.transact(() =>
    ids.forEach((id) =>
      remove
        ? votes.delete(voteKey(id))
        : votes.set(voteKey(id), { n: shared.myName || '', t: Date.now() }),
    ),
  )
}

votes.observe(() => {
  rebuildVotes()
  renderOverlay()
  renderProps()
})

rebuildVotes()

const votePills = (k) => {
  const out = []
  voteIdx.forEach((list, id) => {
    const el = elements.get(id)
    if (!el || isHid(el) || !list.length) return
    const b = abox(el),
      mine = list.some((v) => v.pid === profile.id),
      n = String(list.length),
      w = 30 + n.length * 7
    out.push(
      `<g transform="translate(${b.x + b.w - w * k + 8 * k} ${b.y - 12 * k}) scale(${k}` +
        `)" pointer-events="none"><rect width="${w}" height="21" rx="10.5" fill="` +
        `${mine ? ACCENT : '#fff'}" stroke="${ACCENT}" stroke-width="1.2"/><text x="` +
        `${w / 2}" y="14.5" text-anchor="middle" font-size="11.5" font-weight="700" ` +
        `font-family="system-ui, sans-serif" fill="${mine ? '#fff' : ACCENT}">👍 ${n}` +
        `</text></g>`,
    )
  })
  return out
}

export { laserPoint, myVote, toggleVote, voteIdx, votePills }
