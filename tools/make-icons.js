// Renders icons/icon-art.svg into the PNG and SVG icons.
// Needs Node and playwright-core with a Chromium build:
//   npm i playwright-core && npx playwright-core install chromium-headless-shell
//   node tools/make-icons.js
const { chromium } = require("playwright-core");
const fs = require("fs");
const path = require("path");
const dir = path.join(__dirname, "..", "icons");
const art = fs.readFileSync(path.join(dir, "icon-art.svg"), "utf8");
const inner = art.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
// scale < 1 shrinks the artwork into the maskable safe zone; radius rounds the corners (transparent outside).
const svg = (scale, radius) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">` +
  (radius ? `<defs><clipPath id="r"><rect width="512" height="512" rx="${radius}"/></clipPath></defs><g clip-path="url(#r)">` : "<g>") +
  `<rect width="512" height="512" fill="#0f1a40"/><g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${inner}</g></g></svg>`;
const jobs = [
  ["icon-192.png", 192, 1, 100], ["icon-512.png", 512, 1, 100],
  ["icon-maskable-512.png", 512, 0.82, 0], ["apple-touch-icon.png", 180, 1, 0],
];
(async () => {
  fs.writeFileSync(path.join(dir, "icon.svg"), svg(1, 100));
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [name, size, scale, radius] of jobs) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0;background:transparent">${svg(scale, radius).replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`);
    await p.screenshot({ path: path.join(dir, name), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
    console.log("wrote", name);
  }
  await b.close();
})();
