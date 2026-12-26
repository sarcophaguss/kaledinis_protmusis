// =====================================================================
//  tv-app.js – TV ekranas: būsenų mašina, žaidimo logika, klaviatūra.
//  Būsenos (/game/state):
//  SETUP → LOBBY → ROUND_INTRO → QUESTION → (BUZZED) → REVEAL → LEADERBOARD → FINAL
// =====================================================================
import {
  db, DEMO_MODE, loadError, ref, onValue, set, update, get, serverTimestamp
} from "./firebase-config.js";
import {
  sfx, iconSvg, ICON_NAMES, TEAM_COLORS, LETTERS, VINYL_SVG,
  createRingTimer, createEqualizer, confetti, shockwave, flash,
  setBackgroundFX, mountHeaderRunner, mountFooterSnowdrifts,
  setMuted, isMuted, getAudioContext, getMasterNode,
  playTestMelody, unlockAudioOnGesture, normalizeText
} from "./effects.js";

// ---------------------------------------------------------------------
//  Konstantos ir pagalbinės funkcijos
// ---------------------------------------------------------------------
const TEAM_IDS = ["t1", "t2", "t3"];
const DEFAULT_NAMES = [
  "Jonas", "Ugnė", "Mantas", "Gabija", "Lukas", "Austėja",
  "Dovydas", "Emilija", "Karolis", "Rūta", "Tomas"
];
const DEFAULT_TEAMS = [
  { name: "Raudonosios nosys", color: "#c92a35", icon: "star" },
  { name: "Žaliaskarės eglės", color: "#1e7a44", icon: "tree" },
  { name: "Auksiniai varpeliai", color: "#d9910b", icon: "bell" }
];
const ROUND_ICON = { mc: "tree", buzzer: "bolt", music: "note" };
const STATE_LABEL = {
  SETUP: "Komandų burtai",
  LOBBY: "Prisijungimas",
  ROUND_INTRO: "Turo pristatymas",
  QUESTION: "Klausimas",
  BUZZED: "Buzzeris paspaustas",
  REVEAL: "Atsakymas",
  LEADERBOARD: "Tarpiniai rezultatai",
  FINAL: "Finalas"
};
const SETUP_LS = "protmusis-tv-setup-v2";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const h = (html) => {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
function rid(n = 10) {
  const a = "abcdefghijkmnpqrstuvwxyz23456789";
  let s = "";
  for (const x of crypto.getRandomValues(new Uint8Array(n))) s += a[x % a.length];
  return s;
}
const gRef = (p = "") => ref(db, p ? `game/${p}` : "game");

// ---------------------------------------------------------------------
//  Globali būsena
// ---------------------------------------------------------------------
let QUIZ = null;
let game = null;
let serverOffset = 0;
let current = { key: null, view: null };
let initializing = false;
let overlayDismissed = false;
const local = {
  showAnswer: false,
  transitioning: false,
  expired: new Set(),
  revealTimer: null,
  revealTimerQid: null,
  lobbyCountdown: null,
  autoStartCancelled: false,
  confirm: { key: null, until: 0 }
};
const now = () => Date.now() + serverOffset;

// ---------------------------------------------------------------------
//  Įkėlimas
// ---------------------------------------------------------------------
boot();

async function boot() {
  unlockAudioOnGesture();
  mountHeaderRunner($(".tv-top"));
  mountFooterSnowdrifts($(".control-bar"));
  setBackgroundFX($("#bg-fx"), "christmas");
  setupInput();
  updateMuteBtn();
  if ($("#btn-fs")) $("#btn-fs").innerHTML = `${iconSvg("fullscreen")} <kbd>F</kbd>`;
  if ($("#btn-resync")) $("#btn-resync").innerHTML = `${iconSvg("sync")} <kbd>R</kbd>`;
  if ($("#btn-reset")) $("#btn-reset").innerHTML = `${iconSvg("reset")}`;

  if (loadError) {
    showBanner(`⚠ Nepavyko prisijungti prie Firebase (${esc(loadError.message)}). Veikia DEMO režimas.`, "error");
  } else if (DEMO_MODE) {
    showBanner("DEMO režimas – Firebase raktai dar neįklijuoti (js/firebase-config.js). Pulteliai veiks tik šiame kompiuteryje, kituose skirtukuose.", "demo");
  }

  try {
    const res = await fetch("data/questions.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    QUIZ = await res.json();
  } catch (e) {
    fatal(`Nepavyko įkelti klausimų failo <code>data/questions.json</code> (${esc(e.message)}).<br>
      Atidarykite puslapį per serverį (pvz. GitHub Pages arba <code>python3 -m http.server</code>), o ne tiesiogiai iš failo.`);
    return;
  }

  onValue(ref(db, ".info/serverTimeOffset"), (s) => { serverOffset = s.val() || 0; });
  onValue(gRef(), (snap) => {
    const g = snap.val();
    if (!g || !g.state) {
      initGame();
      return;
    }
    const prev = game;
    game = g;
    handleTransitions(prev, g);
    render();
    autoLogic(g);
  }, (err) => {
    showBanner(`Firebase klaida (${esc(err.code || err.message)}) – patikrinkite Realtime Database → Rules!`, "error");
  });

  requestAnimationFrame(loop);
}

function freshGame() {
  return { state: "SETUP", theme: "lobby", sessionId: rid(), round: 0, q: 0, createdAt: serverTimestamp() };
}

async function initGame() {
  if (initializing) return;
  initializing = true;
  try {
    await set(gRef(), freshGame());
  } catch (e) {
    toast(`Klaida inicializuojant žaidimą: ${e.message}`);
  } finally {
    initializing = false;
  }
}

function patch(obj) {
  return update(gRef(), obj).catch((err) => {
    console.error(err);
    toast(`Klaida rašant į duomenų bazę: ${err.message}`);
  });
}

// ---------------------------------------------------------------------
//  Taškai (palaikomi ir pusiniai taškai: 0.5, 1, 1.5 ir t. t.)
// ---------------------------------------------------------------------
const ptsOf = (v) => (typeof v === "number" ? v : v ? 1 : 0);
const fmtPts = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function computeScores(g, excludeRound = null) {
  const s = { t1: 0, t2: 0, t3: 0 };
  for (const [qid, obj] of Object.entries(g?.awards || {})) {
    if (excludeRound !== null && qid.startsWith(`r${excludeRound}q`)) continue;
    for (const t of TEAM_IDS) if (obj && obj[t]) s[t] += ptsOf(obj[t]);
  }
  for (const t of TEAM_IDS) s[t] = Math.round(s[t] * 10) / 10;
  return s;
}

function rankTeams(g) {
  const s = computeScores(g);
  const list = TEAM_IDS.map((t) => ({ t, score: s[t] })).sort((a, b) => b.score - a.score);
  list.forEach((r) => { r.place = 1 + list.filter((x) => x.score > r.score).length; });
  return list;
}

const teamOf = (g, t) => g?.teams?.[t] || { name: t, color: "#888", icon: "star", members: [] };
const isOnline = (g, t) => !!g?.connections?.[t]?.online;
const curRound = (g = game) => QUIZ.rounds[g.round];
const curQ = (g = game) => curRound(g).questions[g.q];
const answeredNow = (g, t) => g.answers?.[t]?.qid === g.questionId;

// ---------------------------------------------------------------------
//  Būsenų perėjimai (veiksmai)
// ---------------------------------------------------------------------
function publicQuestion(r, q) {
  const R = QUIZ.rounds[r];
  const Q = R.questions[q];
  const base = { type: R.type, round: r, q, total: R.questions.length };
  if (R.type === "mc") return { ...base, text: Q.text, options: Q.options };
  if (R.type === "buzzer") return { ...base, text: Q.text };
  return { ...base, text: Q.prompt || "Atspėkite atlikėją ir dainą!" };
}

function goToLobby(teams) {
  return patch({
    state: "LOBBY", theme: "lobby", teams, round: 0, q: 0, questionId: null,
    current: null, reveal: null, answers: null, buzzer: null, lockedOutTeams: null,
    timer: null, awards: null, roundInfo: null
  });
}

function startRound(r) {
  local.lobbyCountdown = null;
  const R = QUIZ.rounds[r];
  stopClip();
  return patch({
    state: "ROUND_INTRO", round: r, q: 0, theme: R.theme, questionId: null,
    roundInfo: { index: r, totalRounds: QUIZ.rounds.length, type: R.type, title: R.title, subtitle: R.subtitle || "", rules: R.rules || [] },
    current: null, reveal: null, answers: null, buzzer: null, lockedOutTeams: null, timer: null
  });
}

function startQuestion(r, q) {
  const R = QUIZ.rounds[r];
  const qid = `r${r}q${q}`;
  stopClip();
  local.showAnswer = false;
  local.expired.delete(qid);
  const timer = R.type === "mc" ? { deadline: now() + R.timeLimit * 1000, duration: R.timeLimit } : null;
  return patch({
    state: "QUESTION", round: r, q, questionId: qid, theme: R.theme,
    current: publicQuestion(r, q), reveal: null, answers: null, buzzer: null,
    lockedOutTeams: null, timer
  });
}

async function toReveal() {
  const g = game;
  if (!g || (g.state !== "QUESTION" && g.state !== "BUZZED") || local.transitioning) return;
  local.transitioning = true;
  clearTimeout(local.revealTimer);
  const R = curRound(g);
  const Q = curQ(g);
  const qid = g.questionId;
  const upd = { state: "REVEAL", timer: null };
  if (R.type === "mc") {
    const winners = {};
    for (const t of TEAM_IDS) {
      const a = g.answers?.[t];
      if (a && a.qid === qid && a.choice === Q.correct) winners[t] = true;
    }
    upd.reveal = { correct: Q.correct, answerText: Q.options[Q.correct] };
    upd[`awards/${qid}`] = Object.keys(winners).length ? winners : null;
  } else if (R.type === "buzzer") {
    upd.reveal = { answerText: Q.answer };
    upd.buzzer = null;
  } else {
    const winners = {};
    const breakdown = {};
    for (const t of TEAM_IDS) {
      const a = g.answers?.[t]?.qid === qid ? g.answers[t] : null;
      const res = gradeMusicAnswer(a, Q);
      breakdown[t] = { artistOk: res.artistOk, songOk: res.songOk };
      if (res.points > 0) winners[t] = res.points;
    }
    upd.reveal = { artist: Q.artist, song: Q.song, breakdown };
    upd[`awards/${qid}`] = Object.keys(winners).length ? winners : null;
  }
  await patch(upd);
  local.transitioning = false;
}

async function judgeCorrect() {
  const g = game;
  if (!g || g.state !== "BUZZED" || !g.buzzer || local.transitioning) return;
  local.transitioning = true;
  const Q = curQ(g);
  await patch({
    state: "REVEAL",
    reveal: { answerText: Q.answer },
    [`awards/${g.questionId}`]: { [g.buzzer.team]: true },
    timer: null
  });
  local.transitioning = false;
}

async function judgeWrong() {
  const g = game;
  if (!g || g.state !== "BUZZED" || !g.buzzer || local.transitioning) return;
  local.transitioning = true;
  const team = g.buzzer.team;
  const locked = { ...(g.lockedOutTeams || {}), [team]: true };
  if (TEAM_IDS.every((t) => locked[t])) {
    await patch({ state: "REVEAL", lockedOutTeams: locked, buzzer: null, reveal: { answerText: curQ(g).answer } });
  } else {
    await patch({ state: "QUESTION", buzzer: null, [`lockedOutTeams/${team}`]: true });
  }
  local.transitioning = false;
}

function setAward(arg) {
  const g = game;
  if (!g || g.state !== "REVEAL" || curRound(g).type !== "music") return;
  const [t, rawPts] = String(arg || "").split(":");
  if (!TEAM_IDS.includes(t)) return;
  const pts = Number(rawPts);
  if (![0, 0.5, 1].includes(pts)) return;
  if (pts > 0) sfx.correct();
  else sfx.wrong();
  set(gRef(`awards/${g.questionId}/${t}`), pts > 0 ? pts : null).catch((e) => toast(e.message));
}

function cycleAward(t) {
  const g = game;
  if (!g || g.state !== "REVEAL" || curRound(g).type !== "music" || !TEAM_IDS.includes(t)) return;
  const cur = ptsOf(g.awards?.[g.questionId]?.[t]);
  const nextPts = cur === 0 ? 0.5 : cur === 0.5 ? 1 : 0;
  setAward(`${t}:${nextPts}`);
}

function toLeaderboard() {
  stopClip();
  return patch({ state: "LEADERBOARD", timer: null, buzzer: null, answers: null, lockedOutTeams: null });
}

function toFinal() {
  stopClip();
  return patch({ state: "FINAL", theme: "final", timer: null, buzzer: null, answers: null, current: null, reveal: null });
}

async function resetGame() {
  if (!confirm("Pradėti žaidimą iš naujo? Visi taškai ir prisijungimai bus ištrinti.")) return;
  stopClip();
  local.lobbyCountdown = null;
  local.autoStartCancelled = false;
  local.expired.clear();
  await set(gRef(), freshGame());
  toast("Žaidimas atstatytas");
}

async function resync() {
  try {
    const s = await get(gRef());
    const g = s.val();
    local.transitioning = false;
    if (g) {
      local.expired.delete(g.questionId);
      game = g;
      render(true);
      autoLogic(g);
    } else {
      initGame();
    }
    toast("⟳ Būsena atnaujinta iš duomenų bazės");
  } catch (e) {
    toast(`Nepavyko atnaujinti: ${e.message}`);
  }
}

function confirmTwice(key, msg) {
  const t = performance.now();
  if (local.confirm.key === key && t < local.confirm.until) {
    local.confirm.key = null;
    return true;
  }
  local.confirm = { key, until: t + 2500 };
  toast(msg);
  return false;
}

/** Space – kitas žingsnis */
function next() {
  const g = game;
  if (!g || !QUIZ) return;
  switch (g.state) {
    case "SETUP":
      current.view?.onSpace?.();
      break;
    case "LOBBY":
      startRound(0);
      break;
    case "ROUND_INTRO":
      startQuestion(g.round, 0);
      break;
    case "QUESTION": {
      const type = curRound(g).type;
      if (type === "music" && !g.timer) { playClip(); break; }
      const msg = type === "buzzer"
        ? "Paspauskite Space dar kartą, kad praleistumėte klausimą ir parodytumėte atsakymą"
        : "Paspauskite Space dar kartą, kad baigtumėte klausimą anksčiau laiko";
      if (confirmTwice(`end-${g.questionId}`, msg)) toReveal();
      break;
    }
    case "BUZZED":
      toast("Pasirinkite: T – teisingai, N – neteisingai, S – praleisti");
      break;
    case "REVEAL":
      if (g.q + 1 < curRound(g).questions.length) startQuestion(g.round, g.q + 1);
      else toLeaderboard();
      break;
    case "LEADERBOARD":
      if (g.round + 1 < QUIZ.rounds.length) startRound(g.round + 1);
      else toFinal();
      break;
    case "FINAL":
      toast("Žaidimas baigtas! Norėdami pradėti iš naujo, spauskite „Žaisti iš naujo“");
      break;
  }
}

// ---------------------------------------------------------------------
//  Automatinė logika (TV yra žaidimo variklis)
// ---------------------------------------------------------------------
function autoLogic(g) {
  if (!QUIZ) return;

  if (g.state === "LOBBY") {
    const all = TEAM_IDS.every((t) => isOnline(g, t));
    if (all && !local.lobbyCountdown && !local.autoStartCancelled) {
      local.lobbyCountdown = performance.now() + 5000;
    }
    if (!all) {
      local.lobbyCountdown = null;
      local.autoStartCancelled = false;
    }
  } else {
    local.lobbyCountdown = null;
  }

  if (g.state === "QUESTION") {
    const type = curRound(g).type;
    if (type === "buzzer" && g.buzzer) {
      const b = g.buzzer;
      if (b.qid === g.questionId && !g.lockedOutTeams?.[b.team] && TEAM_IDS.includes(b.team)) {
        patch({ state: "BUZZED" });
      } else {
        set(gRef("buzzer"), null);
      }
    }
    if (type === "mc" || type === "music") {
      const all = TEAM_IDS.every((t) => answeredNow(g, t));
      if (all && local.revealTimerQid !== g.questionId) {
        local.revealTimerQid = g.questionId;
        clearTimeout(local.revealTimer);
        local.revealTimer = setTimeout(() => {
          if (game?.state === "QUESTION" && game.questionId === g.questionId) toReveal();
        }, 1300);
      }
    }
  }
}

function handleTransitions(p, g) {
  if (!p) return;
  const stateChanged = p.state !== g.state || p.questionId !== g.questionId;
  if (p.questionId !== g.questionId) local.showAnswer = false;

  if (stateChanged) {
    switch (g.state) {
      case "LOBBY":
      case "ROUND_INTRO":
      case "LEADERBOARD":
        sfx.whoosh();
        break;
      case "QUESTION":
        if (p.state === "BUZZED" && p.questionId === g.questionId) {
          sfx.wrong();
          const lockedTeam = p.buzzer?.team;
          if (lockedTeam) toast(`✗ ${teamOf(g, lockedTeam).name} užblokuota – buzzeris vėl atrakintas`);
        } else {
          sfx.whoosh();
        }
        break;
      case "BUZZED": {
        const tm = teamOf(g, g.buzzer?.team);
        sfx.buzzer();
        shockwave(tm.color, 3);
        flash(tm.color);
        break;
      }
      case "REVEAL": {
        const anyAward = Object.values(g.awards?.[g.questionId] || {}).some((v) => ptsOf(v) > 0);
        if (anyAward) sfx.correct();
        else sfx.wrong();
        break;
      }
    }
  }

  // Nauji atsakymai
  if (g.questionId && g.state === "QUESTION") {
    const cnt = (x) => TEAM_IDS.filter((t) => x.answers?.[t]?.qid === g.questionId).length;
    if (p.questionId === g.questionId && cnt(g) > cnt(p)) sfx.pop();
  }

  // Prisijungimai
  const online = (x) => TEAM_IDS.filter((t) => isOnline(x, t)).length;
  if (online(g) > online(p) && (g.state === "LOBBY" || g.state === "SETUP")) sfx.join();
}

// ---------------------------------------------------------------------
//  Atvaizdavimas
// ---------------------------------------------------------------------
function screenKey(g) {
  switch (g.state) {
    case "QUESTION":
    case "BUZZED":
    case "REVEAL":
      return `Q-${g.questionId}`;
    case "ROUND_INTRO":
      return `RI-${g.round}`;
    case "LEADERBOARD":
      return `LB-${g.round}`;
    default:
      return g.state;
  }
}

function themeOf(g) {
  return g.theme || "lobby";
}

function render(force = false) {
  const g = game;
  if (!g || !QUIZ) return;
  const theme = themeOf(g);
  document.body.dataset.theme = theme;
  document.body.dataset.state = g.state;
  setBackgroundFX($("#bg-fx"), theme);

  const key = screenKey(g);
  if (force || key !== current.key) {
    const old = current.view;
    if (old) {
      try { old.destroy?.(); } catch (e) { console.error(e); }
      const oel = old.el;
      oel.classList.add("leaving");
      setTimeout(() => oel.remove(), 480);
    }
    let v;
    try {
      v = buildView(g);
    } catch (e) {
      console.error(e);
      v = { el: h(`<section class="screen"><div class="panel">Klaida atvaizduojant ekraną: ${esc(e.message)}</div></section>`) };
    }
    current = { key, view: v };
    $("#stage").appendChild(v.el);
    v.mount?.();
  }
  try { current.view.update?.(g); } catch (e) { console.error(e); }
  renderTop(g);
  renderControls(g);
}

function buildView(g) {
  switch (g.state) {
    case "SETUP": return viewSetup(g);
    case "LOBBY": return viewLobby(g);
    case "ROUND_INTRO": return viewIntro(g);
    case "QUESTION":
    case "BUZZED":
    case "REVEAL": {
      const type = curRound(g).type;
      if (type === "mc") return viewMC(g);
      if (type === "buzzer") return viewBuzzer(g);
      return viewMusic(g);
    }
    case "LEADERBOARD": return viewLeaderboard(g);
    case "FINAL": return viewFinal(g);
    default:
      return { el: h(`<section class="screen"><div class="panel">Nežinoma būsena: ${esc(g.state)}</div></section>`) };
  }
}

function loop() {
  requestAnimationFrame(loop);
  const g = game;
  if (!g || !QUIZ) return;
  try { current.view?.frame?.(g); } catch (e) { console.error(e); }
  if (g.state === "QUESTION" && g.timer?.deadline) {
    const rem = g.timer.deadline - now();
    if (rem <= 0 && !local.expired.has(g.questionId)) {
      local.expired.add(g.questionId);
      sfx.timeUp();
      toReveal();
    }
  }
}

// ---------- Viršutinė juosta ----------
let topSig = "";
const lastScores = {};
function renderTop(g) {
  const label = $("#round-label");
  let text = STATE_LABEL[g.state] || "";
  if (["ROUND_INTRO", "QUESTION", "BUZZED", "REVEAL"].includes(g.state)) {
    const R = curRound(g);
    text = `${g.round + 1} turas · ${R.title}`;
  }
  label.textContent = text;

  const sb = $("#scoreboard");
  if (g.state === "SETUP" || !g.teams) {
    sb.innerHTML = "";
    topSig = "";
    return;
  }
  const sig = TEAM_IDS.map((t) => { const tm = teamOf(g, t); return `${tm.name}|${tm.color}|${tm.icon}`; }).join(";");
  if (sig !== topSig) {
    topSig = sig;
    sb.innerHTML = TEAM_IDS.map((t) => {
      const tm = teamOf(g, t);
      return `<div class="sb-chip" data-team="${t}" style="--team:${tm.color}">
        <span class="ico-wrap">${iconSvg(tm.icon)}</span>
        <span class="sb-name">${esc(tm.name)}</span>
        <span class="sb-dot" title="Prisijungimas"></span>
        <span class="sb-score">0</span></div>`;
    }).join("");
    TEAM_IDS.forEach((t) => { lastScores[t] = undefined; });
  }
  const scores = computeScores(g);
  TEAM_IDS.forEach((t) => {
    const chip = sb.querySelector(`[data-team="${t}"]`);
    if (!chip) return;
    chip.classList.toggle("online", isOnline(g, t));
    // Lentelės metu taškai atskleidžiami animacijoje
    const shown = g.state === "LEADERBOARD" ? computeScores(g, g.round)[t] : scores[t];
    const el = chip.querySelector(".sb-score");
    if (lastScores[t] !== undefined && shown > lastScores[t]) {
      chip.classList.remove("bump");
      void chip.offsetWidth;
      chip.classList.add("bump");
    }
    el.textContent = fmtPts(shown);
    lastScores[t] = shown;
  });
}

// ---------- Valdymo juosta ----------
let ctrlHtml = "";
function cbtn(act, label, { kbd = "", cls = "", arg = "", disabled = false, title = "" } = {}) {
  return `<button class="cbtn ${cls}" data-act="${act}" ${arg ? `data-arg="${arg}"` : ""} ${disabled ? "disabled" : ""} ${title ? `title="${esc(title)}"` : ""}>${label}${kbd ? ` <kbd>${kbd}</kbd>` : ""}</button>`;
}

function renderControls(g) {
  let hint = "";
  let btns = "";
  const R = ["ROUND_INTRO", "QUESTION", "BUZZED", "REVEAL", "LEADERBOARD"].includes(g.state) ? curRound(g) : null;

  switch (g.state) {
    case "SETUP": {
      const hasMembers = current.view?.hasMembers?.();
      hint = "Suveskite vardus ir išmaišykite";
      btns = cbtn("shuffle", `${iconSvg("dice")} Išmaišyti komandas`, { kbd: hasMembers ? "" : "Space" })
        + cbtn("toLobby", `Tęsti į prisijungimą ${iconSvg("play")}`, { cls: "primary", kbd: hasMembers ? "Space" : "", disabled: !hasMembers });
      break;
    }
    case "LOBBY": {
      const n = TEAM_IDS.filter((t) => isOnline(g, t)).length;
      hint = `Prisijungė ${n} / 3 komandos`;
      btns = cbtn("backToSetup", "Komandos")
        + cbtn("startGame", `${iconSvg("play")} Pradėti žaidimą`, { cls: "primary", kbd: "Space" });
      break;
    }
    case "ROUND_INTRO":
      hint = `${g.round + 1} turas iš ${QUIZ.rounds.length}`;
      btns = cbtn("startRoundQuestions", `${iconSvg("play")} Pradėti turą`, { cls: "primary", kbd: "Space" });
      break;
    case "QUESTION": {
      hint = `Klausimas ${g.q + 1} / ${R.questions.length}`;
      if (R.type === "mc") {
        btns = cbtn("endQuestion", "⏭ Baigti klausimą", { kbd: "Space×2" });
      } else if (R.type === "buzzer") {
        btns = cbtn("showAnswer", local.showAnswer ? "🙈 Slėpti atsakymą" : "👁 Rodyti atsakymą", { kbd: "A" })
          + cbtn("skip", "⏭ Praleisti / Rodyti atsakymą", { kbd: "S" });
      } else {
        btns = cbtn("playClip", g.timer ? "↻ Groti iš naujo" : "▶ Paleisti iškarpą", { cls: g.timer ? "" : "primary", kbd: g.timer ? "P" : "Space" })
          + cbtn("endQuestion", "⏭ Baigti klausimą", { kbd: g.timer ? "Space×2" : "", disabled: !g.timer });
      }
      break;
    }
    case "BUZZED":
      hint = `Atsako: ${teamOf(g, g.buzzer?.team).name}`;
      btns = cbtn("correct", "✓ Teisingai (+1)", { cls: "good", kbd: "T" })
        + cbtn("wrong", "✗ Neteisingai (užblokuoti)", { cls: "bad", kbd: "N" })
        + cbtn("showAnswer", local.showAnswer ? "🙈 Slėpti atsakymą" : "👁 Rodyti atsakymą", { kbd: "A" })
        + cbtn("skip", "⏭ Praleisti", { kbd: "S" });
      break;
    case "REVEAL": {
      const last = g.q + 1 >= R.questions.length;
      hint = R.type === "music"
        ? "Taškai suskaičiuoti automatiškai (1 / 2 / 3 – koreguoti)"
        : `Klausimas ${g.q + 1} / ${R.questions.length}`;
      if (R.type === "music") btns += cbtn("playClip", "↻ Groti dar kartą", { kbd: "P" });
      btns += cbtn("next", last ? "🏆 Rezultatai ▶" : "Kitas klausimas ▶", { cls: "primary", kbd: "Space" });
      break;
    }
    case "LEADERBOARD": {
      const last = g.round + 1 >= QUIZ.rounds.length;
      hint = `Po ${g.round + 1} turo`;
      btns = cbtn("next", last ? "🏆 Finalas ▶" : `${g.round + 2} turas ▶`, { cls: "primary", kbd: "Space" });
      break;
    }
    case "FINAL":
      hint = "Sveikiname nugalėtojus!";
      btns = cbtn("restart", "↺ Žaisti iš naujo", { cls: "primary" });
      break;
  }

  const html = `<div class="cb-state"><strong>${esc(STATE_LABEL[g.state] || g.state)}</strong><span>${esc(hint)}</span></div><div class="cb-actions">${btns}</div>`;
  if (html !== ctrlHtml) {
    ctrlHtml = html;
    $("#cb-main").innerHTML = html;
  }
}

// ---------------------------------------------------------------------
//  Įvestis: mygtukai ir klaviatūra
// ---------------------------------------------------------------------
const actions = {
  shuffle: () => current.view?.shuffle?.(),
  toLobby: () => current.view?.toLobby?.(),
  backToSetup: () => patch({ state: "SETUP", theme: "lobby" }),
  startGame: () => startRound(0),
  startRoundQuestions: () => startQuestion(game.round, 0),
  endQuestion: () => toReveal(),
  showAnswer: () => { local.showAnswer = !local.showAnswer; render(); },
  correct: () => judgeCorrect(),
  wrong: () => judgeWrong(),
  skip: () => toReveal(),
  playClip: () => playClip(),
  next: () => next(),
  setAward: (arg) => setAward(arg),
  toggleAward: (t) => cycleAward(t),
  restart: () => resetGame(),
  mute: () => { setMuted(!isMuted()); updateMuteBtn(); toast(isMuted() ? "🔇 Garsas išjungtas" : "🔊 Garsas įjungtas"); },
  fullscreen: () => toggleFullscreen(),
  resync: () => resync(),
  reset: () => resetGame()
};

function setupInput() {
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-act]");
    if (!btn || btn.disabled) return;
    btn.blur();
    const fn = actions[btn.dataset.act];
    if (fn) fn(btn.dataset.arg);
  });

  const overlay = $("#start-overlay");
  overlay.addEventListener("click", dismissOverlay);

  document.addEventListener("keydown", (e) => {
    if (e.target.matches("input, textarea, select, [contenteditable]")) {
      if (e.key === "Escape") e.target.blur();
      return;
    }
    if (!overlayDismissed) {
      e.preventDefault();
      dismissOverlay();
      return;
    }
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const g = game;
    const k = e.key.toLowerCase();
    const type = g && QUIZ && g.round !== undefined && QUIZ.rounds[g.round] ? QUIZ.rounds[g.round].type : null;
    const inQ = g && ["QUESTION", "BUZZED", "REVEAL"].includes(g.state);

    if (e.code === "Space") { e.preventDefault(); next(); }
    else if (k === "r") resync();
    else if (k === "m") actions.mute();
    else if (k === "f") toggleFullscreen();
    else if (k === "escape") {
      if (local.lobbyCountdown) {
        local.lobbyCountdown = null;
        local.autoStartCancelled = true;
        toast("Automatinis startas atšauktas");
      }
    }
    else if (!inQ) return;
    else if (k === "t" && g.state === "BUZZED") judgeCorrect();
    else if (k === "n" && g.state === "BUZZED") judgeWrong();
    else if (k === "a" && type === "buzzer" && g.state !== "REVEAL") actions.showAnswer();
    else if (k === "s" && type === "buzzer" && g.state !== "REVEAL") toReveal();
    else if (k === "p" && type === "music") playClip();
    else if (["1", "2", "3"].includes(k) && type === "music" && g.state === "REVEAL") cycleAward(TEAM_IDS[Number(k) - 1]);
  });

  document.addEventListener("fullscreenchange", () => {
    $("#btn-fs")?.classList.toggle("active", !!document.fullscreenElement);
  });
}

