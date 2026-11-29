// Hand-drawn SVG art: gradients, gold nugget, ingot, hand, arrows, bamboo,
// Đông Sơn drum star. Everything is vector so it stays crisp at any size.
// Shared <defs> are injected once; any inline SVG on the page can <use> them.

export const SVGNS = "http://www.w3.org/2000/svg";

export const DEFS = `
<svg id="art-defs" aria-hidden="true" width="0" height="0" style="position:absolute">
 <defs>
  <!-- ===== gold ===== -->
  <radialGradient id="g-gold" cx="35%" cy="28%" r="80%">
    <stop offset="0" stop-color="#fff8d2"/>
    <stop offset=".25" stop-color="#ffe17a"/>
    <stop offset=".6" stop-color="#f1b62c"/>
    <stop offset="1" stop-color="#a86c06"/>
  </radialGradient>
  <linearGradient id="g-gold-lin" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff1b0"/>
    <stop offset=".45" stop-color="#f4c443"/>
    <stop offset="1" stop-color="#b57a0b"/>
  </linearGradient>
  <linearGradient id="g-gold-rim" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#fff0a8"/>
    <stop offset=".3" stop-color="#d9a21b"/>
    <stop offset=".55" stop-color="#ffe28a"/>
    <stop offset=".8" stop-color="#b9800f"/>
    <stop offset="1" stop-color="#f6d77a"/>
  </linearGradient>
  <linearGradient id="g-ingot-base" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffe680"/>
    <stop offset=".35" stop-color="#f7c739"/>
    <stop offset=".75" stop-color="#e09f16"/>
    <stop offset="1" stop-color="#b07208"/>
  </linearGradient>
  <radialGradient id="g-ingot-dome" cx="40%" cy="30%" r="75%">
    <stop offset="0" stop-color="#fffbe0"/>
    <stop offset=".3" stop-color="#ffe46e"/>
    <stop offset="1" stop-color="#d79a12"/>
  </radialGradient>

  <!-- ===== board ===== -->
  <linearGradient id="g-board" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#1f7a57"/>
    <stop offset=".5" stop-color="#145a41"/>
    <stop offset="1" stop-color="#0c3d2c"/>
  </linearGradient>
  <radialGradient id="g-board-sheen" cx="50%" cy="0%" r="90%">
    <stop offset="0" stop-color="#ffffff" stop-opacity=".22"/>
    <stop offset=".6" stop-color="#ffffff" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="g-pit" cx="50%" cy="30%" r="75%">
    <stop offset="0" stop-color="#05170f"/>
    <stop offset=".55" stop-color="#0a2f22"/>
    <stop offset="1" stop-color="#17573f"/>
  </radialGradient>
  <radialGradient id="g-pit-glow" cx="50%" cy="50%" r="60%">
    <stop offset="0" stop-color="#ffe17a" stop-opacity=".55"/>
    <stop offset="1" stop-color="#ffe17a" stop-opacity="0"/>
  </radialGradient>
  <filter id="f-shadow" x="-20%" y="-20%" width="140%" height="160%">
    <feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="#000" flood-opacity=".45"/>
  </filter>
  <filter id="f-soft" x="-30%" y="-30%" width="160%" height="170%">
    <feDropShadow dx="0" dy="2.5" stdDeviation="2" flood-color="#2a1800" flood-opacity=".55"/>
  </filter>
  <filter id="f-inset" x="-10%" y="-10%" width="120%" height="120%">
    <feOffset dy="5"/><feGaussianBlur stdDeviation="5" result="b"/>
    <feComposite in="SourceGraphic" in2="b" operator="out" result="ring"/>
    <feFlood flood-color="#000" flood-opacity=".7"/>
    <feComposite in2="ring" operator="in"/>
    <feComposite in2="SourceGraphic" operator="over"/>
  </filter>

  <!-- ===== skin & sleeve ===== -->
  <linearGradient id="g-skin" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ffe0bd"/>
    <stop offset=".6" stop-color="#f6c08f"/>
    <stop offset="1" stop-color="#e3a172"/>
  </linearGradient>
  <linearGradient id="g-sleeve" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#0d4a34"/>
    <stop offset=".5" stop-color="#1b7a55"/>
    <stop offset="1" stop-color="#0d4a34"/>
  </linearGradient>

  <!-- ===== arrows ===== -->
  <linearGradient id="g-arrow-l" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ff8a6e"/><stop offset="1" stop-color="#d4412c"/>
  </linearGradient>
  <linearGradient id="g-arrow-r" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffc977"/><stop offset="1" stop-color="#ea8e1e"/>
  </linearGradient>

  <!-- ===== bamboo ===== -->
  <linearGradient id="g-bamboo" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#3f8f3a"/>
    <stop offset=".35" stop-color="#9fd86a"/>
    <stop offset=".7" stop-color="#5aa848"/>
    <stop offset="1" stop-color="#2f6e2c"/>
  </linearGradient>
  <linearGradient id="g-leaf" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#8fd468"/><stop offset="1" stop-color="#2f7a33"/>
  </linearGradient>

  <!-- 4-point sparkle -->
  <symbol id="sparkle" viewBox="-10 -10 20 20">
    <path d="M0-10 C1-2 2-1 10 0 C2 1 1 2 0 10 C-1 2-2 1-10 0 C-2-1-1-2 0-10Z" fill="#fff"/>
  </symbol>

  <!-- ===== gold nugget (1 point) ===== -->
  <symbol id="nugget" viewBox="0 0 100 92">
    <g stroke="#7d5104" stroke-width="2.4" stroke-linejoin="round">
      <path d="M16 40 30 15 53 7 76 13 92 33 93 58 80 78 55 87 28 82 10 64Z" fill="url(#g-gold)"/>
      <path d="M30 15 53 7 57 31 36 35Z" fill="#fff0a4" stroke-width="1.4"/>
      <path d="M53 7 76 13 72 34 57 31Z" fill="#ffd95c" stroke-width="1.4"/>
      <path d="M16 40 30 15 36 35 27 52Z" fill="#f8c63c" stroke-width="1.4"/>
      <path d="M36 35 57 31 72 34 75 54 58 65 38 63 27 52Z" fill="#f0b52c" stroke-width="1.4"/>
      <path d="M72 34 76 13 92 33 93 58 75 54Z" fill="#dba01d" stroke-width="1.4"/>
      <path d="M10 64 27 52 38 63 28 82Z" fill="#c9890f" stroke-width="1.4"/>
      <path d="M38 63 58 65 55 87 28 82Z" fill="#b97b0b" stroke-width="1.4"/>
      <path d="M58 65 75 54 93 58 80 78 55 87Z" fill="#a66c08" stroke-width="1.4"/>
    </g>
    <use href="#sparkle" x="30" y="14" width="18" height="18"/>
    <use href="#sparkle" x="66" y="40" width="9" height="9" opacity=".8"/>
  </symbol>

  <!-- ===== gold ingot / Quan (10 points) ===== -->
  <symbol id="ingot" viewBox="0 0 200 130">
    <ellipse cx="100" cy="118" rx="80" ry="9" fill="#000" opacity=".25"/>
    <g stroke="#8a5a05" stroke-width="3" stroke-linejoin="round">
      <path d="M8 46 C30 34 46 46 58 58 L142 58 C154 46 170 34 192 46
               C190 86 160 112 122 114 L78 114 C40 112 10 86 8 46Z" fill="url(#g-ingot-base)"/>
      <path d="M52 62 C52 12 148 12 148 62 C120 70 80 70 52 62Z" fill="url(#g-ingot-dome)"/>
    </g>
    <path d="M22 50 C36 46 46 52 54 62" stroke="#fff6c8" stroke-width="5" fill="none" stroke-linecap="round" opacity=".9"/>
    <path d="M150 62 C158 52 168 46 180 50" stroke="#fff6c8" stroke-width="4" fill="none" stroke-linecap="round" opacity=".6"/>
    <path d="M30 78 C50 100 80 104 100 104" stroke="#fff3b3" stroke-width="4" fill="none" stroke-linecap="round" opacity=".55"/>
    <ellipse cx="82" cy="32" rx="16" ry="9" fill="#fff" opacity=".7" transform="rotate(-18 82 32)"/>
    <use href="#sparkle" x="26" y="20" width="24" height="24"/>
    <use href="#sparkle" x="160" y="68" width="20" height="20"/>
    <use href="#sparkle" x="120" y="22" width="12" height="12" opacity=".8"/>
  </symbol>

  <!-- ===== pinching hand, fingertips at (78,196) ===== -->
  <linearGradient id="g-hand-fade" gradientUnits="userSpaceOnUse" x1="0" y1="-150" x2="0" y2="-40">
    <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/>
  </linearGradient>
  <mask id="m-hand-fade" maskUnits="userSpaceOnUse" x="-60" y="-260" width="300" height="500">
    <rect x="-60" y="-260" width="300" height="500" fill="url(#g-hand-fade)"/>
  </mask>
  <symbol id="hand" viewBox="0 0 170 210" overflow="visible">
    <g mask="url(#m-hand-fade)" stroke="#a8643a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">
      <path d="M58 -170 L122 -170 L126 58 L54 58Z" fill="url(#g-skin)"/>
      <path d="M40 -230 L140 -230 L134 4 C112 16 68 16 46 4Z" fill="url(#g-sleeve)" stroke="#06261a"/>
      <path d="M76 -230 L72 2" stroke="#2a9a6c" stroke-width="3" fill="none" opacity=".6"/>
      <path d="M46 -8 C68 4 112 4 134 -8 L134 8 C112 20 68 20 46 8Z" fill="url(#g-gold-lin)" stroke="#8a5a05" stroke-width="1.5"/>
      <path d="M48 56 C36 92 40 128 60 148 C78 164 112 164 128 146 C144 126 142 88 128 54Z" fill="url(#g-skin)"/>
      <path d="M126 104 C140 112 140 132 126 138 C116 142 108 134 110 122Z" fill="url(#g-skin)"/>
      <path d="M118 126 C130 136 128 154 114 158 C102 160 96 150 100 140Z" fill="url(#g-skin)"/>
      <path d="M102 140 C112 152 108 170 94 170 C84 170 80 160 86 150Z" fill="url(#g-skin)"/>
      <path d="M62 120 C56 150 62 176 72 194 C77 202 90 200 90 190 C86 168 86 146 90 128Z" fill="url(#g-skin)"/>
      <path d="M48 92 C30 120 40 160 66 186 C72 194 84 190 80 180 C66 158 62 132 68 106Z" fill="url(#g-skin)"/>
    </g>
    <path d="M70 70 C62 90 62 110 70 124" stroke="#fff" stroke-width="5" opacity=".35" fill="none" stroke-linecap="round"/>
  </symbol>

  <!-- ===== arrows ===== -->
  <symbol id="arrow-r" viewBox="0 0 120 72">
    <path d="M6 22 H62 V6 L114 36 L62 66 V50 H6Z" fill="url(#g-arrow-r)" stroke="#3a2412" stroke-width="5" stroke-linejoin="round"/>
    <path d="M12 27 H66 V16 L98 34" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  </symbol>
  <symbol id="arrow-l" viewBox="0 0 120 72">
    <path d="M114 22 H58 V6 L6 36 L58 66 V50 H114Z" fill="url(#g-arrow-l)" stroke="#3a2412" stroke-width="5" stroke-linejoin="round"/>
    <path d="M108 27 H54 V16 L22 34" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  </symbol>
 </defs>
</svg>`;

