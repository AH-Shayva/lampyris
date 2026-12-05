import { esc } from './util.js'
import { parseSigText, parseIceText, sigToText, iceToText } from './store.js'
import { identityBlob, importIdentity } from './identity.js'

function modal(html, { cancelable = true } = {}) {
  const d = document.createElement('dialog')
  d.className = 'modal'
  d.innerHTML = html
  if (!cancelable) d.addEventListener('cancel', (e) => e.preventDefault())
  document.body.append(d)
  d.showModal()
  return d
}

function run(html, setup, opts) {
  return new Promise((resolve) => {
    const d = modal(html, opts)
    let done = false
    const end = (v) => {
      if (done) return
      done = true
      d.close()
      d.remove()
      resolve(v)
    }
    d.addEventListener('close', () => end(null))
    d.querySelector('[data-act="cancel"]')?.addEventListener('click', () => end(null))
    setup(d, end)
  })
}

const buttons = (ok, cancelable) =>
  `<div class="row">` +
  `${cancelable ? '<button type="button" class="ghost" data-act="cancel">Annuler</button>' : ''}` +
  `<button type="submit" class="primary">${esc(ok)}</button></div>`

export function askText({ title, label, value = '', ok = 'Valider', maxLength = 80 }) {
  const html = `<form><h2>${esc(title)}</h2>
    <label>${esc(label)}<input name="v" maxlength="${maxLength}" autocomplete="off"></label>
    ${buttons(ok, true)}</form>`
  return run(html, (d, end) => {
    const input = d.querySelector('input')
    input.value = value
    input.focus()
    input.select()
    d.querySelector('form').onsubmit = (e) => {
      e.preventDefault()
      end(input.value.trim())
    }
  })
}

export function confirmBox({ title, message, ok = 'Confirmer' }) {
  const html = `<form><h2>${esc(title)}</h2><p>${esc(message)}</p>${buttons(ok, true)}</form>`
  return run(html, (d, end) => {
    d.querySelector('form').onsubmit = (e) => {
      e.preventDefault()
      end(true)
    }
  }).then((v) => v === true)
}

export function askName({
  names = [],
  current = '',
  cancelable = false,
  title = 'Choisissez votre pseudo',
}) {
  const hasList = names.length > 0
  const html =
    `<form><h2>${esc(title)}` +
    `</h2>
    <p class="hint">Ce nom sera visible des autres participants de ce ` +
    `projet.</p>
    ` +
    `${
      hasList
        ? `<label>Un pseudo déjà utilisé<select name="sel">
      <option ` +
          `value="">—</option>` +
          `${names.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}` +
          `
    </select></label>`
        : ''
    }` +
    `
    <label>${hasList ? 'Ou un autre pseudo' : 'Ton pseudo'}` +
    `<input name="txt" maxlength="24" autocomplete="off">` +
    `</label>
    <p class="error" hidden>Choisissez ou saisissez un pseudo.</p>
    ` +
    `${buttons('Valider', cancelable)}</form>`
  return run(
    html,
    (d, end) => {
      const sel = d.querySelector('select')
      const txt = d.querySelector('input')
      const err = d.querySelector('.error')
      if (sel) {
        const pick = current && names.includes(current) ? current : current ? '' : names[0]
        sel.value = pick
        if (current && !names.includes(current)) txt.value = current
        sel.onchange = () => {
          if (sel.value) txt.value = ''
        }
        txt.oninput = () => {
          if (txt.value) sel.value = ''
        }
      } else {
        txt.value = current
      }
      ;(sel && sel.value ? sel : txt).focus()
      d.querySelector('form').onsubmit = (e) => {
        e.preventDefault()
        const name = (txt.value.trim() || (sel ? sel.value : '')).replace(/\s+/g, ' ').slice(0, 24)
        if (!name) {
          err.hidden = false
          txt.focus()
          return
        }
        end(name)
      }
    },
    { cancelable },
  )
}

