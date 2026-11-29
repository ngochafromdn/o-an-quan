// SVG board view. Pure presentation: it draws whatever {stones, ingots} it is
// given and reports clicks. It never decides rules (the backend does).
import { el } from "./art.js";

const W = 1100, H = 480;
const CY = 240;                       // board vertical centre
const ROW_Y = { top: 170, bottom: 310 };
const COL_X = [310, 430, 550, 670, 790];
const PIT_RX = 52, PIT_RY = 60;
const QUAN_X = { 0: 182, 6: 918 };

// ring index -> centre point
export function pitCenter(i) {
  if (i === 0 || i === 6) return { x: QUAN_X[i], y: CY };
  if (i <= 5) return { x: COL_X[i - 1], y: ROW_Y.bottom };
  return { x: COL_X[11 - i], y: ROW_Y.top };      // 7 -> 790 ... 11 -> 310
}

// deterministic pseudo-random in [0,1)
function hash(a, b) {
  let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Golden-angle spiral so piles grow outward naturally as stones are dropped.
function stoneSlot(pit, k, quan) {
  const golden = 2.39996;
  const spread = quan ? 8 : 7.4;
  const r = spread * Math.sqrt(k + 0.6) + hash(pit, k) * 3;
  const a = k * golden + pit * 1.3;
  const sx = quan ? 0.62 : 0.86, sy = quan ? 1.45 : 1.1;
  return {
    dx: Math.cos(a) * r * sx,
    dy: Math.sin(a) * r * sy + (quan ? 38 : 0),
    rot: Math.floor(hash(k, pit) * 360),
    s: 0.9 + hash(pit * 7, k) * 0.25,
  };
}

const MAX_DRAWN = { dan: 28, quan: 22 };

export class BoardView {
  constructor(svg, { onPit, onArrow }) {
    this.svg = svg;
    this.onPit = onPit;
    this.onArrow = onArrow;
    this.stones = new Array(12).fill(0);
    this.ingots = [true, true];
    this.selectable = new Set();
    this.build();
  }

  build() {
    const s = this.svg;
    s.setAttribute("viewBox", `0 0 ${W} ${H}`);
    s.innerHTML = "";
    const outer = (r, top) =>
      `M250 ${top} H850 A${r} ${r} 0 0 1 850 ${2 * CY - top} H250 A${r} ${r} 0 0 1 250 ${top} Z`;

    // board body
    el("ellipse", { cx: 550, cy: 410, rx: 470, ry: 34, fill: "#000", opacity: 0.35, filter: "url(#f-shadow)" }, s);
    el("path", { d: outer(165, 75), fill: "url(#g-gold-rim)", filter: "url(#f-shadow)" }, s);
    el("path", { d: outer(156, 84), fill: "url(#g-board)" }, s);
    el("path", { d: outer(156, 84), fill: "url(#g-board-sheen)" }, s);
    el("path", { d: outer(143, 97), fill: "none", stroke: "#f6d77a", "stroke-width": 1.5, "stroke-dasharray": "2 6", opacity: 0.7 }, s);
    // centre divider line & corner ornaments
    el("line", { x1: 262, y1: CY, x2: 838, y2: CY, stroke: "#f6d77a", "stroke-width": 1.2, opacity: 0.35 }, s);
    for (const x of [550]) {
      el("path", { d: `M${x - 14} ${CY} L${x} ${CY - 9} L${x + 14} ${CY} L${x} ${CY + 9}Z`, fill: "#f6d77a", opacity: 0.6 }, s);
    }

    this.pitG = [];
    this.contentG = [];
    this.glowG = [];
    for (let i = 0; i < 12; i++) {
      const { x, y } = pitCenter(i);
      const g = el("g", { class: "pit", "data-pit": i }, s);
      const glow = el("ellipse", { cx: x, cy: y, rx: PIT_RX + 16, ry: PIT_RY + 16, fill: "url(#g-pit-glow)", class: "pit-glow" }, g);
      if (i === 0 || i === 6) {
        const dir = i === 0 ? 0 : 1; // arc bulges outward
        const fx = i === 0 ? 246 : 854;
        el("path", {
          d: `M${fx} ${CY - 128} A128 128 0 0 ${dir} ${fx} ${CY + 128} Z`,
          fill: "url(#g-pit)", stroke: "url(#g-gold-rim)", "stroke-width": 3, filter: "url(#f-inset)",
        }, g);
        glow.setAttribute("cx", i === 0 ? 200 : 900);
        glow.setAttribute("rx", 80); glow.setAttribute("ry", 140);
      } else {
        el("ellipse", { cx: x, cy: y, rx: PIT_RX, ry: PIT_RY, fill: "url(#g-pit)", stroke: "url(#g-gold-rim)", "stroke-width": 2.5, filter: "url(#f-inset)" }, g);
        el("ellipse", { cx: x, cy: y + 4, rx: PIT_RX - 6, ry: PIT_RY - 6, fill: "none", stroke: "#000", "stroke-opacity": 0.25, "stroke-width": 1 }, g);
      }
      const c = el("g", { class: "pit-content" }, g);
      el("ellipse", { cx: x, cy: y, rx: PIT_RX + 6, ry: PIT_RY + 6, fill: "transparent", class: "hit" }, g)
        .addEventListener("click", () => this.onPit?.(i));
      if (i === 0 || i === 6) g.lastChild.setAttribute("rx", 70), g.lastChild.setAttribute("ry", 125),
        g.lastChild.setAttribute("cx", i === 0 ? 195 : 905);
      this.pitG.push(g);
      this.contentG.push(c);
      this.glowG.push(glow);
    }

    // count badges (#) and pit numbers, as in the sketch
    this.badges = [];
    for (let i = 0; i < 12; i++) {
      const { x } = pitCenter(i);
      let bx = x, by;
      if (i === 0) { bx = 46; by = CY; }
      else if (i === 6) { bx = W - 46; by = CY; }
      else by = i <= 5 ? 430 : 48;
      const g = el("g", { class: "badge" + (i === 0 || i === 6 ? " quan" : "") }, s);
      el("rect", { x: bx - 26, y: by - 18, width: 52, height: 36, rx: 18 }, g);
      const t = el("text", { x: bx, y: by + 7, "text-anchor": "middle" }, g);
      this.badges.push(t);
      if (i !== 0 && i !== 6) {
        const n = i <= 5 ? i : i - 6;
        el("text", { x: bx, y: i <= 5 ? 468 : 18, "text-anchor": "middle", class: "pit-num" }, s).textContent = n;
      }
    }
    el("text", { x: 46, y: CY + 40, "text-anchor": "middle", class: "pit-num" }, s).textContent = "Quan";
    el("text", { x: W - 46, y: CY + 40, "text-anchor": "middle", class: "pit-num" }, s).textContent = "Quan";

    // arrow picker
    this.arrows = el("g", { class: "arrows hidden" }, s);
    el("rect", { x: -70, y: -26, width: 140, height: 52, rx: 26, class: "arrow-pill" }, this.arrows);
    const mk = (dir, x) => {
      const g = el("g", { class: `arrow arrow-${dir}`, transform: `translate(${x} 0)` }, this.arrows);
      el("use", { href: `#arrow-${dir.toLowerCase()}`, x: -30, y: -18, width: 60, height: 36 }, g);
      el("rect", { x: -32, y: -22, width: 64, height: 44, fill: "transparent" }, g)
        .addEventListener("click", (e) => { e.stopPropagation(); this.onArrow?.(dir); });
    };
    mk("L", -33); mk("R", 33);

    // hand (above everything)
    this.hand = el("g", { class: "hand hidden" }, s);
    const HS = 0.7;
    el("use", { href: "#hand", x: -78 * HS, y: -196 * HS, width: 170 * HS, height: 210 * HS }, this.hand);
    const hb = el("g", { class: "hand-count", transform: "translate(42 -118)" }, this.hand);
    el("circle", { r: 17 }, hb);
    this.handText = el("text", { y: 6, "text-anchor": "middle" }, hb);
  }

  // ---------------------------------------------------------------- render
  setState(stones, ingots) {
    this.stones = [...stones];
    this.ingots = [...ingots];
    for (let i = 0; i < 12; i++) this.renderPit(i);
  }

  hasIngot(i) { return (i === 0 && this.ingots[0]) || (i === 6 && this.ingots[1]); }
  value(i) { return this.stones[i] + (this.hasIngot(i) ? 10 : 0); }

  renderPit(i, popLast = false) {
    const g = this.contentG[i];
    g.innerHTML = "";
    const { x, y } = pitCenter(i);
    const quan = i === 0 || i === 6;
    if (quan && this.hasIngot(i)) {
      const iw = 118, ih = 77;
      el("use", { href: "#ingot", x: x - iw / 2, y: y - 70, width: iw, height: ih, filter: "url(#f-soft)", class: "ingot" }, g);
    }
    const n = Math.min(this.stones[i], quan ? MAX_DRAWN.quan : MAX_DRAWN.dan);
    for (let k = 0; k < n; k++) {
      const p = stoneSlot(i, k, quan && this.hasIngot(i));
      const size = 31 * p.s;
      const wrap = el("g", { transform: `translate(${x + p.dx} ${y + p.dy}) rotate(${p.rot})` }, g);
      const u = el("use", {
        href: "#nugget", x: -size / 2, y: -size / 2, width: size, height: size * 0.92, filter: "url(#f-soft)",
      }, wrap);
      if (popLast && k === n - 1) u.classList.add("pop");
    }
    const v = this.value(i);
    this.badges[i].textContent = v;
    this.badges[i].parentNode.classList.toggle("zero", v === 0);
  }

  // ---------------------------------------------------------------- interaction
  setSelectable(indices) {
    this.selectable = new Set(indices);
    this.pitG.forEach((g, i) => g.classList.toggle("selectable", this.selectable.has(i)));
  }

  select(i) {
    this.pitG.forEach((g, k) => g.classList.toggle("selected", k === i));
    if (i == null) { this.arrows.classList.add("hidden"); return; }
    const { x, y } = pitCenter(i);
    this.arrows.setAttribute("transform", `translate(${x} ${y + 4})`);
    this.arrows.classList.remove("hidden", "show-L", "show-R");
  }

  // Show which direction the bot picked (both arrows drawn, chosen one lit).
  showChoice(i, dir) {
    this.select(i);
    this.arrows.classList.add(`show-${dir}`);
  }

  flash(i, cls = "flash") {
    const g = this.pitG[i];
    g.classList.remove(cls);
    void g.getBBox();
    g.classList.add(cls);
    setTimeout(() => g.classList.remove(cls), 900);
  }

  // ---------------------------------------------------------------- hand
  moveHand(i, count) {
    const { x, y } = pitCenter(i);
    const yy = i === 0 || i === 6 ? y + 10 : y - 6;
    this.hand.classList.remove("hidden");
    this.hand.style.transform = `translate(${x}px, ${yy}px)`;
    this.setHandCount(count);
  }
  setHandCount(c) {
    this.handText.textContent = c;
    this.hand.querySelector(".hand-count").style.opacity = c > 0 ? 1 : 0;
  }
  hideHand() { this.hand.classList.add("hidden"); }

  // screen rect of a pit (for flying stones in the HTML overlay)
  pitRect(i) { return this.pitG[i].querySelector(".hit").getBoundingClientRect(); }
}