function dismissOverlay() {
  if (overlayDismissed) return;
  overlayDismissed = true;
  getAudioContext();
  sfx.join();
  const o = $("#start-overlay");
  o.classList.add("hide");
  setTimeout(() => o.remove(), 600);
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.().catch(() => toast("Viso ekrano režimas nepalaikomas"));
}

function updateMuteBtn() {
  const b = $("#btn-mute");
  if (b) b.innerHTML = `${iconSvg(isMuted() ? "mute" : "speaker")} <kbd>M</kbd>`;
}

let toastTimer;
function toast(msg, ms = 2800) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), ms);
}

function showBanner(html, kind) {
  const b = $("#banner");
  b.innerHTML = html;
  b.className = `banner ${kind}`;
}

function fatal(html) {
  $("#stage").innerHTML = `<section class="screen"><div class="fatal panel"><h2>Klaida</h2><p>${html}</p></div></section>`;
}

// ---------------------------------------------------------------------
//  Bendri UI blokai
// ---------------------------------------------------------------------
function teamStatusHTML(g) {
  return `<div class="team-status">${TEAM_IDS.map((t) => {
    const tm = teamOf(g, t);
    return `<div class="ts-chip" data-team="${t}" style="--team:${tm.color}">
      <span class="ts-icon">${iconSvg(tm.icon)}</span>
      <span class="ts-name">${esc(tm.name)}</span>
      <span class="ts-state"></span></div>`;
  }).join("")}</div>`;
}