export function askDiagram({ examples, value = '', type = 'flow' }) {
  const kinds = [
    ['flow', 'Flowchart'],
    ['org', 'Organigramme'],
    ['mind', 'Carte mentale'],
  ]
  const html =
    `<form><h2>Générer un diagramme</h2>
    <p class="hint" id="gh">` +
    `</p>
    <div class="kinds">` +
    kinds
      .map(
        ([v, t]) =>
          `<label class="kind"><input type="radio" name="k" value="${v}"` +
          `${v === type ? ' checked' : ''}> ${t}</label>`,
      )
      .join('') +
    `</div>
    <textarea name="t" rows="10" spellcheck="false" aria-label="Description du ` +
    `diagramme"></textarea>
    <div class="row">` +
    `<button type="button" class="ghost" data-act="example">Exemple</button>` +
    `<button type="button" class="ghost" data-act="cancel">Annuler</button>` +
    `<button type="submit" class="primary">Générer</button></div></form>`
  return run(html, (d, end) => {
    d.classList.add('wide')
    const ta = d.querySelector('textarea'),
      hint = d.querySelector('#gh')
    const hints = {
      flow:
        'Une ligne par enchaînement : « A -> B -> C ». Étiquette sur une flèche : « A ' +
        '-oui-> B ». Un nom qui finit par « ? » devient une décision.',
      org: "Un nom par ligne ; l'indentation (2 espaces) indique la hiérarchie.",
      mind: "La première ligne est l'idée centrale ; l'indentation (2 espaces) crée les branches.",
    }
    const cur_ = () => d.querySelector('input[name=k]:checked').value
    const refresh = () => {
      hint.textContent = hints[cur_()]
    }
    ta.value = value || examples[type]
    refresh()
    d.querySelectorAll('input[name=k]').forEach(
      (r) =>
        (r.onchange = () => {
          refresh()
          if (!ta.value.trim() || Object.values(examples).includes(ta.value))
            ta.value = examples[cur_()]
        }),
    )
    d.querySelector('[data-act="example"]').onclick = () => {
      ta.value = examples[cur_()]
    }
    ta.focus()
    d.querySelector('form').onsubmit = (e) => {
      e.preventDefault()
      end({ type: cur_(), text: ta.value })
    }
  })
}

const phead = (t) => `<h3 class="ph">${t}</h3>`

function themeSection(p) {
  return (
    phead('Thème') +
    (`<div class="kinds">` +
      `${[
        ['auto', 'Automatique (système)'],
        ['light', 'Clair'],
        ['dark', 'Sombre'],
      ]
        .map(
          ([v, t]) =>
            `<label class="kind"><input type="radio" name="theme" value="${v}"` +
            `${p.theme === v ? ' checked' : ''}> ${t}</label>`,
        )
        .join('')}` +
      `</div>`) +
    (`<label class="kind chk"><input type="checkbox" name="rm"` +
      `${p.reduceMotion ? ' checked' : ''}> Réduire les animations</label>`)
  )
}

function accessSection(p) {
  return (
    phead('Accessibilité') +
    `<label>Taille de l'interface<select name="scale">${[
      [1, 'Normale'],
      [1.15, 'Grande (115 %)'],
      [1.3, 'Très grande (130 %)'],
    ]
      .map(([v, t]) => `<option value="${v}"${p.scale === v ? ' selected' : ''}>${t}</option>`)
      .join('')}</select></label>` +
    (`<label class="kind chk"><input type="checkbox" name="hc"` +
      `${p.contrast ? ' checked' : ''}` +
      `> Contraste renforcé (textes plus foncés, contours marqués)</label>`) +
    (`<label class="kind chk"><input type="checkbox" name="cb"${p.cb ? ' checked' : ''}` +
      `> Palette de couleurs adaptée aux daltoniens</label>`)
  )
}

