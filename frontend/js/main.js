// App controller: screen flow + turn loop + replay of the backend's event trace.
import { api } from "./api.js";
import { DEFS, bamboo, drumStar, el, ingotSVG, nuggetSVG } from "./art.js";
import { BoardView, pitCenter } from "./board.js";
import { SoundEngine } from "./sound.js";

const sound = new SoundEngine();

document.getElementById("defs-host").innerHTML = DEFS;
document.querySelector(".drum-host").innerHTML = drumStar();
document.querySelector(".bamboo-host").innerHTML = bamboo();

const $ = (s) => document.querySelector(s);
const LEVELS = {
  1: { bot: "Random", blurb: "Picks any legal move uniformly at random (a mixed strategy)." },
  2: { bot: "Greedy", blurb: "Best response for this turn only: grabs the most points now." },
  3: { bot: "Minimax", blurb: "Backward induction 6 moves deep: plans for your best reply." },
};
api.levels().then((l) => Object.entries(l).forEach(([k, v]) => Object.assign(LEVELS[k], v))).catch(() => {});

// ------------------------------------------------------------------ sound
// Browsers only allow audio after a user gesture: start on the first one.
document.addEventListener("pointerdown", () => { sound.ensure(); sound.startMusic(); }, { once: true });
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b && !b.closest(".sound-ctl")) sound.click();
});
function paintSoundButtons() {
  $("#tog-music").setAttribute("aria-pressed", sound.musicOn);
  $("#tog-sfx").setAttribute("aria-pressed", sound.sfxOn);
}
$("#tog-music").onclick = () => { sound.ensure(); sound.toggleMusic(); paintSoundButtons(); };
$("#tog-sfx").onclick = () => { sound.ensure(); if (sound.toggleSfx()) sound.select(); paintSoundButtons(); };
paintSoundButtons();

// ------------------------------------------------------------------ screens
function show(name) {
  document.body.dataset.screen = name;
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === `screen-${name}`));
  $("#overlay").classList.add("hidden");
}
document.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => {
  if (b.dataset.go === "quit" || b.dataset.go === "start") endSession();
  show(b.dataset.go);
}));

let pendingLevel = 1;
document.querySelectorAll("[data-level]").forEach((b) => b.addEventListener("click", () => {
  pendingLevel = +b.dataset.level;
  const L = LEVELS[pendingLevel];
  $("#order-level").textContent = `Level ${pendingLevel}`;
  $("#order-bot").textContent = `${L.bot} bot`;
  $("#order-blurb").textContent = L.blurb;
  show("order");
}));
$("#go-first").onclick = () => startGame(pendingLevel, true);
$("#go-second").onclick = () => startGame(pendingLevel, false);
$("#quit-game").onclick = () => { endSession(); show("start"); };
$("#again").onclick = () => { endSession(); show("start"); };
$("#over-quit").onclick = () => { endSession(); show("quit"); };

// small decorative boards / icons
buildMiniBoard($("#mini-board"));
document.querySelectorAll(".ico").forEach((d) => {
  const art = {
    board: `<svg viewBox="0 0 100 60"><rect x="18" y="8" width="64" height="44" rx="6" fill="url(#g-board)" stroke="url(#g-gold-rim)" stroke-width="3"/><path d="M18 8 A22 22 0 0 0 18 52" fill="url(#g-board)" stroke="url(#g-gold-rim)" stroke-width="3"/><path d="M82 8 A22 22 0 0 1 82 52" fill="url(#g-board)" stroke="url(#g-gold-rim)" stroke-width="3"/>${[0,1,2,3,4].map(i=>`<circle cx="${27+i*11.5}" cy="20" r="4.5" fill="url(#g-pit)"/><circle cx="${27+i*11.5}" cy="40" r="4.5" fill="url(#g-pit)"/>`).join("")}</svg>`,
    score: `<div class="pair">${nuggetSVG()}<b>1</b>${ingotSVG()}<b>10</b></div>`,
    arrows: `<svg viewBox="0 0 130 40"><use href="#arrow-l" x="2" y="2" width="60" height="36"/><use href="#arrow-r" x="68" y="2" width="60" height="36"/></svg>`,
    hand: `<svg viewBox="-10 -70 190 290"><use href="#hand" x="0" y="0" width="170" height="210"/></svg>`,
    reseed: `<div class="pair">${nuggetSVG()}${nuggetSVG()}${nuggetSVG()}</div>`,
  }[d.dataset.art];
  d.innerHTML = art || "";
});

// ------------------------------------------------------------------ game state
const board = new BoardView($("#board"), { onPit: onPitClick, onArrow: onArrowClick });
let game = null;          // latest authoritative view from the server
let busy = false;         // true while a request or animation is in flight
let selected = null;      // ring index of the selected pit
let speed = 1;
let shownScores = { you: 0, bot: 0 };