function setTeamStatus(el, fn) {
  TEAM_IDS.forEach((t) => {
    const chip = el.querySelector(`.ts-chip[data-team="${t}"]`);
    if (!chip) return;
    const { cls, text } = fn(t);
    chip.dataset.status = cls;
    const s = chip.querySelector(".ts-state");
    if (s.textContent !== text) s.textContent = text;
  });
}

function qHead(g, extra = "") {
  const R = curRound(g);
  return `<div class="q-head">
    <div class="q-meta">
      <span class="q-badge">${iconSvg(ROUND_ICON[R.type])} ${g.round + 1} turas · ${esc(R.title)}</span>
      <span class="q-count">Klausimas <b>${g.q + 1}</b> / ${R.questions.length}</span>
    </div>
    ${extra}
  </div>`;
}

// ---------------------------------------------------------------------
//  EKRANAS: SETUP (burtai)
// ---------------------------------------------------------------------
function loadSetup(g) {
  let st = null;
  try { st = JSON.parse(localStorage.getItem(SETUP_LS)); } catch { /* */ }
  if (!st || !Array.isArray(st.teams) || st.teams.length !== 3) {
    st = { namesText: DEFAULT_NAMES.join("\n"), teams: DEFAULT_TEAMS.map((t) => ({ ...t, members: [] })) };
  }
  if (g?.teams) {
    st.teams = TEAM_IDS.map((t, i) => ({
      name: g.teams[t]?.name || st.teams[i].name,
      color: g.teams[t]?.color || st.teams[i].color,
      icon: g.teams[t]?.icon || st.teams[i].icon,
      members: g.teams[t]?.members || []
    }));
  }
  st.teams.forEach((t) => { t.members = Array.isArray(t.members) ? t.members : []; });
  return st;
}

