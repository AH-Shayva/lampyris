import { rnd, esc } from '../util.js'
import { askText, confirmBox } from '../dialogs.js'
import { shared } from './core.js'
import {
  $,
  RO,
  awareness,
  doc,
  elements,
  hist,
  layerInfo,
  profile,
  snaps,
  toast,
  undoManager,
} from './core.js'
import { toggleSide } from './discussion.js'
import { setSelection } from './docops.js'
import { setTool } from './eraser.js'
import { download, fileBase } from './exporter.js'
import { fmtDate } from './render.js'
import { fit } from './view.js'
import { titleInput } from './wiring.js'
import { TYPES, cssColor, isSeg, num } from '../lib/model.js'
import { diffMaps, fnv, parseSnap } from '../lib/snapshot.js'
import { jsonText } from '../lib/format.js'

// plafonds, doc partagé > synchro plus lourde
const HIST_MAX = 400,
  SNAP_MAX = 14,
  SNAP_BYTES = 4e6,
  SNAP_TOTAL = 12e6

// trié par id, empreinte pareille pour tous
const snapData = () =>
  JSON.stringify(
    [...elements]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([id, el]) => ({ id, ...el })),
  )

const cleanH = (h) =>
  h && typeof h === 'object' && typeof h.k === 'string'
    ? {
        id: String(h.id || '').slice(0, 20),
        pid: String(h.pid || '').slice(0, 40),
        n: String(h.n || 'Anonyme').slice(0, 24),
        c: cssColor(h.c),
        t: num(h.t),
        k: h.k.slice(0, 12),
        a: num(h.a),
        u: num(h.u),
        d: num(h.d),
        ids: Array.isArray(h.ids)
          ? h.ids
              .filter((i) => typeof i === 'string')
              .slice(0, 40)
              .map((i) => i.slice(0, 20))
          : [],
        x: typeof h.x === 'string' ? h.x.slice(0, 160) : '',
      }
    : null

const cleanS = (s) =>
  s &&
  typeof s === 'object' &&
  typeof s.id === 'string' &&
  typeof s.d === 'string' &&
  typeof s.h === 'string'
    ? {
        id: s.id.slice(0, 20),
        t: num(s.t),
        pid: String(s.pid || '').slice(0, 40),
        n: String(s.n || 'Anonyme').slice(0, 24),
        name: String(s.name || '').slice(0, 60),
        auto: s.auto === true,
        h: s.h.slice(0, 16),
        cnt: num(s.cnt),
        d: s.d,
      }
    : null

const histAll = () => hist.toArray().map(cleanH).filter(Boolean)

const snapList = () =>
  [...snaps.values()]
    .map(cleanS)
    .filter(Boolean)
    .sort((a, b) => b.t - a.t)

let histDirty = false

function histTrim() {
  if (hist.length > HIST_MAX) hist.delete(0, hist.length - HIST_MAX)
}

function histFlush() {
  clearTimeout(shared.histTimer)
  shared.histTimer = 0
  const P = shared.histPend
  shared.histPend = null
  if (!P || RO || !(P.add.size || P.upd.size || P.del.size)) return
  doc.transact(() => {
    hist.push([
      {
        id: rnd(8),
        pid: profile.id,
        n: shared.myName || 'Anonyme',
        c: profile.color,
        t: Date.now(),
        k: 'edit',
        a: P.add.size,
        u: P.upd.size,
        d: P.del.size,
        ids: [...P.add, ...P.upd].slice(0, 40),
      },
    ])
    histTrim()
  })
}

function histEvent(k, x) {
  if (RO) return
  histFlush()
  doc.transact(() => {
    hist.push([
      {
        id: rnd(8),
        pid: profile.id,
        n: shared.myName || 'Anonyme',
        c: profile.color,
        t: Date.now(),
        k,
        x: String(x || '').slice(0, 160),
      },
    ])
    histTrim()
  })
}

