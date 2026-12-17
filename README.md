# Event info page

Static, unlisted page. Guest details are AES-GCM encrypted (key from passphrase via PBKDF2); only
`payload.js` (ciphertext) is committed. Plain content lives in `content/{en,es,zh,ko}.html` (gitignored).

## Edit & build
1. `cp content/examples/*.html content/` and edit it; edit names/date in `index.html`.
2. `node scripts/build.mjs` (dev: passphrase is `password`) or `node scripts/build.mjs 'real passphrase'` for publishing -> regenerates `payload.js` and `enc/`.
3. Preview: `python3 -m http.server` then open http://localhost:8000.
4. Share either the base URL + passphrase, or a magic link `https://USER.github.io/REPO/#your long passphrase`
   (URL-encode spaces as `%20`; the fragment is never sent to the server).

## Deploy (GitHub Pages)
    git add -A && git commit -m "Initial site"
    gh repo create event-info-2027 --public --source=. --push
    gh api -X POST repos/:owner/event-info-2027/pages -f 'source[branch]=main' -f 'source[path]=/'

Use a long, unique passphrase: anyone can download `payload.js` and guess offline.
