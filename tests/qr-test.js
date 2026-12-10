// Tests the QR generator in index.html (<script id="qr">).
// Run: node tests/qr-test.js
// For a real decode check, make the jsQR decoder available first (npm i jsqr), else only structure is checked.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const ctx = { TextEncoder };
vm.createContext(ctx);
vm.runInContext(html.match(/<script id="qr">([\s\S]*?)<\/script>/)[1] + "\nthis.QR = QR;", ctx);
const QR = ctx.QR;
let jsQR = null;
try { jsQR = require("jsqr"); } catch (e) { /* optional */ }

let pass = 0, fail = 0;
const check = (label, ok) => { ok ? pass++ : fail++; console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`); };
function decode(q, scale = 6) {
  const n = (q.size + 8) * scale, px = new Uint8ClampedArray(n * n * 4).fill(255);
  for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.modules[y][x])
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const i = (((y + 4) * scale + dy) * n + (x + 4) * scale + dx) * 4; px[i] = px[i + 1] = px[i + 2] = 0;
    }
  const r = jsQR(px, n, n);
  return r && r.data;
}
const finderOK = (q, x0, y0) => {
  for (let dy = 0; dy < 7; dy++) for (let dx = 0; dx < 7; dx++) {
    const ring = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
    if (q.modules[y0 + dy][x0 + dx] !== (ring !== 2)) return false;
  }
  return true;
};
const samples = [
  "https://joeypagaduan.github.io/beangame/",
  "https://example.com/",
  "Bean Game Tracker: Where family gets cutthroat... https://joeypagaduan.github.io/beangame/",
  "x".repeat(150),
];
for (const text of samples) {
  const q = QR.encode(text);
  console.log(`\n"${text.length > 50 ? text.slice(0, 47) + "..." : text}" (${text.length} chars) -> version ${q.version}, ${q.size}x${q.size}, mask ${q.mask}`);
  check("size matches version", q.size === q.version * 4 + 17);
  check("three finder patterns", finderOK(q, 0, 0) && finderOK(q, q.size - 7, 0) && finderOK(q, 0, q.size - 7));
  check("dark module present", q.modules[q.size - 8][8] === true);
  if (jsQR) { const got = decode(q); check(`decodes back to the same text (independent decoder)${got === text ? "" : ": got " + JSON.stringify(got)}`, got === text); }
}
if (!jsQR) console.log("\n  (jsQR not installed: skipped the decode check)");
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
