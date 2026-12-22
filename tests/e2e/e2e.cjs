// Parcours complet dans Chromium, gabarit Galaxy A36 (412 × 780). Lancer après `npm run build`.
const { chromium } = require("playwright");
const http = require("http");
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const ROOT = path.join(__dirname, "../..");
const OUT = path.join(__dirname, "out");
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".webmanifest": "application/manifest+json" };
// Servi sous /Gig-Notes/ comme sur GitHub Pages : vérifie les chemins relatifs et la portée du service worker.
let delay = 0;
const server = http.createServer((q, r) => {
  const rel = new URL(q.url, "http://x").pathname.replace(/^\/Gig-Notes\//, "") || "index.html";
  const f = path.join(ROOT, "dist", rel);
  setTimeout(() => {
    if (!fs.existsSync(f)) return r.writeHead(404).end();
    r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }).end(fs.readFileSync(f));
  }, delay);
});

const step = (s) => console.log("ok", s);

(async () => {
  await new Promise((r) => server.listen(0, r));
  const URL_ = `http://localhost:${server.address().port}/Gig-Notes/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, acceptDownloads: true });
  ctx.setDefaultTimeout(5000); // échouer vite : tout est local
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  let dialogs = [];
  page.on("dialog", (d) => (dialogs.push(d.message()), d.accept()));
  const t = (id) => page.getByTestId(id);
  const tap = async (...ids) => {
    for (const id of ids) await t(id).click();
  };
  const bars = (n) => t("section").nth(n).getByTestId("bar").evaluateAll((els) => els.map((e) => [...e.querySelectorAll(".bar-chord")].map((x) => x.textContent).join(" ")));
  const titles = () => t("song").locator(".lib-name").allTextContents();
  const layout = async (where) => {
    const r = await page.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      small: [...document.querySelectorAll("button")].filter((b) => b.offsetParent && (b.offsetHeight < 44 || b.offsetWidth < 44)).map((b) => b.textContent + b.offsetWidth + "x" + b.offsetHeight),
      spill: [...document.querySelectorAll(".bar-chord")].filter((c) => { const a = c.getBoundingClientRect(), p = c.parentElement.getBoundingClientRect(); return a.left < p.left || a.right > p.right; }).map((c) => c.textContent),
    }));
    assert.deepStrictEqual(r, { over: 0, small: [], spill: [] }, where);
  };
  const shot = (n) => page.screenshot({ path: path.join(OUT, `${n}.png`) });

  await page.goto(URL_);
  await layout("menu vide");
  await shot("1-menu-vide");

  // Un nouveau morceau quitté vide ne laisse rien.
  await tap("new", "back", "back");
  assert.deepStrictEqual(await titles(), []);
  step("morceau vide non gardé");

  await tap("new");
  await t("in-title").fill("Autumn Leaves");
  await t("in-artist").fill("Joseph Kosma");
  assert.ok((await t("add-section").boundingBox()).y < 400, "morceau vide : l'ajout de section est visible d'emblée");
  await tap("add-Verse", "add-bar");
  const sheetTop = () => t("sheet").evaluate((e) => e.getBoundingClientRect().top);
  const top0 = await sheetTop();
  await tap("note-A", "q-m7", "next-bar", "note-D", "q-7", "next-bar");
  await tap("note-G", "q-maj7", "slot-1", "note-C", "q-maj7", "next-bar"); // deux accords dans la mesure 3
  await tap("note-F", "acc-#", "q-m7b5", "bass", "note-C", "next-bar", "note-B", "acc-b");
  assert.strictEqual(await sheetTop(), top0, "le clavier ne bouge pas");
  assert.deepStrictEqual(await bars(0), ["Am7", "D7", "Gmaj7 Cmaj7", "F#m7b5/C", "Bb"]);
  const vis = await page.evaluate(() => document.querySelector(".bar.on").getBoundingClientRect().bottom <= document.querySelector(".sheet").getBoundingClientRect().top);
  assert.ok(vis, "mesure en cours visible au-dessus du clavier");
  await layout("clavier");
  await shot("2-clavier");
  step("saisie, deux accords par mesure, basse");

  await t("bar").nth(1).click();
  await tap("insert-bar", "note-E", "q-m");
  assert.deepStrictEqual((await bars(0)).slice(0, 3), ["Am7", "Em", "D7"]);
  await tap("remove-chord");
  assert.strictEqual((await bars(0)).length, 5);
  await page.goBack(); // retour Android
  assert.strictEqual(await t("sheet").count(), 0);
  assert.strictEqual(await t("in-title").count(), 1, "le retour ferme le clavier, pas l'édition");
  await t("repeat-up").first().click();
  await t("in-comment").first().fill("Balais, tout doux");
  await tap("add-Chorus");
  await t("section").nth(1).getByTestId("add-bar").click();
  await tap("note-C", "sheet-close");
  await t("in-section").nth(1).fill("Refrain final");
  await t("in-notes").fill("Tempo 120");
  await tap("lyrics-toggle");
  const LY = "The falling leaves\n\nDrift by the window\n" + "ligne\n".repeat(60);
  await t("in-lyrics").fill(LY);
  await layout("édition");
  await page.evaluate(() => scrollTo(0, 0));
  await shot("3-edition");
  step("insertion, suppression, retour Android, champs");

  // Rechargement en pleine édition : tout est là, sur le même écran.
  await page.reload();
  assert.strictEqual(await t("in-title").inputValue(), "Autumn Leaves");
  await tap("back");
  assert.strictEqual(await t("title").textContent(), "Autumn Leaves");
  assert.strictEqual(await t("lyrics").count(), 0, "paroles repliées");
  assert.strictEqual(await page.locator("input, textarea").count(), 0, "aucun champ en lecture");
  await layout("lecture");
  assert.strictEqual((await t("back").textContent()).trim(), "Menu");
  assert.strictEqual((await t("edit").textContent()).trim(), "Modifier la grille");
  await shot("4-lecture");

  // Tonalité : la lecture change, la fiche enregistrée non.
  const stored = () => page.evaluate(() => localStorage["gignotes.library.v1"]);
  const orig = await bars(0);
  const lib0 = await stored();
  assert.strictEqual(await t("key").textContent(), "G");
  assert.ok(await t("shift-reset").isDisabled());
  const boxes = () => page.evaluate(() => ["down", "up", "shift-reset", "shift"].map((x) => JSON.stringify(document.querySelector(`[data-testid=${x}]`).getBoundingClientRect())));
  const b0 = await boxes();
  assert.strictEqual(new Set((await Promise.all(["down", "up", "shift-reset"].map((x) => t(x).boundingBox()))).map((b) => b.y + b.height / 2)).size, 1, "Original sur la ligne du curseur");
  await tap("up");
  assert.deepStrictEqual(await bars(0), ["Bbm7", "Eb7", "Abmaj7 Dbmaj7", "Gm7b5/Db", "B"]);
  assert.strictEqual(await t("key").textContent(), "G → Ab");
  assert.deepStrictEqual(await boxes(), b0, "rien ne bouge");
  await tap("up");
  await layout("transposé");
  await shot("10-tonalite");
  await tap("edit");
  assert.deepStrictEqual(await bars(0), orig, "l'édition montre l'original");
  assert.match(await t("shift-note").textContent(), /\+2 demi-tons/);
  await tap("back");
  await page.reload();
  assert.match(await t("shift").textContent(), /^\+2/, "décalage retrouvé");
  await page.locator(".safe-thumb").focus();
  await page.keyboard.press("Home");
  assert.match(await t("shift").textContent(), /^−12/);
  assert.ok(await t("down").isDisabled());
  // Curseur au doigt : attraper la pastille et glisser.
  const cdp = await ctx.newCDPSession(page);
  const th = await page.locator(".safe-thumb").boundingBox();
  const tr = await page.locator(".safe-slider").boundingBox();
  const touch = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x === undefined ? [] : [{ x, y: th.y + th.height / 2 }] });
  await touch("touchStart", th.x + th.width / 2);
  for (const f of [0.1, 0.3, 0.6, 0.75]) await touch("touchMove", tr.x + tr.width * f);
  await touch("touchEnd");
  await page.waitForFunction(() => document.querySelector("[data-testid=shift]").textContent.startsWith("+6"));
  await tap("shift-reset");
  assert.deepStrictEqual(await bars(0), orig);
  assert.strictEqual(await stored(), lib0, "bibliothèque intacte au caractère près");
  step("tonalité : flèches, curseur au doigt, retour à l'original");
  await tap("lyrics-toggle");
  assert.strictEqual(await t("lyrics").textContent(), LY);
  step("rechargement, lecture, paroles repliées puis ouvertes");

  // Un deuxième Verse reprend les accords du premier, sans lien entre les deux ensuite.
  await tap("edit");
  await layout("édition, en-tête");
  assert.strictEqual((await t("back").textContent()).trim(), "◀ Retour");
  assert.strictEqual(await page.locator(".subbar button").count(), 1, "seul Retour en haut");
  await t("add-section").scrollIntoViewIfNeeded();
  await shot("9-ajout");
  await tap("add-Verse");
  assert.deepStrictEqual(await bars(2), await bars(0));
  assert.match(await t("reuse").textContent(), /repris de « Verse »/);
  await layout("reprise");
  await shot("8-reprise");
  await t("section").nth(2).getByTestId("bar").first().click();
  await tap("note-E", "sheet-close");
  assert.strictEqual(await t("reuse").count(), 0, "modifier vaut validation");
  assert.deepStrictEqual([(await bars(2))[0], (await bars(0))[0]], ["Em7", "Am7"]);
  await tap("add-Verse", "reuse-clear");
  assert.deepStrictEqual(await bars(3), []);
  await t("in-section").nth(3).fill("Refrain final 2");
  await t("in-notes").focus();
  assert.deepStrictEqual(await bars(3), ["C"], "nom tapé à la main");
  await tap("reuse-ok");
  assert.strictEqual(await t("reuse").count(), 0);
  step("reprise des accords d'une section");
  // Supprimer une section depuis sa carte, avec confirmation ; clavier d'accords ouvert dessus compris.
  dialogs = [];
  await t("del-section").nth(3).click();
  await t("section").nth(2).getByTestId("bar").first().click();
  await t("del-section").nth(2).evaluate((b) => b.click());
  await page.waitForFunction(() => document.querySelectorAll("[data-testid=section]").length === 2 && !history.state.nav.sheet);
  assert.strictEqual(await t("sheet").count(), 0);
  assert.deepStrictEqual(dialogs, ["Supprimer la section « Refrain final 2 » ?", "Supprimer la section « Verse » ?"]);
  step("supprimer une section");
  await tap("organize-sections");

  // Sections : organiser.
  await t("org-item").nth(1).click();
  await tap("org-up", "org-dup");
  assert.deepStrictEqual(await t("org-item").locator(".lib-name").allTextContents(), ["Refrain final", "Refrain final", "Verse"]);
  await tap("org-del");
  assert.ok(dialogs.pop().includes("Refrain final"));
  assert.strictEqual(await t("org-item").count(), 2);
  await tap("back", "back");

  // Quatre autres morceaux, puis organiser le menu.
  for (const n of ["B", "C", "D"]) {
    await tap("new");
    await t("in-title").fill(n);
    await tap("back", "back");
  }
  assert.deepStrictEqual(await titles(), ["D", "C", "B", "Autumn Leaves"]);
  await tap("organize");
  await t("org-item").nth(3).click();
  const y0 = (await t("org-up").boundingBox()).y;
  await tap("org-up", "org-up", "org-up");
  assert.strictEqual((await t("org-up").boundingBox()).y, y0, "la barre ne bouge pas");
  await layout("organiser");
  assert.strictEqual((await t("organize").textContent()).trim(), "Modifier l’ordre");
  await shot("5-organiser");
  await t("org-item").nth(3).click();
  await tap("org-dup", "org-del", "organize");
  assert.deepStrictEqual(await titles(), ["Autumn Leaves", "D", "C", "B"]);
  step("réorganiser, dupliquer, supprimer");

  // Export, effacement, réimport.
  assert.strictEqual(await t("backup-status").textContent(), "jamais exportée");
  const [dl] = await Promise.all([page.waitForEvent("download"), tap("export")]);
  const file = path.join(OUT, "export.json");
  await dl.saveAs(file);
  assert.match(dl.suggestedFilename(), /^gig-notes-\d{4}-\d\d-\d\d-\d\dh\d\d\.json$/);
  assert.strictEqual(await t("backup-status").textContent(), "à jour");
  const before = await page.evaluate(() => localStorage["gignotes.library.v1"]);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  assert.deepStrictEqual(await titles(), []);
  await t("file").setInputFiles(file);
  await page.waitForFunction(() => document.querySelectorAll("[data-testid=song]").length === 4);
  assert.strictEqual(await t("backup-status").textContent(), "à jour");
  assert.strictEqual(await page.evaluate(() => localStorage["gignotes.library.v1"]), before, "réimport identique");
  await t("file").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{oups") });
  await page.waitForFunction(() => document.querySelector("[data-testid=backup-msg]")?.textContent.includes("pas un export"));
  const msg = (x) => page.waitForFunction((y) => document.querySelector("[data-testid=backup-msg]")?.textContent.includes(y), x);
  await t("file").setInputFiles(file);
  await msg("4 inchangés");
  await layout("menu");
  await page.evaluate(() => scrollTo(0, 0));
  await shot("6-menu");
  step("export, effacement, réimport identique, fichier invalide refusé");

  // Fichier d'un autre musicien : une fiche plus récente, un homonyme, un nouveau.
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const base = data.songs[0];
  const band = (songs) => ({ name: "groupe.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ ...data, songs })) });
  const groupe = band([{ ...base, notes: "Capo 2", updated: base.updated + 60000 }, { ...base, id: "autre", title: "b", artist: "", notes: "vu autrement" }, { ...base, id: "neuf", title: "Neuf" }]);
  await t("file").setInputFiles(groupe);
  await t("import").waitFor();
  assert.strictEqual(await t("conflict").count(), 2);
  assert.deepStrictEqual(await page.locator(".seg-btn.on").allTextContents(), ["Du fichier", "Les deux"]);
  await layout("choix à l'import");
  await shot("7-import");
  // Pas de place : rien ne change, et aucun message de réussite.
  const intact = await page.evaluate(() => localStorage["gignotes.library.v1"]);
  await page.evaluate(() => { window.__set = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error("quota"); }; });
  await tap("import-go");
  await msg("rien n’a été importé");
  assert.deepStrictEqual(await titles(), ["Autumn Leaves", "D", "C", "B"]);
  await page.evaluate(() => (Storage.prototype.setItem = window.__set));
  assert.strictEqual(await page.evaluate(() => localStorage["gignotes.library.v1"]), intact);
  await t("file").setInputFiles(groupe);
  await t("conflict").first().getByTestId("pick-mine").click();
  await tap("import-go");
  await msg("2 ajoutés, 1 inchangé");
  assert.deepStrictEqual(await titles(), ["Autumn Leaves", "D", "C", "B", "b (importé)", "Neuf"]);
  step("import : choix par morceau, manque de place refusé en entier");

  // Deux fenêtres : la première suit ce que l'autre écrit.
  const p2 = await ctx.newPage();
  await p2.goto(URL_);
  await p2.getByTestId("new").click();
  await p2.getByTestId("in-title").fill("Autre fenêtre");
  await page.waitForFunction(() => document.body.textContent.includes("Autre fenêtre"));
  await p2.close();
  step("deux fenêtres synchronisées");

  // Stockage plein.
  await page.evaluate(() => (Storage.prototype.setItem = () => { throw new Error("quota"); }));
  await t("song").first().click();
  await tap("edit");
  await t("in-title").fill("Trop");
  assert.strictEqual(await t("saved").textContent(), "Non enregistré");
  step("stockage plein signalé");
  await page.goto("about:blank");

  // Bibliothèque illisible : mise de côté, pas écrasée.
  await page.goto(URL_);
  await page.evaluate(() => (localStorage["gignotes.library.v1"] = "[{cass"));
  await page.reload();
  await page.waitForFunction(() => document.body.textContent.includes("Bibliothèque illisible"));
  assert.strictEqual(await page.evaluate(() => localStorage["gignotes.library.illisible"]), "[{cass");
  await page.evaluate((b) => (localStorage["gignotes.library.v1"] = b), before);
  step("bibliothèque illisible mise de côté");

  // Hors ligne, puis réseau qui rame : serveur coupé pour de vrai (setOffline ne touche pas le service worker partout).
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  delay = 20000;
  let t0 = Date.now();
  await page.reload();
  await t("song").first().waitFor();
  const slow = Date.now() - t0;
  assert.ok(slow < 4000, `réseau lent : ${slow} ms`);
  server.closeAllConnections();
  server.close();
  await page.goto("about:blank");
  t0 = Date.now();
  await page.goto(URL_);
  await t("song").first().waitFor();
  assert.deepStrictEqual((await titles())[0], "Autumn Leaves");
  assert.ok(await page.evaluate(() => document.fonts.load('16px "Space Grotesk Variable"').then((f) => f.length === 1)));
  step(`hors ligne (${Date.now() - t0} ms), réseau lent (${slow} ms)`);

  const real = errors.filter((e) => !/Failed to load resource|ERR_/.test(e));
  assert.deepStrictEqual(real, []);
  await browser.close();
  console.log("Tout est vert.");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