elements.observe((ev, tr) => {
  if (!tr.local || shared.histKind) return
  const P =
    shared.histPend || (shared.histPend = { add: new Set(), upd: new Set(), del: new Set() })
  ev.keys.forEach((c, k) => {
    if (c.action === 'add') {
      if (P.del.has(k)) {
        P.del.delete(k)
        P.upd.add(k)
      } else P.add.add(k)
    } else if (c.action === 'update') {
      if (!P.add.has(k)) P.upd.add(k)
    } else if (P.add.has(k)) P.add.delete(k)
    else {
      P.upd.delete(k)
      P.del.add(k)
    }
  })
  histDirty = true
  clearTimeout(shared.histTimer)
  // modifs < 4 s > une ligne de journal
  shared.histTimer = setTimeout(histFlush, 4000)
})

// journal écrit avant de quitter
addEventListener('pagehide', histFlush)

function snapCreate(name, auto = false) {
  if (RO) {
    toast('Lecture seule : impossible de créer un point de restauration')
    return null
  }
  if (!elements.size) {
    if (!auto) toast('Le tableau est vide')
    return null
  }
  const d = snapData()
  if (d.length > SNAP_BYTES) {
    if (!auto) toast('Tableau trop volumineux pour un point de restauration (4 Mo max)')
    return null
  }
  const list = snapList()
  if (auto && list[0] && list[0].h === fnv(d)) return null
  if (!auto && list.filter((s) => !s.auto).length >= SNAP_MAX) {
    toast(`Limite de ${SNAP_MAX} points de restauration : supprimez-en un`)
    return null
  }
  const id = rnd(10)
  doc.transact(() => {
    snaps.set(id, {
      id,
      t: Date.now(),
      pid: profile.id,
      n: shared.myName || 'Anonyme',
      name: String(name || '').slice(0, 60),
      auto,
      h: fnv(d),
      cnt: elements.size,
      d,
    })
    const autos = snapList()
      .filter((s) => s.auto)
      .reverse()
    while (autos.length > 6) snaps.delete(autos.shift().id)
    let total = snapList().reduce((n, s) => n + s.d.length, 0)
    for (const s of snapList()
      .filter((x) => x.auto && x.id !== id)
      .reverse()) {
      if (total <= SNAP_TOTAL) break
      snaps.delete(s.id)
      total -= s.d.length
    }
  })
  histEvent(
    'snap',
    auto
      ? 'Sauvegarde automatique'
      : `Point de restauration : ${String(name || 'sans nom').slice(0, 60)}`,
  )
  histDirty = false
  return id
}

const currentMap = () =>
  new Map([...elements].map(([id, el]) => [id, JSON.parse(JSON.stringify(el))]))

function snapRestore(id) {
  const s = snapList().find((x) => x.id === id)
  const m = parseSnap(s)
  if (!m) return toast('Version corrompue ou illisible : restauration refusée')
  if (RO) return toast('Lecture seule : restauration impossible')
  snapCreate('Avant restauration', true)
  undoManager.stopCapturing()
  shared.histKind = 'restore'
  try {
    doc.transact(() => {
      for (const k of [...elements.keys()]) if (!m.has(k)) elements.delete(k)
      m.forEach((el, k) => {
        const c = elements.get(k)
        if (!c || JSON.stringify(c) !== JSON.stringify(el)) elements.set(k, el)
      })
    })
  } finally {
    shared.histKind = null
  }
  setSelection([])
  histEvent('restore', `Version restaurée : ${s.name || fmtDate(s.t)}`)
  toast('Version restaurée (Ctrl+Z pour annuler)')
}

function snapDownload(id) {
  const s = snapList().find((x) => x.id === id),
    m = parseSnap(s)
  if (!m) return toast('Version corrompue ou illisible')
  const head = {
    format: 'lampyris',
    version: 1,
    title: titleInput.value || '',
    exportedAt: new Date(s.t).toISOString(),
    layers: layerInfo().list,
  }
  download(
    new Blob(
      [
        jsonText(
          head,
          [...m].map(([k, el]) => ({ id: k, ...el })),
        ),
      ],
      { type: 'application/json' },
    ),
    fileBase() + '.' + new Date(s.t).toISOString().slice(0, 10) + '.lampyris.json',
  )
}

