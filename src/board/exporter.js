import { store } from '../util.js'
import { shared } from './core.js'
import { jsonInput } from './clipboard.js'
import { $, RO, elements, isHid, layerInfo, room, safe, toast, undoManager, zCmp } from './core.js'
import { addItems, mergeLayers, withContents } from './docops.js'
import { showHelp } from './keyboard.js'
import { bgMenu } from './menus.js'
import { frameList } from './minimap.js'
import { body } from './render.js'
import { fit, viewCenter } from './view.js'
import { titleInput } from './wiring.js'
import { abox, union } from '../lib/geometry.js'
import { baseName, frameName, isSaveFormat, jsonText } from '../lib/format.js'
import { TYPES, num } from '../lib/model.js'
import { makePdf } from '../lib/pdf.js'

function buildSvg(o = {}) {
  const list = [...elements.entries()]
    .filter(([id, el]) => !isHid(el) && (!o.ids || o.ids.has(id)))
    .sort(zCmp)
  if (!list.length) return null
  const b = o.box || union(list.map(([, el]) => abox(el)))
  const pad = o.pad ?? 40
  const W = Math.ceil(b.w + 2 * pad),
    H = Math.ceil(b.h + 2 * pad)
  const vx = b.x - pad,
    vy = b.y - pad
  return {
    W,
    H,
    svg:
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${vx} ` +
      `${vy} ${W} ${H}"><rect x="${vx}" y="${vy}" width="${W}" height="${H}` +
      `" fill="#fff"/>` +
      list.map(([, el]) => `<g>${body(el)}</g>`).join('') +
      '</svg>',
  }
}

let measureCtx

const measureText = (font, text) => {
  measureCtx ||= document.createElement('canvas').getContext('2d')
  measureCtx.font = font
  return measureCtx.measureText(text).width
}

function download(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  // délai pour laisser partir le téléchargement
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

const fileBase = () => baseName(titleInput.value)

function exportJson() {
  if (!elements.size) return toast('Le tableau est vide')
  const items = [...elements].map(([id, el]) => ({ id, ...el }))
  const head = {
    format: 'lampyris',
    version: 1,
    title: titleInput.value || '',
    exportedAt: new Date().toISOString(),
    layers: layerInfo().list,
  }
  download(
    new Blob([jsonText(head, items)], { type: 'application/json' }),
    fileBase() + '.lampyris.json',
  )
}

async function importJson(file) {
  if (RO) return toast('Lecture seule : import désactivé')
  if (file.size > 60e6) return toast('Fichier trop volumineux')
  let data
  try {
    data = JSON.parse(await file.text())
  } catch {
    return toast("Fichier illisible : ce n'est pas du JSON")
  }
  if (data && !Array.isArray(data) && isSaveFormat(data.format) && num(data.version, 1) > 1)
    return toast(
      "Sauvegarde créée par une version plus récente de Lampyris : mettez l'application à jour",
    )
  const list = Array.isArray(data)
    ? data
    : data && isSaveFormat(data.format) && Array.isArray(data.elements)
      ? data.elements
      : null
  if (!list) return toast("Ce fichier n'est pas une sauvegarde Lampyris")
  if (!Array.isArray(data)) mergeLayers(data.layers)
  const items = list
    .filter((i) => i && typeof i === 'object' && TYPES.has(i.type))
    // 5000 éléments max
    .slice(0, 5000)
    .map((i) => ({
      ...safe(i),
      type: i.type,
      _id: typeof i.id === 'string' ? i.id : typeof i._id === 'string' ? i._id : '',
    }))
    .sort((a, b) => a.z - b.z)
  if (!items.length) return toast('Aucun élément à importer')
  let dx = 0,
    dy = 0
  const wasEmpty = elements.size === 0
  if (!wasEmpty) {
    const b = union(items.map(abox)),
      c = viewCenter()
    dx = c.x - (b.x + b.w / 2)
    dy = c.y - (b.y + b.h / 2)
  }
  undoManager.stopCapturing()
  addItems(items, dx, dy, true)
  if (wasEmpty) fit()
  toast(
    `${items.length} élément${items.length > 1 ? 's' : ''} importé${items.length > 1 ? 's' : ''}`,
  )
}

// position des lettres lue dans le dom, texte invisible du pdf
function textLines(s) {
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText =
    `position:fixed;left:-99999px;top:0;width:${s.W}px;height:${s.H}` +
    `px;visibility:hidden;pointer-events:none;`
  host.innerHTML = s.svg
  document.body.append(host)
  const out = []
  try {
    const root = host.firstElementChild.getBoundingClientRect()
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT)
    // 20 000 caractères max, évite de bloquer
    let budget = 20000
    for (let n = walker.nextNode(); n && budget > 0; n = walker.nextNode()) {
      const txt = n.nodeValue
      if (!txt || !txt.replace(/[\s​]/g, '') || !n.parentElement) continue
      if (n.parentElement.closest('[transform*="rotate"]')) continue
      const cs = getComputedStyle(n.parentElement)
      const fs = parseFloat(cs.fontSize) || 12
      const rg = document.createRange()
      let cur = null
      for (let i = 0; i < txt.length && budget-- > 0; i++) {
        if (txt[i] === '​' || txt[i] === '\n') continue
        rg.setStart(n, i)
        rg.setEnd(n, i + 1)
        const r = rg.getClientRects()[0]
        if (!r || !r.width) {
          if (cur && txt[i] === ' ') cur.t += ' '
          continue
        }
        if (cur && Math.abs(r.top - cur.top) < fs * 0.4 && r.left >= cur.right - 1) {
          cur.t += txt[i]
          cur.right = r.right
        } else {
          if (cur) out.push(cur)
          cur = { t: txt[i], left: r.left, top: r.top, right: r.right, h: r.height, fs }
        }
      }
      if (cur) out.push(cur)
    }
    for (const l of out) {
      l.left -= root.left
      l.right -= root.left
      l.top -= root.top
    }
  } catch {
    out.length = 0
  } finally {
    host.remove()
  }
  return out.filter((l) => l.t.trim())
}