function viewSetup(g) {
  const st = loadSetup(g);
  const save = () => { try { localStorage.setItem(SETUP_LS, JSON.stringify(st)); } catch { /* */ } };

  const el = h(`<section class="screen setup-screen">
    <div class="setup-left panel">
      <h2 class="setup-h">Žaidėjai</h2>
      <p class="muted">Po vieną vardą eilutėje</p>
      <textarea class="names-input" spellcheck="false"></textarea>
      <div class="names-count"></div>
      <div class="deck" aria-hidden="true">
        <div class="deck-card"></div><div class="deck-card"></div><div class="deck-card"></div>
        <div class="deck-label">${iconSvg("gift")}</div>
      </div>
      <button class="cbtn primary" data-act="shuffle">${iconSvg("dice")} Išmaišyti komandas</button>
    </div>
    <div class="setup-teams">
      ${st.teams.map((tm, i) => `
        <div class="team-col" data-i="${i}" style="--team:${tm.color}; --d:${i * 0.1}s">
          <div class="tc-head">
            <div class="tc-icon">${iconSvg(tm.icon)}</div>
            <input class="tc-name" maxlength="26" value="${esc(tm.name)}" aria-label="Komandos pavadinimas">
          </div>
          <div class="tc-pickers">
            <div class="picker colors">${TEAM_COLORS.map((c) => `<button class="swatch ${c === tm.color ? "sel" : ""}" data-color="${c}" style="--c:${c}" title="${c}"></button>`).join("")}</div>
            <div class="picker icons">${ICON_NAMES.map((n) => `<button class="icon-pick ${n === tm.icon ? "sel" : ""}" data-icon="${n}" title="${n}">${iconSvg(n)}</button>`).join("")}</div>
          </div>
          <div class="member-list"></div>
          <div class="member-count"></div>
        </div>`).join("")}
    </div>
  </section>`);

  const ta = el.querySelector(".names-input");
  ta.value = st.namesText;
  const countEl = el.querySelector(".names-count");
  const parseNames = () => ta.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const updateCount = () => {
    const n = parseNames().length;
    countEl.textContent = `${n} žaidėj${n % 10 === 1 && n % 100 !== 11 ? "as" : (n % 10 >= 2 && n % 10 <= 9 && (n % 100 < 11 || n % 100 > 19)) ? "ai" : "ų"}`;
  };
  ta.addEventListener("input", () => { st.namesText = ta.value; save(); updateCount(); });
  updateCount();

  const cols = $$(".team-col", el);

  function paintTeam(i) {
    const col = cols[i];
    const tm = st.teams[i];
    col.style.setProperty("--team", tm.color);
    col.querySelector(".tc-icon").innerHTML = iconSvg(tm.icon);
    $$(".swatch", col).forEach((s) => s.classList.toggle("sel", s.dataset.color === tm.color));
    $$(".icon-pick", col).forEach((s) => s.classList.toggle("sel", s.dataset.icon === tm.icon));
  }

  cols.forEach((col, i) => {
    col.querySelector(".tc-name").addEventListener("input", (e) => { st.teams[i].name = e.target.value; save(); });
    col.addEventListener("click", (e) => {
      const sw = e.target.closest(".swatch");
      const ic = e.target.closest(".icon-pick");
      if (sw) {
        const c = sw.dataset.color;
        const other = st.teams.findIndex((t, j) => j !== i && t.color === c);
        if (other >= 0) { st.teams[other].color = st.teams[i].color; paintTeam(other); }
        st.teams[i].color = c;
        paintTeam(i);
        sfx.pop();
        save();
      } else if (ic) {
        const n = ic.dataset.icon;
        const other = st.teams.findIndex((t, j) => j !== i && t.icon === n);
        if (other >= 0) { st.teams[other].icon = st.teams[i].icon; paintTeam(other); }
        st.teams[i].icon = n;
        paintTeam(i);
        sfx.pop();
        save();
      }
    });
  });

  function renderMembers(animate) {
    const deck = el.querySelector(".deck").getBoundingClientRect();
    const cards = [];
    cols.forEach((col, ti) => {
      const list = col.querySelector(".member-list");
      list.innerHTML = "";
      st.teams[ti].members.forEach((name, mi) => {
        const c = h(`<div class="member-card"><span class="mc-dot"></span><span>${esc(name)}</span></div>`);
        list.appendChild(c);
        cards.push({ c, order: mi * 3 + ti });
      });
      const n = st.teams[ti].members.length;
      col.querySelector(".member-count").textContent = n ? `${n} žaidėj${n === 1 ? "as" : n < 10 ? "ai" : "ų"}` : "Dar nėra žaidėjų";
    });
    if (animate) {
      el.querySelector(".deck").classList.remove("shaking");
      void el.offsetWidth;
      el.querySelector(".deck").classList.add("shaking");
      cards.forEach(({ c, order }) => {
        const r = c.getBoundingClientRect();
        c.style.setProperty("--fx", `${deck.left + deck.width / 2 - (r.left + r.width / 2)}px`);
        c.style.setProperty("--fy", `${deck.top + deck.height / 2 - (r.top + r.height / 2)}px`);
        c.style.setProperty("--rot", `${(Math.random() * 40 - 20).toFixed(1)}deg`);
        c.style.animationDelay = `${0.35 + order * 0.13}s`;
        c.classList.add("dealing");
        setTimeout(() => sfx.pop(), 350 + order * 130);
      });
    }
  }

  function shuffle() {
    const names = parseNames();
    if (names.length < 3) { toast("Reikia bent 3 žaidėjų"); return; }
    for (let i = names.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [names[i], names[j]] = [names[j], names[i]];
    }
    st.teams.forEach((t) => { t.members = []; });
    names.forEach((n, k) => st.teams[k % 3].members.push(n));
    save();
    sfx.whoosh();
    renderMembers(true);
    renderControls(game);
  }

  function toLobby() {
    if (!st.teams.every((t) => t.members.length)) { toast("Pirmiausia išmaišykite komandas"); return; }
    const teams = {};
    TEAM_IDS.forEach((t, i) => {
      const tm = st.teams[i];
      teams[t] = { name: tm.name.trim() || `Komanda ${i + 1}`, color: tm.color, icon: tm.icon, members: tm.members };
    });
    goToLobby(teams);
  }

  const hasMembers = () => st.teams.every((t) => t.members.length > 0);

  return {
    el,
    mount() { renderMembers(false); },
    shuffle,
    toLobby,
    hasMembers,
    onSpace() { if (hasMembers()) toLobby(); else shuffle(); }
  };
}

