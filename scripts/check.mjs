// Verifies a passphrase against every audience payload. Usage: node scripts/check.mjs 'passphrase'
import { readFileSync, existsSync } from "node:fs";
const pass = process.argv[2] ?? process.env.PASSPHRASE;
const f = (s) => Uint8Array.from(Buffer.from(s, "base64"));
let ok = true;
for (const aud of ["kr", "sp", "ot"].filter((a) => existsSync(`${a}/payload.js`))) {
  const p = JSON.parse(readFileSync(`${aud}/payload.js`, "utf8").replace(/^window\.PAYLOAD=/, "").replace(/;\s*$/, ""));
  try {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: f(p.salt), iterations: p.iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const data = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: f(p.iv) }, key, f(p.ct))));
    console.log(`OK ${aud}/: languages:`, Object.keys(data.pages).join(", "), "| photos:", data.photos.length);
  } catch { ok = false; console.log(`FAIL ${aud}/: "${pass}" (${pass?.length} chars) does not decrypt`); }
}
process.exit(ok ? 0 : 1);
