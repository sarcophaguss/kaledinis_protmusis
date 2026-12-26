// =====================================================================
//  player-app.js – mobilusis komandos pultelis.
//  Klausosi /game būsenos, siunčia atsakymus, buzzerį (runTransaction),
//  saugo prisijungimą localStorage, kad perkrovus iškart grįžtų į komandą.
// =====================================================================
import {
  db, DEMO_MODE, loadError, ref, onValue, set, runTransaction, serverTimestamp, onDisconnect
} from "./firebase-config.js";
import {
  iconSvg, confetti, vibrate, setBackgroundFX, mountHeaderRunner, mountFooterSnowdrifts, LETTERS
} from "./effects.js";

const TEAM_IDS = ["t1", "t2", "t3"];
const LS_KEY = "protmusis-player-v1";
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const h = (html) => {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
function rid(n = 12) {
  const a = "abcdefghijkmnpqrstuvwxyz23456789";
  let s = "";
  for (const x of crypto.getRandomValues(new Uint8Array(n))) s += a[x % a.length];
  return s;
}

// ---------------------------------------------------------------------
//  Sesija (localStorage)
// ---------------------------------------------------------------------
function resolveStorageKey() {
  const paramSlot = new URLSearchParams(location.search).get("p");
  if (paramSlot) return `${LS_KEY}-${paramSlot}`;
  if (!DEMO_MODE) return LS_KEY;
  try {
    const existing = sessionStorage.getItem("protmusis-ls-key");
    if (existing) return existing;
    const dbRaw = JSON.parse(localStorage.getItem("protmusis-demo-db") || "null");
    const conns = Object.values(dbRaw?.game?.connections || {});
    const onlineDevices = new Set(conns.filter((c) => c && c.online).map((c) => c.deviceId));
    for (const key of [LS_KEY, `${LS_KEY}-2`, `${LS_KEY}-3`, `${LS_KEY}-4`]) {
      const saved = JSON.parse(localStorage.getItem(key) || "null");
      if (!saved?.deviceId || !onlineDevices.has(saved.deviceId)) {
        sessionStorage.setItem("protmusis-ls-key", key);
        return key;
      }
    }
    const fallback = `${LS_KEY}-${rid(4)}`;
    sessionStorage.setItem("protmusis-ls-key", fallback);
    return fallback;
  } catch {
    return LS_KEY;
  }
}
const ACTIVE_LS_KEY = resolveStorageKey();

function loadSession() {
  try { return JSON.parse(localStorage.getItem(ACTIVE_LS_KEY)) || {}; } catch { return {}; }
}
const session = Object.assign({ deviceId: null, sessionId: null, teamId: null }, loadSession());
if (!session.deviceId) session.deviceId = rid();
saveSession();
function saveSession() {
  try { localStorage.setItem(ACTIVE_LS_KEY, JSON.stringify(session)); } catch { /* */ }
}

// ---------------------------------------------------------------------
//  Būsena
// ---------------------------------------------------------------------
const app = $("#app");
let game = null;
let connected = false;
let serverOffset = 0;
let notice = "";
let claiming = false;
let buzzing = false;
let pending = null; // optimistinis A/B/C/D pasirinkimas { qid, choice }
let viewKey = null;
let viewUpdate = null;
let finalCelebrated = null;
const now = () => Date.now() + serverOffset;

if (loadError) showBanner(`Firebase klaida: ${esc(loadError.message)} – veikia DEMO režimas`);
else if (DEMO_MODE) showBanner("DEMO režimas – veikia tik šiame kompiuteryje");

onValue(ref(db, ".info/connected"), (s) => {
  connected = !!s.val();
  renderConn();
  ensurePresence();
});
onValue(ref(db, ".info/serverTimeOffset"), (s) => { serverOffset = s.val() || 0; });
onValue(ref(db, "game"), (s) => {
  const prev = game;
  game = s.val();
  haptics(prev, game);
  ensurePresence();
  render();
}, (err) => {
  showBanner(`Firebase klaida (${err.code || err.message}) – patikrinkite Database Rules`);
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") ensurePresence();
});

mountHeaderRunner($("#p-head"));
mountFooterSnowdrifts($("#p-foot"));
setBackgroundFX($("#bg-fx"), "christmas", { light: true });
$("#leave").addEventListener("click", leaveTeam);
setupTapFeedback();
requestAnimationFrame(loop);

// ---------------------------------------------------------------------
//  Prisijungimas prie komandos / buvimo statusas
// ---------------------------------------------------------------------
function myTeam() {
  const t = session.teamId;
  if (!t || !game || session.sessionId !== game.sessionId || !game.teams?.[t]) return null;
  const c = game.connections?.[t];
  if (c && c.deviceId !== session.deviceId && c.online) return null;
  return t;
}

async function claim(teamId) {
  if (!game) return;
  session.teamId = teamId;
  session.sessionId = game.sessionId;
  saveSession();
  notice = "";
  claiming = true;
  try {
    await set(ref(db, `game/connections/${teamId}`), {
      deviceId: session.deviceId,
      online: true,
      at: serverTimestamp()
    });
    await onDisconnect(ref(db, `game/connections/${teamId}/online`)).set(false);
    vibrate(30);
  } catch (e) {
    toast(`Nepavyko prisijungti: ${e.message}`);
  } finally {
    claiming = false;
  }
  render();
}

function ensurePresence() {
  if (!game || !connected || claiming) return;
  const t = session.teamId;
  if (!t) return;
  if (session.sessionId !== game.sessionId || !game.teams?.[t]) {
    // Žaidimas buvo atstatytas
    session.teamId = null;
    saveSession();
    return;
  }
  const c = game.connections?.[t];
  if (c && c.deviceId !== session.deviceId) {
    if (c.online) {
      onDisconnect(ref(db, `game/connections/${t}/online`)).cancel().catch(() => {});
      session.teamId = null;
      saveSession();
      notice = "Jūsų komandą perėmė kitas įrenginys.";
      vibrate([60, 60, 60]);
      return;
    }
  }
  if (!c || c.deviceId !== session.deviceId || !c.online) claim(t);
}

async function leaveTeam() {
  const t = myTeam();
  if (!t) return;
  if (!confirm("Atsijungti nuo komandos ir pasirinkti kitą?")) return;
  try {
    await onDisconnect(ref(db, `game/connections/${t}/online`)).cancel();
    await set(ref(db, `game/connections/${t}/online`), false);
  } catch { /* */ }
  session.teamId = null;
  saveSession();
  render();
}

// ---------------------------------------------------------------------
//  Veiksmai
// ---------------------------------------------------------------------
async function answerMC(i) {
  const g = game;
  const t = myTeam();
  if (!g || !t || g.state !== "QUESTION" || g.current?.type !== "mc") return;
  const qid = g.questionId;
  if (g.answers?.[t]?.qid === qid || pending?.qid === qid) return;
  pending = { qid, choice: i };
  vibrate(40);
  render();
  try {
    await set(ref(db, `game/answers/${t}`), { choice: i, qid, at: serverTimestamp() });
  } catch (e) {
    pending = null;
    toast(`Nepavyko išsiųsti: ${e.message}`);
    render();
  }
}

async function buzz(btn) {
  const g = game;
  const t = myTeam();
  if (!g || !t || buzzing || g.state !== "QUESTION" || g.current?.type !== "buzzer") return;
  if (g.lockedOutTeams?.[t]) return;
  buzzing = true;
  btn?.classList.add("pressed");
  vibrate(50);
  const qid = g.questionId;
  try {
    // Atominė transakcija: laimi tik pirmoji komanda
    const res = await runTransaction(ref(db, "game/buzzer"), (cur) => {
      if (cur) return; // jau kažkas paspaudė – nutraukiame
      return { team: t, qid, at: now() };
    });
    if (res.committed && res.snapshot.val()?.team === t) {
      vibrate([90, 50, 90]);
    } else {
      toast("Per vėlu – kita komanda buvo greitesnė!");
      vibrate([30, 40, 30]);
    }
  } catch (e) {
    toast(`Klaida: ${e.message}`);
  } finally {
    buzzing = false;
    btn?.classList.remove("pressed");
  }
}

async function sendMusic(artist, song) {
  const g = game;
  const t = myTeam();
  if (!g || !t || g.state !== "QUESTION" || g.current?.type !== "music") return false;
  try {
    await set(ref(db, `game/answers/${t}`), {
      artist: artist.trim().slice(0, 80),
      song: song.trim().slice(0, 80),
      qid: g.questionId,
      at: serverTimestamp()
    });
    vibrate([40, 30, 40]);
    try { sessionStorage.removeItem(`draft-${g.questionId}`); } catch { /* */ }
    return true;
  } catch (e) {
    toast(`Nepavyko išsiųsti: ${e.message}`);
    return false;
  }
}

// ---------------------------------------------------------------------
//  Haptika pagal būsenų pokyčius
// ---------------------------------------------------------------------
function haptics(p, g) {
  if (!p || !g) return;
  const t = myTeam();
  if (!t) return;
  if (p.state !== g.state || p.questionId !== g.questionId) {
    if (g.state === "QUESTION" && p.state !== "BUZZED") vibrate(60);
    if (g.state === "BUZZED" && g.buzzer?.team !== t) vibrate([20, 30, 20]);
    if (g.state === "QUESTION" && p.state === "BUZZED" && !g.lockedOutTeams?.[t]) vibrate([40, 40, 120]);
  }
  const was = !!p.awards?.[g.questionId]?.[t];
  const is = !!g.awards?.[g.questionId]?.[t];
  if (!was && is) vibrate([80, 50, 80, 50, 200]);
}

// ---------------------------------------------------------------------
//  Atvaizdavimas
// ---------------------------------------------------------------------
function computeScores(g) {
  const s = { t1: 0, t2: 0, t3: 0 };
  for (const obj of Object.values(g?.awards || {})) for (const t of TEAM_IDS) if (obj && obj[t]) s[t]++;
  return s;
}
function rankTeams(g) {
  const s = computeScores(g);
  const list = TEAM_IDS.map((t) => ({ t, score: s[t] })).sort((a, b) => b.score - a.score);
  list.forEach((r) => { r.place = 1 + list.filter((x) => x.score > r.score).length; });
  return list;
}
const teamOf = (g, t) => g?.teams?.[t] || { name: t, color: "#888", icon: "star", members: [] };

function render() {
  const g = game;
  const theme = g?.theme || "lobby";
  document.body.dataset.theme = theme;
  setBackgroundFX($("#bg-fx"), theme, { light: true });
  const t = g ? myTeam() : null;
  renderHeader(g, t);

  let v;
  if (!g) v = vLoading();
  else if (g.state === "SETUP" || !g.teams) v = vSetup();
  else if (!t) v = vJoin(g);
  else {
    switch (g.state) {
      case "LOBBY": v = vLobby(g, t); break;
      case "ROUND_INTRO": v = vIntro(g, t); break;
      case "QUESTION":
      case "BUZZED":
        v = g.current?.type === "mc" ? vMC(g, t) : g.current?.type === "buzzer" ? vBuzzer(g, t) : vMusic(g, t);
        break;
      case "REVEAL": v = vReveal(g, t); break;
      case "LEADERBOARD": v = vLeaderboard(g, t); break;
      case "FINAL": v = vFinal(g, t); break;
      default: v = vLoading();
    }
  }

  if (v.key !== viewKey) {
    viewKey = v.key;
    const el = v.build();
    el.classList.add("p-screen");
    app.replaceChildren(el);
    viewUpdate = v.update || null;
    v.mount?.(el);
  } else {
    viewUpdate?.(g);
  }
}

function renderHeader(g, t) {
  const head = $("#p-head");
  const leaveBtn = $("#leave");
  const footBrand = $("#p-foot-brand");
  if (!t) {
    head.classList.remove("has-team");
    head.querySelector(".p-team").innerHTML = `<span class="p-brand">PROTMŪŠIS</span>`;
    head.querySelector(".p-team").dataset.sig = "";
    head.querySelector(".p-score").textContent = "";
    document.body.style.removeProperty("--team");
    leaveBtn.classList.add("hidden");
    footBrand?.classList.remove("hidden");
    return;
  }
  const tm = teamOf(g, t);
  document.body.style.setProperty("--team", tm.color);
  head.classList.add("has-team");
  const html = `<span class="p-team-icon">${iconSvg(tm.icon)}</span><span class="p-team-name">${esc(tm.name)}</span>`;
  const teamEl = head.querySelector(".p-team");
  if (teamEl.dataset.sig !== html) { teamEl.innerHTML = html; teamEl.dataset.sig = html; }
  const score = computeScores(g)[t];
  const sEl = head.querySelector(".p-score");
  const txt = `${score} tšk.`;
  if (sEl.textContent !== txt) {
    sEl.textContent = txt;
    sEl.classList.remove("bump");
    void sEl.offsetWidth;
    sEl.classList.add("bump");
  }
  const canLeave = ["LOBBY", "ROUND_INTRO", "LEADERBOARD"].includes(g.state);
  leaveBtn.classList.toggle("hidden", !canLeave);
  footBrand?.classList.toggle("hidden", canLeave);
}

function renderConn() {
  const d = $("#p-conn");
  d.classList.toggle("on", connected);
  d.title = connected ? "Prisijungta" : "Nėra ryšio";
}

function loop() {
  requestAnimationFrame(loop);
  const bar = $("#p-timer");
  const g = game;
  if (g && g.state === "QUESTION" && g.timer?.deadline && myTeam()) {
    const rem = Math.max(0, g.timer.deadline - now());
    const f = rem / (g.timer.duration * 1000);
    bar.classList.add("on");
    bar.firstElementChild.style.transform = `scaleX(${f.toFixed(4)})`;
    const s = String(Math.ceil(rem / 1000));
    const label = bar.querySelector(".p-timer-num");
    if (label.textContent !== s) label.textContent = s;
    bar.classList.toggle("danger", rem <= 5000);
  } else {
    bar.classList.remove("on", "danger");
  }
}

// ---------------------------------------------------------------------
//  Vaizdai
// ---------------------------------------------------------------------
function vLoading() {
  return {
    key: "loading",
    build: () => h(`<section class="center-msg"><div class="spinner"></div><p>Jungiamasi…</p></section>`)
  };
}

function vSetup() {
  return {
    key: "setup",
    build: () => h(`<section class="center-msg">
      <div class="big-icon pulse">${iconSvg("gift")}</div>
      <h1>Vedėjas ruošia komandas…</h1>
      <p class="muted">Kai komandos bus išmaišytos, čia galėsite pasirinkti savo komandą.</p>
    </section>`)
  };
}

function connStatus(g, t) {
  const c = g.connections?.[t];
  if (!c) return "free";
  if (c.deviceId === session.deviceId) return "mine";
  return c.online ? "busy" : "offline";
}

function vJoin(g) {
  const sig = TEAM_IDS.map((t) => { const tm = teamOf(g, t); return [tm.name, tm.color, tm.icon, connStatus(g, t)].join("|"); }).join(";");
  return {
    key: `join-${sig}-${notice}`,
    build() {
      const el = h(`<section class="join">
        <h1>Pasirinkite savo komandą</h1>
        ${notice ? `<div class="notice">${esc(notice)}</div>` : ""}
        <div class="join-list">
          ${TEAM_IDS.map((t, i) => {
            const tm = teamOf(g, t);
            const st = connStatus(g, t);
            const label = { free: "Laisva", mine: "Laisva", busy: "Užimta · perimti?", offline: "Atsijungė · perimti" }[st];
            return `<button class="join-btn tap st-${st}" data-team="${t}" style="--team:${tm.color}; --d:${i * 0.08}s">
              <span class="jb-icon">${iconSvg(tm.icon)}</span>
              <span class="jb-body">
                <span class="jb-name">${esc(tm.name)}</span>
                <span class="jb-members">${(tm.members || []).map(esc).join(", ")}</span>
              </span>
              <span class="jb-status">${label}</span>
            </button>`;
          }).join("")}
        </div>
      </section>`);
      el.addEventListener("click", (e) => {
        const b = e.target.closest(".join-btn");
        if (!b) return;
        const t = b.dataset.team;
        if (connStatus(game, t) === "busy" &&
            !confirm(`„${teamOf(game, t).name}“ jau prisijungusi kitu telefonu. Perimti komandą į šį telefoną?`)) return;
        claim(t);
      });
      return el;
    }
  };
}

function vLobby(g, t) {
  const sig = TEAM_IDS.map((x) => (g.connections?.[x]?.online ? 1 : 0)).join("");
  const tm = teamOf(g, t);
  return {
    key: `lobby-${t}-${sig}`,
    build: () => h(`<section class="center-msg lobby">
      <div class="big-icon team-colored pop-in">${iconSvg(tm.icon)}</div>
      <h1>Sveiki, ${esc(tm.name)}!</h1>
      <div class="members">${(tm.members || []).map((m) => `<span>${esc(m)}</span>`).join("")}</div>
      <p class="muted">Laukiame kitų komandų ir žaidimo pradžios…</p>
      <div class="others">
        ${TEAM_IDS.filter((x) => x !== t).map((x) => {
          const o = teamOf(g, x);
          const on = g.connections?.[x]?.online;
          return `<div class="other ${on ? "on" : ""}" style="--team:${o.color}"><span class="o-icon">${iconSvg(o.icon)}</span>${esc(o.name)}<span class="o-st">${on ? "✓" : "…"}</span></div>`;
        }).join("")}
      </div>
    </section>`)
  };
}

function vIntro(g) {
  const ri = g.roundInfo || {};
  const icon = { mc: "tree", buzzer: "bolt", music: "note" }[ri.type] || "star";
  return {
    key: `intro-${g.round}`,
    build: () => h(`<section class="center-msg intro">
      <div class="intro-num">${(ri.index ?? g.round) + 1} TURAS</div>
      <div class="big-icon pop-in">${iconSvg(icon)}</div>
      <h1>${esc(ri.title || "")}</h1>
      <p class="muted">${esc(ri.subtitle || "")}</p>
      <ul class="rules">${(ri.rules || []).map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
      <p class="hint">Žiūrėkite į TV ekraną 📺</p>
    </section>`)
  };
}

function qLabel(g) {
  const c = g.current || {};
  return `<div class="p-q-label">Klausimas ${(c.q ?? 0) + 1} / ${c.total ?? "?"}</div>`;
}

function vMC(g, t) {
  const qid = g.questionId;
  const mine = g.answers?.[t]?.qid === qid ? g.answers[t].choice : (pending?.qid === qid ? pending.choice : null);
  const c = g.current || {};
  return {
    key: `mc-${qid}-${mine}`,
    build() {
      const el = h(`<section class="mc">
        ${qLabel(g)}
        <div class="p-q-text">${esc(c.text || "")}</div>
        <div class="mc-grid ${mine !== null ? "locked" : ""}">
          ${(c.options || []).map((o, i) => `
            <button class="mc-btn tap opt-${i} ${mine === i ? "chosen" : ""}" data-i="${i}" ${mine !== null ? "disabled" : ""}>
              <span class="mc-letter">${LETTERS[i]}</span>
              <span class="mc-text">${esc(o)}</span>
            </button>`).join("")}
        </div>
        <div class="p-status ${mine !== null ? "ok" : ""}">
          ${mine !== null ? `🔒 Atsakymas <b>${LETTERS[mine]}</b> užfiksuotas – laukiame kitų` : "Pasirinkite atsakymą"}
        </div>
      </section>`);
      el.addEventListener("click", (e) => {
        const b = e.target.closest(".mc-btn");
        if (b && !b.disabled) answerMC(Number(b.dataset.i));
      });
      return el;
    }
  };
}

function vBuzzer(g, t) {
  const qid = g.questionId;
  const locked = !!g.lockedOutTeams?.[t];
  const bt = g.buzzer?.team || "";
  return {
    key: `bz-${qid}-${g.state}-${bt}-${locked ? 1 : 0}`,
    build() {
      const c = g.current || {};
      let inner;
      if (g.state === "BUZZED" && bt === t) {
        inner = `<div class="buzz-result mine pop-in">
          <div class="br-big">JŪS PIRMI!</div>
          <div class="br-sub">🎤 Atsakykite garsiai</div>
        </div>`;
      } else if (g.state === "BUZZED") {
        const o = teamOf(g, bt);
        inner = `<div class="buzz-result other" style="--other:${o.color}">
          <div class="br-icon">${iconSvg(o.icon)}</div>
          <div class="br-big">${esc(o.name)}</div>
          <div class="br-sub">atsako…</div>
        </div>`;
      } else if (locked) {
        inner = `<div class="buzz-result locked">
          <div class="br-big">🔒 Užblokuota</div>
          <div class="br-sub">Jūsų komanda šiam klausimui nebegali spausti</div>
        </div>`;
      } else {
        inner = `<button class="buzzer-btn" aria-label="Buzzer">
          <span class="bb-ring"></span><span class="bb-face">BUZZ!</span>
        </button>`;
      }
      const el = h(`<section class="bz">
        ${qLabel(g)}
        <div class="p-q-text small">${esc(c.text || "")}</div>
        <div class="bz-area">${inner}</div>
      </section>`);
      const btn = el.querySelector(".buzzer-btn");
      if (btn) {
        btn.addEventListener("pointerdown", (e) => { e.preventDefault(); buzz(btn); });
        btn.addEventListener("contextmenu", (e) => e.preventDefault());
      }
      return el;
    }
  };
}

function vMusic(g, t) {
  const qid = g.questionId;
  const mine = g.answers?.[t]?.qid === qid ? g.answers[t] : null;
  return {
    key: `mu-${qid}-${mine ? 1 : 0}`,
    build() {
      if (mine) {
        return h(`<section class="mu sent">
          ${qLabel(g)}
          <div class="sent-badge pop-in">✓ Išsiųsta</div>
          <div class="sent-card">
            <div><span class="lbl">Atlikėjas</span><span class="val">${esc(mine.artist || "—")}</span></div>
            <div><span class="lbl">Daina</span><span class="val">${esc(mine.song || "—")}</span></div>
          </div>
          <p class="muted">Laukiame kitų komandų…</p>
        </section>`);
      }
      let draft = {};
      try { draft = JSON.parse(sessionStorage.getItem(`draft-${qid}`)) || {}; } catch { /* */ }
      const el = h(`<section class="mu">
        ${qLabel(g)}
        <div class="p-q-text small">🎵 Klausykitės ir atspėkite!</div>
        <form class="mu-form" autocomplete="off">
          <label>Atlikėjas
            <input name="artist" type="text" maxlength="80" enterkeyhint="next" autocapitalize="words" placeholder="Pvz. Queen">
          </label>
          <label>Daina
            <input name="song" type="text" maxlength="80" enterkeyhint="send" autocapitalize="sentences" placeholder="Dainos pavadinimas">
          </label>
          <button class="send-btn tap" type="submit">Išsiųsti ➤</button>
        </form>
      </section>`);
      const form = el.querySelector("form");
      form.artist.value = draft.artist || "";
      form.song.value = draft.song || "";
      const saveDraft = () => {
        try { sessionStorage.setItem(`draft-${qid}`, JSON.stringify({ artist: form.artist.value, song: form.song.value })); } catch { /* */ }
      };
      form.addEventListener("input", saveDraft);
      form.artist.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); form.song.focus(); }
      });
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const a = form.artist.value;
        const s = form.song.value;
        if (!a.trim() && !s.trim()) {
          form.classList.remove("shake");
          void form.offsetWidth;
          form.classList.add("shake");
          vibrate([30, 30, 30]);
          return;
        }
        const btn = form.querySelector(".send-btn");
        btn.disabled = true;
        btn.textContent = "Siunčiama…";
        document.activeElement?.blur();
        const ok = await sendMusic(a, s);
        if (!ok) { btn.disabled = false; btn.textContent = "Išsiųsti ➤"; }
      });
      return el;
    }
  };
}