// ---------------------------------------------------------------------
//  EKRANAS: LOBBY
// ---------------------------------------------------------------------
function playerUrl() {
  const u = new URL("index.html", location.href);
  u.hash = "";
  u.search = new URLSearchParams(location.search).has("demo") ? "?demo" : "";
  return u.href;
}

function makeQR(node, url, attempt = 0) {
  if (window.QRCode) {
    node.innerHTML = "";
    try {
      // eslint-disable-next-line no-new
      new window.QRCode(node, {
        text: url, width: 512, height: 512,
        colorDark: "#1b2821", colorLight: "#ffffff",
        correctLevel: window.QRCode.CorrectLevel.M
      });
    } catch (e) {
      node.innerHTML = `<div class="qr-fallback">QR klaida: ${esc(e.message)}</div>`;
    }
  } else if (attempt < 20) {
    setTimeout(() => makeQR(node, url, attempt + 1), 500);
  } else {
    node.innerHTML = '<div class="qr-fallback">QR biblioteka neįsikėlė.<br>Naudokite žemiau esančią nuorodą.</div>';
  }
}

function viewLobby(g) {
  const url = playerUrl();
  const el = h(`<section class="screen lobby-screen">
    <div class="lobby-qr panel">
      <div class="lobby-qr-title">Prisijunkite telefonu</div>
      <div class="qr-box"><div class="qr-inner"></div></div>
      <div class="qr-url">${esc(url)}</div>
      ${DEMO_MODE ? '<div class="demo-note">DEMO: atidarykite šią nuorodą kitame šio kompiuterio skirtuke</div>' : '<div class="muted qr-hint">Nuskenuokite kodą ir pasirinkite savo komandą</div>'}
    </div>
    <div class="lobby-right">
      <h1 class="lobby-title">Komandos</h1>
      <div class="lobby-teams">
        ${TEAM_IDS.map((t, i) => {
          const tm = teamOf(g, t);
          return `<div class="lobby-team" data-team="${t}" style="--team:${tm.color}; --d:${0.15 + i * 0.12}s">
            <div class="lt-icon">${iconSvg(tm.icon)}</div>
            <div class="lt-body">
              <div class="lt-name">${esc(tm.name)}</div>
              <div class="lt-members">${(tm.members || []).map(esc).join(" · ")}</div>
            </div>
            <div class="lt-status"></div>
          </div>`;
        }).join("")}
      </div>
      <div class="lobby-msg"></div>
    </div>
  </section>`);
  makeQR(el.querySelector(".qr-inner"), url);
  const msg = el.querySelector(".lobby-msg");
  let lastMsg = "";
  const setMsg = (html, cls = "") => {
    if (html === lastMsg) return;
    lastMsg = html;
    msg.innerHTML = html;
    msg.className = `lobby-msg ${cls}`;
  };

  return {
    el,
    update(g) {
      TEAM_IDS.forEach((t) => {
        const card = el.querySelector(`.lobby-team[data-team="${t}"]`);
        const c = g.connections?.[t];
        const status = c?.online ? "online" : c ? "offline" : "waiting";
        card.dataset.status = status;
        card.querySelector(".lt-status").textContent =
          status === "online" ? "Prisijungė ✓" : status === "offline" ? "Atsijungė…" : "Laukiama…";
      });
    },
    frame(g) {
      const n = TEAM_IDS.filter((t) => isOnline(g, t)).length;
      if (local.lobbyCountdown) {
        const rem = Math.ceil((local.lobbyCountdown - performance.now()) / 1000);
        if (rem <= 0) {
          local.lobbyCountdown = null;
          startRound(0);
          return;
        }
        setMsg(`🎉 Visos komandos prisijungė! Pradedame po <b class="count">${rem}</b>… <span class="muted">(Esc – atšaukti)</span>`, "ready");
      } else {
        setMsg(`Prisijungė <b>${n}</b> / 3 komandos · <span class="muted">Space – pradėti bet kada</span>`);
      }
    }
  };
}

