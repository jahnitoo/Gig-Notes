// Fabrique les icônes de public/ (lancé à la main, résultat versionné). Playwright est global dans la session.
const { chromium } = require("playwright");
const path = require("path");
const art = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${24 + 2 * pad} ${24 + 2 * pad}" width="100%" height="100%">
<rect x="${-pad}" y="${-pad}" width="100%" height="100%" fill="#131820"/>
<rect x="3" y="3" width="18" height="18" rx="3" fill="#0b0f15" stroke="#8494a8" stroke-width="1.6"/>
<path d="M12 3v18M3 12h18" stroke="#8494a8" stroke-width="1.6"/>
<path d="M14.6 18.9 18.9 14.6" stroke="#ffb03b" stroke-width="1.8" stroke-linecap="round"/>
<rect x="5.4" y="5.4" width="4.2" height="4.2" rx="1" fill="#ffb03b"/></svg>`;
(async () => {
  const b = await chromium.launch();
  for (const [name, size, pad] of [["icon-192", 192, 1], ["icon-512", 512, 1], ["icon-maskable-512", 512, 6]]) {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    await p.setContent(`<body style="margin:0">${art(pad)}</body>`);
    await p.screenshot({ path: path.join(__dirname, "../public", `${name}.png`) });
  }
  await b.close();
})();
