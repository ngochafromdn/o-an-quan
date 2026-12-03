// "How to play": animated, step-by-step tutorial played on the real board.
// Positions and event traces come from the Python engine (/api/tutorial), so
// every demo follows exactly the same rules as the game.
import { api } from "./api.js";
import { el } from "./art.js";
import { BoardView, pitCenter } from "./board.js";

// Thrown by wait() when the animation it belongs to has been superseded
// (Replay, Back, Next, a dot, Skip, or leaving the screen).
const CANCELLED = Symbol("tutorial-animation-cancelled");

const COPY = {
  board: {
    title: "Meet the board",
    body: "You sit at the bottom. The 5 pits in the bottom row are yours, and the top row belongs to the bot. The big pit at each end is a Quan, holding a gold ingot.",
    points: ["Small gold nugget = 1 point", "Gold ingot in a Quan = 10 points", "Goal: be the first to reach 40 points"],
  },
  sow: {
    title: "Pick a pit, then a direction",
    body: "On your turn, click one of your pits that has nuggets, then click an arrow. The hand picks up every nugget in that pit and drops them one at a time into the next pits, Quans included.",
    points: ["Left arrow: sow to the left", "Right arrow: sow to the right"],
  },
  continue: {
    title: "Keep going",
    body: "When the last nugget lands, look at the next pit. If it has nuggets, the hand picks them all up and keeps sowing in the same direction.",
    points: ["This can happen several times in one turn"],
  },
  capture: {
    title: "Capture!",
    body: "When the last nugget lands, if the next pit is empty and the one after it has nuggets, you capture those nuggets. If the pattern repeats (empty, then full), you capture again.",
    points: ["You can capture from the bot's pits too", "Captured nuggets go to your score"],
  },
  quan: {
    title: "Capture a Quan",
    body: "The same pattern works on a Quan: an empty pit, then the Quan. You win its gold ingot (10 points) plus any nuggets inside.",
    points: ["Quans are the biggest prize on the board"],
  },
  stop: {
    title: "When your turn ends",
    body: "Your turn ends when the next pit is a Quan, or when the next two pits are both empty. Then it's the bot's turn.",
    points: ["Next pit is a Quan: turn over", "Two empty pits ahead: turn over"],
  },
  reseed: {
    title: "Empty row, and how to win",
    body: "If your row is empty when your turn starts, you pay 5 points to put one nugget back in each of your pits.",
    points: ["First to 40 points wins", "If both Quans are captured, each player collects the nuggets on their own side and the higher score wins"],
  },
};

export class Tutorial {
  constructor({ sound }) {
    this.sound = sound;
    this.steps = null;
    this.index = 0;
    this.token = 0;
    this.onDone = null;
    this.onBack = null;
    const q = (s) => document.querySelector(s);
    this.$ = { count: q("#tut-count"), title: q("#tut-title"), body: q("#tut-body"), points: q("#tut-points"),
      caption: q("#tut-caption"), dots: q("#tut-dots"), back: q("#tut-back"), next: q("#tut-next") };
    this.board = new BoardView(q("#tut-board"), {});
    // On step 1, Back leaves the tutorial (without marking it as seen).
    this.$.back.onclick = () => (this.index === 0 ? this.exit() : this.go(this.index - 1));
    this.$.next.onclick = () => (this.index === this.steps.length - 1 ? this.finish() : this.go(this.index + 1));
    q("#tut-skip").onclick = () => this.finish();
    q("#tut-replay").onclick = () => this.go(this.index);
  }

  // onDone: where "Skip" / "Let's play!" goes. onBack: where Back on step 1 goes.
  async open(onDone, onBack = onDone) {
    this.onDone = onDone;
    this.onBack = onBack;
    if (!this.steps) {
      try { this.steps = await api.tutorial(); } catch (e) { this.steps = []; }
    }
    this.$.dots.innerHTML = this.steps.map((_, i) => `<button aria-label="Step ${i + 1}" data-i="${i}"></button>`).join("");
    this.$.dots.querySelectorAll("button").forEach((b) => (b.onclick = () => this.go(+b.dataset.i)));
    this.go(0);
  }

  stop() { this.token++; }

  finish() {
    this.stop();
    try { localStorage.setItem("oaq-tutorial-seen", "1"); } catch { /* storage blocked */ }
    this.onDone?.();
  }

  exit() {
    this.stop();
    this.onBack?.();
  }

  static seen() {
    try { return localStorage.getItem("oaq-tutorial-seen") === "1"; } catch { return false; }
  }

  go(i) {
    if (!this.steps.length) return;
    this.index = Math.max(0, Math.min(i, this.steps.length - 1));
    const step = this.steps[this.index], c = COPY[step.id];
    this.$.count.textContent = `Step ${this.index + 1} of ${this.steps.length}`;
    this.$.title.textContent = c.title;
    this.$.body.textContent = c.body;
    this.$.points.innerHTML = c.points.map((p) => `<li>${p}</li>`).join("");
    this.$.back.textContent = this.index === 0 ? "← Exit" : "← Back";
    this.$.next.textContent = this.index === this.steps.length - 1 ? "Let's play!" : "Next";
    this.$.dots.querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", k === this.index));
    this.play(step, ++this.token);
  }

  // ------------------------------------------------------------ animation
  caption(html) { this.$.caption.innerHTML = html; }

  async play(step, token) {
    try {
      await this.animate(step, token);
    } catch (e) {
      if (e !== CANCELLED) throw e; // a newer animation took over: stop quietly
    }
  }