function startupSection(ctx, p) {
  return (
    phead('Au démarrage') +
    (`<label>Outil sélectionné<select name="t0">` +
      ctx.tools
        .map(
          (t) =>
            `<option value="${esc(t.id)}"${p.tool0 === t.id ? ' selected' : ''}>` +
            `${esc(t.label)}</option>`,
        )
        .join('') +
      `</select></label>`) +
    (`<label class="kind chk"><input type="checkbox" name="mm"` +
      `${ctx.minimap ? ' checked' : ''}> Afficher la mini-carte</label>`) +
    phead('Outils de la barre') +
    (`<div class="kinds">` +
      ctx.tools
        .map(
          (t) =>
            `<label class="kind chk"><input type="checkbox" data-tool="${esc(t.id)}"` +
            `${p.hidden.includes(t.id) || t.fixed ? '' : ' checked'}` +
            `${t.fixed ? ' disabled checked' : ''}> ${esc(t.label.split(' (')[0])}</label>`,
        )
        .join('') +
      `</div>`) +
    phead('Raccourcis clavier') +
    (`<div class="keyrows">` +
      [...ctx.tools, ...ctx.actions]
        .map(
          (t) =>
            `<label class="keyrow"><span>${esc(t.label.split(' (')[0])}</span>` +
            `<input data-key="${esc(t.id)}" maxlength="1"${t.nokey ? ' disabled' : ''}` +
            ` value="${esc(String(t.key).toLowerCase())}" aria-label="Raccourci : ` +
            `${esc(t.label)}"></label>`,
        )
        .join('') +
      `</div>`) +
    (`<div class="row" style="margin-top:6px">` +
      `<button type="button" class="ghost" data-act="defkeys">Rétablir les raccourcis ` +
      `par défaut</button></div>`)
  )
}

function networkSection(ctx) {
  return (
    phead('Réseau pair-à-pair') +
    (`<p class="hint">Facultatif. Sans réglage, Lampyris utilise le serveur de ` +
      `signalisation du lien ou du lanceur et les serveurs STUN publics par défaut. Un ` +
      `serveur TURN sert de relais quand la connexion directe est impossible (réseau ` +
      `d'entreprise, 4G…). Les identifiants TURN restent dans ce navigateur (ils sont ` +
      `inclus dans l'export des préférences).</p>`) +
    (`<label>Serveurs de signalisation (un par ligne)<textarea name="sig" rows="2" ` +
      `spellcheck="false">${esc(sigToText(ctx.net))}</textarea></label>`) +
    (`<label>Serveurs STUN / TURN (un par ligne)<textarea name="ice" rows="3" ` +
      `spellcheck="false">${esc(iceToText(ctx.net))}</textarea></label>`)
  )
}

function backupSection() {
  return (
    phead('Sauvegarde des préférences') +
    (`<div class="row">` +
      `<button type="button" class="ghost" data-act="exp">Exporter</button>` +
      `<button type="button" class="ghost" data-act="imp">Importer…</button>` +
      `<button type="button" class="ghost" data-act="reset">Tout réinitialiser</button>` +
      `</div>`) +
    phead('Identité') +
    (`<p class="meta" style="margin:0 0 6px">Votre identifiant (donc votre couleur) et vos ` +
      `pseudos. Exportez-les pour les retrouver sur un autre navigateur ; l'importation ` +
      `remplace l'identité de ce navigateur.</p><div class="row">` +
      `<button type="button" class="ghost" data-act="idexp">Exporter mon identité</button>` +
      `<button type="button" class="ghost" data-act="idimp">Importer une identité…</button>` +
      `</div>`) +
    (`<input type="file" accept=".json,application/json" hidden id="pfile">` +
      `<input type="file" accept=".json,application/json" hidden id="idfile">` +
      `<p class="error" hidden></p>`)
  )
}

