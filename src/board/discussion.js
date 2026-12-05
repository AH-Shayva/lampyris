import { rnd, esc, store } from '../util.js'
import { shared } from './core.js'
import {
  $,
  RO,
  awareness,
  chat,
  comments,
  doc,
  elements,
  isHid,
  profile,
  room,
  toast,
} from './core.js'
import { histPanel, histRender } from './history.js'
import { meetPanel, meetRender } from './meeting.js'
import { renderProps } from './props.js'
import { fmtDate, renderOverlay } from './render.js'
import { TYPE_FR } from './trash.js'
import { cssColor, num } from '../lib/model.js'
import { abox } from '../lib/geometry.js'

// doc partagé, donc plus ancien supprimés au dela
const CHAT_MAX = 300,
  CM_MAX = 500,
  loadedAt = Date.now()

const chatSeen = new Set()
let chatLastRead = store.get('pb-chatread:' + room) || ''

const cleanMsg = (m) =>
  m && typeof m === 'object' && typeof m.x === 'string' && m.x.trim()
    ? {
        id: String(m.id || '').slice(0, 20),
        pid: String(m.pid || '').slice(0, 40),
        n: String(m.n || 'Anonyme').slice(0, 24),
        c: cssColor(m.c),
        t: num(m.t),
        x: m.x.slice(0, 500),
      }
    : null

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const mentionsMe = (txt) =>
  !!shared.myName && new RegExp('@' + escRe(shared.myName) + '(?![\\p{L}\\p{N}_])', 'iu').test(txt)

const peopleNames = () => {
  const s = new Set(shared.myName ? [shared.myName] : [])
  awareness.getStates().forEach((st) => {
    if (st.user?.name) s.add(String(st.user.name).slice(0, 24))
  })
  return [...s].sort((a, b) => b.length - a.length)
}

function richText(text) {
  const names = peopleNames().map((n) => escRe(esc(n)))
  const re = new RegExp('@(?:' + [...names, '[\\p{L}\\p{N}_-]+'].join('|') + ')', 'giu')
  return esc(text).replace(re, (m) => `<b class="mention">${m}</b>`)
}

const chatPanel = document.createElement('div')
chatPanel.id = 'chatPanel'
chatPanel.className = 'panel side'
chatPanel.hidden = true

chatPanel.innerHTML =
  `<h3>Discussion</h3><div class="clist" role="log" aria-live="polite"></div>` +
  (`<form class="cform"><input maxlength="500" aria-label="Message" autocomplete="off">` +
    `<button class="txt on" type="submit">Envoyer</button></form>`)

$('#boardView').append(chatPanel)

const chatList = chatPanel.querySelector('.clist'),
  chatInput = chatPanel.querySelector('input')

const chatAll = () => chat.toArray().map(cleanMsg).filter(Boolean)

function chatUnread(msgs) {
  const i = msgs.findIndex((m) => m.id === chatLastRead)
  return msgs.slice(i + 1).filter((m) => m.pid !== profile.id).length
}

function chatRender() {
  const msgs = chatAll()
  if (!chatPanel.hidden && msgs.length) {
    chatLastRead = msgs[msgs.length - 1].id
    store.set('pb-chatread:' + room, chatLastRead)
  }
  const n = chatUnread(msgs),
    b = $('#chatBtn span')
  b.hidden = !n
  b.textContent = n > 99 ? '99+' : n
  if (chatPanel.hidden) return
  const stick = chatList.scrollTop + chatList.clientHeight >= chatList.scrollHeight - 40
  chatList.innerHTML = msgs.length
    ? msgs
        .map((m, i) => {
          const mine = m.pid === profile.id,
            newAuthor = !msgs[i - 1] || msgs[i - 1].pid !== m.pid || m.t - msgs[i - 1].t > 5 * 60000
          return (
            `<div class="cmsg${mine ? ' mine' : ''}${mentionsMe(m.x) && !mine ? ' ping' : ''}">` +
            (newAuthor
              ? `<div class="chead"><span class="cdot" style="background:${m.c}"></span><b>` +
                `${esc(m.n)}</b><time>${esc(fmtDate(m.t))}</time></div>`
              : '') +
            `<div class="ctext">${richText(m.x)}</div></div>`
          )
        })
        .join('')
    : ''
  if (stick) chatList.scrollTop = chatList.scrollHeight
}

chat.observe(() => {
  const fresh = []
  for (const raw of chat.toArray()) {
    const m = cleanMsg(raw)
    if (m && !chatSeen.has(m.id)) {
      chatSeen.add(m.id)
      fresh.push(m)
    }
  }
  if (chatPanel.hidden)
    for (const m of fresh) {
      if (m.pid === profile.id || m.t <= loadedAt) continue
      const prev = m.x.length > 60 ? m.x.slice(0, 57) + '…' : m.x
      toast(mentionsMe(m.x) ? `${m.n} vous a mentionné : ${prev}` : `${m.n} : ${prev}`)
    }
  chatRender()
})

