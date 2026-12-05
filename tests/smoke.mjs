import { createServer } from 'vite'
import { chromium } from 'playwright'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const server = await createServer({
  root,
  logLevel: 'error',
  server: { port: 0, host: '127.0.0.1' },
})
await server.listen()
const BASE = `http://127.0.0.1:${server.httpServer.address().port}/`
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--no-sandbox'],
})
const tmp = mkdtempSync(join(tmpdir(), 'pb-'))
const SAFARI_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like ' +
  'Gecko) Version/17.0 Safari/605.1.15'

let failed = 0
const ok = (cond, name, extra = '') => {
  console.log(`${cond ? '  ✓' : '  ✗'} ${name}${cond ? '' : ' ' + extra}`)
  if (!cond) failed++
}
const rnd = () => Math.random().toString(36).slice(2, 10)

// attend dom immobile 150 ms, 2 s max, reprend si navigation
const settle = async (page, quiet = 150) => {
  for (let essai = 0; ; essai++) {
    try {
      return await page.evaluate(
        (q) =>
          new Promise((resolve) => {
            let timer
            const finish = () => {
              obs.disconnect()
              resolve()
            }
            const arm = () => {
              clearTimeout(timer)
              timer = setTimeout(
                () => requestAnimationFrame(() => requestAnimationFrame(finish)),
                q,
              )
            }
            const obs = new MutationObserver(arm)
            obs.observe(document, {
              subtree: true,
              childList: true,
              attributes: true,
              characterData: true,
            })
            arm()
            setTimeout(finish, 2000)
          }),
        quiet,
      )
    } catch (e) {
      if (essai >= 3 || !/context was destroyed|navigation/.test(e.message)) throw e
      await page.waitForLoadState('domcontentloaded')
    }
  }
}
// attend une condition, false au lieu de planter
const until = (page, fn, arg, timeout = 6000) =>
  page.waitForFunction(fn, arg, { timeout }).then(
    () => true,
    () => false,
  )
// attente voulue, vérifier que rien bouge ou qu'un chrono avance
const observe = (page, ms) => page.waitForTimeout(ms)
// attend l'accueil, le pseudo ou le tableau
const ready = async (page) => {
  await page.waitForFunction(
    () =>
      document.querySelector('#toolbar') ||
      document.querySelector('input[name="txt"]') ||
      document.querySelector('#home'),
  )
  await settle(page)
}

async function open(room, opts = {}, ctx) {
  ctx =
    ctx ||
    (await browser.newContext({
      viewport: { width: 1400, height: 800 },
      acceptDownloads: true,
      ...opts,
    }))
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/WebSocket|Failed to load resource/.test(m.text()))
      errors.push(m.text())
  })
  await page.goto(`${BASE}#room=${room}&key=k`)
  await ready(page)
  const name = page.locator('input[name="txt"]')
  if (await name.count()) {
    await name.fill('Test')
    await page.keyboard.press('Enter')
    await settle(page)
  }
  return { page, ctx, errors }
}
const count = (page) => page.$eval('#world', (w) => w.children.length)
// importe et attend de nouveaux éléments
const importFile = async (page, selector, file) => {
  const before = await count(page)
  await page.setInputFiles(selector, file)
  await until(page, (n) => document.querySelector('#world').children.length > n, before)
  await settle(page)
}
const rect = (page, sel) =>
  page
    .$eval(sel, (el) => {
      const r = el.getBoundingClientRect()
      return el.offsetParent === null && getComputedStyle(el).position !== 'fixed'
        ? null
        : { x: r.x, y: r.y, w: r.width, h: r.height }
    })
    .catch(() => null)
const overlap = (a, b) =>
  a && b && !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y)

// une section qui plante n'arrête pas les suivante
async function section(title, run) {
  console.log(title)
  try {
    await run()
  } catch (e) {
    console.error(`  ✗ la section s'est arrêtée : ${e.message}`)
    failed++
  }
}

