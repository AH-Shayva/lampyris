import { shared } from './core.js'
import { IMG_TARGET, RO, elements, safe, toast, undoManager } from './core.js'
import { addItems, create, deleteSelection, setSelection, withContents } from './docops.js'
import { setTool } from './eraser.js'
import { importJson } from './exporter.js'
import { addLibItem } from './libpanel.js'
import { pointerWorld } from './pointer.js'
import { createTable, readText } from './tables.js'
import { edit } from './textedit.js'
import { view, viewCenter } from './view.js'
import { TYPES, okSrc } from '../lib/model.js'
import { abox, union } from '../lib/geometry.js'
import { parseCsv } from '../lib/csv.js'

// copie json complet, texte seul pour autres applis
const MIME = 'application/x-lampyris'
const inField = (e) => e.target.closest?.('input, textarea, select, dialog')

function copySelection(e) {
  const items = [...withContents(shared.selection).keys()]
    .map((id) => {
      const el = elements.get(id)
      return el && { ...el, _id: id }
    })
    .filter(Boolean)
  if (!items.length) return false
  e.clipboardData.setData(MIME, JSON.stringify(items))
  e.clipboardData.setData(
    'text/plain',
    items
      .map((i) => i.text)
      .filter(Boolean)
      .join('\n'),
  )
  e.preventDefault()
  return true
}

addEventListener('copy', (e) => {
  if (!inField(e) && copySelection(e)) toast('Copié')
})

addEventListener('cut', (e) => {
  if (!inField(e) && copySelection(e)) deleteSelection()
})

addEventListener('paste', (e) => {
  if (inField(e) || RO) return
  const raw = e.clipboardData.getData(MIME)
  const c = shared.lastWorld || viewCenter()
  if (raw) {
    e.preventDefault()
    try {
      const items = JSON.parse(raw)
        .filter((i) => i && TYPES.has(i.type))
        // 500 éléments max
        .slice(0, 500)
        .map((i) => ({ ...safe(i), type: i.type, _id: typeof i._id === 'string' ? i._id : '' }))
      if (!items.length) return
      const b = union(items.map(abox))
      undoManager.stopCapturing()
      addItems(items, c.x - (b.x + b.w / 2), c.y - (b.y + b.h / 2))
    } catch {}
    return
  }
  const files = [...(e.clipboardData.files || [])].filter((f) => IMG_OK.test(f.type))
  if (files.length) {
    e.preventDefault()
    addFiles(files, c)
    return
  }
  const text = e.clipboardData.getData('text/plain').trim()
  // cellules collé avec tabulations > tableau
  if (text && text.includes('\t') && text.includes('\n')) {
    const m = parseCsv(text)
    if (m.length >= 2 && Math.max(...m.map((r) => r.length)) >= 2) {
      e.preventDefault()
      undoManager.stopCapturing()
      createTable(m, c)
      toast('Tableau créé à partir des cellules collées')
      return
    }
  }
  if (text) {
    e.preventDefault()
    undoManager.stopCapturing()
    const id = create('text', { x: c.x, y: c.y, w: 320, h: 44, text: text.slice(0, 4000) })
    setSelection([id])
    setTimeout(() => edit(id), 0)
  }
})

// svg accepté mais via canvas, jamais stocké tel quel
const IMG_OK = /^image\/(png|jpe?g|webp|gif|svg\+xml|bmp|avif)$/i

const fileToImage = (file) =>
  new Promise((res, rej) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      res(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      rej(new Error('illisible'))
    }
    img.src = url
  })

// webp si transparence, sinon jpeg
function hasAlpha(img) {
  try {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 48
    const ctx = cv.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(img, 0, 0, 48, 48)
    const d = ctx.getImageData(0, 0, 48, 48).data
    for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true
    return false
  } catch {
    return true
  }
}

// qualité puis taille baissées jusqu'a taille visée
function compressImage(img) {
  const nw = img.naturalWidth || 512,
    nh = img.naturalHeight || 512
  const alpha = hasAlpha(img)
  let maxDim = 1280,
    q = 0.82
  for (let n = 0; n < 14 && maxDim >= 160; n++) {
    const k = Math.min(1, maxDim / Math.max(nw, nh))
    const cv = document.createElement('canvas')
    cv.width = Math.max(1, Math.round(nw * k))
    cv.height = Math.max(1, Math.round(nh * k))
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height)
    const out = cv.toDataURL(alpha ? 'image/webp' : 'image/jpeg', q)
    if (out.length <= IMG_TARGET && okSrc(out)) return { src: out, w: nw, h: nh }
    if (q > 0.5) q -= 0.1
    else maxDim *= 0.8
  }
  throw new Error('trop lourde')
}