  async animate(step, token) {
    const B = this.board;
    const alive = () => token === this.token;
    // Every pause re-checks the token, so an old animation can never touch the
    // board again after Replay/Back/Next reset it (this was the replay bug).
    const wait = (ms) => new Promise((resolve, reject) =>
      setTimeout(() => (alive() ? resolve() : reject(CANCELLED)), ms));
    while (alive()) {
      B.hideHand();
      B.select(null);
      B.setSelectable([]);
      B.setState(step.board.stones, step.board.ingots);
      this.score = { ...step.scores };
      if (!step.move) { await this.tourBoard(alive, wait); continue; }

      const dir = step.move[0], pit = +step.move[1];
      const ring = step.actor === "you" ? pit : 6 + pit;
      if (step.actor === "you") {
        this.caption("Your turn: pick one of <b>your</b> pits");
        B.setSelectable([1, 2, 3, 4, 5].filter((n) => step.board.stones[n] > 0));
        await wait(1500);
        B.setSelectable([]);
        B.select(ring);
        this.sound.select();
        this.caption(`Pit ${pit} selected: now choose an arrow`);
        await wait(1300);
        B.showChoice(ring, dir);
        this.sound.click();
        this.caption(dir === "L" ? "Left arrow: sow to the <b>left</b>" : "Right arrow: sow to the <b>right</b>");
        await wait(1100);
      } else {
        this.caption("The bot takes its turn…");
        await wait(1200);
      }
      B.select(null);

      const d = dir === "L" ? -1 : 1;
      let pickups = 0, captures = 0, inHand = 0;
      for (const ev of step.events) {
        if (!alive()) return;
        switch (ev.type) {
          case "pickup": {
            pickups++;
            B.moveHand(ev.pos, B.stones[ev.pos]);
            this.sound.rustle(0.7, 0.26);
            this.caption(pickups === 1
              ? (step.actor === "you" ? `Pick up all <b>${ev.count}</b> nuggets` : `The bot picks up ${ev.count}`)
              : step.actor === "you"
                ? `Next pit has nuggets: pick up all <b>${ev.count}</b> and keep going!`
                : "The bot keeps going…");
            await wait(pickups === 1 ? 700 : 1300);
            this.sound.pickup(ev.count);
            B.stones[ev.pos] = 0; B.renderPit(ev.pos);
            inHand = ev.count; B.setHandCount(inHand);
            await wait(500);
            break;
          }
          case "drop": {
            B.moveHand(ev.pos, inHand);
            this.sound.rustle(0.45, 0.18);
            await wait(420);
            this.sound.drop();
            B.stones[ev.pos] += 1; B.renderPit(ev.pos, true);
            inHand -= 1; B.setHandCount(inHand);
            if (step.actor === "you") this.caption(`Drop one nugget in each pit: <b>${inHand}</b> left`);
            await wait(180);
            break;
          }
          case "capture": {
            captures++;
            const gap = (ev.pos - d + 12) % 12;
            B.moveHand(gap, 0);
            B.flash(gap);
            this.caption(captures === 1 ? "The next pit is <b>empty</b>…" : "Empty again…");
            await wait(1100);
            B.moveHand(ev.pos, 0);
            B.flash(ev.pos);
            this.caption(ev.ingot
              ? `…and the one after is a <b>Quan</b>: capture it! <b>+${ev.points}</b>`
              : `…and the one after has nuggets: capture! <b>+${ev.points}</b>`);
            await wait(700);
            this.sound.capture(ev.points, ev.ingot);
            if (ev.pos === 0) B.ingots[0] = false;
            if (ev.pos === 6) B.ingots[1] = false;
            B.stones[ev.pos] = 0; B.renderPit(ev.pos);
            this.floatText(ev.pos, `+${ev.points}`);
            await wait(1300);
            break;
          }
          case "stop": {
            if (ev.pos != null) { B.moveHand(ev.pos, 0); B.flash(ev.pos); }
            const whose = step.actor === "you" ? "your" : "the bot's";
            this.caption(ev.reason === "quan"
              ? `The next pit is a <b>Quan</b>: ${whose} turn is over`
              : `The next <b>two</b> pits are empty: ${whose} turn is over`);
            await wait(1900);
            break;
          }
          case "reseed": {
            B.hideHand();
            const mine = ev.player === 0, base = mine ? 0 : 6;
            this.caption(mine
              ? `Your row is empty! Pay <b>${ev.cost} points</b> to put one nugget in each of your pits`
              : `The bot's row is empty: it pays <b>${ev.cost} points</b> to refill its pits`);
            await wait(1400);
            this.sound.reseed();
            this.floatText(base + 3, `−${ev.cost}`, true);
            for (let n = 1; n <= 5; n++) {
              B.stones[base + n] = 1; B.renderPit(base + n, true); this.sound.drop();
              await wait(220);
            }
            await wait(1200);
            break;
          }
        }
      }
      B.hideHand();
      await wait(2200);
    }
  }

  async tourBoard(alive, wait) {
    const B = this.board;
    const tour = [
      [[1, 2, 3, 4, 5], "These <b>5 pits</b> at the bottom are <b>yours</b>"],
      [[7, 8, 9, 10, 11], "The top row belongs to the <b>bot</b>"],
      [[0, 6], "The big pits are the <b>Quans</b>: each holds a gold ingot worth <b>10</b>"],
      [[], "Each small gold nugget is worth <b>1</b> point. First to <b>40</b> wins!"],
    ];
    for (const [pits, text] of tour) {
      if (!alive()) return;
      B.setSelectable(pits);
      this.caption(text);
      await wait(2600);
    }
    B.setSelectable([]);
  }

  floatText(pos, text, bad = false) {
    const { x, y } = pitCenter(pos);
    const t = el("text", { x, y: y - 20, "text-anchor": "middle", class: "float-pts" + (bad ? " bad" : "") }, this.board.svg);
    t.textContent = text;
    setTimeout(() => t.remove(), 1600);
  }
}
