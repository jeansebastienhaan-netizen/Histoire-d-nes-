// Outil de développement : rend une planche-contact des portraits pixel en PNG,
// pour valider l'art avant de l'intégrer. Usage : node scripts/portrait-sheet.mjs [sortie.png]
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { drawPortrait, PW, PH } from '../src/components/pixelPortrait.js'
import { CHARACTERS } from '../src/data/characters.js'

// --- encodeur PNG minimal (RGBA) ---
const CRC = (() => {
  const t = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c
  }
  return t
})()
function crc32(b) {
  let c = 0xffffffff
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}
function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc(h * (1 + w * 4))
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0
    Buffer.from(rgba.buffer).copy(raw, y * (1 + w * 4) + 1, y * w * 4, (y + 1) * w * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const SCALE = 4
const PAD = 8
const cellW = PW * SCALE + PAD
const cellH = PH * SCALE + PAD + 12

// Liste : chaque perso en neutre + Aloïs/Papy/Mamy/Jules en 4 expressions.
const ids = Object.keys(CHARACTERS).filter((k) => CHARACTERS[k].portrait)
const cols = 6
const rows = Math.ceil(ids.length / cols)
const exprRow = ['alois', 'papy', 'mamy', 'jules']
const totalRows = rows + 1
const W = cols * cellW + PAD
const H = totalRows * cellH + PAD + 20
const sheet = new Uint8ClampedArray(W * H * 4)
// fond sombre
for (let i = 0; i < W * H; i++) {
  sheet[i * 4] = 30
  sheet[i * 4 + 1] = 26
  sheet[i * 4 + 2] = 48
  sheet[i * 4 + 3] = 255
}
function blit(buf, ox, oy) {
  for (let y = 0; y < PH; y++)
    for (let x = 0; x < PW; x++) {
      const si = (y * PW + x) * 4
      if (buf.px[si + 3] === 0) continue
      for (let sy = 0; sy < SCALE; sy++)
        for (let sx = 0; sx < SCALE; sx++) {
          const dx = ox + x * SCALE + sx
          const dy = oy + y * SCALE + sy
          const di = (dy * W + dx) * 4
          sheet[di] = buf.px[si]
          sheet[di + 1] = buf.px[si + 1]
          sheet[di + 2] = buf.px[si + 2]
          sheet[di + 3] = 255
        }
    }
}

ids.forEach((id, i) => {
  const r = Math.floor(i / cols)
  const c = i % cols
  blit(drawPortrait(CHARACTERS[id].portrait, 'neutre'), PAD + c * cellW, PAD + r * cellH)
})
// rangée d'expressions
;['neutre', 'emu', 'rejoui', 'surpris'].forEach((expr, i) => {
  const id = exprRow[i]
  blit(drawPortrait(CHARACTERS[id].portrait, expr), PAD + i * cellW, PAD + rows * cellH)
})

const out = process.argv[2] || 'portrait-sheet.png'
writeFileSync(out, encodePNG(W, H, sheet))
console.log('Planche écrite :', out, `(${W}×${H}, ${ids.length} personnages)`)
