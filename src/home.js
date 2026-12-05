import * as Y from 'yjs'
import { IndexeddbPersistence } from 'y-indexeddb'
import {
  listProjects,
  removeProject,
  newProject,
  parseInvite,
  upsertProject,
  hashFor,
  updateProject,
  getNet,
  setNet,
} from './store.js'
import { getProfile, knownNames } from './identity.js'
import { askText, confirmBox, askPrefs } from './dialogs.js'
import { getPrefs, savePrefs, applyTheme, prefsBlob, importPrefs, resetPrefs } from './theme.js'
import { esc, rnd, store } from './util.js'

const $ = (s) => document.querySelector(s)

const fmt = (t) =>
  t ? new Date(t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : '—'

const open = (p) => {
  location.hash = hashFor(p)
}
const norm = (t) =>
  String(t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

const view = { q: '', sort: 'opened', archived: false }
const contentIdx = new Map()
let searchToken = 0

function visible() {
  const q = norm(view.q.trim())
  const list = listProjects()
    .filter((p) => !!p.archived === view.archived)
    .map((p) => {
      const inTitle = !q || norm(p.title).includes(q) || norm(p.name).includes(q)
      const inContent = !!q && !inTitle && (contentIdx.get(p.room) || '').includes(q)
      return { p, show: inTitle || inContent, inContent }
    })
    .filter((x) => x.show)
  const cmp = {
    opened: (a, b) => (b.p.lastOpened || 0) - (a.p.lastOpened || 0),
    created: (a, b) => (b.p.createdAt || 0) - (a.p.createdAt || 0),
    name: (a, b) => norm(a.p.title || 'zzz').localeCompare(norm(b.p.title || 'zzz'), 'fr'),
  }[view.sort]
  return list.sort((a, b) => (b.p.fav ? 1 : 0) - (a.p.fav ? 1 : 0) || cmp(a, b))
}

function render() {
  const all = listProjects()
  const list = visible()
  const e = $('#empty')
  const text = all.length
    ? view.q
      ? 'Aucun projet ne correspond à cette recherche.'
      : view.archived
        ? 'Aucun projet archivé.'
        : 'Tous vos projets sont archivés.'
    : ''
  e.textContent = text
  e.hidden = list.length > 0 || !text
  $('#projects').innerHTML = list
    .map(({ p, inContent }) => {
      const th = store.get('pb-thumb:' + p.room)
      const img =
        th && th.startsWith('data:image/jpeg;base64,')
          ? `<img class="thumb" src="${th}" alt="" />`
          : '<span class="thumb none" aria-hidden="true"></span>'
      return (
        `<li class="card${p.archived ? ' arch' : ''}" data-room="${esc(p.room)}">
        ` +
        `${img}` +
        `
        <button class="open" data-act="open">
          <span class="ptitle">` +
        `${p.fav ? '★ ' : ''}${esc(p.title || 'Projet sans titre')}` +
        `${inContent ? '<span class="badge">trouvé dans le contenu</span>' : ''}` +
        `</span>
          <span class="pmeta">` +
        `${p.name ? 'Pseudo : ' + esc(p.name) + ' · ' : ''}Ouvert le ` +
        `${esc(fmt(p.lastOpened))} · Créé le ${esc(fmt(p.createdAt))}` +
        `</span>
        </button>
        <div class="cardbtns">
          <button ` +
        `data-act="fav" class="${p.fav ? 'on' : ''}" title="` +
        `${p.fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}" aria-label="Favori">` +
        `${p.fav ? '★' : '☆'}` +
        `</button>
          <button data-act="copy" title="Copier le lien d'invitation" ` +
        `aria-label="Copier le lien d'invitation">🔗</button>
          <button ` +
        `data-act="dup" title="Dupliquer ce projet" aria-label="Dupliquer">⧉</button>
      ` +
        `    <button data-act="arch" title="${p.archived ? 'Restaurer' : 'Archiver'}` +
        `" aria-label="${p.archived ? 'Restaurer' : 'Archiver'}">` +
        `${p.archived ? '📤' : '🗄'}` +
        `</button>
          <button data-act="remove" title="Retirer de la liste (le ` +
        `contenu reste sur cet ordinateur)" aria-label="Retirer de la liste">✕</button>
    ` +
        `      <button data-act="delete" title="Supprimer définitivement le contenu local" ` +
        `aria-label="Supprimer définitivement">🗑</button>
        </div>
      </li>`
      )
    })
    .join('')
}

async function readTexts(room) {
  const d = new Y.Doc()
  const idb = new IndexeddbPersistence('peerboard:' + room, d)
  // 4 s max par tableau, puis suivant
  await Promise.race([idb.whenSynced, new Promise((r) => setTimeout(r, 4000))])
  const t = [...d.getMap('elements').values()]
    .map((e) => (e && typeof e.text === 'string' ? e.text : ''))
    .join('\n')
  idb.destroy()
  d.destroy()
  return norm(t)
}
async function indexContent(token) {
  for (const p of listProjects()) {
    if (token !== searchToken) return
    if (contentIdx.has(p.room)) continue
    try {
      contentIdx.set(p.room, await readTexts(p.room))
    } catch {
      contentIdx.set(p.room, '')
    }
    if (token === searchToken) render()
  }
}

async function duplicate(p) {
  const title = await askText({
    title: 'Dupliquer le projet',
    label: 'Titre de la copie',
    value: 'Copie de ' + (p.title || 'projet'),
    ok: 'Dupliquer',
  })
  if (title === null) return
  const np = newProject(title || 'Copie de ' + (p.title || 'projet'))
  const src = new Y.Doc(),
    dst = new Y.Doc()
  const a = new IndexeddbPersistence('peerboard:' + p.room, src)
  const b = new IndexeddbPersistence('peerboard:' + np.room, dst)
  await Promise.all([a.whenSynced, b.whenSynced])
  dst.transact(() => {
    src.getMap('elements').forEach((v, k) => dst.getMap('elements').set(k, v))
    src.getMap('meta').forEach((v, k) => {
      if (k !== 'title') dst.getMap('meta').set(k, v)
    })
    dst.getMap('meta').set('title', np.title)
  })
  // délai pour laisser indexeddb finir
  await new Promise((r) => setTimeout(r, 450))
  a.destroy()
  b.destroy()
  src.destroy()
  dst.destroy()
  const th = store.get('pb-thumb:' + p.room)
  if (th) store.set('pb-thumb:' + np.room, th)
  render()
}

function renderWho() {
  const p = getProfile()
  const names = knownNames()
  $('#whoami').innerHTML =
    `Identifiant sur ce navigateur : <code>${esc(p.id.slice(0, 6))}</code>` +
    (names.length ? ` · Pseudos utilisés : ${names.map(esc).join(', ')}` : '')
}

export function startHome() {
  document.title = 'Lampyris'
  $('#home').hidden = false
  render()
  renderWho()

  $('#newProject').onclick = async () => {
    const title = await askText({
      title: 'Nouveau projet',
      label: 'Titre du projet',
      ok: 'Créer',
    })
    if (title === null) return
    open(newProject(title))
  }

  $('#joinForm').onsubmit = (e) => {
    e.preventDefault()
    const inv = parseInvite($('#joinInput').value)
    $('#joinError').hidden = !!inv
    if (!inv) return
    open(upsertProject(inv))
  }
  $('#joinInput').oninput = () => ($('#joinError').hidden = true)

  $('#prefsHome').onclick = async () => {
    const r = await askPrefs({
      home: true,
      prefs: getPrefs(),
      net: getNet(),
      minimap: false,
      defKeys: {},
      tools: [],
      actions: [],
      preview: (t) => applyTheme({ ...getPrefs(), theme: t }),
      exportPrefs: () => {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(prefsBlob())
        a.download = 'lampyris-preferences.json'
        a.click()
      },
      importPrefs,
      reset: resetPrefs,
    })
    if (r) {
      savePrefs({
        ...getPrefs(),
        theme: r.prefs.theme,
        reduceMotion: r.prefs.reduceMotion,
        scale: r.prefs.scale,
        contrast: r.prefs.contrast,
        cb: r.prefs.cb,
      })
      setNet(r.net)
      applyTheme()
    } else applyTheme()
  }
  $('#projSearch').oninput = (e) => {
    view.q = e.target.value
    render()
    const token = ++searchToken
    if (norm(view.q.trim()).length >= 2) indexContent(token)
  }
  $('#projSort').onchange = (e) => {
    view.sort = e.target.value
    render()
  }
  $('#projArch').onchange = (e) => {
    view.archived = e.target.checked
    render()
  }

  $('#projects').onclick = async (e) => {
    const btn = e.target.closest('[data-act]')
    const li = e.target.closest('li')
    if (!btn || !li) return
    const room = li.dataset.room
    const p = listProjects().find((x) => x.room === room)
    if (!p) return
    const act = btn.dataset.act
    if (act === 'open') open(p)
    if (act === 'fav') {
      updateProject(room, { fav: !p.fav })
      render()
    }
    if (act === 'arch') {
      updateProject(room, { archived: !p.archived })
      render()
    }
    if (act === 'dup') await duplicate(p)
    if (act === 'copy') {
      const url = location.origin + location.pathname + '#' + hashFor(p)
      try {
        await navigator.clipboard.writeText(url)
        btn.textContent = '✓'
        setTimeout(() => (btn.textContent = '🔗'), 1400)
      } catch {
        prompt("Copiez ce lien d'invitation :", url)
      }
    }
    if (act === 'remove') {
      const ok = await confirmBox({
        title: 'Retirer ce projet ?',
        message:
          'Il disparaît de votre liste. Le contenu reste sur cet ordinateur : en rouvrant le ' +
          'lien d’invitation, vous le retrouverez.',
        ok: 'Retirer',
      })
      if (ok) {
        removeProject(room)
        render()
      }
    }
    if (act === 'delete') {
      const ok = await confirmBox({
        title: 'Supprimer définitivement ?',
        message:
          'Le contenu de « ' +
          (p.title || 'ce projet') +
          (' » enregistré sur cet ordinateur sera effacé. Les autres participants gardent ' +
            'leur propre copie. Cette action est irréversible : pense à exporter une ' +
            'sauvegarde JSON avant.'),
        ok: 'Supprimer',
      })
      if (ok) {
        removeProject(room)
        contentIdx.delete(room)
        await new Promise((res) => {
          const r = indexedDB.deleteDatabase('peerboard:' + room)
          r.onsuccess = r.onerror = r.onblocked = () => res()
        })
        render()
      }
    }
  }
}