function prefsHtml(ctx, p) {
  return (
    `<form class="prefs"><h2>Préférences</h2>` +
    `<p class="hint">Réglages propres à ce navigateur (rien n'est partagé avec les autres ` +
    `participants).</p>` +
    themeSection(p) +
    accessSection(p) +
    (ctx.home ? '' : startupSection(ctx, p)) +
    networkSection(ctx) +
    backupSection() +
    (`<div class="row">` +
      `<button type="button" class="ghost" data-act="cancel">Annuler</button>` +
      `<button type="submit" class="primary">Enregistrer</button></div></form>`)
  )
}

function wirePrefsFiles(d, ctx, end, fail) {
  d.querySelector('[data-act="exp"]').onclick = () => ctx.exportPrefs()
  const f = d.querySelector('#pfile')
  d.querySelector('[data-act="imp"]').onclick = () => f.click()
  f.onchange = async () => {
    if (f.files[0] && (await ctx.importPrefs(f.files[0]))) {
      end(null)
      location.reload()
    } else fail('Fichier de préférences non reconnu.')
  }
  d.querySelector('[data-act="idexp"]').onclick = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(identityBlob())
    a.download = 'lampyris-identite.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const idf = d.querySelector('#idfile')
  d.querySelector('[data-act="idimp"]').onclick = () => idf.click()
  idf.onchange = async () => {
    if (idf.files[0] && (await importIdentity(idf.files[0]))) {
      end(null)
      location.reload()
    } else fail("Fichier d'identité non reconnu.")
  }
  d.querySelector('[data-act="reset"]').onclick = () => {
    if (confirm('Réinitialiser toutes les préférences de ce navigateur ?')) {
      ctx.reset()
      end(null)
      location.reload()
    }
  }
}

function readLocalPrefs(d, ctx, p) {
  const out = {
    theme: d.querySelector('input[name=theme]:checked').value,
    reduceMotion: d.querySelector('[name=rm]').checked,
    scale: parseFloat(d.querySelector('[name=scale]').value) || 1,
    contrast: d.querySelector('[name=hc]').checked,
    cb: d.querySelector('[name=cb]').checked,
    tool0: p.tool0,
    hidden: [],
    keys: {},
  }
  let reload = false
  if (!ctx.home) {
    out.tool0 = d.querySelector('[name=t0]').value
    out.hidden = [...d.querySelectorAll('[data-tool]')]
      .filter((c) => !c.checked && !c.disabled)
      .map((c) => c.dataset.tool)
    const used = new Map(Object.entries(ctx.reserved || {}))
    for (const i of d.querySelectorAll('[data-key]')) {
      const v = i.value.trim().toLowerCase()
      if (!/^[a-z0-9]$/.test(v)) return { error: 'Chaque raccourci est une lettre ou un chiffre.' }
      if (used.has(v) && !i.disabled)
        return {
          error:
            `La touche « ${v.toUpperCase()} » est utilisée deux fois (${used.get(v)}` +
            ` et ${i.getAttribute('aria-label').replace('Raccourci : ', '')}).`,
        }
      used.set(v, i.getAttribute('aria-label').replace('Raccourci : ', ''))
      if (!i.disabled && v !== String(ctx.defKeys[i.dataset.key]).toLowerCase())
        out.keys[i.dataset.key] = v
    }
    reload =
      JSON.stringify(out.keys) !== JSON.stringify(ctx.prefs.keys) ||
      JSON.stringify(out.hidden) !== JSON.stringify(ctx.prefs.hidden)
  }
  return { out, reload }
}