// Bronze-drum (trống đồng Đông Sơn) inspired sun star, used as a watermark.
export function drumStar(size = 800) {
  const c = size / 2, rays = 14;
  let star = "";
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2, b = a + Math.PI / rays;
    const R = c * 0.3, r = c * 0.1;
    star += `${i ? "L" : "M"}${c + R * Math.cos(a)} ${c + R * Math.sin(a)} L${c + r * Math.cos(b)} ${c + r * Math.sin(b)} `;
  }
  const rings = [0.34, 0.42, 0.44, 0.56, 0.58, 0.72, 0.74, 0.9, 0.92]
    .map((k) => `<circle cx="${c}" cy="${c}" r="${c * k}"/>`).join("");
  // little birds (chim Lạc)-like ticks in a band
  let ticks = "";
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2, r1 = c * 0.6, r2 = c * 0.7;
    ticks += `<path d="M${c + r1 * Math.cos(a)} ${c + r1 * Math.sin(a)} L${c + r2 * Math.cos(a + 0.08)} ${c + r2 * Math.sin(a + 0.08)}"/>`;
  }
  let dots = "";
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, r = c * 0.82;
    dots += `<circle cx="${c + r * Math.cos(a)}" cy="${c + r * Math.sin(a)}" r="${c * 0.012}"/>`;
  }
  return `<svg viewBox="0 0 ${size} ${size}" class="drum" aria-hidden="true">
    <g fill="none" stroke="currentColor" stroke-width="2">${rings}${ticks}</g>
    <g fill="currentColor">${dots}<path d="${star}Z"/></g></svg>`;
}