chatPanel.querySelector('form').onsubmit = (e) => {
  e.preventDefault()
  const x = chatInput.value.trim().slice(0, 500)
  if (!x) return
  doc.transact(() => {
    chat.push([
      {
        id: rnd(10),
        pid: profile.id,
        n: shared.myName || 'Anonyme',
        c: profile.color,
        t: Date.now(),
        x,
      },
    ])
    if (chat.length > CHAT_MAX) chat.delete(0, chat.length - CHAT_MAX)
  })
  chatInput.value = ''
}

chatPanel.addEventListener('keydown', (e) => {
  e.stopPropagation()
  if (e.key === 'Escape') toggleSide(chatPanel, false)
})

function toggleSide(panel, on) {
  const show = on === undefined ? panel.hidden : on
  chatPanel.hidden = cmPanel.hidden = meetPanel.hidden = histPanel.hidden = true
  panel.hidden = !show
  chatRender()
  cmRender()
  meetRender()
  histRender()
  if (show)
    (panel === chatPanel
      ? chatInput
      : panel === cmPanel
        ? cmInput
        : panel.querySelector('button, input, select')
    )?.focus()
}

$('#chatBtn').onclick = (e) => {
  e.stopPropagation()
  toggleSide(chatPanel)
}

$('#meetBtn').onclick = (e) => {
  e.stopPropagation()
  toggleSide(meetPanel)
}

$('#histBtn').onclick = (e) => {
  e.stopPropagation()
  toggleSide(histPanel)
}

const cmIdx = new Map()

const cleanCm = (c) =>
  c && typeof c === 'object' && typeof c.x === 'string' && typeof c.e === 'string' && c.x.trim()
    ? {
        e: c.e.slice(0, 20),
        p: typeof c.p === 'string' ? c.p.slice(0, 20) : '',
        pid: String(c.pid || '').slice(0, 40),
        n: String(c.n || 'Anonyme').slice(0, 24),
        c: cssColor(c.c),
        t: num(c.t),
        x: c.x.slice(0, 500),
        ok: c.ok === true,
      }
    : null

function rebuildComments() {
  cmIdx.clear()
  comments.forEach((v, k) => {
    const c = cleanCm(v)
    if (!c) return
    c.id = String(k).slice(0, 20)
    if (!cmIdx.has(c.e)) cmIdx.set(c.e, [])
    cmIdx.get(c.e).push(c)
  })
  cmIdx.forEach((l) => l.sort((a, b) => a.t - b.t))
}

const cmPanel = document.createElement('div')
cmPanel.id = 'cmPanel'
cmPanel.className = 'panel side'
cmPanel.hidden = true

cmPanel.innerHTML =
  `<h3>Commentaires</h3><div class="clist"></div><p class="meta creply" hidden></p>` +
  (`<form class="cform">` +
    `<input maxlength="500" aria-label="Commentaire" autocomplete="off">` +
    `<button class="txt on" type="submit">Envoyer</button></form>`)

$('#boardView').append(cmPanel)

const cmList = cmPanel.querySelector('.clist'),
  cmInput = cmPanel.querySelector('input'),
  cmReplyBar = cmPanel.querySelector('.creply')

let cmReplyTo = ''

const cmTarget = () => (shared.selection.size === 1 ? [...shared.selection][0] : '')

function cmRender() {
  const k = cmTarget(),
    list = k ? cmIdx.get(k) || [] : []
  if (cmPanel.hidden) return
  const el = k && elements.get(k)
  cmPanel.querySelector('h3').textContent = el
    ? `Commentaires — ${TYPE_FR[el.type] || 'Élément'}`
    : 'Commentaires'
  cmInput.disabled = !el
  if (cmReplyTo && !list.some((c) => c.id === cmReplyTo)) cmReplyTo = ''
  const roots = list.filter((c) => !c.p)
  const msg = (c, reply) =>
    `<div class="cmsg${c.pid === profile.id ? ' mine' : ''}${reply ? ' reply' : ''}">` +
    `<div class="chead"><span class="cdot" style="background:${c.c}"></span><b>` +
    `${esc(c.n)}</b><time>${esc(fmtDate(c.t))}</time></div><div class="ctext">` +
    `${richText(c.x)}</div></div>`
  cmList.innerHTML = !el
    ? ''
    : roots.length
      ? roots
          .map(
            (r) =>
              `<div class="thread${r.ok ? ' done' : ''}" data-root="${esc(r.id)}">` +
              msg(r) +
              list
                .filter((c) => c.p === r.id)
                .map((c) => msg(c, true))
                .join('') +
              (`<div class="tact"><button class="txt" data-cm="reply" data-id="` +
                `${esc(r.id)}">Répondre</button>` +
                `<button class="txt" data-cm="resolve" data-id="${esc(r.id)}">` +
                `${r.ok ? 'Rouvrir' : 'Résoudre'}</button>`) +
              (list.some((c) => (c.id === r.id || c.p === r.id) && c.pid === profile.id)
                ? `<button class="txt" data-cm="del" data-id="${esc(r.id)}` +
                  `" title="Supprimer votre commentaire (et le fil entier si vous en êtes ` +
                  `l'auteur)">Supprimer</button>`
                : '') +
              `</div></div>`,
          )
          .join('')
      : '<p class="meta">Aucun commentaire sur cet objet.</p>'
  cmReplyBar.hidden = !cmReplyTo
  if (cmReplyTo) {
    const r = list.find((c) => c.id === cmReplyTo)
    cmReplyBar.innerHTML =
      `Réponse à <b>${esc(r?.n || '')}` +
      `</b> · <button class="txt" data-cm="cancel">Annuler</button>`
  }
}