$("#speed").addEventListener("input", (e) => {
  speed = +e.target.value;
  $("#speed-val").textContent = `${speed}×`;
  document.documentElement.style.setProperty("--hand-ms", `${Math.round(260 / speed)}ms`);
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms / speed));

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.add("hidden"), 2600);
}

async function startGame(level, humanFirst) {
  try {
    game = await api.newGame(level, humanFirst);
  } catch (e) {
    toast(`Could not reach the game server: ${e.message}`);
    return;
  }
  $("#hud-level").textContent = `Level ${level}`;
  $("#hud-bot").textContent = LEVELS[level].bot;
  $("#hud-target").textContent = game.target;
  $("#history").innerHTML = "";
  $("#reasoning").innerHTML = `<h3>Bot reasoning</h3><p class="muted">The bot's evaluation of every option appears here after it moves.</p>`;
  board.hideHand();
  board.select(null);
  syncFromServer();
  show("play");
  nextTurn();
}

function endSession() {
  if (game) api.quit(game.id).catch(() => {});
  game = null;
  busy = false;
}

function syncFromServer() {
  board.setState(game.board.stones, game.board.ingots);
  setScores(game.scores.you, game.scores.bot);
  setTurn(game.to_move);
}

function setScores(you, bot) {
  for (const [k, v] of [["you", you], ["bot", bot]]) {
    if (shownScores[k] !== v) bump($(`#score-${k}`), v > shownScores[k] ? "up" : "down");
    $(`#score-${k} output`).textContent = v;
  }
  shownScores = { you, bot };
}

function bump(node, cls) {
  node.classList.remove("up", "down");
  void node.offsetWidth;
  node.classList.add(cls);
}

function setTurn(who) {
  const t = $("#turn-box");
  t.querySelector("output").textContent = who === "you" ? "You" : "Bot";
  t.dataset.who = who;
  $("#score-you").classList.toggle("active", who === "you");
  $("#score-bot").classList.toggle("active", who === "bot");
}

function status(msg) { $("#status").innerHTML = msg; }

// ------------------------------------------------------------------ turn loop
function nextTurn() {
  if (!game) return;
  board.select(null);
  selected = null;
  if (game.over) return gameOver();
  setTurn(game.to_move);
  if (game.to_move === "you") {
    const pits = [...new Set(game.legal_moves.map((m) => +m[1]))]; // human pit n = ring index n
    board.setSelectable(pits);
    status("Your turn. Choose one of your pits");
  } else {
    board.setSelectable([]);
    botTurn();
  }
}

function onPitClick(i) {
  if (busy || !game || game.to_move !== "you" || !board.selectable.has(i)) return;
  selected = selected === i ? null : i;
  board.select(selected);
  sound.select();
  status(selected == null ? "Your turn. Choose one of your pits"
    : `Pit ${i}: <b>L</b> sows clockwise, <b>R</b> counter-clockwise`);
}

async function onArrowClick(dir) {
  if (busy || selected == null) return;
  sound.click();
  busy = true;
  const pit = selected;
  board.setSelectable([]);
  board.select(null);
  try {
    const turn = await api.move(game.id, pit, dir);
    status(`You played <b>${dir}${pit}</b>`);
    await playTurn(turn);
  } catch (e) {
    toast(e.message);
    busy = false;
    nextTurn();
  }
}

async function botTurn() {
  busy = true;
  status(`<span class="thinking">Bot is thinking<i>.</i><i>.</i><i>.</i></span>`);
  await sleep(650);
  if (!game) return;
  try {
    const turn = await api.botMove(game.id);
    const pit = +turn.move[1], dir = turn.move[0];
    const ring = 6 + pit;
    showReasoning(turn.reasoning);
    status(`Bot chose <b>${turn.move}</b>`);
    board.showChoice(ring, dir);
    sound.select();
    await sleep(1000);
    board.select(null);
    await playTurn(turn);
  } catch (e) {
    toast(e.message);
    busy = false;
  }
}

// Replay the event trace produced by the Python engine, then reconcile.
async function playTurn(turn) {
  const actor = turn.actor;
  for (const ev of turn.events) {
    if (!game) return;
    await animateEvent(ev, actor);
  }
  board.hideHand();
  addHistory(turn.game.history);
  game = turn.game;
  syncFromServer();
  busy = false;
  await sleep(250);
  nextTurn();
}

