// Builds one page per audience: AUDIENCES[a] -> a/index.html (from template.html), a/payload.js
// (encrypted content/{lang}.html, falling back to content/examples/) and a/enc/N.bin (photos/*, same key).
// In content, <!-- only:kr,sp -->...<!-- /only --> keeps a block only for those audiences.
// Plain content/ and photos/ are gitignored; only ciphertext is published.
// Usage: PASSPHRASE='...' node scripts/build.mjs   (or: node scripts/build.mjs 'passphrase')
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, rmSync } from "node:fs";
import { webcrypto as crypto } from "node:crypto";

const ITER = 600000; // keep in sync with app.js
const DEV = "password"; // local-testing default; NEVER publish a build made with it
const AUDIENCES = { kr: ["ko", "en", "zh", "es"], sp: ["es"], ot: ["en", "zh"] }; // first = default language
const MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", svg: "image/svg+xml" };

const pass = process.argv[2] ?? process.env.PASSPHRASE ?? DEV;
if (pass === DEV) {
  console.warn("!! DEV BUILD: passphrase is 'password'. Rebuild with a real passphrase before publishing.");
} else if (pass.length < 8) {
  console.error("Passphrase must be >= 8 chars (longer is better).");
  process.exit(1);
}

const enc = new TextEncoder();
const BUILD = Date.now().toString(36); // cache-buster: each build re-encrypts with a new key
const b64 = (u8) => Buffer.from(u8).toString("base64");
const template = readFileSync("template.html", "utf8");
const photoFiles = existsSync("photos") ? readdirSync("photos").filter((f) => MIME[f.split(".").pop().toLowerCase()]).sort() : [];
const forAudience = (html, aud) =>
  html.replace(/<!--\s*only:([\w,]+)\s*-->([\s\S]*?)<!--\s*\/only\s*-->/g, (_, list, body) => (list.split(",").includes(aud) ? body : ""));

rmSync("payload.js", { force: true }); // pre-audience layout
rmSync("enc", { recursive: true, force: true });

for (const [aud, langs] of Object.entries(AUDIENCES)) {
  rmSync(aud, { recursive: true, force: true });
  mkdirSync(`${aud}/enc`, { recursive: true });
  const pages = {};
  for (const l of langs) {
    const src = existsSync(`content/${l}.html`) ? `content/${l}.html` : `content/examples/${l}.html`;
    pages[l] = forAudience(readFileSync(src, "utf8"), aud);
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);

  const photos = [];
  for (const [i, f] of photoFiles.entries()) {
    const piv = crypto.getRandomValues(new Uint8Array(12));
    const pct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: piv }, key, readFileSync(`photos/${f}`)));
    const out = new Uint8Array(12 + pct.length);
    out.set(piv); out.set(pct, 12);
    writeFileSync(`${aud}/enc/${i + 1}.bin`, out);
    photos.push({ f: `enc/${i + 1}.bin?v=${BUILD}`, t: MIME[f.split(".").pop().toLowerCase()] });
  }

  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify({ pages, photos })));
  writeFileSync(`${aud}/payload.js`, `window.PAYLOAD=${JSON.stringify({ iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) })};\n`);
  writeFileSync(`${aud}/index.html`, template.replace("{{LANG}}", langs[0]).replace("{{LANGS}}", JSON.stringify(langs)).replaceAll("{{BUILD}}", BUILD));
  console.log(`${aud}/: ${langs.join(", ")} | photos: ${photos.length}`);
}