async function addFiles(files, pos) {
  const list = [...files]
  const isJson = (f) => /\.json$/i.test(f.name) || f.type === 'application/json'
  const csvs = list.filter((f) => /\.(csv|tsv)$/i.test(f.name) || f.type === 'text/csv')
  if (csvs.length) {
    const m = parseCsv(await readText(csvs[0]))
    if (m.length) {
      undoManager.stopCapturing()
      createTable(m, pos || shared.lastWorld || viewCenter())
      toast('Tableau créé à partir du fichier CSV')
    } else toast('Fichier CSV vide')
    if (csvs.length === list.length) return
  }
  const jsons = list.filter(isJson)
  const imgs = list.filter((f) => !isJson(f) && IMG_OK.test(f.type))
  if (jsons.length) {
    await importJson(jsons[0])
    if (!imgs.length) return
  }
  if (!imgs.length)
    return toast('Fichier non pris en charge : images PNG, JPEG, WebP, GIF, SVG ou sauvegarde JSON')
  pos = pos || shared.lastWorld || viewCenter()
  undoManager.stopCapturing()
  const ids = []
  let off = 0
  for (const f of imgs.slice(0, 10)) {
    try {
      if (f.size > 25e6) throw new Error('fichier trop gros')
      const { src, w: nw, h: nh } = compressImage(await fileToImage(f))
      const w = Math.min(nw, Math.max(160, Math.min(520, (innerWidth * 0.45) / view.z)))
      const h = (w * nh) / nw
      ids.push(
        create('image', { x: pos.x - w / 2 + off, y: pos.y - h / 2 + off, w, h, src, lr: true }),
      )
      off += 28
    } catch {
      toast(`Image non importée : ${f.name || 'image'} (illisible ou trop lourde)`)
    }
  }
  if (!ids.length) return
  setTool('select')
  setSelection(ids)
  const total = [...elements.values()].reduce(
    (t, el) => t + (el.type === 'image' && typeof el.src === 'string' ? el.src.length : 0),
    0,
  )
  toast(
    total > 700000
      ? "Image ajoutée. Beaucoup d'images : la synchronisation peut devenir lente pour les " +
          'nouveaux participants.'
      : ids.length > 1
        ? `${ids.length} images ajoutées`
        : 'Image ajoutée',
  )
}

const imgInput = document.createElement('input')
imgInput.type = 'file'
imgInput.accept = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml'
imgInput.multiple = true
imgInput.hidden = true
document.body.append(imgInput)

imgInput.onchange = () => {
  if (imgInput.files.length) addFiles(imgInput.files, viewCenter())
  imgInput.value = ''
}

const csvInput = document.createElement('input')
csvInput.type = 'file'
csvInput.accept = '.csv,.tsv,text/csv'
csvInput.hidden = true
document.body.append(csvInput)

csvInput.onchange = () => {
  if (csvInput.files.length && !RO) addFiles(csvInput.files)
  csvInput.value = ''
}

const jsonInput = document.createElement('input')
jsonInput.type = 'file'
jsonInput.accept = '.json,application/json'
jsonInput.hidden = true
document.body.append(jsonInput)

jsonInput.onchange = () => {
  if (jsonInput.files.length) importJson(jsonInput.files[0])
  jsonInput.value = ''
}

addEventListener('dragover', (e) => {
  if (
    e.dataTransfer?.types?.includes('Files') ||
    e.dataTransfer?.types?.includes('application/x-lampyris-lib')
  )
    e.preventDefault()
})

addEventListener('drop', (e) => {
  if (RO) {
    e.preventDefault()
    return
  }
  const lib = e.dataTransfer?.getData('application/x-lampyris-lib')
  if (lib) {
    e.preventDefault()
    addLibItem(lib, pointerWorld(e))
    return
  }
  if (!e.dataTransfer?.files?.length || inField(e)) return
  e.preventDefault()
  addFiles(e.dataTransfer.files, pointerWorld(e))
})

export { csvInput, imgInput, inField, jsonInput }