// ---------------------------------------------------------------------
//  EKRANAS: TURO PRISTATYMAS
// ---------------------------------------------------------------------
function viewIntro(g) {
  const R = curRound(g);
  const el = h(`<section class="screen intro-screen intro-${R.type}">
    <div class="intro-num">${g.round + 1} TURAS</div>
    <div class="intro-icon">${iconSvg(ROUND_ICON[R.type])}</div>
    <h1 class="intro-title">${esc(R.title)}</h1>
    <p class="intro-sub">${esc(R.subtitle || "")}</p>
    <ul class="intro-rules">${(R.rules || []).map((x, i) => `<li style="--d:${0.9 + i * 0.18}s">${esc(x)}</li>`).join("")}</ul>
    <div class="intro-hint">Paspauskite <kbd>Space</kbd>, kad pradėtumėte</div>
  </section>`);
  return { el };
}

// ---------------------------------------------------------------------
//  EKRANAS: 1 TURAS – A/B/C/D
// ---------------------------------------------------------------------
function viewMC(g) {
  const R = curRound(g);
  const Q = curQ(g);
  const ring = createRingTimer();
  const el = h(`<section class="screen q-screen q-mc">
    ${qHead(g, '<div class="timer-slot"></div>')}
    <div class="q-text panel">${esc(Q.text)}</div>
    <div class="options">
      ${Q.options.map((o, i) => `
        <div class="option opt-${i}" data-i="${i}" style="--d:${0.15 + i * 0.08}s">
          <span class="opt-letter">${LETTERS[i]}</span>
          <span class="opt-text">${esc(o)}</span>
          <span class="opt-teams"></span>
        </div>`).join("")}
    </div>
    ${teamStatusHTML(g)}
  </section>`);
  el.querySelector(".timer-slot").appendChild(ring.el);
  ring.idle(R.timeLimit);
  let revealedDone = false;

  return {
    el,
    frame(g) {
      if (g.state === "QUESTION" && g.timer?.deadline) ring.update(g.timer.deadline - now(), g.timer.duration * 1000);
    },
    update(g) {
      const qid = g.questionId;
      if (g.state === "REVEAL") {
        const correct = g.reveal?.correct;
        el.classList.add("revealed");
        ring.finish();
        $$(".option", el).forEach((o) => {
          const i = Number(o.dataset.i);
          o.classList.toggle("correct", i === correct);
          o.classList.toggle("dim", i !== correct);
          const box = o.querySelector(".opt-teams");
          box.innerHTML = TEAM_IDS.filter((t) => g.answers?.[t]?.qid === qid && g.answers[t].choice === i)
            .map((t) => { const tm = teamOf(g, t); return `<span class="mini-team" style="--team:${tm.color}" title="${esc(tm.name)}">${iconSvg(tm.icon)}</span>`; })
            .join("");
        });
        setTeamStatus(el, (t) => {
          if (g.awards?.[qid]?.[t]) return { cls: "good", text: "+1 ✓" };
          if (answeredNow(g, t)) return { cls: "bad", text: `✗ ${LETTERS[g.answers[t].choice]}` };
          return { cls: "bad", text: "Neatsakė" };
        });
        if (!revealedDone) {
          revealedDone = true;
          if (Object.keys(g.awards?.[qid] || {}).length) {
            const colors = Object.keys(g.awards[qid]).map((t) => teamOf(g, t).color);
            confetti({ duration: 1800, count: 90, colors: [...colors, "#c92a35", "#1e7a44", "#e6a117"] });
          }
        }
      } else {
        setTeamStatus(el, (t) => answeredNow(g, t)
          ? { cls: "done", text: "Atsakė ✓" }
          : { cls: "wait", text: isOnline(g, t) ? "Galvoja…" : "Neprisijungę" });
      }
    }
  };
}

// ---------------------------------------------------------------------
//  EKRANAS: 2 TURAS – BUZZERIS
// ---------------------------------------------------------------------
function viewBuzzer(g) {
  const Q = curQ(g);
  const el = h(`<section class="screen q-screen q-buzzer">
    ${qHead(g, `<div class="bz-head-icon">${iconSvg("bolt")}</div>`)}
    <div class="q-text panel">${esc(Q.text)}</div>
    <div class="bz-stage">
      <div class="bz-wait">
        <div class="bz-orb"><span class="bz-orb-ring"></span><span class="bz-orb-ring r2"></span>${iconSvg("bolt")}</div>
        <div class="bz-wait-text">Laukiama buzzerio…</div>
        <div class="bz-locked"></div>
      </div>
      <div class="bz-winner">
        <div class="bw-icon"></div>
        <div class="bw-text"><div class="bw-name"></div><div class="bw-sub">atsako!</div></div>
      </div>
      <div class="bz-result"></div>
    </div>
    <div class="answer-box"><span class="ab-label">Atsakymas</span><span class="ab-text"></span></div>
    ${teamStatusHTML(g)}
  </section>`);
  let lastBuzzKey = "";

  return {
    el,
    update(g) {
      const qid = g.questionId;
      el.dataset.phase = g.state === "QUESTION" ? "wait" : g.state === "BUZZED" ? "buzzed" : "reveal";
      const locked = g.lockedOutTeams || {};
      const lockedNames = TEAM_IDS.filter((t) => locked[t]).map((t) => teamOf(g, t).name);
      el.querySelector(".bz-locked").textContent = lockedNames.length ? `Užblokuota: ${lockedNames.join(", ")}` : "";

      if (g.state === "BUZZED" && g.buzzer) {
        const tm = teamOf(g, g.buzzer.team);
        const win = el.querySelector(".bz-winner");
        win.style.setProperty("--team", tm.color);
        win.querySelector(".bw-icon").innerHTML = iconSvg(tm.icon);
        win.querySelector(".bw-name").textContent = tm.name;
        const key = `${g.buzzer.team}-${g.buzzer.at}`;
        if (key !== lastBuzzKey) {
          lastBuzzKey = key;
          win.classList.remove("pop");
          void win.offsetWidth;
          win.classList.add("pop");
        }
      }

      const showAns = g.state === "REVEAL" || local.showAnswer;
      const ab = el.querySelector(".answer-box");
      ab.classList.toggle("show", showAns);
      ab.querySelector(".ab-text").textContent = showAns ? (g.reveal?.answerText || Q.answer) : "";

      if (g.state === "REVEAL") {
        const winner = TEAM_IDS.find((t) => g.awards?.[qid]?.[t]);
        const res = el.querySelector(".bz-result");
        if (winner) {
          const tm = teamOf(g, winner);
          res.style.setProperty("--team", tm.color);
          res.innerHTML = `<span class="br-icon">${iconSvg(tm.icon)}</span><span>${esc(tm.name)}</span><span class="br-plus">+1</span>`;
          res.dataset.win = "1";
        } else {
          res.innerHTML = "<span>Niekas neatspėjo</span>";
          res.dataset.win = "0";
        }
      }

      setTeamStatus(el, (t) => {
        if (g.state === "REVEAL" && g.awards?.[qid]?.[t]) return { cls: "good", text: "+1 ✓" };
        if (locked[t]) return { cls: "bad", text: "Užblokuota" };
        if (g.state === "BUZZED" && g.buzzer?.team === t) return { cls: "active", text: "Atsako…" };
        if (g.state === "REVEAL") return { cls: "wait", text: "—" };
        return isOnline(g, t) ? { cls: "done", text: "Pasiruošę" } : { cls: "wait", text: "Neprisijungę" };
      });
    }
  };
}