const cmCount = (id) => (cmIdx.get(id) || []).length

const commentPills = (k) => {
  const out = []
  cmIdx.forEach((list, id) => {
    const el = elements.get(id)
    if (!el || isHid(el) || !list.length) return
    const roots = list.filter((c) => !c.p),
      open = list.filter((c) => !roots.find((r) => r.id === (c.p || c.id))?.ok).length
    const b = abox(el),
      t = open ? `💬 ${open}` : '💬 ✓',
      w = 22 + t.length * 6.2
    out.push(
      `<g transform="translate(${b.x + b.w - w * k + 8 * k} ${b.y + b.h - 9 * k}) scale(` +
        `${k})" pointer-events="none"><rect width="${w}" height="21" rx="10.5" fill="` +
        `${open ? '#f08c00' : '#868e96'}"/><text x="${w / 2}` +
        `" y="14.5" text-anchor="middle" font-size="11.5" font-weight="700" ` +
        `font-family="system-ui, sans-serif" fill="#fff">${t}</text></g>`,
    )
  })
  return out
}

comments.observe((ev) => {
  rebuildComments()
  if (!ev.transaction.local)
    for (const [key, ch] of ev.keys) {
      if (ch.action !== 'add') continue
      const c = cleanCm(comments.get(key))
      if (!c || c.pid === profile.id || c.t <= loadedAt) continue
      const label = TYPE_FR[elements.get(c.e)?.type] || 'objet'
      toast(
        mentionsMe(c.x)
          ? `${c.n} vous a mentionné dans un commentaire (${label})`
          : `${c.n} a ${c.p ? 'répondu' : 'commenté'} : ${label}`,
      )
    }
  cmRender()
  renderOverlay()
  renderProps()
})

rebuildComments()

cmPanel.querySelector('form').onsubmit = (e) => {
  e.preventDefault()
  const k = cmTarget(),
    x = cmInput.value.trim().slice(0, 500)
  if (!k || !x || RO || !elements.has(k)) return
  doc.transact(() => {
    comments.set(rnd(10), {
      e: k,
      ...(cmReplyTo ? { p: cmReplyTo } : {}),
      pid: profile.id,
      n: shared.myName || 'Anonyme',
      c: profile.color,
      t: Date.now(),
      x,
    })
    if (comments.size > CM_MAX)
      [...comments.entries()]
        .sort((a, b) => num(a[1].t) - num(b[1].t))
        .slice(0, comments.size - CM_MAX)
        .forEach(([id]) => comments.delete(id))
  })
  cmInput.value = ''
  cmReplyTo = ''
}

cmPanel.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cm]')
  if (!b || RO) return
  const id = b.dataset.id,
    v = id && comments.get(id)
  if (b.dataset.cm === 'cancel') cmReplyTo = ''
  else if (b.dataset.cm === 'reply') {
    cmReplyTo = id
    cmInput.focus()
  } else if (b.dataset.cm === 'resolve' && v) comments.set(id, { ...v, ok: !v.ok })
  else if (b.dataset.cm === 'del' && v)
    doc.transact(() => {
      if (v.pid === profile.id)
        comments.forEach((c, k) => {
          if (k === id || c.p === id) comments.delete(k)
        })
      else comments.delete(id)
    })
  cmRender()
})

cmPanel.addEventListener('keydown', (e) => {
  e.stopPropagation()
  if (e.key === 'Escape') toggleSide(cmPanel, false)
})

function openComments() {
  if (!RO) toggleSide(cmPanel, true)
}

export function init() {
  chatRender()
  cmRender()
}

export { cmCount, cmRender, commentPills, loadedAt, openComments, toggleSide }