export function askPrefs(ctx) {
  const p = JSON.parse(JSON.stringify(ctx.prefs))
  return run(prefsHtml(ctx, p), (d, end) => {
    d.classList.add('wide')
    const err = d.querySelector('.error')
    const fail = (m) => {
      err.textContent = m
      err.hidden = false
    }
    d.querySelectorAll('input[name=theme]').forEach(
      (r) => (r.onchange = () => ctx.preview(r.value)),
    )
    let saved = false
    d.addEventListener('close', () => {
      if (!saved) ctx.preview(ctx.prefs.theme)
    })
    d.querySelector('[data-act="defkeys"]')?.addEventListener('click', () =>
      d
        .querySelectorAll('[data-key]')
        .forEach((i) => (i.value = String(ctx.defKeys[i.dataset.key] || '').toLowerCase())),
    )
    wirePrefsFiles(d, ctx, end, fail)
    d.querySelector('form').onsubmit = (e) => {
      e.preventDefault()
      const local = readLocalPrefs(d, ctx, p)
      if (local.error) return fail(local.error)
      let { reload } = local
      const sg = parseSigText(d.querySelector('[name=sig]').value),
        ic = parseIceText(d.querySelector('[name=ice]').value)
      if (sg.error || ic.error) return fail(sg.error || ic.error)
      const net = { sig: sg.list, ice: ic.list }
      const netChanged =
        JSON.stringify(net) !== JSON.stringify({ sig: ctx.net.sig, ice: ctx.net.ice })
      if (netChanged) reload = true
      saved = true
      end({
        net,
        prefs: local.out,
        minimap: ctx.home ? ctx.minimap : d.querySelector('[name=mm]').checked,
        reload,
      })
    }
  })
}

export function askInvite(opts) {
  const modes = [opts.edit && ['edit', 'Modification'], ['ro', 'Lecture seule']].filter(Boolean)
  const html =
    `<form class="invite"><h2>Inviter des participants</h2>` +
    (`<div class="kinds">` +
      modes
        .map(
          ([v, t], i) =>
            `<label class="kind"><input type="radio" name="mode" value="${v}"` +
            `${i === 0 ? ' checked' : ''}> ${t}</label>`,
        )
        .join('') +
      `</div>`) +
    (`<label>Lien<span class="copyrow"><input readonly data-f="link">` +
      `<button type="button" class="ghost" data-copy="link">Copier</button></span></label>`) +
    (`<label>Code<span class="copyrow"><input readonly data-f="code">` +
      `<button type="button" class="ghost" data-copy="code">Copier</button></span></label>`) +
    `<div class="qr" aria-label="QR code du lien d'invitation"></div>` +
    `<p class="hint" data-f="hint"></p>` +
    (`<div class="row">` +
      `<button type="button" class="primary" data-act="cancel">Fermer</button></div></form>`)
  return run(html, (d) => {
    const q = (f) => d.querySelector(`[data-f="${f}"]`)
    let qrLib = null
    const fill = async () => {
      const m = d.querySelector('input[name=mode]:checked').value,
        o = opts[m]
      q('link').value = o.link
      q('code').value = o.code
      q('hint').textContent =
        m === 'ro'
          ? "Lecture seule : l'interface d'édition est désactivée chez la personne qui " +
            "ouvre ce lien. Respecté par Lampyris, mais sans serveur pour l'imposer il ne " +
            "protège pas contre quelqu'un de malveillant qui détient la clé du tableau."
          : 'Les personnes qui ont ce lien ou ce code peuvent modifier le tableau. La clé ' +
            "de chiffrement est dans le lien : ne le diffusez qu'à ceux que vous voulez inviter."
      try {
        qrLib = qrLib || (await import('qrcode-generator')).default
        const qr = qrLib(0, 'M')
        qr.addData(o.link)
        qr.make()
        d.querySelector('.qr').innerHTML = qr.createSvgTag({
          cellSize: 4,
          margin: 2,
          scalable: true,
        })
      } catch {
        d.querySelector('.qr').textContent = ''
      }
    }
    d.querySelectorAll('input[name=mode]').forEach((r) => (r.onchange = fill))
    d.querySelectorAll('[data-copy]').forEach(
      (b) =>
        (b.onclick = async () => {
          const v = q(b.dataset.copy).value
          try {
            await navigator.clipboard.writeText(v)
            b.textContent = 'Copié'
          } catch {
            q(b.dataset.copy).select()
            b.textContent = 'Ctrl+C'
          }
          setTimeout(() => (b.textContent = 'Copier'), 1500)
        }),
    )
    fill()
  })
}