// ---------------------------------------------------------------------
//  3 TURAS – garso variklis (audio + AnalyserNode + sintezuota atsarginė melodija)
// ---------------------------------------------------------------------
const clipEl = document.getElementById("clip");
let analyser = null;
let mediaSrc = null;
let freqData = null;
let synth = null;
let synthUntil = 0;
let clipStopTimer = null;
let pendingSeekCleanup = null;

function ensureAnalyser() {
  const c = getAudioContext();
  if (!c) return null;
  if (!analyser) {
    analyser = c.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.78;
    analyser.connect(getMasterNode());
    freqData = new Uint8Array(analyser.frequencyBinCount);
  }
  if (!mediaSrc && clipEl) {
    try {
      mediaSrc = c.createMediaElementSource(clipEl);
      mediaSrc.connect(analyser);
    } catch (e) {
      console.warn("MediaElementSource klaida:", e);
    }
  }
  return analyser;
}

function isClipPlaying() {
  return (clipEl && !clipEl.paused && !clipEl.ended) || (synth && performance.now() < synthUntil);
}

function analyserData() {
  if (!analyser || !isClipPlaying()) return null;
  analyser.getByteFrequencyData(freqData);
  return freqData;
}

function setMusicMsg(text) {
  const m = current.view?.el?.querySelector(".mu-msg");
  if (m) {
    m.textContent = text;
    m.classList.toggle("show", !!text);
  }
}

function stopClip() {
  clearTimeout(clipStopTimer);
  if (pendingSeekCleanup) { pendingSeekCleanup(); pendingSeekCleanup = null; }
  try { clipEl?.pause(); } catch { /* */ }
  if (synth) { synth.stop(); synth = null; }
  synthUntil = 0;
}

async function playClip() {
  const g = game;
  if (!g || curRound(g).type !== "music" || !["QUESTION", "REVEAL"].includes(g.state)) return;
  const R = curRound(g);
  const Q = curQ(g);
  const an = ensureAnalyser();
  stopClip();
  if (g.state === "QUESTION" && !g.timer) {
    patch({ timer: { deadline: now() + R.timeLimit * 1000, duration: R.timeLimit } });
  }
  const limit = (Q.clipLength || R.timeLimit) * 1000;
  try {
    if (!Q.audio) throw new Error("nenurodytas failas");
    const startSec = Number(Q.start) || 0;
    clipEl.preload = "auto";
    clipEl.volume = 1;
    clipEl.src = Q.audio;
    if (startSec > 0) {
      const onMeta = () => {
        pendingSeekCleanup = null;
        try {
          if (clipEl.duration && startSec < clipEl.duration) {
            clipEl.currentTime = startSec;
          }
        } catch { /* */ }
      };
      pendingSeekCleanup = () => clipEl.removeEventListener("loadedmetadata", onMeta);
      clipEl.addEventListener("loadedmetadata", onMeta, { once: true });
    }
    await clipEl.play();
    if (startSec > 0 && clipEl.readyState >= 1 && clipEl.currentTime < startSec - 0.5) {
      try { clipEl.currentTime = startSec; } catch { /* */ }
    }
    if ("mediaSession" in navigator && window.MediaMetadata) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `Muzikinis turas · ${g.q + 1} daina`,
        artist: "Kalėdinis protmūšis"
      });
    }
    setMusicMsg("");
    clipStopTimer = setTimeout(() => {
      const v = clipEl.volume;
      // Švelnus nutildymas pabaigoje
      let k = 10;
      const iv = setInterval(() => {
        k--;
        clipEl.volume = Math.max(0, (v * k) / 10);
        if (k <= 0) { clearInterval(iv); clipEl.pause(); clipEl.volume = v; }
      }, 80);
    }, limit);
  } catch (e) {
    console.warn("Garso failas nepaleistas:", e);
    setMusicMsg(`🎹 Failas „${Q.audio || "—"}“ nerastas – grojama testinė sintezuota melodija`);
    synth = playTestMelody(an || getMasterNode(), { loops: 2, maxSeconds: limit / 1000 });
    synthUntil = performance.now() + synth.duration * 1000;
  }
}

function cleanMusicNorm(s) {
  return normalizeText(String(s || "").replace(/\([^)]*\)/g, " "))
    .replace(/^the\s+/, "")
    .trim();
}

function matchesMusicValue(userInput, target, aliases = []) {
  const u = cleanMusicNorm(userInput);
  if (!u) return false;
  const uCompact = u.replace(/\s+/g, "");
  const candidates = [target, ...(Array.isArray(aliases) ? aliases : [])];
  for (const cand of candidates) {
    const c = cleanMusicNorm(cand);
    if (!c) continue;
    if (u === c) return true;
    if (uCompact.length >= 2 && uCompact === c.replace(/\s+/g, "")) return true;
  }
  return false;
}

function gradeMusicAnswer(a, Q) {
  if (!a) return { artistOk: false, songOk: false, points: 0 };
  let artistOk = matchesMusicValue(a.artist, Q.artist, Q.artistAliases);
  let songOk = matchesMusicValue(a.song, Q.song, Q.songAliases);
  if (!artistOk && !songOk) {
    const swappedArtist = matchesMusicValue(a.song, Q.artist, Q.artistAliases);
    const swappedSong = matchesMusicValue(a.artist, Q.song, Q.songAliases);
    if (swappedArtist || swappedSong) {
      artistOk = swappedArtist;
      songOk = swappedSong;
    }
  }
  const points = (artistOk ? 0.5 : 0) + (songOk ? 0.5 : 0);
  return { artistOk, songOk, points };
}