function checkIntegrity() {
  const bad = [],
    dangling = []
  elements.forEach((el, id) => {
    if (!el || typeof el !== 'object' || !TYPES.has(el.type)) return bad.push(id)
    if (isSeg(el.type))
      for (const k of ['b1', 'b2'])
        if (el[k] && el[k].id && !elements.has(el[k].id)) dangling.push([id, k])
  })
  return {
    n: elements.size,
    bad,
    dangling,
    hash: fnv(snapData()),
    snapsBad: snapList().filter((s) => fnv(s.d) !== s.h).length,
  }
}

function repairIntegrity(r) {
  undoManager.stopCapturing()
  doc.transact(() => {
    r.bad.forEach((id) => elements.delete(id))
    r.dangling.forEach(([id, k]) => {
      const el = elements.get(id)
      if (el) elements.set(id, { ...el, [k]: null })
    })
  })
}

function histExport() {
  const txt = JSON.stringify(
    {
      format: 'lampyris-history',
      version: 1,
      exportedAt: new Date().toISOString(),
      journal: histAll(),
      versions: snapList(),
    },
    null,
    1,
  )
  download(new Blob([txt], { type: 'application/json' }), fileBase() + '.historique.json')
}

// version auto chaque minute si changement et calme depuis 10 min
setInterval(() => {
  if (RO || !histDirty || document.hidden) return
  const last = snapList()[0]
  if (last && Date.now() - last.t < 10 * 60000) return
  snapCreate('', true)
}, 60000)

var dhTimer = 0

// empreinte partagée pour comparer
function sendHash() {
  dhTimer = 0
  awareness.setLocalStateField('dh', { h: fnv(snapData()), n: elements.size, t: Date.now() })
}

elements.observe(() => {
  clearTimeout(dhTimer)
  // attend le calme avant d'envoyer
  dhTimer = setTimeout(sendHash, 2500)
})

setTimeout(sendHash, 3000)

const histPanel = document.createElement('div')
histPanel.id = 'histPanel'
histPanel.className = 'panel side wide'
histPanel.hidden = true
histPanel.setAttribute('aria-label', 'Historique')
$('#boardView').append(histPanel)

let histWho = '',
  histCmp = 'now',
  histDiff = null,
  histCheck = null

const histLine = (h) => {
  if (h.k === 'edit')
    return (
      [
        h.a && `${h.a} ajouté${h.a > 1 ? 's' : ''}`,
        h.u && `${h.u} modifié${h.u > 1 ? 's' : ''}`,
        h.d && `${h.d} supprimé${h.d > 1 ? 's' : ''}`,
      ]
        .filter(Boolean)
        .join(', ') || 'modification'
    )
  return h.x || h.k
}