const rasterize = (s, maxScale = 2) =>
  new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => {
      try {
        // 8000 px max de coté, limite canvas
        const scale = Math.min(maxScale, 8000 / Math.max(s.W, s.H))
        const cv = document.createElement('canvas')
        cv.width = Math.round(s.W * scale)
        cv.height = Math.round(s.H * scale)
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height)
        res(cv)
      } catch (e) {
        rej(e)
      }
    }
    img.onerror = () => rej(new Error('svg'))
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s.svg)
  })

const toBlob = (cv, type, q) => new Promise((res) => cv.toBlob(res, type, q))

const pdfPage = async (s) => {
  const cv = await rasterize(s)
  const blob = await toBlob(cv, 'image/jpeg', 0.92)
  if (!blob) throw new Error('jpeg')
  // 0.75 > px vers pt, 14400 pt max par page
  const k = Math.min(0.75, 14400 / Math.max(s.W, s.H))
  return {
    jpeg: new Uint8Array(await blob.arrayBuffer()),
    pxW: cv.width,
    pxH: cv.height,
    ptW: +(s.W * k).toFixed(2),
    ptH: +(s.H * k).toFixed(2),
    k,
    texts: textLines(s),
  }
}

let thumbTimer = 0

const scheduleThumb = () => {
  clearTimeout(thumbTimer)
  // miniature refaite si immobile 3.5 s
  thumbTimer = setTimeout(makeThumb, 3500)
}

async function makeThumb() {
  const s = buildSvg()
  if (!s) return store.del('pb-thumb:' + room)
  try {
    const blob = await toBlob(await rasterize(s, 300 / Math.max(s.W, s.H)), 'image/jpeg', 0.72)
    const r = new FileReader()
    r.onload = () => {
      // miniature gardé si petite, localstorage limité
      if (String(r.result).length < 60000) store.set('pb-thumb:' + room, r.result)
    }
    r.readAsDataURL(blob)
  } catch {}
}

function frameSvg(id) {
  const f = elements.get(id)
  return buildSvg({ ids: new Set(withContents([id]).keys()), box: abox(f), pad: 0 })
}

async function exportSelection() {
  const sels = [...shared.selection].map((id) => elements.get(id)).filter((el) => el && !isHid(el))
  if (!sels.length) return toast("Sélectionnez d'abord des éléments ou un cadre")
  const single = sels.length === 1 && sels[0].type === 'frame'
  const s = single
    ? frameSvg([...shared.selection][0])
    : buildSvg({
        ids: new Set(withContents(shared.selection).keys()),
        box: union(sels.map(abox)),
        pad: 24,
      })
  try {
    const blob = await toBlob(await rasterize(s), 'image/png')
    download(blob, `${fileBase()}_${single ? frameName(sels[0]) : 'selection'}.png`)
  } catch {
    toast('Export impossible : essayez le SVG du tableau entier')
  }
}

async function exportFramesPdf() {
  const fr = frameList()
  if (!fr.length) return toast("Aucun cadre : créez des sections avec l'outil Cadre (C)")
  try {
    const pages = []
    for (const [id] of fr) pages.push(await pdfPage(frameSvg(id)))
    download(
      new Blob([makePdf(pages, measureText)], { type: 'application/pdf' }),
      fileBase() + '_cadres.pdf',
    )
    toast(
      `${pages.length} page${pages.length > 1 ? 's' : ''} exportée${pages.length > 1 ? 's' : ''}`,
    )
  } catch {
    toast('Export PDF impossible : essayez le SVG')
  }
}

async function exportAs(kind) {
  if (kind === 'json') return exportJson()
  if (kind === 'sel') return exportSelection()
  if (kind === 'frames') return exportFramesPdf()
  const s = buildSvg()
  if (!s) return toast('Le tableau est vide')
  if (kind === 'svg')
    return download(new Blob([s.svg], { type: 'image/svg+xml' }), fileBase() + '.svg')
  try {
    if (kind === 'pdf')
      return download(
        new Blob([makePdf([await pdfPage(s)], measureText)], { type: 'application/pdf' }),
        fileBase() + '.pdf',
      )
    const blob = await toBlob(await rasterize(s), 'image/png')
    blob ? download(blob, fileBase() + '.png') : toast('Export PNG impossible : essayez le SVG')
  } catch {
    toast(
      kind === 'pdf'
        ? 'Export PDF impossible : essayez le SVG'
        : 'Export PNG indisponible sur ce navigateur : utilisez le SVG',
    )
  }
}

const exportMenu = $('#exportMenu')

$('#exportBtn').onclick = (e) => {
  e.stopPropagation()
  bgMenu.hidden = true
  exportMenu.hidden = !exportMenu.hidden
}

exportMenu.onclick = (e) => {
  const b = e.target.closest('[data-export]')
  if (b) {
    exportMenu.hidden = true
    exportAs(b.dataset.export)
  } else if (e.target.closest('[data-import]')) {
    exportMenu.hidden = true
    jsonInput.click()
  }
}

addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#exportMenu, #exportBtn')) exportMenu.hidden = true
})

export function init() {
  $('#helpBtn').onclick = showHelp
}

export { download, exportMenu, exportSelection, fileBase, importJson, scheduleThumb }