// ---------------------------------------------------------------------
//  EKRANAS: 3 TURAS – MUZIKINIS
// ---------------------------------------------------------------------
function viewMusic(g) {
  const R = curRound(g);
  const ring = createRingTimer();
  const eq = createEqualizer(44);
  const el = h(`<section class="screen q-screen q-music">
    ${qHead(g, '<div class="timer-slot"></div>')}
    <div class="mu-stage">
      <div class="vinyl-wrap"><div class="vinyl">${VINYL_SVG}</div><div class="tonearm"></div></div>
      <div class="mu-center">
        <div class="mu-title">Atspėkite <span>atlikėją</span> ir <span>dainą</span>!</div>
        <div class="eq-slot"></div>
        <div class="mu-actions"><button class="cbtn primary big play-btn" data-act="playClip">▶ Paleisti iškarpą</button></div>
        <div class="mu-msg"></div>
      </div>
    </div>
    <div class="mu-reveal">
      <div class="mu-cards">
        ${TEAM_IDS.map((t, i) => {
          const tm = teamOf(g, t);
          return `<div class="mu-card" data-team="${t}" style="--team:${tm.color}; --d:${0.1 + i * 0.15}s">
            <div class="muc-head"><span class="muc-icon">${iconSvg(tm.icon)}</span><span class="muc-name">${esc(tm.name)}</span></div>
            <div class="muc-field" data-f="artist"><span class="muc-label">Atlikėjas</span><span class="muc-val">—</span></div>
            <div class="muc-field" data-f="song"><span class="muc-label">Daina</span><span class="muc-val">—</span></div>
            <div class="muc-score-box">
              <div class="muc-verdict">0 taškų</div>
              <div class="muc-adjust">
                <button class="adj-btn" data-act="setAward" data-arg="${t}:0">0</button>
                <button class="adj-btn" data-act="setAward" data-arg="${t}:0.5">+0.5</button>
                <button class="adj-btn" data-act="setAward" data-arg="${t}:1">+1</button>
                <kbd>${i + 1}</kbd>
              </div>
            </div>
          </div>`;
        }).join("")}
      </div>
      <div class="mu-correct"><span class="mcr-label">🎵 Teisingas atsakymas</span><span class="mcr-text"></span></div>
    </div>
    ${teamStatusHTML(g)}
  </section>`);
  el.querySelector(".timer-slot").appendChild(ring.el);
  el.querySelector(".eq-slot").appendChild(eq.el);
  ring.idle(R.timeLimit);
  const vinyl = el.querySelector(".vinyl-wrap");
  const playBtn = el.querySelector(".play-btn");

  return {
    el,
    destroy() { stopClip(); },
    frame(g) {
      if (g.state === "QUESTION") {
        if (g.timer?.deadline) ring.update(g.timer.deadline - now(), g.timer.duration * 1000);
        else ring.idle(R.timeLimit);
      }
      eq.draw(analyserData());
      vinyl.classList.toggle("spinning", !!isClipPlaying());
    },
    update(g) {
      const qid = g.questionId;
      const revealed = g.state === "REVEAL";
      el.classList.toggle("revealed", revealed);
      playBtn.innerHTML = g.timer || revealed ? "↻ Groti iš naujo" : "▶ Paleisti iškarpą";
      if (revealed) {
        ring.finish();
        const rv = g.reveal || {};
        el.querySelector(".mcr-text").textContent = `${rv.artist || ""} – „${rv.song || ""}“`;
        TEAM_IDS.forEach((t) => {
          const card = el.querySelector(`.mu-card[data-team="${t}"]`);
          const a = g.answers?.[t]?.qid === qid ? g.answers[t] : null;
          const bd = rv.breakdown?.[t] || gradeMusicAnswer(a, rv);
          const pts = ptsOf(g.awards?.[qid]?.[t]);
          ["artist", "song"].forEach((f) => {
            const field = card.querySelector(`.muc-field[data-f="${f}"]`);
            const val = a?.[f]?.trim();
            const ok = f === "artist" ? !!bd.artistOk : !!bd.songOk;
            field.querySelector(".muc-val").textContent = val || "—";
            field.classList.toggle("empty", !val);
            field.classList.toggle("match", ok);
            field.classList.toggle("miss", !!val && !ok);
          });
          card.classList.toggle("no-answer", !a);
          card.classList.toggle("awarded", pts >= 1);
          card.classList.toggle("half-awarded", pts > 0 && pts < 1);
          const verdict = card.querySelector(".muc-verdict");
          verdict.textContent = pts >= 1 ? "✓ +1 taškas" : pts > 0 ? `✓ +${fmtPts(pts)} taško` : "✗ 0 taškų";
          $$(".adj-btn", card).forEach((b) => {
            const bp = Number(b.dataset.arg.split(":")[1]);
            b.classList.toggle("sel", bp === pts);
          });
        });
      } else {
        setTeamStatus(el, (t) => answeredNow(g, t)
          ? { cls: "done", text: "Išsiuntė ✓" }
          : { cls: "wait", text: isOnline(g, t) ? "Rašo…" : "Neprisijungę" });
      }
    }
  };
}

// ---------------------------------------------------------------------
//  EKRANAS: TARPINĖ LENTELĖ
// ---------------------------------------------------------------------
function countUp(node, from, to, ms) {
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    const val = k < 1 ? Math.round((from + (to - from) * e) * 2) / 2 : to;
    node.textContent = fmtPts(val);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function viewLeaderboard(g) {
  const scores = computeScores(g);
  const prev = computeScores(g, g.round);
  const ranked = rankTeams(g);
  const total = QUIZ.rounds.reduce((s, r) => s + r.questions.length, 0);
  const scale = Math.max(4, Math.min(total, Math.max(...Object.values(scores)) + 1));
  const pct = (v) => Math.max(0, Math.min(100, (v / scale) * 100));

  const el = h(`<section class="screen lb-screen">
    <h1 class="lb-title">Rezultatai po <span>${g.round + 1}</span> turo</h1>
    <div class="lb-bars">
      ${ranked.map((r) => {
        const tm = teamOf(g, r.t);
        const gain = Math.round((scores[r.t] - prev[r.t]) * 10) / 10;
        return `<div class="lb-col place-${r.place}" data-team="${r.t}" style="--team:${tm.color}">
          <div class="lb-track">
            <div class="lb-bar" style="height:${pct(prev[r.t])}%">
              <div class="lb-top"><span class="lb-score">${fmtPts(prev[r.t])}</span>${gain > 0 ? `<span class="lb-gain">+${fmtPts(gain)}</span>` : ""}</div>
            </div>
          </div>
          <div class="lb-team">
            <span class="lb-rank">${r.place}</span>
            <span class="lb-icon">${iconSvg(tm.icon)}</span>
            <span class="lb-name">${esc(tm.name)}</span>
          </div>
        </div>`;
      }).join("")}
    </div>
  </section>`);

  const timers = [];
  return {
    el,
    mount() {
      sfx.drumroll(1.0);
      ranked.slice().reverse().forEach((r, i) => {
        timers.push(setTimeout(() => {
          const col = el.querySelector(`.lb-col[data-team="${r.t}"]`);
          col.querySelector(".lb-bar").style.height = `${pct(scores[r.t])}%`;
          col.classList.add("rising");
          countUp(col.querySelector(".lb-score"), prev[r.t], scores[r.t], 1400);
          sfx.rise(1.2);
          timers.push(setTimeout(() => { col.classList.add("risen"); sfx.pop(); }, 1450));
        }, 900 + i * 650));
      });
    },
    destroy() { timers.forEach(clearTimeout); }
  };
}

// ---------------------------------------------------------------------
//  EKRANAS: FINALAS (podiumas)
// ---------------------------------------------------------------------
function viewFinal(g) {
  const ranked = rankTeams(g);
  const order = [ranked[1], ranked[0], ranked[2]].filter(Boolean);
  const el = h(`<section class="screen final-screen">
    <h1 class="final-title">${iconSvg("crown")} <span>Nugalėtojai!</span></h1>
    <div class="podium">
      ${order.map((r) => {
        const tm = teamOf(g, r.t);
        const pos = ranked.indexOf(r) + 1;
        return `<div class="podium-col pos-${pos}" style="--team:${tm.color}">
          <div class="pc-info">
            ${pos === 1 ? `<div class="pc-crown">${iconSvg("crown")}</div>` : ""}
            <div class="pc-icon">${iconSvg(tm.icon)}</div>
            <div class="pc-name">${esc(tm.name)}</div>
            <div class="pc-score">${fmtPts(r.score)} <small>tšk.</small></div>
            <div class="pc-members">${(tm.members || []).map(esc).join(" · ")}</div>
          </div>
          <div class="pc-block"><span class="pc-place">${r.place}</span></div>
        </div>`;
      }).join("")}
    </div>
    <div class="final-actions">${cbtn("restart", "↺ Žaisti iš naujo", { cls: "primary big" })}</div>
  </section>`);
  const timers = [];
  return {
    el,
    mount() {
      sfx.drumroll(2.3);
      timers.push(setTimeout(() => {
        sfx.fanfare();
        const winners = ranked.filter((r) => r.place === 1).map((r) => teamOf(g, r.t).color);
        confetti({ duration: 7000, count: 320, colors: [...winners, ...winners, "#c92a35", "#1e7a44", "#e6a117"] });
      }, 2500));
      timers.push(setTimeout(() => confetti({ duration: 4000, count: 160 }), 6500));
    },
    destroy() { timers.forEach(clearTimeout); }
  };
}
