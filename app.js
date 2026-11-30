(() => {
  const AAR = 2026;
  // Rekkefølgen lukene står i (blandet, som i en ekte julekalender)
  const REKKEFOLGE = [7, 18, 2, 11, 23, 5, 14, 24, 9, 20, 1, 16, 12, 3, 21, 8, 17, 6, 13, 22, 4, 19, 10, 15];
  const STORRELSE = { 24: "stor", 7: "bred", 20: "bred", 13: "hoy" };
  const FARGER = [
    { farge: "#E4EDF7", blekk: "#14294D" }, // is
    { farge: "#C7D8EC", blekk: "#14294D" }, // frost
    { farge: "#F3F6FA", blekk: "#2F6F86" }, // snø
    { farge: "#B5CBE3", blekk: "#14294D" }, // vinterhimmel
    { farge: "#D6E6E8", blekk: "#2F6F86" }, // isbre
  ];
  const APNET = "torp-julekalender-apnet";
  const NOKKEL = "torp-julekalender-nokkel";
  const FORHAND = !!window.FORHANDSVISNING;

  const $ = (id) => document.getElementById(id);
  const kalender = $("kalender");
  const visning = $("visning");
  // Forhåndsvisningen husker ingenting, så den starter alltid som ny
  let apnet = new Set(FORHAND ? [] : JSON.parse(localStorage.getItem(APNET) || "[]"));
  let idag = new Date();
  let nokkel = null;
  const cache = {};

  // I forhåndsvisningen kan datoen settes med ?dato=2026-12-05
  if (FORHAND) {
    const d = new URLSearchParams(location.search).get("dato");
    if (d) idag = new Date(d + "T12:00:00");
    else if (idag < new Date(AAR, 11, 1)) idag = new Date(AAR, 11, 1, 12);
  }

  const kanApnes = (dag) => idag >= new Date(AAR, 11, dag);
  const erForbi = (dag) => idag >= new Date(AAR, 11, dag + 1);
  // Tidligere dager regnes som åpnet. Dagens luke ser uåpnet ut til den er åpnet.
  const erApnet = (dag) => erForbi(dag) || (kanApnes(dag) && apnet.has(dag));

  // ---------- Kryptering ----------
  const fraB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const tilB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));

  async function dekrypter(url, key) {
    const data = new Uint8Array(await (await fetch(url, { cache: "no-cache" })).arrayBuffer());
    return crypto.subtle.decrypt({ name: "AES-GCM", iv: data.slice(0, 12) }, key, data.slice(12));
  }

  async function lagNokkel(passord) {
    const oppsett = await (await fetch("kryptert/oppsett.json", { cache: "no-cache" })).json();
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(passord), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: fraB64(oppsett.salt), iterations: oppsett.runder, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, true, ["decrypt"]);
  }

  async function provNokkel(key) {
    try {
      const ok = new TextDecoder().decode(await dekrypter("kryptert/sjekk.bin", key));
      return ok === "ok";
    } catch { return false; }
  }

  async function hent(dag) {
    if (cache[dag]) return cache[dag];
    let innhold;
    if (FORHAND) {
      const l = LUKER[dag] || {};
      innhold = { gate: l.gate || "", svar: l.svar || "", bilde: l.bilde ? `bilder/${l.bilde}` : null };
    } else {
      const fil = `kryptert/luke-${String(dag).padStart(2, "0")}.bin`;
      innhold = JSON.parse(new TextDecoder().decode(await dekrypter(fil, nokkel)));
    }
    return (cache[dag] = innhold);
  }

  // ---------- Kalender ----------
  function tegn() {
    kalender.innerHTML = "";
    REKKEFOLGE.forEach((dag, i) => {
      const f = FARGER[i % FARGER.length];
      const li = document.createElement("li");
      li.className = `luke ${STORRELSE[dag] || ""}`;
      li.style.setProperty("--farge", f.farge);
      li.style.setProperty("--blekk", f.blekk);
      li.innerHTML = `
        <div class="bak"></div>
        <button class="dor" aria-label="Luke ${dag}">
          <span class="forside"><span class="tall">${dag}</span><span class="merke" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14"><path fill="currentColor" d="M12 21s-7.5-4.6-9.6-9.1C.9 8.6 3 5 6.6 5c2.2 0 3.9 1.3 5.4 3.2C13.5 6.3 15.2 5 17.4 5 21 5 23.1 8.6 21.6 11.9 19.5 16.4 12 21 12 21z"/></svg></span></span>
          <span class="bakside"></span>
        </button>`;
      li.querySelector(".dor").addEventListener("click", () => klikk(dag, li));
      li.querySelector(".bak").addEventListener("click", () => vis(dag));
      kalender.appendChild(li);
      if (erApnet(dag)) {
        li.classList.add("sett");
        li.querySelector(".dor").setAttribute("aria-label", `Luke ${dag}, åpnet`);
        fyllBak(dag, li);
      }
    });
  }

  async function fyllBak(dag, li) {
    const { bilde } = await hent(dag);
    li.querySelector(".bak").innerHTML = bilde
      ? `<img src="${bilde}" alt="">`
      : `<div class="tom"></div>`;
  }

  async function klikk(dag, li) {
    if (!kanApnes(dag)) {
      li.classList.remove("rister");
      void li.offsetWidth;
      li.classList.add("rister");
      const igjen = Math.ceil((new Date(AAR, 11, dag) - idag) / 86400000);
      si(igjen === 1 ? `Luke ${dag} åpner i morgen` : `Luke ${dag} åpner ${dag}. desember – ${igjen} dager igjen`);
      return;
    }
    if (li.classList.contains("apen")) return vis(dag);
    await fyllBak(dag, li);
    aktiv = li;
    li.classList.add("apen");
    apnet.add(dag);
    if (!FORHAND) localStorage.setItem(APNET, JSON.stringify([...apnet]));
    const vent = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 750;
    setTimeout(() => vis(dag), vent);
  }

  async function vis(dag) {
    if (!kanApnes(dag)) return;
    const { bilde, gate, svar } = await hent(dag);
    $("visning-foto").innerHTML = bilde
      ? `<img src="${bilde}" alt="Bilde for ${dag}. desember">`
      : `<div class="tom"></div>`;
    $("visning-tittel").textContent = `${dag}. desember · Hvor i Norge?`;
    $("visning-gate").textContent = gate || "Gåten kommer snart";

    // Svaret vises først dagen etter
    const boks = $("visning-svar");
    boks.innerHTML = "";
    boks.classList.toggle("avslort", erForbi(dag) && !!svar);
    if (erForbi(dag) && svar) {
      boks.innerHTML = `<span class="svar-etikett">Svaret var</span><strong></strong>`;
      boks.querySelector("strong").textContent = svar;
    } else {
      boks.innerHTML = `<span class="svar-etikett">Hvilket sted er det?</span><span class="svar-hint">Send en melding til Andreas med gjetningen din. Svaret kommer her i morgen.</span>`;
    }
    visning.showModal();
  }

  let timer;
  function si(tekst) {
    const b = $("beskjed");
    b.textContent = tekst;
    b.classList.add("synlig");
    clearTimeout(timer);
    timer = setTimeout(() => b.classList.remove("synlig"), 2600);
  }

  // Når bildet lukkes, går luka igjen – men står litt på gløtt med et hjerte
  let aktiv = null;
  visning.addEventListener("close", () => {
    if (!aktiv) return;
    const li = aktiv;
    aktiv = null;
    li.classList.remove("apen");
    li.classList.add("sett");
    li.querySelector(".dor").setAttribute("aria-label", `Luke ${li.querySelector(".tall").textContent}, åpnet`);
    li.querySelector(".dor").focus({ preventScroll: true });
  });

  $("lukk").addEventListener("click", () => visning.close());
  visning.addEventListener("click", (e) => { if (e.target === visning) visning.close(); });

  function visKalender() {
    $("las").hidden = true;
    kalender.hidden = false;
    tegn();
  }

  // ---------- Passord ----------
  async function start() {
    if (FORHAND) return visKalender();
    const lagret = localStorage.getItem(NOKKEL);
    if (lagret) {
      try {
        const key = await crypto.subtle.importKey("raw", fraB64(lagret), "AES-GCM", true, ["decrypt"]);
        if (await provNokkel(key)) { nokkel = key; return visKalender(); }
      } catch {}
      localStorage.removeItem(NOKKEL);
    }
    $("las").hidden = false;
    $("passord").focus();
  }

  $("las").addEventListener("submit", async (e) => {
    e.preventDefault();
    const knapp = e.target.querySelector("button");
    knapp.disabled = true;
    $("las-feil").textContent = "";
    try {
      const key = await lagNokkel($("passord").value);
      if (!(await provNokkel(key))) throw new Error();
      nokkel = key;
      localStorage.setItem(NOKKEL, tilB64(await crypto.subtle.exportKey("raw", key)));
      visKalender();
    } catch {
      $("las-feil").textContent = "Feil passord. Prøv igjen.";
      $("passord").select();
    } finally {
      knapp.disabled = false;
    }
  });

  start();

  // ---------- Snø ----------
  const lerret = $("sno");
  const ctx = lerret.getContext("2d");
  const rolig = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let fnugg = [];
  function storrelse() {
    lerret.width = innerWidth * devicePixelRatio;
    lerret.height = innerHeight * devicePixelRatio;
    const antall = Math.round(Math.min(90, innerWidth / 14));
    fnugg = Array.from({ length: antall }, () => ({
      x: Math.random() * lerret.width,
      y: Math.random() * lerret.height,
      r: (Math.random() * 2 + 0.6) * devicePixelRatio,
      v: (Math.random() * 0.4 + 0.2) * devicePixelRatio,
      s: Math.random() * Math.PI * 2,
      a: Math.random() * 0.5 + 0.4,
    }));
  }
  function sno() {
    ctx.clearRect(0, 0, lerret.width, lerret.height);
    for (const f of fnugg) {
      if (!rolig) {
        f.y += f.v;
        f.s += 0.01;
        f.x += Math.sin(f.s) * 0.3;
        if (f.y > lerret.height + 5) { f.y = -5; f.x = Math.random() * lerret.width; }
      }
      ctx.fillStyle = `rgba(255,255,255,${f.a})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!rolig) requestAnimationFrame(sno);
  }
  addEventListener("resize", storrelse);
  storrelse();
  sno();
})();