function histRender() {
  if (histPanel.hidden) return
  const all = histAll(),
    people = [...new Map(all.filter((h) => h.pid).map((h) => [h.pid, h.n])).entries()]
  const rows = all
    .filter((h) => !histWho || h.pid === histWho)
    .slice(-80)
    .reverse()
  const vers = snapList()
  const opts =
    `<option value="now"${histCmp === 'now' ? ' selected' : ''}>l'état actuel</option>` +
    vers
      .map(
        (s) =>
          `<option value="${esc(s.id)}"${histCmp === s.id ? ' selected' : ''}>` +
          `${esc(s.name || (s.auto ? 'Auto' : 'Version'))} · ${esc(fmtDate(s.t))}` +
          `</option>`,
      )
      .join('')
  let h =
    `<h3>Historique</h3><div class="mbody">` +
    (`<h4>Versions</h4><div class="seg fill">` +
      `<button class="txt" data-h="snap">Créer un point de restauration</button></div>`) +
    (vers.length
      ? `<label class="hcmp">Comparer avec <select data-h="cmp">${opts}</select></label>` +
        `<ul class="hver">` +
        vers
          .map((s) => {
            const ok = fnv(s.d) === s.h
            return (
              `<li data-id="${esc(s.id)}"><b>` +
              `${esc(s.name || (s.auto ? 'Sauvegarde automatique' : 'Version'))}</b>` +
              `${ok ? '' : ' <span class="bad">corrompue</span>'}<br><span class="meta">` +
              `${esc(fmtDate(s.t))} · ${esc(s.n)} · ${s.cnt} élément` +
              `${s.cnt > 1 ? 's' : ''}</span>` +
              (`<div class="seg"><button class="txt" data-h="restore" ` +
                `${ok ? '' : 'disabled'}>Restaurer</button>` +
                `<button class="txt" data-h="compare" ${ok ? '' : 'disabled'}` +
                `>Comparer</button><button class="txt" data-h="dl" ${ok ? '' : 'disabled'}` +
                ` title="Télécharger cette version : à importer dans un nouveau projet pour ` +
                `la dupliquer">Télécharger</button>` +
                `<button class="txt" data-h="rm">Suppr.</button></div></li>`)
            )
          })
          .join('') +
        '</ul>'
      : `<p class="meta">Aucun point de restauration.</p>`)
  if (histDiff) {
    const d = histDiff
    h +=
      `<div class="hdiff"><b>${esc(d.title)}</b><br>${d.added.length} ajouté` +
      `${d.added.length > 1 ? 's' : ''}, ${d.removed.length} supprimé` +
      `${d.removed.length > 1 ? 's' : ''}, ${d.changed.length} modifié` +
      `${d.changed.length > 1 ? 's' : ''}` +
      (d.added.length + d.changed.length
        ? ` <button class="txt" data-h="showdiff">Les sélectionner</button>`
        : '') +
      `</div>`
  }
  h +=
    `<h4>Journal</h4><label class="hcmp">Personne <select data-h="who">` +
    `<option value="">Toutes</option>` +
    people
      .map(
        ([pid, n]) =>
          `<option value="${esc(pid)}"${histWho === pid ? ' selected' : ''}>${esc(n)}</option>`,
      )
      .join('') +
    `</select></label>` +
    (histWho
      ? `<div class="seg fill">` +
        `<button class="txt" data-h="whoSel">Sélectionner ce qu'elle a modifié</button>` +
        `</div>`
      : '') +
    `<ul class="hlog" aria-label="Journal des modifications">` +
    (rows.length
      ? rows
          .map(
            (r) =>
              `<li data-hid="${esc(r.id)}"` +
              `${r.ids.length ? ' class="go" tabindex="0" role="button"' : ''}>` +
              `<span class="cdot" style="background:${r.c}"></span><b>${esc(r.n)}` +
              `</b> <time>${esc(fmtDate(r.t))}</time><br><span class="meta">` +
              `${esc(histLine(r))}</span></li>`,
          )
          .join('')
      : '<li class="meta">Rien pour l\'instant.</li>') +
    `</ul>` +
    (`<div class="seg"><button class="txt" data-h="check">Vérifier l'intégrité</button>` +
      `<button class="txt" data-h="export">Exporter l'historique</button></div>`)
  if (histCheck) {
    const c = histCheck,
      probs = c.bad.length + c.dangling.length + c.snapsBad
    h +=
      `<div class="hdiff hchk"><b>${probs ? 'Problèmes détectés' : 'Document intègre'}` +
      `</b><br>${c.n} élément${c.n > 1 ? 's' : ''} · empreinte <code>${esc(c.hash)}` +
      `</code>` +
      (probs
        ? `<br>${c.bad.length} élément(s) invalide(s), ${c.dangling.length}` +
          ` connecteur(s) lié(s) à un objet absent, ${c.snapsBad} version(s) corrompue(s)` +
          (c.bad.length + c.dangling.length
            ? ` <button class="txt" data-h="repair">Réparer</button>`
            : '')
        : '') +
      c.peers +
      `</div>`
  }
  h += '</div>'
  const keepScroll = histPanel.querySelector('.mbody')?.scrollTop || 0
  histPanel.innerHTML = h
  const mb = histPanel.querySelector('.mbody')
  if (mb) mb.scrollTop = keepScroll
}

histPanel.addEventListener('keydown', (e) => {
  e.stopPropagation()
  if (e.key === 'Escape') toggleSide(histPanel, false)
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('li.go')) {
    e.preventDefault()
    e.target.click()
  }
})

histPanel.addEventListener('change', (e) => {
  const t = e.target
  if (t.matches('[data-h="who"]')) {
    histWho = t.value
    histRender()
  } else if (t.matches('[data-h="cmp"]')) {
    histCmp = t.value
  }
})