async function animateEvent(ev, actor) {
  const B = board;
  switch (ev.type) {
    case "pickup": {
      B.moveHand(ev.pos, B.stones[ev.pos]);
      sound.rustle(0.7, 0.26);
      await sleep(300);
      sound.pickup(ev.count);
      B.stones[ev.pos] = 0;
      B.renderPit(ev.pos);
      B.setHandCount(ev.count);
      await sleep(180);
      break;
    }
    case "drop": {
      const left = +B.handText.textContent - 1;
      B.moveHand(ev.pos, left + 1);
      sound.rustle(0.45, Math.max(0.12, 0.2 / speed));
      await sleep(280);
      sound.drop();
      B.stones[ev.pos] += 1;
      B.renderPit(ev.pos, true);
      B.setHandCount(left);
      await sleep(70);
      break;
    }
    case "stop":
      if (ev.pos != null) { B.moveHand(ev.pos, 0); await sleep(260); }
      await sleep(200);
      break;
    case "capture": {
      const who = ev.player === 1 ? "bot" : "you";
      B.moveHand(ev.pos, 0);
      sound.rustle(0.6, 0.24);
      await sleep(300);
      B.flash(ev.pos, "flash");
      status(`${who === "you" ? "You" : "Bot"} captured <b>+${ev.points}</b>${ev.ingot ? " (the Quan ingot!)" : ""}`);
      await sleep(350);
      const n = ev.stones;
      if (ev.pos === 0) B.ingots[0] = false;
      if (ev.pos === 6) B.ingots[1] = false;
      B.stones[ev.pos] = 0;
      B.renderPit(ev.pos);
      sound.capture(ev.points, ev.ingot);
      await fly(ev.pos, who, n, ev.ingot);
      setScores(shownScores.you + (who === "you" ? ev.points : 0), shownScores.bot + (who === "bot" ? ev.points : 0));
      await sleep(200);
      break;
    }
    case "sweep": {
      const who = ev.player === 1 ? "bot" : "you";
      B.stones[ev.pos] = 0;
      B.renderPit(ev.pos);
      sound.capture(ev.stones, false);
      await fly(ev.pos, who, ev.stones, false);
      setScores(shownScores.you + (who === "you" ? ev.stones : 0), shownScores.bot + (who === "bot" ? ev.stones : 0));
      break;
    }
    case "reseed": {
      const who = ev.player === 1 ? "bot" : "you";
      B.hideHand();
      sound.reseed();
      status(`${who === "you" ? "Your" : "Bot's"} row is empty: pay ${ev.cost} to reseed`);
      setScores(shownScores.you - (who === "you" ? ev.cost : 0), shownScores.bot - (who === "bot" ? ev.cost : 0));
      for (let n = 1; n <= 5; n++) {
        const i = ev.player === 1 ? 6 + n : n;
        B.stones[i] = 1;
        B.renderPit(i, true);
        sound.drop();
        await sleep(140);
      }
      await sleep(400);
      break;
    }
    case "game_over":
      await sleep(300);
      break;
  }
}

// Fly nuggets (and maybe the ingot) from a pit to a score box.
function fly(pos, who, count, ingot) {
  const layer = $("#fly-layer");
  const from = board.pitRect(pos);
  const to = $(`#score-${who}`).getBoundingClientRect();
  const items = Math.min(count, 10) + (ingot ? 1 : 0);
  if (!items) return Promise.resolve();
  const dur = 750 / speed;
  const jobs = [];
  for (let k = 0; k < items; k++) {
    const isIngot = ingot && k === 0;
    const d = document.createElement("div");
    d.className = "flyer" + (isIngot ? " big" : "");
    d.innerHTML = isIngot ? ingotSVG() : nuggetSVG();
    layer.appendChild(d);
    const sx = from.left + from.width / 2 + (Math.random() - 0.5) * from.width * 0.5;
    const sy = from.top + from.height / 2 + (Math.random() - 0.5) * from.height * 0.4;
    const tx = to.left + to.width / 2, ty = to.top + to.height / 2;
    const mx = (sx + tx) / 2 + (Math.random() - 0.5) * 120, my = Math.min(sy, ty) - 80 - Math.random() * 60;
    const a = d.animate([
      { transform: `translate(${sx}px, ${sy}px) scale(1)`, opacity: 1 },
      { transform: `translate(${mx}px, ${my}px) scale(1.25)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${tx}px, ${ty}px) scale(.5)`, opacity: 0.2 },
    ], { duration: dur, delay: (k * 45) / speed, easing: "cubic-bezier(.45,.05,.4,1)", fill: "forwards" });
    jobs.push(a.finished.then(() => d.remove()));
  }
  return Promise.all(jobs);
}

// ------------------------------------------------------------------ side panel
let historyLen = 0;
function addHistory(history) {
  const ol = $("#history");
  if (history.length < historyLen || ol.children.length === 0) historyLen = 0;
  for (const h of history.slice(historyLen)) {
    const li = document.createElement("li");
    li.className = `h-${h.actor} h-${h.kind}`;
    const sign = h.delta > 0 ? "+" : h.delta < 0 ? "−" : "±";
    const extra = h.ingots ? ` <span class="tag">Quan ×${h.ingots}</span>` : "";
    li.innerHTML = `<span class="who">${h.actor === "you" ? "You" : "Bot"}:</span> <b>${h.move}</b>, <span class="delta">${sign}${Math.abs(h.delta)}</span>${extra}`;
    ol.appendChild(li);
  }
  historyLen = history.length;
  ol.scrollTop = ol.scrollHeight;
}

