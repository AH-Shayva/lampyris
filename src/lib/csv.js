// pour excel en francais qui attend un point virgule et pour les accents
export function csvOf(e) {
  const q = (t) => (/[";\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t)
  return (
    '\ufeff' +
    Array.from({ length: e.rows }, (_, r) =>
      e.cells
        .slice(r * e.cols, r * e.cols + e.cols)
        .map(q)
        .join(';'),
    ).join('\r\n') +
    '\r\n'
  )
}

export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '')
  const first = (text.split(/\r?\n/).find((l) => l.trim()) || '').replace(/"[^"]*"/g, '')
  // on devine pour éviter une demande user
  const delim = [';', '\t', ',']
    .map((d) => [d, first.split(d).length])
    .sort((a, b) => b[1] - a[1])[0][0]
  const rows = []
  let row = [],
    cell = '',
    q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else q = false
      } else cell += ch
    } else if (ch === '"' && !cell) q = true
    else if (ch === delim) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      cell = ''
      rows.push(row)
      row = []
    } else cell += ch
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim()))
}