function selectAndFit(ids) {
  setTool('select')
  setSelection(ids, true)
  fit(new Set(ids))
}

function compareVersion(vid) {
  const s = snapList().find((x) => x.id === vid),
    A = parseSnap(s)
  const other =
    histCmp === 'now' ? currentMap() : parseSnap(snapList().find((x) => x.id === histCmp))
  if (!A || !other) return toast('Version corrompue : comparaison impossible')
  histDiff = {
    ...diffMaps(A, other),
    title:
      `« ${s.name || fmtDate(s.t)} » → ` +
      `${histCmp === 'now' ? 'état actuel' : 'version choisie'}`,
  }
  histRender()
}

function runIntegrityCheck() {
  histCheck = checkIntegrity()
  const now = Date.now(),
    diff = []
  let same = 0
  awareness.getStates().forEach((st) => {
    // empreinte récente ignorée, synchro peut être pas finie
    if (st.user && st.user.id !== profile.id && st.dh && now - num(st.dh.t) > 4000) {
      if (st.dh.h === histCheck.hash) same++
      else diff.push(String(st.user.name || '?').slice(0, 24))
    }
  })
  histCheck.peers = diff.length
    ? `<br>Empreinte différente chez ${esc(diff.join(', '))}` +
      ` (un écart passager est normal pendant une synchronisation)`
    : same
      ? `<br>Même empreinte chez ${same} autre${same > 1 ? 's' : ''} participant` +
        `${same > 1 ? 's' : ''}.`
      : ''
  histRender()
}

histPanel.addEventListener('click', async (e) => {
  const li = e.target.closest('li[data-hid]')
  const b = e.target.closest('[data-h]')
  if (!b && li) {
    const h = histAll().find((x) => x.id === li.dataset.hid)
    const ids = (h?.ids || []).filter((i) => elements.has(i))
    if (!ids.length) return toast("Ces éléments n'existent plus")
    selectAndFit(ids)
    return
  }
  if (!b || b.matches('select')) return
  const a = b.dataset.h,
    vid = b.closest('li[data-id]')?.dataset.id
  if (a === 'snap') {
    const name = await askText({
      title: 'Point de restauration',
      label: 'Nom (facultatif)',
      ok: 'Créer',
      maxLength: 60,
    })
    if (name === null || name === undefined) return
    if (snapCreate(name || 'Point de restauration')) toast('Point de restauration créé')
  } else if (a === 'restore') {
    if (
      await confirmBox({
        title: 'Restaurer cette version ?',
        message:
          'Le tableau actuel est sauvegardé automatiquement avant la restauration (et ' +
          "Ctrl+Z l'annule).",
        ok: 'Restaurer',
      })
    )
      snapRestore(vid)
  } else if (a === 'dl') snapDownload(vid)
  else if (a === 'rm') {
    if (
      await confirmBox({
        title: 'Supprimer cette version ?',
        message: 'Elle disparaît pour tous les participants.',
        ok: 'Supprimer',
      })
    ) {
      doc.transact(() => snaps.delete(vid))
      histEvent('snap', 'Version supprimée')
    }
  } else if (a === 'compare') compareVersion(vid)
  else if (a === 'showdiff' && histDiff) {
    const ids = [...histDiff.added, ...histDiff.changed].filter((i) => elements.has(i))
    if (!ids.length) return toast("Rien à sélectionner dans l'état actuel")
    selectAndFit(ids)
  } else if (a === 'whoSel') {
    const ids = new Set()
    histAll()
      .filter((h) => h.pid === histWho)
      .forEach((h) => h.ids.forEach((i) => elements.has(i) && ids.add(i)))
    if (!ids.size) return toast('Aucun élément récent de cette personne')
    selectAndFit([...ids])
  } else if (a === 'check') runIntegrityCheck()
  else if (a === 'repair' && histCheck) {
    repairIntegrity(histCheck)
    histCheck = checkIntegrity()
    histCheck.peers = ''
    toast('Document réparé (Ctrl+Z pour annuler)')
    histRender()
  } else if (a === 'export') histExport()
})

export function init() {
  hist.observe(histRender)
  snaps.observe(histRender)
}

export { histEvent, histPanel, histRender, snapList }