function showReasoning(r) {
  const box = $("#reasoning");
  const vals = r.options.map((o) => o.value);
  const max = Math.max(...vals), min = Math.min(0, ...vals);
  const span = max - min || 1;
  const rows = [...r.options].sort((a, b) => b.value - a.value).map((o) => {
    const w = Math.max(4, ((o.value - min) / span) * 100);
    const v = Math.abs(o.value) >= 500 ? (o.value > 0 ? "win" : "loss") : (+o.value.toFixed(2)).toString();
    return `<div class="opt${o.move === r.chosen ? " chosen" : ""}"><span class="m">${o.move}</span>
      <span class="bar"><i style="width:${w}%"></i></span><span class="v">${v}</span></div>`;
  }).join("");
  box.innerHTML = `<h3>Bot reasoning</h3><p class="metric">${r.metric}</p><div class="opts">${rows}</div><p class="why">${r.explanation}</p>`;
}

// ------------------------------------------------------------------ game over
function gameOver() {
  board.setSelectable([]);
  status("Game over");
  const w = game.winner;
  $("#over-title").textContent = w === "you" ? "You win!" : w === "bot" ? "You lose" : "It's a draw";
  $("#over-score").innerHTML = `<span>You <b>${game.scores.you}</b></span><span class="sep">·</span><span>Bot <b>${game.scores.bot}</b></span>`;
  $("#over-reason").textContent = {
    target: `${w === "you" ? "You" : "The bot"} reached ${game.target} points first.`,
    quans_captured: "Both Quan are gone, so each side collected its own row.",
    no_stones: "A player's row was empty and they couldn't afford to reseed.",
    turn_limit: "Turn limit reached.",
  }[game.end_reason] || "";
  $("#over-art").innerHTML = w === "you" ? ingotSVG("trophy") : nuggetSVG("trophy sad");
  if (w === "you") sound.win();
  else if (w === "bot") sound.lose();
  else sound.capture(5);
  const card = $("#overlay");
  card.dataset.result = w;
  card.classList.remove("hidden");
  const c = $("#confetti");
  c.innerHTML = "";
  if (w === "you") {
    for (let i = 0; i < 40; i++) {
      const d = document.createElement("div");
      d.className = "drop";
      d.style.left = `${Math.random() * 100}%`;
      d.style.animationDelay = `${Math.random() * 2.5}s`;
      d.style.animationDuration = `${2.8 + Math.random() * 2}s`;
      d.style.setProperty("--s", (0.6 + Math.random() * 0.9).toFixed(2));
      d.innerHTML = Math.random() < 0.12 ? ingotSVG() : nuggetSVG();
      c.appendChild(d);
    }
  }
}

// ------------------------------------------------------------------ start-screen mini board
function buildMiniBoard(svg) {
  svg.setAttribute("viewBox", "-70 -10 400 580");
  const g = el("g", { transform: "rotate(-24 130 280)" }, svg);
  el("path", { d: "M40 120 A90 90 0 0 1 220 120 V440 A90 90 0 0 1 40 440Z", fill: "url(#g-gold-rim)", filter: "url(#f-shadow)" }, g);
  el("path", { d: "M48 120 A82 82 0 0 1 212 120 V440 A82 82 0 0 1 48 440Z", fill: "url(#g-board)" }, g);
  el("path", { d: "M58 112 A72 72 0 0 1 202 112Z", fill: "url(#g-pit)", stroke: "url(#g-gold-rim)", "stroke-width": 2 }, g);
  el("path", { d: "M58 448 A72 72 0 0 0 202 448Z", fill: "url(#g-pit)", stroke: "url(#g-gold-rim)", "stroke-width": 2 }, g);
  el("use", { href: "#ingot", x: 95, y: 58, width: 70, height: 46 }, g);
  el("use", { href: "#ingot", x: 95, y: 458, width: 70, height: 46 }, g);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 2; c++) {
    const cx = c ? 170 : 90, cy = 160 + r * 60;
    el("ellipse", { cx, cy, rx: 30, ry: 25, fill: "url(#g-pit)", stroke: "url(#g-gold-rim)", "stroke-width": 1.6 }, g);
    for (let k = 0; k < 5; k++) {
      const a = k * 2.4 + r + c;
      el("use", { href: "#nugget", x: cx - 8 + Math.cos(a) * 10, y: cy - 8 + Math.sin(a) * 8, width: 16, height: 15 }, g);
    }
  }
}

// expose for debugging in the console
window.__oaq = { board, get game() { return game; }, pitCenter };
