export const WIN1252 = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
}

// on ignore les non-windows 1252
export function pdfStr(t) {
  const b = [0x28]
  for (const ch of t) {
    const c = ch.codePointAt(0)
    const v = c >= 0x20 && c < 0x7f ? c : c >= 0xa0 && c <= 0xff ? c : WIN1252[c]
    if (v === undefined) continue
    if (v === 0x28 || v === 0x29 || v === 0x5c) b.push(0x5c)
    b.push(v)
  }
  b.push(0x29)
  return b
}

// on reste vanille au max donc on le fait main
export function makePdf(pages, measureText) {
  const enc = new TextEncoder()
  const parts = []
  const off = []
  let len = 0
  const push = (x) => {
    const b = typeof x === 'string' ? enc.encode(x) : x
    parts.push(b)
    len += b.length
  }
  const obj = (n, body_) => {
    off[n] = len
    push(`${n} 0 obj\n${body_}\nendobj\n`)
  }
  const FONT = 3 + 3 * pages.length
  push('%PDF-1.4\n')
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
  obj(
    2,
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + 3 * i} 0 R`).join(' ')}] /Count ` +
      `${pages.length} >>`,
  )
  pages.forEach((p, i) => {
    const pg = 3 + 3 * i,
      ct = pg + 1,
      im = pg + 2
    obj(
      pg,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.ptW} ${p.ptH}` +
        `] /Resources << /XObject << /Im0 ${im} 0 R >> /Font << /F1 ${FONT}` +
        ` 0 R >> >> /Contents ${ct} 0 R >>`,
    )
    // cherchable + copiable dans le PDF
    const c = [...enc.encode(`q ${p.ptW} 0 0 ${p.ptH} 0 0 cm /Im0 Do Q\nBT 3 Tr\n`)]
    const k = p.k || 0.75
    for (const l of p.texts || []) {
      const fs = Math.max(1, l.fs * k)
      const nat = measureText(`${fs}px Helvetica, Arial, sans-serif`, l.t),
        want = (l.right - l.left) * k
      const tz = nat > 0 ? Math.min(400, Math.max(10, (want / nat) * 100)) : 100
      const x = l.left * k,
        y = p.ptH - (l.top + l.h * 0.8) * k
      c.push(
        ...enc.encode(
          `/F1 ${fs.toFixed(2)} Tf ${tz.toFixed(1)} Tz 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm `,
        ),
        ...pdfStr(l.t),
        ...enc.encode(' Tj\n'),
      )
    }
    c.push(...enc.encode('ET'))
    off[ct] = len
    push(`${ct} 0 obj\n<< /Length ${c.length} >>\nstream\n`)
    push(new Uint8Array(c))
    push('\nendstream\nendobj\n')
    off[im] = len
    push(
      `${im} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.pxW} /Height ${p.pxH}` +
        ` /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ` +
        `${p.jpeg.length} >>\nstream\n`,
    )
    push(p.jpeg)
    push('\nendstream\nendobj\n')
  })
  obj(FONT, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
  const total = FONT
  const xref = len
  let x = `xref\n0 ${total + 1}\n0000000000 65535 f \n`
  for (let n = 1; n <= total; n++) x += `${String(off[n]).padStart(10, '0')} 00000 n \n`
  push(`${x}trailer\n<< /Size ${total + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  const out = new Uint8Array(len)
  let at = 0
  for (const b of parts) {
    out.set(b, at)
    at += b.length
  }
  return out
}