try {
  const sample = {
    format: 'peerboard',
    version: 1,
    title: 't',
    layers: [],
    elements: [
      {
        id: 'a1',
        type: 'sticky',
        x: 0,
        y: 0,
        w: 220,
        h: 160,
        color: '#ffd966',
        text: 'Bonjour éà « test »\nDeuxième ligne',
        fs: 18,
        z: 1,
      },
      {
        id: 'a2',
        type: 'rect',
        x: 300,
        y: 0,
        w: 200,
        h: 120,
        color: '#4f6bed',
        text: 'Forme tournée',
        rot: 30,
        z: 2,
        fs: 20,
      },
      {
        id: 'a3',
        type: 'text',
        x: 0,
        y: 250,
        w: 260,
        h: 80,
        color: '#222222',
        text: 'Texte libre (parenthèses)',
        fs: 24,
        z: 3,
      },
      {
        id: 'x1',
        type: 'sticky',
        x: 'oops',
        y: 400,
        w: 100,
        h: 60,
        color: 'url(javascript:alert(1))',
        text: '<img src=x onerror=window.__pwned=1>',
        z: 4,
      },
      {
        id: 'x2',
        type: 'image',
        x: 500,
        y: 400,
        w: 50,
        h: 50,
        src: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
        z: 5,
      },
    ],
  }
  const file = join(tmp, 'sample.peerboard.json')
  writeFileSync(file, JSON.stringify(sample))
  await section('Accueil', async () => {
    {
      const page = await (await browser.newContext()).newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.goto(BASE)
      await ready(page)
      ok((await page.title()) === 'Lampyris', 'se charge')
      ok(errors.length === 0, 'aucune erreur JavaScript', errors.join(' | '))
      await page.click('#newProject').catch(() => {})
    }
  })
  await section("Barres d'outils : aucun chevauchement", async () => {
    for (const [w, h] of [
      [1400, 800],
      [1024, 700],
      [800, 600],
      [390, 800],
    ]) {
      const { page, ctx } = await open('lay' + rnd(), { viewport: { width: w, height: h } })
      const ids = ['#topleft', '#topbar', '#toolbar', '#zoom', '#tools2']
      const r = Object.fromEntries(
        await Promise.all(ids.map(async (i) => [i, await rect(page, i)])),
      )
      const bad = []
      for (let i = 0; i < ids.length; i++)
        for (let j = i + 1; j < ids.length; j++)
          if (overlap(r[ids[i]], r[ids[j]])) bad.push(ids[i] + '×' + ids[j])
      ok(bad.length === 0, `${w}×${h}`, bad.join(', '))
      await ctx.close()
    }
  })
  await section('Outils de dessin', async () => {
    {
      const { page, ctx, errors } = await open('tools' + rnd())
      const tools = await page.$$eval('#toolbar [data-tool]', (els) =>
        els.map((e) => e.dataset.tool),
      )
      let x = 300,
        y = 150
      for (const t of tools.filter(
        (t) => !['select', 'hand', 'eraser', 'text', 'laser'].includes(t),
      )) {
        const before = await count(page)
        await page.click(`#toolbar [data-tool="${t}"]`)
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x + 80, y + 40, { steps: 5 })
        await page.mouse.move(x + 120, y + 70, { steps: 5 })
        await page.mouse.up()
        await page.keyboard.press('Escape')
        ok((await count(page)) === before + 1, `outil « ${t} » crée un élément`)
        x += 150
        if (x > 1000) {
          x = 300
          y += 150
        }
      }
      ok(errors.length === 0, 'aucune erreur JavaScript', errors.join(' | '))
      await ctx.close()
    }
  })
  await section('Export / import / synchronisation', async () => {
    {
      const { page, ctx, errors } = await open('exp' + rnd())
      await importFile(page, 'input[type=file][accept*="json"]', file)
      ok(
        (await count(page)) === 5,
        'import JSON : 5 éléments (ancien format « peerboard » toujours accepté)',
      )
      ok(
        !(await page.evaluate(() => window.__pwned)),
        "le HTML injecté dans un texte n'est pas exécuté",
      )
      ok(
        (await page.$$eval('#world image[href^="data:image/svg"]', (n) => n.length)) === 0,
        'image SVG refusée',
      )

      const dl = async (kind) => {
        await page.click('#exportBtn')
        const [d] = await Promise.all([
          page.waitForEvent('download', { timeout: 10000 }),
          page.click(`[data-export="${kind}"]`),
        ])
        const f = join(tmp, d.suggestedFilename())
        await d.saveAs(f)
        return f
      }
      const png = readFileSync(await dl('png'))
      ok(png.slice(1, 4).toString() === 'PNG', 'export PNG')
      const svgTxt = readFileSync(await dl('svg'), 'utf8')
      ok(
        svgTxt.startsWith('<svg') && !/onerror/.test(svgTxt.replace(/&lt;[^]*?&gt;/g, '')),
        'export SVG sain',
      )
      const pdf = readFileSync(await dl('pdf'), 'latin1')
      ok(
        pdf.startsWith('%PDF-1.4') &&
          pdf.includes('/BaseFont /Helvetica') &&
          pdf.includes('3 Tr') &&
          /Bonjour/.test(pdf),
        'export PDF avec texte sélectionnable',
      )
      const json = JSON.parse(readFileSync(await dl('json'), 'utf8'))
      ok(json.format === 'lampyris' && json.elements.length === 5, 'export JSON')

      const b = await open('imp' + rnd())
      await b.page.setInputFiles(
        'input[type=file][accept*="json"]',
        join(tmp, 'lampyris.lampyris.json'),
      )
      await settle(b.page)
      ok((await count(b.page)) === 5, 'aller-retour export → import (format « lampyris »)')
      await b.ctx.close()

      const fut = join(tmp, 'future.json')
      writeFileSync(fut, JSON.stringify({ ...sample, version: 99 }))
      const c = await open('fut' + rnd())
      await c.page.setInputFiles('input[type=file][accept*="json"]', fut)
      await until(c.page, () =>
        /version plus récente/.test(document.querySelector('#toast').textContent),
      )
      ok((await count(c.page)) === 0, 'sauvegarde de version future refusée')
      await c.ctx.close()

      const room = 'sync' + rnd()
      const a1 = await open(room)
      await importFile(a1.page, 'input[type=file][accept*="json"]', file)
      const a2 = await open(room, {}, a1.ctx)
      await until(a2.page, () => document.querySelector('#world').children.length === 5)
      ok((await count(a2.page)) === 5, 'synchronisation entre onglets')
      ok(
        errors.length + a1.errors.length + a2.errors.length === 0,
        'aucune erreur JavaScript',
        [...errors, ...a1.errors, ...a2.errors].join(' | '),
      )
      await ctx.close()
      await a1.ctx.close()
    }
  })
  await section("Menu des formes, miniature d'un tableau vide", async () => {
    {
      const { page, ctx, errors } = await open('shp' + rnd())
      await page.click('#shapeCaret')
      await observe(page, 4500)
      ok(
        (await page.$('#fatal')) === null,
        "aucun écran d'erreur « Lampyris a rencontré une erreur »",
      )
      ok(errors.length === 0, 'aucune erreur JavaScript', errors.join(' | '))
      await ctx.close()
    }
  })
  await section('Mini-carte', async () => {
    {
      const { page, ctx } = await open('mmap' + rnd())
      await page.click('#mmBtn')
      const r = await rect(page, '#minimap')
      ok(
        r && r.x + r.w > 1400 / 2 && r.y + r.h > 800 / 2 && r.w < 300,
        'en bas à droite, petite',
        JSON.stringify(r),
      )
      ok(
        !overlap(r, await rect(page, '#tools2')) && !overlap(r, await rect(page, '#toolbar')),
        'ne chevauche ni les outils de droite ni la barre du bas',
      )
      ok(
        await page.$eval('#mmBtn', (b) => b.classList.contains('active')),
        'bouton de la barre : état actif',
      )
      await page.click('#mmBtn')
      const mmHidden = () => page.$eval('#minimap', (m) => m.hidden)
      ok(
        (await mmHidden()) && !(await page.$eval('#mmBtn', (b) => b.classList.contains('active'))),
        'le bouton de la barre la réduit',
      )
      await page.keyboard.press('m')
      ok(!(await mmHidden()), 'le raccourci M la rouvre')
      await ctx.close()
    }
    for (const [w, h] of [
      [1024, 700],
      [800, 600],
      [390, 800],
    ]) {
      const { page, ctx } = await open('mmap' + rnd(), { viewport: { width: w, height: h } })
      await page.click('#mmBtn').catch(() => {})
      if (await page.$eval('#minimap', (m) => m.hidden)) await page.keyboard.press('m')
      const r = await rect(page, '#minimap')
      const bad = []
      for (const id of ['#toolbar', '#zoom', '#tools2', '#topbar', '#topleft'])
        if (overlap(r, await rect(page, id))) bad.push(id)
      ok(r && bad.length === 0, `mini-carte ${w}×${h} sans chevauchement`, bad.join(', '))
      await ctx.close()
    }
  })
  await section('Carte mentale : le nœud apparaît du côté du « + » cliqué', async () => {
    {
      const { page, ctx, errors } = await open('mind' + rnd())
      await page.click('#toolbar [data-tool="mindmap"]')
      await page.mouse.click(700, 400)
      await settle(page)
      await page.keyboard.press('Escape')
      const nodes = () =>
        page.$$eval('#world > [data-id]', (gs) =>
          gs
            .map((g) => {
              const r = g.getBoundingClientRect()
              return {
                id: g.dataset.id,
                cx: r.x + r.width / 2,
                cy: r.y + r.height / 2,
                w: r.width,
                h: r.height,
              }
            })
            .filter((n) => n.w > 100 && n.h > 20),
        )
      const ids0 = new Set((await nodes()).map((n) => n.id))
      const root = (await nodes())[0]
      const add = async (id, dir) => {
        await settle(page)
        const g = await page.$(`#world > [data-id="${id}"]`)
        const b = await g.boundingBox()
        for (let t = 0; t < 4; t++) {
          await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
          if (
            await page.waitForSelector(`#overlay [data-qc="${dir}"]`, { timeout: 1500 }).then(
              () => true,
              () => false,
            )
          )
            break
          await page.keyboard.press('Escape')
          await settle(page)
        }
        const before = new Set((await nodes()).map((n) => n.id))
        await page.click(`#overlay [data-qc="${dir}"]`)
        await settle(page)
        await page.keyboard.press('Escape')
        const now = await nodes()
        return now.find((n) => !before.has(n.id))
      }
      const rootX = (await nodes()).find((n) => n.id === root.id).cx
      const a = await add(root.id, 'l')
      ok(a && a.cx < rootX, '« + » gauche de la racine → à gauche')
      const b = await add(root.id, 'r')
      ok(b && b.cx > rootX, '« + » droite de la racine → à droite')
      const c = await add(root.id, 'l')
      ok(c && c.cx < rootX, 'second « + » gauche → toujours à gauche')
      const a2 = (await nodes()).find((n) => n.id === a.id)
      ok(a2.cx < rootX, "la première branche gauche n'a pas changé de côté")
      const d = await add(a.id, 'l')
      ok(d && d.cx < a2.cx, "enfant d'une branche gauche → plus à gauche")
      const f = await add(b.id, 'r')
      ok(
        f && f.cx > (await nodes()).find((n) => n.id === b.id).cx,
        "enfant d'une branche droite → plus à droite",
      )
      const rootNow = () => nodes().then((ns) => ns.find((n) => n.id === root.id))
      const rn = await rootNow()
      const up = await add(root.id, 't')
      ok(
        up && up.cy < rn.cy - 20 && Math.abs(up.cx - rn.cx) < 5,
        '« + » haut de la racine → au-dessus',
      )
      const dn = await add(root.id, 'b')
      ok(
        dn && dn.cy > rn.cy + 20 && Math.abs(dn.cx - rn.cx) < 5,
        '« + » bas de la racine → en dessous',
      )
      const g = await add(root.id, 'l')
      ok(g && g.cx < rootX, 'nouvelle branche gauche après ces ajouts')
      const up2 = (await nodes()).find((n) => n.id === up.id),
        dn2 = (await nodes()).find((n) => n.id === dn.id)
      ok(
        up2.cy < rn.cy &&
          Math.abs(up2.cx - rn.cx) < 5 &&
          dn2.cy > rn.cy &&
          Math.abs(dn2.cx - rn.cx) < 5,
        'les nœuds du haut / du bas restent en place',
      )
      const au = await add(a.id, 't')
      const a3 = (await nodes()).find((n) => n.id === a.id)
      ok(
        au && au.cy < a3.cy - 20 && Math.abs(au.cx - a3.cx) < 5,
        "« + » haut d'une branche → au-dessus d'elle",
      )
      const all = await nodes()
      let clash = 0
      for (let i = 0; i < all.length; i++)
        for (let j = i + 1; j < all.length; j++) {
          const A = all[i],
            B = all[j]
          if (
            Math.abs(A.cx - B.cx) * 2 < A.w + B.w - 4 &&
            Math.abs(A.cy - B.cy) * 2 < A.h + B.h - 4
          )
            clash++
        }
      ok(
        clash === 0,
        'aucun nœud ne se chevauche',
        JSON.stringify(
          all.map((n) => [Math.round(n.cx), Math.round(n.cy), Math.round(n.w), Math.round(n.h)]),
        ),
      )
      ok(errors.length === 0, 'aucune erreur JavaScript', errors.join(' | '))
      await ctx.close()
    }
  })
  await section('Préférences réseau (signalisation, STUN/TURN)', async () => {
    {
      const { page, ctx, errors } = await open('net' + rnd())
      await page.click('#prefsBtn')
      await page.fill('textarea[name=sig]', 'http://pas-un-ws')
      await page.click('form.prefs button[type=submit]')
      ok(
        (await page.textContent('form.prefs .error')).includes('signalisation'),
        'signalisation invalide refusée',
      )
      await page.fill('textarea[name=sig]', 'wss://signal.exemple.org')
      await page.fill('textarea[name=ice]', 'turn:turn.exemple.org:3478')
      await page.click('form.prefs button[type=submit]')
      ok(
        (await page.textContent('form.prefs .error')).includes('TURN'),
        'TURN sans identifiants refusé',
      )
      await page.fill(
        'textarea[name=ice]',
        'stun:stun.exemple.org:3478\nturn:turn.exemple.org:3478|bob|secret',
      )
      await Promise.all([
        page.waitForNavigation().catch(() => {}),
        page.click('form.prefs button[type=submit]'),
      ])
      await until(page, () => !!localStorage.getItem('pb-net'))
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pb-net')))
      ok(
        saved.sig[0] === 'wss://signal.exemple.org' &&
          saved.ice.length === 2 &&
          saved.ice[1].username === 'bob',
        'réglages enregistrés',
      )
      ok(
        await page.evaluate(() => {
          const l = []
          for (const k of Object.keys(localStorage)) l.push(k)
          return l.includes('pb-net')
        }),
        'présents dans les préférences exportables',
      )
      ok(errors.length === 0, 'aucune erreur JavaScript', errors.join(' | '))
      await ctx.close()
    }
  })
  await section('Participants', async () => {
    {
      const { page, ctx, errors } = await open('ppl' + rnd())
      await page.evaluate(() => {
        window.__toasts = []
        new MutationObserver(() => {
          const t = document.querySelector('#toast').textContent
          if (t) window.__toasts.push(t)
        }).observe(document.querySelector('#toast'), {
          childList: true,
          characterData: true,
          subtree: true,
          attributes: true,
        })
      })
      // pas d'annonce les 2.5 premières seconde
      await observe(page, 2800)
      const room = new URL(page.url()).hash
      const p2 = await ctx.newPage()
      await p2.addInitScript(() => {
        localStorage.setItem(
          'pb-profile',
          JSON.stringify({ id: 'autre-personne-1', names: ['Bea'] }),
        )
      })
      p2.on('pageerror', (e) => errors.push(String(e)))
      await p2.goto(BASE + room)
      await ready(p2)
      if (await p2.$('input[name="txt"]')) {
        await p2.fill('input[name="txt"]', 'Bea')
        await p2.keyboard.press('Enter')
      }
      const toastSeen = (re) =>
        page
          .waitForFunction((src) => window.__toasts.some((t) => new RegExp(src).test(t)), re, {
            timeout: 8000,
          })
          .then(
            () => true,
            () => false,
          )
      ok(await toastSeen('a rejoint le tableau'), "notification d'arrivée")
      await page.click('#peers')
      ok(
        (await page.textContent('#peopleMenu h3')).includes('Participants (2)'),
        'liste : 2 participants',
      )
      ok((await page.$$eval('#peopleMenu li', (l) => l.length)) === 2, 'une ligne par personne')
      await page.uncheck('[data-pm="avatars"]')
      ok(
        (await page.$$eval('#peers .avatar', (a) => a.length)) === 1 &&
          (await page.textContent('#peers')).trim() === '2',
        'avatars masqués : compteur seul',
      )
      await page.check('[data-pm="avatars"]')
      await p2.close({ runBeforeUnload: true })
      ok(await toastSeen('a quitté le tableau'), 'notification de départ')
      ok(errors.length === 0, 'aucune erreur JavaScript', errors.join(' | '))
      await ctx.close()
    }
  })
  await section('Lot 2 : sauvegarde, invitation, lecture seule, corbeille', async () => {
    {
      const room = 'lot2' + rnd()
      const { page, ctx, errors } = await open(room)
      const draw = async (pg, x, y) => {
        await pg.click('#toolbar [data-tool="shape"]')
        await pg.mouse.move(x, y)
        await pg.mouse.down()
        await pg.mouse.move(x + 90, y + 60, { steps: 5 })
        await pg.mouse.up()
        await pg.keyboard.press('Escape')
      }
      await draw(page, 300, 200)
      ok((await page.textContent('#saveState')).length > 0, 'indicateur de sauvegarde affiché')
      await page
        .waitForFunction(
          () => document.querySelector('#saveState')?.classList.contains('saved'),
          null,
          { timeout: 4000 },
        )
        .then(() => ok(true, 'indicateur : « Enregistré » après la modification'))
        .catch(() => ok(false, 'indicateur : « Enregistré » après la modification'))

      await page.click('#share')
      await settle(page)
      const link = await page.inputValue('dialog [data-f="link"]'),
        code = await page.inputValue('dialog [data-f="code"]')
      ok(
        link.includes('room=' + room) && !link.includes('ro=1'),
        'invitation : lien de modification',
      )
      ok(code === room + '.k', 'invitation : code court « salle.clé »', code)
      ok(
        (await page.$$eval('dialog .qr svg', (n) => n.length)) === 1,
        'invitation : QR code affiché',
      )
      await page.check('dialog input[value="ro"]')
      await settle(page)
      ok(
        (await page.inputValue('dialog [data-f="link"]')).includes('ro=1') &&
          (await page.inputValue('dialog [data-f="code"]')).endsWith('.ro'),
        'invitation : lien et code en lecture seule',
      )
      await page.keyboard.press('Escape')
      await settle(page)

      const home = await ctx.newPage()
      await home.goto(BASE)
      await ready(home)
      await home.fill('#joinInput', 'abcd1234.k.ro')
      await home.press('#joinInput', 'Enter')
      await settle(home)
      ok(
        /room=abcd1234/.test(await home.evaluate(() => location.hash)) &&
          (await home.evaluate(() => location.hash)).includes('ro=1'),
        'accueil : un code « salle.clé.ro » ouvre le projet en lecture seule',
      )
      await home.close()

      const ro = await ctx.newPage()
      const roErr = []
      ro.on('pageerror', (e) => roErr.push(String(e)))
      await ro.goto(`${BASE}#room=${room}&key=k&ro=1`)
      await ready(ro)
      const name = ro.locator('input[name="txt"]')
      if (await name.count()) {
        await name.fill('Lect')
        await ro.keyboard.press('Enter')
        await settle(ro)
      }
      ok((await count(ro)) === 1, 'lecture seule : le contenu existant est affiché')
      ok(await ro.$eval('body', (b) => b.classList.contains('ro')), 'lecture seule : mode actif')
      ok(
        (
          await ro.$$eval('#toolbar [data-tool]', (e) =>
            e.filter((b) => b.offsetParent !== null).map((b) => b.dataset.tool),
          )
        ).every((t) => ['select', 'hand', 'laser'].includes(t)),
        'lecture seule : seuls sélection, main et laser restent',
      )
      await ro.keyboard.press('r')
      await ro.mouse.move(600, 300)
      await ro.mouse.down()
      await ro.mouse.move(700, 360, { steps: 5 })
      await ro.mouse.up()
      ok((await count(ro)) === 1, 'lecture seule : impossible de dessiner')
      await ro.keyboard.press('Control+a')
      await ro.keyboard.press('Delete')
      await settle(ro)
      ok(
        (await count(ro)) === 1 && (await count(page)) === 1,
        'lecture seule : impossible de supprimer (ni chez les autres)',
      )
      await draw(page, 600, 200)
      await settle(ro)
      ok((await count(ro)) === 2, 'lecture seule : reçoit toujours les modifications des autres')
      ok(roErr.length === 0, 'lecture seule : aucune erreur JavaScript', roErr.join(' | '))
      await ro.close()

      await page.keyboard.press('Control+a')
      await page.keyboard.press('Delete')
      await settle(page)
      ok(
        (await count(page)) === 0 && (await page.textContent('#trashBtn span')) === '2',
        'corbeille : 2 éléments supprimés comptés',
      )
      await page.click('#trashBtn')
      await settle(page)
      ok(
        (await page.$$eval('#trashMenu [data-restore]', (n) => n.length)) === 2,
        'corbeille : liste des éléments supprimés',
      )
      await page.click('#trashMenu [data-restore] >> nth=0')
      await settle(page)
      ok(
        (await count(page)) === 1 &&
          (await page.$$eval('#trashMenu [data-restore]', (n) => n.length)) === 1,
        'corbeille : restauration d’un élément',
      )
      await page.click('#trashMenu [data-tact="all"]')
      await settle(page)
      ok((await count(page)) === 2, 'corbeille : tout restaurer')
      await page.keyboard.press('Escape')
      await page.keyboard.press('Control+a')
      await page.keyboard.press('Delete')
      await page.keyboard.press('Control+z')
      await settle(page)
      ok(
        (await count(page)) === 2 && (await page.$eval('#trashBtn span', (e) => e.hidden)),
        "corbeille : l'annulation (Ctrl+Z) vide l'entrée correspondante",
      )
      ok(errors.length === 0, 'aucune erreur JavaScript', errors.join(' | '))
      await ctx.close()
    }
  })
  await section('Lot 3 : laser, réactions, identité, PWA', async () => {
    {
      const room = 'lot3' + rnd()
      const a = await open(room)
      const b = await a.ctx.newPage()
      const bErr = []
      b.on('pageerror', (e) => bErr.push(String(e)))
      await b.goto(`${a.page.url().split('#')[0]}#room=${room}&key=k&ro=1`)
      await ready(b)
      const nm = b.locator('input[name="txt"]')
      if (await nm.count()) {
        await nm.fill('Lect')
        await b.keyboard.press('Enter')
        await settle(b)
      }
      const fx = (pg, sel) => pg.$$eval('#fx ' + sel, (n) => n.length)

      await a.page.click('#toolbar [data-tool="laser"]')
      const before = await count(a.page)
      await a.page.mouse.move(400, 300)
      await a.page.mouse.move(520, 360, { steps: 6 })
      await a.page.mouse.move(600, 340, { steps: 6 })
      await until(a.page, () => document.querySelectorAll('#fx circle').length >= 3)
      await until(b, () => document.querySelectorAll('#fx circle').length >= 3)
      ok((await fx(a.page, 'circle')) >= 3, 'laser : pointeur visible chez soi')
      ok((await fx(b, 'circle')) >= 3, 'laser : visible chez les autres (même en lecture seule)')
      ok((await count(a.page)) === before, "laser : rien n'est écrit dans le document")
      await until(a.page, () => document.querySelectorAll('#fx circle').length === 0)
      await until(b, () => document.querySelectorAll('#fx circle').length === 0)
      ok(
        (await fx(a.page, 'circle')) === 0 && (await fx(b, 'circle')) === 0,
        "laser : la traînée s'estompe",
      )
      await a.page.keyboard.press('v')

      await b.click('#reactBtn')
      ok(!(await b.$eval('#reactMenu', (m) => m.hidden)), 'réactions : menu ouvert')
      await b.click('#reactMenu [data-react="🎉"]')
      await until(b, () => document.querySelectorAll('#fx text').length === 1)
      await until(a.page, () => document.querySelectorAll('#fx text').length === 1)
      ok(
        (await fx(b, 'text')) === 1 && (await fx(a.page, 'text')) === 1,
        'réactions : visibles chez soi et chez les autres',
      )
      ok((await a.page.textContent('#fx text')).includes('🎉'), 'réactions : bon emoji')
      await until(a.page, () => document.querySelectorAll('#fx text').length === 0)
      ok((await fx(a.page, 'text')) === 0, 'réactions : disparaissent')
      ok(
        bErr.length === 0 && a.errors.length === 0,
        'laser / réactions : aucune erreur JavaScript',
        [...bErr, ...a.errors].join(' | '),
      )
      await b.close()

      await a.page.click('#prefsBtn')
      await settle(a.page)
      const [dl] = await Promise.all([
        a.page.waitForEvent('download'),
        a.page.click('dialog [data-act="idexp"]'),
      ])
      const idFile = await dl.path()
      const exported = JSON.parse((await import('node:fs')).readFileSync(idFile, 'utf8'))
      const stored = JSON.parse(await a.page.evaluate(() => localStorage.getItem('pb-profile')))
      ok(
        exported.format === 'lampyris-identity' && exported.id === stored.id,
        'identité : export (identifiant identique à celui du navigateur)',
      )
      const fs = await import('node:fs'),
        os = await import('node:os')
      const tmp = os.tmpdir() + '/pb-identity-' + rnd() + '.json'
      fs.writeFileSync(
        tmp,
        JSON.stringify({
          format: 'peerboard-identity',
          version: 1,
          id: 'abcdef123456WXYZ',
          names: ['Zoé', 'Max'],
        }),
      )
      await a.page.setInputFiles('dialog #idfile', tmp)
      await until(
        a.page,
        () => JSON.parse(localStorage.getItem('pb-profile')).id === 'abcdef123456WXYZ',
      )
      await settle(a.page)
      const after = JSON.parse(await a.page.evaluate(() => localStorage.getItem('pb-profile')))
      ok(
        after.id === 'abcdef123456WXYZ' && after.names.join() === 'Zoé,Max',
        'identité : import (id et pseudos remplacés)',
      )
      fs.writeFileSync(tmp, JSON.stringify({ format: 'autre', id: 'x' }))
      await a.page.click('#prefsBtn')
      await settle(a.page)
      await a.page.setInputFiles('dialog #idfile', tmp)
      await until(a.page, () => !document.querySelector('dialog .error').hidden)
      ok(
        await a.page.$eval('dialog .error', (e) => !e.hidden),
        'identité : fichier invalide refusé',
      )
      await a.ctx.close()
    }
    {
      const { page, ctx } = await open('pwa' + rnd())
      const base = page.url().split('#')[0]
      const man = await (await page.request.get(base + 'manifest.webmanifest')).json()
      ok(
        man.name === 'Lampyris' && man.display === 'standalone' && man.icons.length >= 2,
        'PWA : manifeste valide',
      )
      ok(
        (
          await Promise.all(
            man.icons.map((i) => page.request.get(base + i.src).then((r) => r.ok())),
          )
        ).every(Boolean),
        'PWA : icônes accessibles',
      )
      ok(await page.$eval('link[rel=manifest]', (l) => !!l.href), 'PWA : manifeste référencé')
      ok(
        (await (await page.request.get(base + 'sw.js')).text()).includes(
          "addEventListener('fetch'",
        ),
        'PWA : service worker servi',
      )
      await ctx.close()
    }
  })
  await section('Lot 4 : miroir, reconnexion, qui modifie, minuteur, post-it', async () => {
    {
      const fs = await import('node:fs'),
        os = await import('node:os')
      const room = 'lot4' + rnd()
      const data = {
        format: 'peerboard',
        version: 1,
        title: 't',
        layers: [],
        elements: [
          {
            id: 'p1',
            type: 'poly',
            k: 'rtriangle',
            x: 200,
            y: 200,
            w: 100,
            h: 100,
            color: '#1f2430',
            z: 1,
          },
          { id: 'r1', type: 'rect', x: 500, y: 200, w: 100, h: 60, color: '#4f6bed', z: 2 },
          { id: 'l1', type: 'line', x: 200, y: 400, x2: 300, y2: 450, color: '#1f2430', z: 3 },
          {
            id: 's1',
            type: 'sticky',
            x: 500,
            y: 400,
            w: 200,
            h: 140,
            color: '#ffd966',
            text: 'Note',
            z: 4,
            au: 'Test',
            ct: Date.now() - 86400000,
            mt: Date.now() - 86400000,
            mb: 'Test',
          },
        ],
      }
      const file = os.tmpdir() + '/pb-lot4-' + rnd() + '.json'
      fs.writeFileSync(file, JSON.stringify(data))
      const { page, ctx, errors } = await open(room)
      await importFile(page, 'input[type=file][accept*="json"]', file)
      const SELS = {
        p1: '#world > g:has(polygon)',
        r1: '#world > g:has(rect[fill="#4f6bed"])',
        l1: '#world > g:has(line)',
        s1: '#world > g:has(rect[fill="#ffd966"])',
      }
      const box = (id) =>
        page
          .$eval(SELS[id], (g) => {
            const r = g.getBoundingClientRect()
            return { x: r.x, y: r.y, w: r.width, h: r.height }
          })
          .catch(async (e) => {
            console.log(
              'DBG',
              id,
              await page.$eval('#world', (w) =>
                w.innerHTML.replace(/style="[^"]*"/g, '').slice(0, 900),
              ),
            )
            throw e
          })
      const poly = () => page.$eval(SELS.p1 + ' polygon', (p) => p.getAttribute('points'))
      const sel = async (ids) => {
        await page.keyboard.press('Escape')
        for (const [i, id] of ids.entries()) {
          const b = await box(id)
          if (i) await page.keyboard.down('Shift')
          await page.mouse.click(b.x + b.w / 2, b.y + b.h / 2 + (id === 'p1' ? b.h / 4 : 0))
          if (i) await page.keyboard.up('Shift')
          await settle(page)
        }
      }

      await page.waitForSelector(SELS.s1, { timeout: 8000 })
      await settle(page)
      const p0 = await poly(),
        a0 = await box('p1'),
        b0 = await box('r1')
      await sel(['p1', 'r1'])
      await page.keyboard.press('Shift+H')
      await settle(page)
      const a1 = await box('p1'),
        b1 = await box('r1')
      ok(
        a1.x > b1.x && Math.abs(a1.x + a1.w - (b0.x + b0.w)) < 3 && Math.abs(b1.x - a0.x) < 3,
        'miroir H : les deux éléments échangent leur place',
      )
      ok((await poly()) !== p0, 'miroir H : la forme est retournée (pas seulement déplacée)')
      await page.keyboard.press('Control+z')
      await settle(page)
      ok((await poly()) === p0 && Math.abs((await box('p1')).x - a0.x) < 2, 'miroir H : annulable')
      await sel(['p1'])
      await page.keyboard.press('Shift+V')
      await settle(page)
      ok(
        await page
          .$eval(
            SELS.p1 +
              ' > g[transform*="rotate(-180"], ' +
              SELS.p1 +
              ' > g[transform*="rotate(180"]',
            () => true,
          )
          .catch(() => false),
        'miroir V : forme retournée (rotation de 180° + miroir)',
      )
      await page.keyboard.press('Control+z')
      await settle(page)
      await sel(['l1'])
      const l0 = await box('l1')
      await page.click('#props [data-act="fliph"]')
      await settle(page)
      const l1 = await box('l1')
      ok(
        Math.abs(l1.w - l0.w) < 2 && Math.abs(l1.x - l0.x) < 2,
        "miroir H d'un trait : même encombrement",
      )
      await page.keyboard.press('Control+z')
      await settle(page)

      await sel(['s1'])
      ok(
        !(await page.$eval(SELS.s1, (g) => !!g.querySelector('text'))),
        'post-it : pas de pied par défaut',
      )
      await page.click('#props [data-act="stinfo"]')
      await settle(page)
      ok(
        await page.$eval(SELS.s1, (g) => /Test ·/.test(g.querySelector('text')?.textContent || '')),
        'post-it : auteur et date affichés',
      )
      await page.click('#props [data-act="stinfo"]')
      await settle(page)
      ok(
        !(await page.$eval(SELS.s1, (g) => !!g.querySelector('text'))),
        'post-it : pied masqué à nouveau',
      )
      await page.keyboard.press('Escape')

      await page.click('#timerBtn')
      await settle(page)
      ok(
        !(await page.$eval('#timerMenu', (m) => m.hidden)) &&
          (await page.textContent('#timerMenu [data-td]')) === '05:00',
        'minuteur : 5 min par défaut',
      )
      await page.fill('#timerMenu [data-tdur]', '1')
      await page.press('#timerMenu [data-tdur]', 'Enter')
      await settle(page)
      ok((await page.textContent('#timerMenu [data-td]')) === '01:00', 'minuteur : durée réglable')
      await page.click('#timerMenu [data-tact="toggle"]')
      await until(page, () => /00:5\d/.test(document.querySelector('#timerChip').textContent))
      const left = await page.textContent('#timerChip')
      ok(
        !(await page.$eval('#timerChip', (c) => c.hidden)) && /00:5\d/.test(left),
        'minuteur : décompte visible',
        left,
      )
      const p2 = await ctx.newPage()
      await p2.goto(`${BASE}#room=${room}&key=k`)
      await ready(p2)
      ok(
        /00:[0-5]\d/.test(await p2.textContent('#timerChip')),
        'minuteur : partagé avec les autres participants',
      )
      await p2.close()
      await page.click('#timerMenu [data-tact="toggle"]')
      await settle(page)
      const frozen = await page.textContent('#timerChip')
      await observe(page, 1200)
      ok((await page.textContent('#timerChip')) === frozen, 'minuteur : pause')
      await page.click('#timerMenu [data-tm="up"]')
      await settle(page)
      await page.click('#timerMenu [data-tact="toggle"]')
      await until(page, () => /00:0[1-3]/.test(document.querySelector('#timerChip').textContent))
      ok(
        /00:0[1-3]/.test(await page.textContent('#timerChip')),
        'chronomètre : temps écoulé croissant',
      )
      await page.click('#timerMenu [data-tact="reset"]')
      await page.evaluate(() => {
        window.__toasts = []
        new MutationObserver(() => {
          const t = document.querySelector('#toast').textContent
          if (t) window.__toasts.push(t)
        }).observe(document.querySelector('#toast'), {
          childList: true,
          characterData: true,
          subtree: true,
          attributes: true,
        })
        dispatchEvent(
          new CustomEvent('pb-test-timer', {
            detail: { m: 'down', d: 1200, a: 0, r: true, s: Date.now() },
          }),
        )
      })
      await until(page, () => document.querySelector('#timerChip').classList.contains('done'))
      ok(
        (await page.$eval('#timerChip', (c) => c.classList.contains('done'))) &&
          (await page.evaluate(() => window.__toasts.some((t) => /Temps écoulé/.test(t)))),
        'minuteur : fin du temps signalée (notification + puce rouge)',
      )
      await page.keyboard.press('Escape')
      ok(errors.length === 0, 'aucune erreur JavaScript', errors.join(' | '))

      const banner = () => page.$eval('#netBanner', (b) => !b.hidden)
      await page.evaluate(() => dispatchEvent(new CustomEvent('pb-test-link', { detail: false })))
      ok(!(await banner()), "reconnexion : pas de bandeau si on n'a jamais été connecté")
      await page.evaluate(() => dispatchEvent(new CustomEvent('pb-test-link', { detail: true })))
      await page.evaluate(() => dispatchEvent(new CustomEvent('pb-test-link', { detail: false })))
      ok(await banner(), 'reconnexion : bandeau après une coupure')
      await page.evaluate(() => dispatchEvent(new CustomEvent('pb-test-link', { detail: true })))
      ok(!(await banner()), 'reconnexion : bandeau retiré au retour')
      await ctx.close()
    }
    {
      const room = 'who' + rnd()
      const { page, ctx, errors } = await open(room)
      await page.click('#toolbar [data-tool="shape"]')
      await page.mouse.move(400, 300)
      await page.mouse.down()
      await page.mouse.move(520, 380, { steps: 5 })
      await page.mouse.up()
      await page.keyboard.press('Escape')
      const p2 = await ctx.newPage()
      await p2.addInitScript(() => {
        localStorage.setItem(
          'pb-profile',
          JSON.stringify({ id: 'autre-personne-2', names: ['Bea'] }),
        )
      })
      p2.on('pageerror', (e) => errors.push(String(e)))
      await p2.goto(BASE + new URL(page.url()).hash)
      await ready(p2)
      if (await p2.$('input[name="txt"]')) {
        await p2.fill('input[name="txt"]', 'Bea')
        await p2.keyboard.press('Enter')
      }
      await settle(p2)
      const sb = await p2.locator('#world > g').first().boundingBox()
      await p2.mouse.click(sb.x + sb.width / 2, sb.y + sb.height / 2)
      await settle(page)
      const pill = (want) =>
        page
          .waitForFunction(
            (w) =>
              [...document.querySelectorAll('#overlay text')].some(
                (x) => x.textContent === 'Test',
              ) === w,
            want,
            { timeout: 6000 },
          )
          .then(
            () => true,
            () => false,
          )
      ok(await pill(true), "qui modifie : pastille du pseudo sur l'objet sélectionné par l'autre")
      await p2.keyboard.press('Escape')
      ok(await pill(false), "qui modifie : pastille retirée quand l'autre désélectionne")
      ok(errors.length === 0, 'aucune erreur JavaScript', errors.join(' | '))
      await ctx.close()
    }

    {
      const { existsSync } = await import('node:fs'),
        { preview } = await import('vite')
      if (existsSync(join(root, 'dist/index.html'))) {
        const ps = await preview({
          root,
          logLevel: 'error',
          preview: { port: 0, host: '127.0.0.1' },
        })
        const PB = `http://127.0.0.1:${ps.httpServer.address().port}/`
        const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } })
        const page = await ctx.newPage()
        await page.goto(PB)
        await ready(page)
        const reg = await until(
          page,
          () => navigator.serviceWorker.getRegistration().then((r) => !!r),
          undefined,
          8000,
        )
        ok(reg, 'PWA : service worker enregistré (build de production)')
        await until(
          page,
          async () => (await (await caches.open('lampyris-v1')).keys()).length >= 3,
          undefined,
          8000,
        )
        await ctx.setOffline(true)
        await page.reload()
        await ready(page)
        ok(
          await page.$eval('#home', (h) => !h.hidden).catch(() => false),
          "PWA : l'accueil se recharge hors ligne",
        )
        await ctx.close()
        await ps.close()
      } else
        console.log(
          '  - (build absent : test du service worker ignoré — lance « npm run build » avant)',
        )
    }
  })
  await section('Lot 5 : modèles, CSV, vote, historique de navigation', async () => {
    {
      const fs = await import('node:fs'),
        os = await import('node:os')
      const room = 'lot5' + rnd()
      const { page, ctx, errors } = await open(room)

      await page.click('#libBtn')
      await page.click('#library [data-libtab="tpl"]')
      await settle(page)
      const names = await page.$$eval('#library [data-lib]', (b) => b.map((x) => x.dataset.lib))
      ok(
        ['tp-kanban', 'tp-eisenhower', 'tp-impact', 'tp-timeline', 'tp-roadmap', 'tp-retro'].every(
          (n) => names.includes(n),
        ),
        'modèles : 6 modèles proposés',
        names.join(),
      )
      const expect = { 'tp-kanban': 6, 'tp-eisenhower': 4, 'tp-timeline': 11 }
      for (const [id, n] of Object.entries(expect)) {
        const before = await count(page)
        await page.click(`#library [data-lib="${id}"]`)
        await settle(page)
        ok((await count(page)) === before + n, `modèle « ${id} » : ${n} éléments créés`)
        await page.keyboard.press('Control+z')
        await settle(page)
        ok((await count(page)) === before, `modèle « ${id} » : annulé en une seule fois`)
        if (await page.$eval('#library', (l) => l.hidden)) await page.click('#libBtn')
        await page.click('#library [data-libtab="tpl"]')
      }
      if (!(await page.$eval('#library', (l) => l.hidden))) await page.click('#libBtn')
      await page.keyboard.press('Escape')

      const csv1 = os.tmpdir() + '/pb-' + rnd() + '.csv'
      fs.writeFileSync(csv1, Buffer.from('Nom;Ville\nÉlodie;Besançon\nZoé;Orléans\n', 'latin1'))
      let before = await count(page)
      await importFile(page, 'input[type=file][accept*="csv"]', csv1)
      ok((await count(page)) === before + 1, 'CSV : un tableau est créé')
      const txt = await page.$eval('#world > g:last-child', (g) => g.textContent)
      ok(
        txt.includes('Élodie') && txt.includes('Besançon') && txt.includes('Orléans'),
        'CSV : accents Windows-1252 corrects',
        txt,
      )
      ok(
        (await page.$eval(
          '#world > g:last-child',
          (g) => g.querySelectorAll('foreignObject').length,
        )) === 6,
        'CSV : 3 lignes × 2 colonnes (séparateur « ; » détecté)',
      )
      const csv2 = os.tmpdir() + '/pb-' + rnd() + '.csv'
      fs.writeFileSync(csv2, '﻿a,b\n"x, y",z\n', 'utf8')
      await page.keyboard.press('Escape')
      await importFile(page, 'input[type=file][accept*="csv"]', csv2)
      const t2 = await page.$eval('#world > g:last-child', (g) =>
        [...g.querySelectorAll('foreignObject')].map((f) => f.textContent),
      )
      ok(
        t2.length === 4 && t2.includes('x, y') && t2[0] === 'a',
        'CSV : BOM ignoré, virgule dans des guillemets conservée',
        JSON.stringify(t2),
      )
      await page.keyboard.press('Control+z')
      await page.keyboard.press('Control+z')
      await settle(page)
      ok((await count(page)) === before, 'CSV : annulable')

      await page.click('#toolbar [data-tool="shape"]')
      await page.mouse.move(400, 300)
      await page.mouse.down()
      await page.mouse.move(520, 380, { steps: 5 })
      await page.mouse.up()
      await settle(page)
      const pills = (pg) =>
        pg.$$eval('#overlay text', (t) =>
          t.map((x) => x.textContent).filter((x) => x.includes('👍')),
        )
      await page.click('#props [data-act="vote"]')
      await settle(page)
      ok((await pills(page)).join() === '👍 1', "vote : compteur 1 sur l'objet")
      ok(
        (await page.textContent('#props')).includes('1 vote : vous'),
        'vote : « vous » dans le panneau',
      )
      const p2 = await ctx.newPage()
      await p2.addInitScript(() => {
        localStorage.setItem(
          'pb-profile',
          JSON.stringify({ id: 'votant-numero-2', names: ['Bea'] }),
        )
      })
      p2.on('pageerror', (e) => errors.push(String(e)))
      await p2.goto(BASE + new URL(page.url()).hash)
      await ready(p2)
      if (await p2.$('input[name="txt"]')) {
        await p2.fill('input[name="txt"]', 'Bea')
        await p2.keyboard.press('Enter')
      }
      await settle(p2)
      ok((await pills(p2)).join() === '👍 1', "vote : visible chez l'autre participant")
      const sb = await p2.locator('#world > g').first().boundingBox()
      await p2.mouse.click(sb.x + sb.width / 2, sb.y + sb.height / 2)
      await settle(p2)
      await p2.click('#props [data-act="vote"]')
      await settle(page)
      ok(
        (await pills(page)).join() === '👍 2' && (await pills(p2)).join() === '👍 2',
        'vote : deux personnes = 2 votes (sans écrasement)',
      )
      await p2.click('#props [data-act="vote"]')
      await settle(page)
      ok((await pills(page)).join() === '👍 1', 'vote : retrait de son vote')
      await page.click('#props [data-act="vote"]')
      await settle(page)
      ok((await pills(page)).length === 0, 'vote : plus aucun vote → pas de compteur')
      await p2.close()

      await page.keyboard.press('Escape')
      await settle(page)
      const z0 = await page.textContent('#zval')
      await page.click('#zin')
      await page.click('#zin')
      await page.click('#zin')
      await settle(page)
      await until(page, () => !document.querySelector('#navBack').disabled)
      const z1 = await page.textContent('#zval')
      ok(z1 !== z0, 'navigation : le zoom a changé', z0 + ' → ' + z1)
      ok(
        !(await page.$eval('#navBack', (b) => b.disabled)),
        'navigation : bouton « vue précédente » actif',
      )
      await page.keyboard.press('Alt+ArrowLeft')
      await settle(page)
      ok((await page.textContent('#zval')) === z0, 'navigation : Alt+← revient à la vue précédente')
      ok(
        !(await page.$eval('#navFwd', (b) => b.disabled)),
        'navigation : « vue suivante » actif après un retour',
      )
      await page.click('#navFwd')
      await settle(page)
      ok((await page.textContent('#zval')) === z1, 'navigation : retour à la vue suivante')
      ok(errors.length === 0, 'aucune erreur JavaScript', errors.join(' | '))
      await ctx.close()
    }
  })
  await section('Lot 6 : discussion et commentaires', async () => {
    {
      const room = 'lot6' + rnd()
      const { page, ctx, errors } = await open(room)
      await page.evaluate(() => {
        window.__toasts = []
        new MutationObserver(() => {
          const t = document.querySelector('#toast').textContent
          if (t) window.__toasts.push(t)
        }).observe(document.querySelector('#toast'), {
          childList: true,
          characterData: true,
          subtree: true,
          attributes: true,
        })
      })
      await page.click('#toolbar [data-tool="shape"]')
      await page.mouse.move(400, 300)
      await page.mouse.down()
      await page.mouse.move(520, 380, { steps: 5 })
      await page.mouse.up()
      await page.keyboard.press('Escape')
      const p2 = await ctx.newPage()
      await p2.addInitScript(() => {
        localStorage.setItem(
          'pb-profile',
          JSON.stringify({ id: 'discuteur-numero-2', names: ['Bea'] }),
        )
      })
      p2.on('pageerror', (e) => errors.push(String(e)))
      await p2.goto(BASE + new URL(page.url()).hash)
      await ready(p2)
      if (await p2.$('input[name="txt"]')) {
        await p2.fill('input[name="txt"]', 'Bea')
        await p2.keyboard.press('Enter')
      }
      await p2.evaluate(() => {
        window.__toasts = []
        new MutationObserver(() => {
          const t = document.querySelector('#toast').textContent
          if (t) window.__toasts.push(t)
        }).observe(document.querySelector('#toast'), {
          childList: true,
          characterData: true,
          subtree: true,
          attributes: true,
        })
      })
      await settle(p2)

      await page.click('#chatBtn')
      await settle(page)
      ok(!(await page.$eval('#chatPanel', (c) => c.hidden)), 'discussion : panneau ouvert')
      await page.fill('#chatPanel input', 'Bonjour @Test <img src=x onerror=window.__x=1>')
      await page.press('#chatPanel input', 'Enter')
      await settle(page)
      ok(
        (await page.$$eval('#chatPanel .cmsg.mine', (n) => n.length)) === 1,
        'discussion : message envoyé (affiché comme le mien)',
      )
      ok(
        (await p2.textContent('#chatBtn span')) === '1',
        "discussion : compteur de non-lus chez l'autre",
      )
      ok(
        await p2.evaluate(() => window.__toasts.some((t) => /vous a mentionné/.test(t))),
        'discussion : notification de mention',
      )
      await p2.click('#chatBtn')
      await settle(p2)
      ok(
        (await p2.$$eval('#chatPanel .cmsg', (n) => n.length)) === 1 &&
          (await p2.$$eval('#chatPanel .mention', (n) => n.length)) === 1,
        'discussion : message reçu, @mention mise en évidence',
      )
      ok(
        (await p2.$$eval('#chatPanel img', (n) => n.length)) === 0 &&
          !(await p2.evaluate(() => window.__x)),
        'discussion : HTML neutralisé (texte brut)',
      )
      ok(
        await p2.$eval('#chatBtn span', (b) => b.hidden),
        "discussion : non-lus remis à zéro à l'ouverture",
      )
      await p2.fill('#chatPanel input', 'Salut !')
      await p2.press('#chatPanel input', 'Enter')
      await settle(page)
      ok(
        (await page.$$eval('#chatPanel .cmsg', (n) => n.length)) === 2,
        'discussion : réponse reçue en direct',
      )
      await p2.reload()
      await ready(p2)
      ok(
        await p2.$eval('#chatBtn span', (b) => b.hidden),
        'discussion : historique conservé, rien de « non lu » après rechargement',
      )
      await p2.evaluate(() => {
        window.__toasts = []
        new MutationObserver(() => {
          const t = document.querySelector('#toast').textContent
          if (t) window.__toasts.push(t)
        }).observe(document.querySelector('#toast'), {
          childList: true,
          characterData: true,
          subtree: true,
          attributes: true,
        })
      })
      await p2.click('#chatBtn')
      await settle(p2)
      ok(
        (await p2.$$eval('#chatPanel .cmsg', (n) => n.length)) === 2,
        'discussion : historique relu après rechargement',
      )
      await page.click('#chatBtn')
      await p2.click('#chatBtn')

      const pill = (pg) =>
        pg.$$eval('#overlay text', (t) =>
          t.map((x) => x.textContent).filter((x) => x.includes('💬')),
        )
      await page.locator('#world > g').first().click()
      await settle(page)
      await page.click('#props [data-act="comment"]')
      await settle(page)
      ok(
        !(await page.$eval('#cmPanel', (c) => c.hidden)) &&
          (await page.$eval('#chatPanel', (c) => c.hidden)),
        'commentaires : panneau ouvert (la discussion se ferme)',
      )
      await page.fill('#cmPanel input', 'Premier commentaire')
      await page.press('#cmPanel input', 'Enter')
      await settle(page)
      ok((await pill(page)).join() === '💬 1', "commentaires : pastille sur l'objet")
      const sb = await p2.locator('#world > g').first().boundingBox()
      await p2.mouse.click(sb.x + sb.width / 2, sb.y + sb.height / 2)
      await settle(p2)
      ok((await pill(p2)).join() === '💬 1', "commentaires : visible chez l'autre")
      ok(
        await p2.evaluate(() => window.__toasts.some((t) => /a commenté/.test(t))),
        'commentaires : notification de nouveau commentaire',
      )
      await p2.click('#props [data-act="comment"]')
      await settle(p2)
      ok(
        (await p2.textContent('#cmPanel .clist')).includes('Premier commentaire'),
        "commentaires : fil lisible par l'autre",
      )
      await p2.click('#cmPanel [data-cm="reply"]')
      await p2.fill('#cmPanel input', 'Une réponse')
      await p2.press('#cmPanel input', 'Enter')
      await settle(page)
      ok(
        (await page.$$eval('#cmPanel .cmsg', (n) => n.length)) === 2 &&
          (await page.$$eval('#cmPanel .cmsg.reply', (n) => n.length)) === 1,
        'commentaires : réponse dans le même fil',
      )
      ok((await pill(page)).join() === '💬 2', 'commentaires : compteur à 2')
      await page.click('#cmPanel [data-cm="resolve"]')
      await settle(page)
      ok(
        (await pill(page)).join() === '💬 ✓' && (await pill(p2)).join() === '💬 ✓',
        'commentaires : fil résolu (pastille grise) chez tous',
      )
      await page.click('#cmPanel [data-cm="resolve"]')
      await settle(page)
      ok((await pill(p2)).join() === '💬 2', 'commentaires : fil rouvert')
      await page.click('#cmPanel [data-cm="del"]')
      await settle(page)
      ok(
        (await pill(page)).length === 0 && (await pill(p2)).length === 0,
        'commentaires : suppression du fil par son auteur',
      )
      ok(errors.length === 0, 'aucune erreur JavaScript', errors.join(' | '))
      await ctx.close()
    }
  })
  await section('Lot 7 : post-it, accessibilité', async () => {
    {
      const room = 'lot7a' + rnd()
      const { page, ctx, errors } = await open(room)
      const stk = (id, x, y, color, text, au, ct) => ({
        id,
        type: 'sticky',
        x,
        y,
        w: 160,
        h: 120,
        color,
        text,
        au,
        ct,
      })
      const f = join(tmp, 'stk.json')
      writeFileSync(
        f,
        JSON.stringify({
          format: 'peerboard',
          version: 1,
          elements: [
            stk('a', 450, 150, '#ffd966', 'Idée A', 'Alice', 1700000000000),
            stk('b', 750, 150, '#a5d8ff', 'Idée B', 'Bob', 1700100000000),
            stk('c', 450, 420, '#ffd966', 'Idée C', 'Alice', 1700200000000),
            stk('d', 750, 420, '#b2f2bb', 'Idée D', 'Bob', 1700300000000),
          ],
        }),
      )
      await importFile(page, 'input[type=file][accept*="json"]', f)
      await page.mouse.click(1000, 650)
      await settle(page)
      await page.keyboard.press('Escape')
      await page.keyboard.press('Tab')
      await settle(page)
      ok(
        (await page.textContent('#a11y')).includes('Idée A'),
        'clavier : Tab sélectionne le premier élément (annoncé dans la zone live)',
        await page.textContent('#a11y'),
      )
      await page.keyboard.press('Tab')
      await settle(page)
      ok(
        /Idée B.*2 sur 4/.test(await page.textContent('#a11y')),
        'clavier : Tab passe au suivant, position annoncée',
        await page.textContent('#a11y'),
      )
      await page.keyboard.press('Shift+Tab')
      await settle(page)
      ok(
        (await page.textContent('#a11y')).includes('1 sur 4'),
        'clavier : Maj+Tab revient en arrière',
      )
      await page.keyboard.press('F6')
      await settle(page)
      ok(
        await page.evaluate(() => !!document.activeElement.closest('#toolbar')),
        "clavier : F6 place le focus sur la barre d'outils",
      )
      ok(
        (await page.getAttribute('#board', 'role')) === 'application',
        "canevas : rôle et libellé pour les lecteurs d'écran",
      )
      await page.keyboard.press('Escape')
      await page.evaluate(() => document.activeElement.blur())
      await page.keyboard.press('F10')
      await settle(page)
      ok(
        await page.evaluate(() =>
          document.querySelector('#boardView').classList.contains('nopanels'),
        ),
        'F10 masque les panneaux',
      )
      await page.keyboard.press('F10')
      await settle(page)

      await page.mouse.click(1000, 650)
      await page.keyboard.press('Control+a')
      await settle(page)
      await page.fill('#props [data-tg]', 'idée')
      await settle(page)
      ok(
        (await page.$$eval(
          '#world text',
          (n) => n.filter((x) => x.textContent === 'idée').length,
        )) === 4,
        'post-it : étiquette affichée sur chaque note',
      )
      await page.selectOption('#props [data-stby]', 'color')
      await page.click('#props [data-act="stcols"]')
      await settle(page)
      const labels = await page.$$eval('#world foreignObject div div', (n) =>
        n.map((x) => x.textContent),
      )
      ok(
        ['Jaune', 'Bleu clair', 'Vert clair'].every((l) => labels.includes(l)),
        'post-it : regroupés en colonnes titrées par couleur',
        labels.join(','),
      )
      const ys = await page.$$eval('#world rect[fill="#ffd966"]', (n) =>
        n.map((r) => [+r.getAttribute('x'), +r.getAttribute('y')]),
      )
      ok(
        ys.length === 2 && ys[0][0] === ys[1][0] && Math.abs(ys[0][1] - ys[1][1]) >= 120,
        'post-it : les notes de même couleur sont dans la même colonne',
        JSON.stringify(ys),
      )
      await page.keyboard.press('Control+z')
      await settle(page)
      await page.mouse.click(1000, 650)
      await page.keyboard.press('Control+a')
      await page.selectOption('#props [data-stby]', 'author')
      await page.click('#props [data-act="stgrid"]')
      await settle(page)
      const rs = await page.$$eval('#world > g rect[rx="4"]', (n) =>
        n.map((r) => r.getBoundingClientRect()).map((r) => [r.x, r.y, r.right, r.bottom]),
      )
      let hit = false
      for (let i = 0; i < rs.length; i++)
        for (let j = i + 1; j < rs.length; j++)
          if (!(
            rs[i][2] <= rs[j][0] ||
            rs[j][2] <= rs[i][0] ||
            rs[i][3] <= rs[j][1] ||
            rs[j][3] <= rs[i][1]
          ))
            hit = true
      ok(rs.length >= 4 && !hit, 'post-it : grille triée sans chevauchement')
      await page.mouse.click(1000, 650)
      await page.keyboard.press('Escape')
      await page.click('#toolbar [data-tool="sticky"]')
      await page.mouse.click(900, 560)
      await settle(page)
      const h0 = await page.$eval('#world > g:last-child rect', (r) => +r.getAttribute('height'))
      await page.keyboard.type('mot '.repeat(120))
      await settle(page)
      await page.keyboard.press('Escape')
      await settle(page)
      const h1 = await page.$eval('#world > g:last-child rect', (r) => +r.getAttribute('height'))
      ok(
        h1 > h0,
        'post-it : redimensionnement automatique quand le texte déborde',
        h0 + ' -> ' + h1,
      )
      ok(errors.length === 0, 'aucune erreur JavaScript', errors.join(' | '))
      await ctx.close()

      {
        const { page: pg, ctx: cx, errors: er } = await open('lot7img' + rnd())
        const png =
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
        const fi = join(tmp, 'img.json')
        writeFileSync(
          fi,
          JSON.stringify({
            format: 'peerboard',
            version: 1,
            elements: [{ id: 'i1', type: 'image', x: 500, y: 200, w: 200, h: 150, src: png }],
          }),
        )
        await importFile(pg, 'input[type=file][accept*="json"]', fi)
        await pg.mouse.click(1000, 650)
        await pg.keyboard.press('Tab')
        await settle(pg)
        ok(
          (await pg.textContent('#a11y')).includes('sans description'),
          'image : annoncée « sans description »',
          await pg.textContent('#a11y'),
        )
        await pg.fill('#props [data-alt]', 'Logo bleu de Lampyris')
        await settle(pg)
        ok(
          (await pg.$$eval('#world title', (n) => n.map((x) => x.textContent))).includes(
            'Logo bleu de Lampyris',
          ),
          "image : description alternative portée par l'élément",
        )
        await pg.keyboard.press('Escape')
        await pg.mouse.click(1000, 650)
        await pg.keyboard.press('Tab')
        await settle(pg)
        ok(
          (await pg.textContent('#a11y')).includes('Logo bleu'),
          "image : description lue par le lecteur d'écran",
        )
        ok(er.length === 0, 'aucune erreur JavaScript (image)', er.join(' | '))
        await cx.close()
      }
      {
        const cx = await browser.newContext({ viewport: { width: 1400, height: 800 } })
        await cx.addInitScript(() => {
          localStorage.setItem(
            'pb-prefs',
            JSON.stringify({ scale: 1.3, contrast: true, cb: true, reduceMotion: true }),
          )
        })
        const { page: pg } = await open('lot7pref' + rnd(), {}, cx)
        const st = await pg.evaluate(() => ({
          hc: document.documentElement.classList.contains('hc'),
          rm: document.documentElement.classList.contains('reduce-motion'),
          z: getComputedStyle(document.documentElement).getPropertyValue('--ui-zoom').trim(),
        }))
        ok(
          st.hc && st.rm && st.z === '1.3',
          'préférences : contraste renforcé, animations réduites, taille 130 %',
          JSON.stringify(st),
        )
        await importFile(pg, 'input[type=file][accept*="json"]', f)
        await pg.mouse.click(1000, 650)
        await pg.keyboard.press('Control+a')
        await settle(pg)
        ok(
          !!(await pg.$('#props [data-color="#D55E00"]')),
          'préférences : palette adaptée aux daltoniens',
        )
        await cx.close()
      }
    }
  })
  await section('Lot 7 : votes', async () => {
    {
      const { page, ctx, errors } = await open('lot7v' + rnd())
      await page.evaluate(() => {
        window.__toasts = []
        new MutationObserver(() => {
          const t = document.querySelector('#toast').textContent
          if (t) window.__toasts.push(t)
        }).observe(document.querySelector('#toast'), {
          childList: true,
          characterData: true,
          subtree: true,
        })
      })
      const f = join(tmp, 'vote.json')
      writeFileSync(
        f,
        JSON.stringify({
          format: 'peerboard',
          version: 1,
          elements: [
            ['a', 450, 150],
            ['b', 750, 150],
            ['c', 450, 420],
          ].map(([id, x, y]) => ({
            id,
            type: 'sticky',
            x,
            y,
            w: 160,
            h: 120,
            color: '#ffd966',
            text: 'Option ' + id.toUpperCase(),
          })),
        }),
      )
      await importFile(page, 'input[type=file][accept*="json"]', f)
      await page.click('#meetBtn')
      await settle(page)
      ok(!(await page.$eval('#meetPanel', (c) => c.hidden)), 'réunion : panneau ouvert')
      await page.fill('#meetPanel [data-m="vmax"]', '1')
      await page.dispatchEvent('#meetPanel [data-m="vmax"]', 'change')
      await settle(page)
      const sel = (i) => page.locator('#world > g').nth(i).click()
      await sel(0)
      await page.click('#props [data-act="vote"]')
      await settle(page)
      await sel(1)
      await page.click('#props [data-act="vote"]')
      await settle(page)
      ok(
        await page.evaluate(() => window.__toasts.some((t) => /Limite : 1 vote/.test(t))),
        "vote : limite d'un vote par personne respectée",
      )
      ok(
        (await page.$$eval(
          '#overlay text',
          (n) => n.filter((x) => /1/.test(x.textContent)).length,
        )) === 1,
        'vote : une seule pastille posée',
      )
      ok(
        (await page.$$eval('#meetPanel .hrank li', (n) => n.length)) === 1 &&
          (await page.textContent('#meetPanel .hrank li')).includes('Option'),
        'vote : classement affiché dans le panneau',
      )
      ok(
        (await page.textContent('#meetPanel')).includes('Vos votes : 1 / 1'),
        'vote : compteur « 1 / 1 »',
      )
      await sel(0)
      await settle(page)
      ok(
        (await page.textContent('#props')).includes('1 vote : vous'),
        'vote nominatif : les votants sont nommés',
      )
      await page.check('#meetPanel [data-m="vanon"]')
      await settle(page)
      ok(
        (await page.textContent('#props')).includes('dont le tien') &&
          !(await page.textContent('#props')).includes('1 vote : vous'),
        'vote anonyme : plus de nom dans les propriétés',
      )
      ok(
        (await page.$$eval('#meetPanel .hrank li .meta', (n) => n.length)) === 0,
        'vote anonyme : plus de nom dans le classement',
      )
      await page.fill('#meetPanel [data-m="vmax"]', '0')
      await page.dispatchEvent('#meetPanel [data-m="vmax"]', 'change')
      await settle(page)
      await page.click('#meetPanel [data-m="vclose"]')
      await settle(page)
      await sel(2)
      await page.click('#props [data-act="vote"]')
      await settle(page)
      ok(
        await page.evaluate(() => window.__toasts.some((t) => /clôturé/.test(t))),
        'vote : clôture empêche de nouveaux votes',
      )
      await page.click('#meetPanel [data-m="vclose"]')
      await settle(page)
      await sel(2)
      await page.click('#props [data-act="vote"]')
      await settle(page)
      ok(
        (await page.$$eval('#meetPanel .hrank li', (n) => n.length)) === 2,
        'vote : réouverture puis deuxième vote classé',
      )
      ok(errors.length === 0, 'aucune erreur JavaScript', errors.join(' | '))
      await ctx.close()
    }
  })
  await section('Lot 7 : historique et points de restauration', async () => {
    {
      const { page, ctx, errors } = await open('lot7h' + rnd())
      const f = join(tmp, 'hist.json')
      writeFileSync(
        f,
        JSON.stringify({
          format: 'peerboard',
          version: 1,
          elements: [
            ['a', 450, 150],
            ['b', 750, 150],
          ].map(([id, x, y]) => ({
            id,
            type: 'sticky',
            x,
            y,
            w: 160,
            h: 120,
            color: '#ffd966',
            text: 'Note ' + id,
          })),
        }),
      )
      await importFile(page, 'input[type=file][accept*="json"]', f)
      await page.click('#histBtn')
      await until(
        page,
        () => /2 ajoutés/.test(document.querySelector('#histPanel .hlog')?.textContent || ''),
        undefined,
        12000,
      )
      ok(!(await page.$eval('#histPanel', (c) => c.hidden)), 'historique : panneau ouvert')
      ok(
        (await page.$$eval('#histPanel .hlog li.go', (n) => n.length)) >= 1 &&
          (await page.textContent('#histPanel .hlog')).includes('2 ajoutés'),
        "journal : l'import est écrit avec son auteur",
        await page.textContent('#histPanel .hlog'),
      )
      ok(
        (await page.textContent('#histPanel .hlog')).includes('Test'),
        'journal : auteur identifié',
      )
      await page.click('#histPanel .hlog li.go')
      await settle(page)
      ok(
        (await page.$$eval('#overlay [stroke-dasharray], #overlay .handle', (n) => n.length)) > 0,
        'journal : un clic sélectionne les éléments concernés',
      )
      await page.click('#histPanel [data-h="snap"]')
      await settle(page)
      await page.fill('dialog input', 'V1')
      await page.keyboard.press('Enter')
      await settle(page)
      ok(
        (await page.$$eval('#histPanel .hver li', (n) => n.length)) === 1 &&
          (await page.textContent('#histPanel .hver')).includes('V1') &&
          (await page.textContent('#histPanel .hver')).includes('2 éléments'),
        'version : point de restauration créé',
      )
      await page.mouse.click(1000, 650)
      await page.locator('#world > g').first().click({ force: true })
      await page.keyboard.press('Delete')
      await settle(page)
      ok((await count(page)) === 1, 'version : une note supprimée')
      await page.click('#histPanel [data-h="compare"]')
      await settle(page)
      ok(
        (await page.textContent('#histPanel .hdiff')).includes('1 supprimé'),
        "version : comparaison avec l'état actuel",
        await page.textContent('#histPanel .hdiff'),
      )
      await page.click('#histPanel [data-h="restore"]')
      await settle(page)
      await page.click('dialog button.primary')
      await settle(page)
      ok((await count(page)) === 2, 'version : restauration (la note supprimée revient)')
      ok(
        (await page.$$eval('#histPanel .hver li', (n) => n.length)) === 2 &&
          (await page.textContent('#histPanel .hver')).includes('Avant restauration'),
        'version : état précédent sauvegardé avant restauration',
      )
      await page.mouse.click(1000, 650)
      await page.keyboard.press('Control+z')
      await settle(page)
      ok((await count(page)) === 1, "version : la restauration s'annule avec Ctrl+Z")
      await page.keyboard.press('Control+Shift+z')
      await settle(page)
      const [dl] = await Promise.all([
        page.waitForEvent('download'),
        page.click('#histPanel .hver li >> nth=1 >> [data-h="dl"]'),
      ])
      const dj = JSON.parse(readFileSync(await dl.path(), 'utf8'))
      ok(
        dj.format === 'lampyris' && dj.elements.length === 2,
        'version : téléchargeable au format Lampyris (duplication)',
      )
      const [dl2] = await Promise.all([
        page.waitForEvent('download'),
        page.click('#histPanel [data-h="export"]'),
      ])
      const hj = JSON.parse(readFileSync(await dl2.path(), 'utf8'))
      ok(
        hj.format === 'lampyris-history' && hj.journal.length >= 2 && hj.versions.length === 2,
        "journal : export de l'historique complet",
      )
      await page.click('#histPanel [data-h="check"]')
      await settle(page)
      ok(
        (await page.textContent('#histPanel .hchk')).includes('Document intègre'),
        'intégrité : document sain, empreinte affichée',
      )
      await page.evaluate(() => dispatchEvent(new CustomEvent('pb-test-hist', { detail: 'badel' })))
      await settle(page)
      await page.click('#histPanel [data-h="check"]')
      await settle(page)
      ok(
        (await page.textContent('#histPanel .hchk')).includes('1 élément(s) invalide'),
        'intégrité : élément invalide détecté',
      )
      await page.click('#histPanel [data-h="repair"]')
      await settle(page)
      ok(
        (await page.textContent('#histPanel .hchk')).includes('Document intègre'),
        'intégrité : réparation',
      )
      await page.evaluate(() =>
        dispatchEvent(new CustomEvent('pb-test-hist', { detail: 'corrupt' })),
      )
      await settle(page)
      ok(
        (await page.$$eval('#histPanel .hver .bad', (n) => n.length)) === 1 &&
          (await page.$$eval('#histPanel .hver [data-h="restore"][disabled]', (n) => n.length)) ===
            1,
        'version corrompue : signalée, restauration impossible',
      )
      ok(errors.length === 0, 'aucune erreur JavaScript', errors.join(' | '))
      await ctx.close()
    }
  })
  await section('Lot 7 : animateur, suivi, tour de parole', async () => {
    {
      const room = 'lot7m' + rnd()
      const { page, ctx, errors } = await open(room)
      const f = join(tmp, 'meet.json')
      writeFileSync(
        f,
        JSON.stringify({
          format: 'peerboard',
          version: 1,
          elements: [
            {
              id: 'fr',
              type: 'frame',
              x: 0,
              y: 0,
              w: 4000,
              h: 3000,
              text: 'Grand cadre',
              color: '#868e96',
              fm: 'none',
            },
            {
              id: 'n1',
              type: 'sticky',
              x: 300,
              y: 300,
              w: 160,
              h: 120,
              color: '#ffd966',
              text: 'Note',
            },
          ],
        }),
      )
      await importFile(page, 'input[type=file][accept*="json"]', f)
      const p2 = await ctx.newPage()
      await p2.addInitScript(() => {
        localStorage.setItem(
          'pb-profile',
          JSON.stringify({ id: 'participant-numero-2', names: ['Bea'] }),
        )
      })
      p2.on('pageerror', (e) => errors.push(String(e)))
      await p2.goto(BASE + new URL(page.url()).hash)
      await ready(p2)
      if (await p2.$('input[name="txt"]')) {
        await p2.fill('input[name="txt"]', 'Bea')
        await p2.keyboard.press('Enter')
      }
      await p2.evaluate(() => {
        window.__toasts = []
        new MutationObserver(() => {
          const t = document.querySelector('#toast').textContent
          if (t) window.__toasts.push(t)
        }).observe(document.querySelector('#toast'), {
          childList: true,
          characterData: true,
          subtree: true,
        })
      })
      await settle(p2)
      await page.click('#meetBtn')
      await page.click('#meetPanel [data-m="take"]')
      await settle(page)
      await p2.click('#meetBtn')
      await settle(p2)
      ok(
        (await p2.textContent('#meetPanel')).includes('Test') &&
          (await p2.$$eval('#peers .avatar.host', (n) => n.length)) === 1,
        'animateur : désigné et mis en évidence chez les autres',
      )
      await p2.click('#meetPanel [data-m="follow"]')
      await settle(p2)
      await page.mouse.move(700, 400)
      await page.keyboard.down('Control')
      await page.mouse.wheel(0, -400)
      await page.keyboard.up('Control')
      await settle(page)
      const zNow = await page.textContent('#zval')
      await until(p2, (z) => document.querySelector('#zval').textContent === z, zNow)
      const z1 = await page.textContent('#zval'),
        z2 = await p2.textContent('#zval')
      ok(
        z1 !== '100%' && z1 === z2,
        "suivi : la vue de l'animateur est reproduite chez le participant",
        z1 + ' / ' + z2,
      )
      await page.check('#meetPanel [data-m="lock"]')
      await settle(page)
      ok(
        (await p2.textContent('#meetPanel')).includes('verrouillée'),
        'verrouillage : annoncé aux participants',
      )
      await p2.mouse.move(700, 400)
      await p2.keyboard.down('Control')
      await p2.mouse.wheel(0, 400)
      await p2.keyboard.up('Control')
      await settle(p2)
      ok(
        (await p2.textContent('#zval')) === (await page.textContent('#zval')),
        'verrouillage : le participant ne peut plus changer la vue',
        (await p2.textContent('#zval')) + ' / ' + (await page.textContent('#zval')),
      )
      await page.fill('#meetPanel [data-k="ann"]', 'Pause de cinq minutes')
      await page.keyboard.press('Enter')
      await settle(page)
      ok(
        !(await p2.$eval('#annBanner', (b) => b.hidden)) &&
          (await p2.textContent('#annBanner')).includes('Pause de cinq minutes'),
        'annonce : bandeau chez les participants',
      )
      await p2.click('#meetPanel [data-m="hand"]')
      await settle(page)
      ok(
        (await page.$$eval('#meetPanel .hq li', (n) => n.length)) === 1,
        "tour de parole : main levée visible chez l'animateur",
      )
      await page.click('#meetPanel [data-m="next"]')
      await settle(page)
      ok(
        (await page.textContent('#meetPanel')).includes('Parole à') &&
          (await page.$$eval('#meetPanel .hq li', (n) => n.length)) === 0,
        'tour de parole : la parole est donnée, la file se vide',
      )
      ok(
        await p2.evaluate(() => window.__toasts.some((t) => /C'est à vous de parler/.test(t))),
        'tour de parole : notification à la personne concernée',
      )
      await p2.click('#meetPanel [data-m="next"]').catch(() => {})
      await page.click('#meetPanel [data-m="drop"]')
      await settle(page)
      ok(
        (await p2.$$eval('#peers .avatar.host', (n) => n.length)) === 0 &&
          (await p2.textContent('#meetPanel')).includes("Personne n'anime"),
        "animateur : fin de l'animation",
      )
      await p2.mouse.move(700, 400)
      await p2.keyboard.down('Control')
      await p2.mouse.wheel(0, 400)
      await p2.keyboard.up('Control')
      await settle(p2)
      ok(
        (await p2.textContent('#zval')) !== (await page.textContent('#zval')),
        "verrouillage : levé avec la fin de l'animation",
      )
      await page.check('#meetPanel [data-m="presmask"]')
      await page.click('#meetPanel [data-m="present"]')
      await settle(page)
      ok(
        (await page.$$eval('#overlay .presmask', (n) => n.length)) === 1,
        'présentation : le reste du tableau est masqué',
      )
      await page.keyboard.press('Escape')
      await settle(page)
      ok(
        (await page.$$eval('#overlay .presmask', (n) => n.length)) === 0,
        'présentation : masque retiré à la sortie',
      )
      await page.mouse.click(1000, 650)
      await page.keyboard.press('Escape')
      await page.keyboard.press('Tab')
      await settle(page)
      const fid = await page.$eval('#world > g[data-id]', (g) => g.dataset.id)
      ok(
        !!(await page.$('#props [data-act="framelink"]')),
        'cadre : bouton « Copier le lien de ce cadre »',
      )
      const p3 = await ctx.newPage()
      p3.on('pageerror', (e) => errors.push(String(e)))
      await p3.goto(BASE + new URL(page.url()).hash + '&frame=' + fid)
      await ready(p3)
      await until(p3, () => !!document.querySelector('#props [data-act="framelink"]'))
      ok(
        !!(await p3.$('#props [data-act="framelink"]')),
        'cadre : le lien ouvre le tableau sur ce cadre (sélectionné)',
      )
      ok(errors.length === 0, 'aucune erreur JavaScript', errors.join(' | '))
      await ctx.close()
    }
  })
  await section('Rendu de secours Safari (texte tourné en SVG natif)', async () => {
    {
      const { page, ctx } = await open('saf' + rnd(), { userAgent: SAFARI_UA })
      await importFile(page, 'input[type=file][accept*="json"]', file)
      ok((await page.$$eval('#world text', (n) => n.length)) >= 1, 'élément tourné : <text> SVG')
      await ctx.close()
    }
  })
} catch (e) {
  console.error(e)
  failed++
} finally {
  await browser.close()
  await server.close()
}
console.log(failed ? `\n${failed} test(s) en échec` : '\nTous les tests passent')
process.exit(failed ? 1 : 0)