function vReveal(g, t) {
  const qid = g.questionId;
  const type = g.current?.type;
  const awarded = !!g.awards?.[qid]?.[t];
  const rv = g.reveal || {};
  return {
    key: `rv-${qid}-${awarded ? 1 : 0}-${JSON.stringify(rv)}`,
    build() {
      let body = "";
      if (type === "mc") {
        const a = g.answers?.[t]?.qid === qid ? g.answers[t] : null;
        const head = awarded
          ? `<div class="res good pop-in"><div class="res-icon">✓</div><div class="res-big">Teisingai!</div><div class="res-plus">+1 taškas</div></div>`
          : a
            ? `<div class="res bad pop-in"><div class="res-icon">✗</div><div class="res-big">Neteisingai</div><div class="res-sub">Jūsų atsakymas: ${LETTERS[a.choice]}</div></div>`
            : `<div class="res bad pop-in"><div class="res-icon">⏱</div><div class="res-big">Neatsakėte</div></div>`;
        body = `${head}<div class="correct-line">Teisingas atsakymas: <b>${LETTERS[rv.correct] ?? "?"}</b> – ${esc(rv.answerText || "")}</div>`;
      } else if (type === "buzzer") {
        const winner = TEAM_IDS.find((x) => g.awards?.[qid]?.[x]);
        const head = awarded
          ? `<div class="res good pop-in"><div class="res-icon">✓</div><div class="res-big">Puiku!</div><div class="res-plus">+1 taškas</div></div>`
          : winner
            ? `<div class="res neutral pop-in"><div class="res-big">${esc(teamOf(g, winner).name)}</div><div class="res-sub">gavo tašką</div></div>`
            : `<div class="res neutral pop-in"><div class="res-big">Niekas neatspėjo</div></div>`;
        body = `${head}<div class="correct-line">Atsakymas: <b>${esc(rv.answerText || "")}</b></div>`;
      } else {
        const a = g.answers?.[t]?.qid === qid ? g.answers[t] : null;
        const head = awarded
          ? `<div class="res good pop-in"><div class="res-icon">✓</div><div class="res-big">Teisingai!</div><div class="res-plus">+1 taškas</div></div>`
          : `<div class="res neutral"><div class="res-big">Vedėjas vertina…</div><div class="res-sub">Žiūrėkite į TV ekraną</div></div>`;
        body = `${head}
          <div class="sent-card">
            <div><span class="lbl">Jūsų atlikėjas</span><span class="val">${esc(a?.artist || "—")}</span></div>
            <div><span class="lbl">Jūsų daina</span><span class="val">${esc(a?.song || "—")}</span></div>
          </div>
          <div class="correct-line">🎵 <b>${esc(rv.artist || "")}</b> – „${esc(rv.song || "")}“</div>`;
      }
      return h(`<section class="reveal">${body}</section>`);
    },
    mount() {
      if (awarded) confetti({ duration: 1800, count: 80, colors: [teamOf(g, t).color, "#c92a35", "#1e7a44", "#e6a117"] });
    }
  };
}

