(() => {
  const I18N = {
    en: { label: "English", names: "Veronica & Aarón", date: "Saturday, 3 April 2027", place: "Ningbo, China", welcome: "Welcome", prompt: "Please enter the passphrase from your invitation.", pass: "Passphrase", unlock: "Unlock", footer: "Made with love", cards: "Our invitation",
      bad: "That passphrase didn't work. Please check your invitation.", https: "This page must be opened over HTTPS or localhost.", nopay: "Content failed to load." },
    es: { label: "Español", names: "Veronica & Aarón", date: "Sábado, 3 de abril de 2027", place: "Ningbo, China", welcome: "Bienvenidos", prompt: "Introduce la contraseña de tu invitación.", pass: "Contraseña", unlock: "Entrar", footer: "Hecho con cariño", cards: "Nuestra invitación",
      bad: "Esa contraseña no funciona. Revisa tu invitación.", https: "Esta página debe abrirse por HTTPS o localhost.", nopay: "No se pudo cargar el contenido." },
    zh: { label: "中文", names: "陈青青 & 艾伦", date: "2027年4月3日 周六", place: "中国 宁波", welcome: "欢迎", prompt: "请输入邀请函上的口令。", pass: "口令", unlock: "解锁", footer: "用爱制作", cards: "我们的请柬",
      bad: "口令不正确，请核对您的邀请函。", https: "请通过 HTTPS 或 localhost 打开此页面。", nopay: "内容加载失败。" },
    ko: { label: "한국어", names: "베로니카 & 아론", date: "2027년 4월 3일 토요일", place: "중국 닝보", welcome: "환영합니다", prompt: "초대장에 있는 암호를 입력해 주세요.", pass: "암호", unlock: "열기", footer: "사랑을 담아", cards: "청첩장",
      bad: "암호가 올바르지 않습니다. 초대장을 확인해 주세요.", https: "이 페이지는 HTTPS 또는 localhost로 열어야 합니다.", nopay: "콘텐츠를 불러오지 못했습니다." },
  };
  // Each audience page (kr/, sp/, ot/) declares its languages; the first is the default.
  const LANGS = (window.SITE?.langs || ["en"]).filter((l) => I18N[l]);

  const form = document.getElementById("gate-form");
  const input = document.getElementById("pass");
  const msg = document.getElementById("gate-msg");
  const gate = document.getElementById("gate");
  const out = document.getElementById("protected");
  const nav = document.querySelector(".langs");
  const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  let pages = null;
  let msgKey = null;
  let lang = null;
  try { lang = localStorage.getItem("lang"); } catch {}
  if (!LANGS.includes(lang)) {
    const n = (navigator.language || "").slice(0, 2);
    lang = LANGS.includes(n) && n !== "en" ? n : LANGS[0];
  }
  if (LANGS.length > 1) {
    nav.innerHTML = LANGS.map((l) => `<button type="button" data-lang="${l}">${I18N[l].label}</button>`).join("");
  } else nav.remove();

  // April 2027 month grid (3rd highlighted); names localised via Intl. Week starts Monday in Spanish.
  function renderCalendars() {
    const loc = { en: "en", es: "es", zh: "zh-CN", ko: "ko" }[lang];
    const startMon = lang === "es";
    const fmt = (o) => new Intl.DateTimeFormat(loc, { timeZone: "UTC", ...o });
    const first = new Date(Date.UTC(2027, 3, 1));
    const offset = (first.getUTCDay() + (startMon ? 6 : 0)) % 7;
    let h = `<div class="cal"><div class="cal-title">${fmt({ month: "long", year: "numeric" }).format(first)}</div><div class="cal-grid">`;
    for (let i = 0; i < 7; i++) {
      const d = new Date(Date.UTC(2027, 2, 28 + i + (startMon ? 1 : 0)));
      h += `<span class="cal-dow">${fmt({ weekday: "narrow" }).format(d)}</span>`;
    }
    h += "<span></span>".repeat(offset);
    for (let day = 1; day <= 30; day++) h += `<span class="${day === 3 ? "cal-day cal-on" : "cal-day"}">${day}</span>`;
    out.querySelectorAll("[data-calendar]").forEach((el) => (el.innerHTML = h + "</div></div>"));
  }

  function render() {
    const t = I18N[lang];
    document.documentElement.lang = lang;
    document.title = t.names;
    document.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = t[el.dataset.i18n]));
    document.querySelectorAll("[data-i18n-ph]").forEach((el) => (el.placeholder = t[el.dataset.i18nPh]));
    document.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-current", b.dataset.lang === lang));
    if (msgKey) msg.textContent = t[msgKey];
    if (pages) {
      out.innerHTML = pages[lang];
      renderCalendars();
    }
  }

  document.querySelectorAll("[data-lang]").forEach((b) =>
    b.addEventListener("click", () => {
      lang = b.dataset.lang;
      try { localStorage.setItem("lang", lang); } catch {}
      render();
    }));

  async function decrypt(pass) {
    const p = window.PAYLOAD;
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: fromB64(p.salt), iterations: p.iter, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    // AES-GCM auth tag fails on a wrong passphrase -> throws
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(p.iv) }, key, fromB64(p.ct));
    return { key, ...JSON.parse(new TextDecoder().decode(pt)) };
  }

  async function unlock(pass) {
    msgKey = null;
    msg.hidden = true;
    try {
      const d = await decrypt(pass);
      pages = d.pages;
      gate.hidden = true;
      out.hidden = false;
      render();
      loadPhotos(d.key, d.photos).catch(console.error);
    } catch (err) {
      console.error(err);
      msgKey = !window.crypto?.subtle ? "https" : !window.PAYLOAD ? "nopay" : "bad";
      msg.hidden = false;
      render();
    }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = form.querySelector("button");
    btn.disabled = true;
    await unlock(input.value.trim());
    btn.disabled = false;
  });

  // Photo slider: photos are encrypted in enc/*.bin and only fetched/decrypted after unlock.
  async function loadPhotos(key, photos) {
    if (!photos.length) return;
    const urls = await Promise.all(photos.map(async ({ f, t }) => {
      const buf = new Uint8Array(await (await fetch(f)).arrayBuffer());
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.slice(0, 12) }, key, buf.slice(12));
      return URL.createObjectURL(new Blob([pt], { type: t }));
    }));
    buildSlider(urls);
  }

  function buildSlider(PHOTOS) {
    const root = document.getElementById("slider");
    const track = document.getElementById("track");
    const dots = document.getElementById("dots");
    root.hidden = false;
    PHOTOS.forEach((src, i) => {
      const img = new Image();
      img.src = src; img.alt = "";
      track.appendChild(img);
      const d = document.createElement("button");
      d.type = "button"; d.setAttribute("aria-label", `Photo ${i + 1}`);
      d.addEventListener("click", () => go(i));
      dots.appendChild(d);
    });
    let cur = 0, timer = null;
    const go = (i) => { cur = (i + PHOTOS.length) % PHOTOS.length; track.scrollTo({ left: cur * track.clientWidth, behavior: "smooth" }); };
    track.addEventListener("scroll", () => {
      cur = Math.round(track.scrollLeft / track.clientWidth);
      [...dots.children].forEach((d, i) => d.setAttribute("aria-current", i === cur));
    }, { passive: true });
    root.querySelector(".prev").addEventListener("click", () => go(cur - 1));
    root.querySelector(".next").addEventListener("click", () => go(cur + 1));
    const stop = () => clearInterval(timer);
    const play = () => { stop(); if (!matchMedia("(prefers-reduced-motion: reduce)").matches) timer = setInterval(() => go(cur + 1), 5000); };
    ["mouseenter", "touchstart", "focusin"].forEach((e) => root.addEventListener(e, stop, { passive: true }));
    ["mouseleave", "focusout"].forEach((e) => root.addEventListener(e, play));
    dots.children[0].setAttribute("aria-current", "true");
    play();
  }

  render();

  // Magic link: https://site/#passphrase
  const h = decodeURIComponent(location.hash.slice(1));
  if (h) {
    history.replaceState(null, "", location.pathname + location.search);
    unlock(h);
  }
})();
