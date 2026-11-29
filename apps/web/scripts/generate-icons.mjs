// Renders the DocMem mark into the PNG icons the web app manifest and iOS need.
// Run with: pnpm --filter @docmem/web icons
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";

const PEN = "#2c3e9e";
const MARKER = "#f5e27c";
const INK = "#18213a";

/** The note-with-a-highlighted-line mark, on a 28-unit grid. `pad` shrinks it for maskable safe zones. */
function mark({ size, pad = 0, rounded = true }) {
  const s = 28;
  const scale = (1 - pad * 2);
  const off = (s * pad);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" rx="${rounded ? 6.5 : 0}" fill="${PEN}"/>
  <g transform="translate(${off} ${off}) scale(${scale}) translate(0.75 0)">
    <rect x="7" y="7.5" width="14" height="2" rx="1" fill="#fff" opacity=".55"/>
    <rect x="5.5" y="11.75" width="13" height="4.5" rx="1.2" fill="${MARKER}"/>
    <rect x="7" y="13" width="10" height="2" rx="1" fill="${INK}"/>
    <rect x="7" y="18.5" width="9" height="2" rx="1" fill="#fff" opacity=".55"/>
  </g>
</svg>`;
}

const out = new URL("../public/icons/", import.meta.url);
await mkdir(out, { recursive: true });

const jobs = [
  ["icon-192.png", mark({ size: 192 })],
  ["icon-512.png", mark({ size: 512 })],
  // Maskable: full-bleed background, artwork inside the 80% safe zone.
  ["maskable-512.png", mark({ size: 512, pad: 0.12, rounded: false })],
  // iOS applies its own corner mask, so the source is square.
  ["apple-touch-icon.png", mark({ size: 180, pad: 0.08, rounded: false })],
];

for (const [name, svg] of jobs) {
  await sharp(Buffer.from(svg)).png().toFile(new URL(name, out).pathname);
  console.log("wrote", name);
}
await writeFile(new URL("../app/icon.svg", import.meta.url), mark({ size: 64 }));
console.log("wrote app/icon.svg");

// favicon.ico for browsers that request it directly: an ICO container around a 32px PNG.
const png = await sharp(Buffer.from(mark({ size: 32 }))).png().toBuffer();
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(1, 4); // image count
header.writeUInt8(32, 6); // width
header.writeUInt8(32, 7); // height
header.writeUInt16LE(1, 10); // colour planes
header.writeUInt16LE(32, 12); // bits per pixel
header.writeUInt32LE(png.length, 14);
header.writeUInt32LE(22, 18); // image data offset
await writeFile(new URL("../app/favicon.ico", import.meta.url), Buffer.concat([header, png]));
console.log("wrote app/favicon.ico");