function vLeaderboard(g, t) {
  const ranked = rankTeams(g);
  const sig = ranked.map((r) => `${r.t}${r.score}`).join("");
  const me = ranked.find((r) => r.t === t);
  return {
    key: `lb-${g.round}-${sig}`,
    build: () => h(`<section class="lb">
      <div class="lb-me pop-in">
        <div class="lb-place">${me.place}</div>
        <div class="lb-me-text">vieta · <b>${me.score}</b> tšk.</div>
      </div>
      <div class="lb-list">
        ${ranked.map((r) => {
          const tm = teamOf(g, r.t);
          return `<div class="lb-row ${r.t === t ? "me" : ""}" style="--team:${tm.color}">
            <span class="lbr-place">${r.place}</span>
            <span class="lbr-icon">${iconSvg(tm.icon)}</span>
            <span class="lbr-name">${esc(tm.name)}</span>
            <span class="lbr-score">${r.score}</span>
          </div>`;
        }).join("")}
      </div>
      <p class="muted">Po ${g.round + 1} turo · žiūrėkite į TV</p>
    </section>`)
  };
}

function vFinal(g, t) {
  const ranked = rankTeams(g);
  const me = ranked.find((r) => r.t === t);
  const sig = ranked.map((r) => `${r.t}${r.score}`).join("");
  const titles = { 1: "🏆 Nugalėjote!", 2: "🥈 Antroji vieta!", 3: "🥉 Trečioji vieta!" };
  return {
    key: `final-${sig}`,
    build: () => h(`<section class="final">
      <div class="final-place place-${me.place} pop-in">${me.place}</div>
      <h1>${titles[me.place] || ""}</h1>
      <p class="final-score"><b>${me.score}</b> tšk.</p>
      <div class="lb-list">
        ${ranked.map((r) => {
          const tm = teamOf(g, r.t);
          return `<div class="lb-row ${r.t === t ? "me" : ""}" style="--team:${tm.color}">
            <span class="lbr-place">${r.place}</span>
            <span class="lbr-icon">${iconSvg(tm.icon)}</span>
            <span class="lbr-name">${esc(tm.name)}</span>
            <span class="lbr-score">${r.score}</span>
          </div>`;
        }).join("")}
      </div>
      <p class="muted">Ačiū, kad žaidėte! 🎄</p>
    </section>`),
    mount() {
      const key = `${g.sessionId}-${sig}`;
      if (me.place === 1 && finalCelebrated !== key) {
        finalCelebrated = key;
        setTimeout(() => confetti({ duration: 6000, count: 200, colors: [teamOf(g, t).color, "#c92a35", "#1e7a44", "#e6a117"] }), 2500);
        vibrate([100, 60, 100, 60, 300]);
      }
    }
  };
}

// ---------------------------------------------------------------------
//  Smulkmenos: haptinis paspaudimo efektas, pranešimai
// ---------------------------------------------------------------------
function setupTapFeedback() {
  document.addEventListener("pointerdown", (e) => {
    const b = e.target.closest(".tap");
    if (!b || b.disabled) return;
    const r = b.getBoundingClientRect();
    const s = document.createElement("span");
    s.className = "ripple";
    const size = Math.max(r.width, r.height) * 2;
    s.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
    b.appendChild(s);
    setTimeout(() => s.remove(), 650);
    vibrate(12);
  }, { passive: true });
  // iOS Safari ignoruoja user-scalable=no – blokuojame „pinch“ priartinimą
  document.addEventListener("gesturestart", (e) => e.preventDefault());
}

let toastTimer;
function toast(msg) {
  const el = $("#p-toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function showBanner(text) {
  const b = $("#p-banner");
  b.textContent = text;
  b.classList.remove("hidden");
}
