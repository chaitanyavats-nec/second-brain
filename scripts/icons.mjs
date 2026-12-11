// Renders the app icon set from one SVG. Run: node scripts/icons.mjs
import sharp from 'sharp'
import { writeFileSync } from 'fs'

const INK = '#2a17d6'
const PAPER = '#e3e2e7'

// A 7×7 dot grid like one year's year view: days so far are solid ink, the rest faint.
function svg(size, pad = 0) {
  const n = 7
  const inner = 1024 - pad * 2
  const step = inner / (n + 1)
  let dots = ''
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      const i = r * n + c
      const x = pad + step * (c + 1)
      const y = pad + step * (r + 1)
      const filled = i < 31
      const today = i === 31
      const rad = today ? step * 0.34 : filled ? step * 0.24 : step * 0.1
      dots += `<circle cx="${x}" cy="${y}" r="${rad}" fill="${INK}" opacity="${filled || today ? 1 : 0.35}"/>`
      if (today) dots += `<circle cx="${x}" cy="${y}" r="${step * 0.46}" fill="none" stroke="${INK}" stroke-width="${step * 0.06}"/>`
    }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="${PAPER}"/>${dots}</svg>`)
}

const png = (size, pad, out) => sharp(svg(size, pad)).resize(size, size).png().toFile(out)

await png(180, 60, 'public/apple-touch-icon.png') // iOS home screen; iOS rounds the corners itself
await png(192, 60, 'public/icons/icon-192.png')
await png(512, 60, 'public/icons/icon-512.png')
await png(512, 170, 'public/icons/icon-maskable-512.png') // content kept inside Android's safe zone

// favicon.ico holding a 32px and a 16px PNG
const sizes = [32, 16]
const imgs = await Promise.all(sizes.map((s) => sharp(svg(s, 40)).resize(s, s).png().toBuffer()))
const header = Buffer.alloc(6)
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(imgs.length, 4)
let offset = 6 + 16 * imgs.length
const entries = imgs.map((b, i) => {
  const e = Buffer.alloc(16)
  e.writeUInt8(sizes[i], 0); e.writeUInt8(sizes[i], 1); e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6)
  e.writeUInt32LE(b.length, 8); e.writeUInt32LE(offset, 12)
  offset += b.length
  return e
})
writeFileSync('public/favicon.ico', Buffer.concat([header, ...entries, ...imgs]))
console.log('Icons written.')