// Bamboo stalks with leaves (start screen).
export function bamboo() {
  const stalk = (x, w, h, segs, lean) => {
    let s = `<g transform="translate(${x} 0) rotate(${lean} 0 ${h})">`;
    const seg = h / segs;
    for (let i = 0; i < segs; i++) {
      const y = h - (i + 1) * seg;
      s += `<rect x="${-w / 2}" y="${y + 2}" width="${w}" height="${seg - 4}" rx="${w / 2.6}" fill="url(#g-bamboo)" stroke="#24561f" stroke-width="1.5"/>`;
      s += `<rect x="${-w / 2 - 2}" y="${y - 2}" width="${w + 4}" height="6" rx="3" fill="#2f6e2c"/>`;
    }
    return s + "</g>";
  };
  const leaf = (x, y, rot, len) =>
    `<path transform="translate(${x} ${y}) rotate(${rot})" d="M0 0 C${len * 0.3} ${-len * 0.12} ${len * 0.75} ${-len * 0.1} ${len} 0 C${len * 0.75} ${len * 0.1} ${len * 0.3} ${len * 0.12} 0 0Z" fill="url(#g-leaf)" stroke="#215c22" stroke-width="1"/>`;
  return `<svg viewBox="0 0 260 620" class="bamboo" aria-hidden="true">
    ${stalk(70, 26, 620, 7, -3)}${stalk(140, 20, 560, 7, 4)}${stalk(205, 15, 600, 9, -6)}
    ${leaf(70, 120, -30, 110)}${leaf(70, 125, -150, 90)}${leaf(80, 140, 20, 120)}
    ${leaf(150, 90, -60, 100)}${leaf(150, 95, 10, 115)}${leaf(140, 230, 170, 100)}
    ${leaf(205, 60, -120, 90)}${leaf(210, 70, -20, 80)}${leaf(195, 300, 200, 85)}
    ${leaf(68, 330, 160, 95)}${leaf(72, 335, -10, 80)}</svg>`;
}

export function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}

export const nuggetSVG = (cls = "") =>
  `<svg viewBox="0 0 100 92" class="${cls}"><use href="#nugget"/></svg>`;
export const ingotSVG = (cls = "") =>
  `<svg viewBox="0 0 200 130" class="${cls}"><use href="#ingot"/></svg>`;
