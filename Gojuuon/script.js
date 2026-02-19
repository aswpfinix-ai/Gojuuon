const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const modeText = document.getElementById("modeText");
const rowText = document.getElementById("rowText");

const btnHira = document.getElementById("btnHira");
const btnKata = document.getElementById("btnKata");
const btnReset = document.getElementById("btnReset");
const rowButtons = Array.from(document.querySelectorAll("#rowButtons button"));

const GOJUON = [
  ["a", "あ", "ア"], ["i", "い", "イ"], ["u", "う", "ウ"], ["e", "え", "エ"], ["o", "お", "オ"],
  ["ka", "か", "カ"], ["ki", "き", "キ"], ["ku", "く", "ク"], ["ke", "け", "ケ"], ["ko", "こ", "コ"],
  ["sa", "さ", "サ"], ["shi", "し", "シ"], ["su", "す", "ス"], ["se", "せ", "セ"], ["so", "そ", "ソ"],
  ["ta", "た", "タ"], ["chi", "ち", "チ"], ["tsu", "つ", "ツ"], ["te", "て", "テ"], ["to", "と", "ト"],
  ["na", "な", "ナ"], ["ni", "に", "ニ"], ["nu", "ぬ", "ヌ"], ["ne", "ね", "ネ"], ["no", "の", "ノ"],
  ["ha", "は", "ハ"], ["hi", "ひ", "ヒ"], ["fu", "ふ", "フ"], ["he", "へ", "ヘ"], ["ho", "ほ", "ホ"],
  ["ma", "ま", "マ"], ["mi", "み", "ミ"], ["mu", "む", "ム"], ["me", "め", "メ"], ["mo", "も", "モ"],
  ["ya", "や", "ヤ"], ["yu", "ゆ", "ユ"], ["yo", "よ", "ヨ"],
  ["ra", "ら", "ラ"], ["ri", "り", "リ"], ["ru", "る", "ル"], ["re", "れ", "レ"], ["ro", "ろ", "ロ"],
  ["wa", "わ", "ワ"], ["wo", "を", "ヲ"], ["n", "ん", "ン"]
];

const BALL_R = 22;
const SPACING = BALL_R * 2 + 3;
const START_CHAIN = 24;
const SHOOT_SPEED = 640;
const BASE_CHAIN_SPEED = 44;
const SCORE_SPEED_STEP = 4;
const SCORE_SPEED_INTERVAL = 500;
const RECOIL_SPEED = 420;
const BASE_RECOIL_DISTANCE = SPACING;
const BASE_CLEAR_SCORE = 30;
const EXTRA_CLEAR_SCORE = 20;
const COLUMN_COLORS = ["#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6"];

const center = { x: canvas.width / 2, y: canvas.height / 2 };
const spawn = { x: center.x, y: center.y };

const ROW_INDEXES = {
  a: [0, 1, 2, 3, 4],
  k: [5, 6, 7, 8, 9],
  s: [10, 11, 12, 13, 14],
  t: [15, 16, 17, 18, 19],
  n: [20, 21, 22, 23, 24],
  h: [25, 26, 27, 28, 29],
  m: [30, 31, 32, 33, 34],
  y: [35, 36, 37],
  r: [38, 39, 40, 41, 42],
  w: [43, 44, 45]
};

let path = [];
let pathLen = 0;

let state = "base"; // base | hira | kataA | kataB
let activeRow = "a";
let chain = [];
let headDist = 80;
let recoilDistanceRemaining = 0;
let mouse = { x: center.x, y: center.y - 150 };
let shot = null;
let nextSyllable = null;
let gameOver = false;
let isWin = false;
let score = 0;
let particles = [];
let scorePopups = [];
let last = performance.now();

buildSpiralPath();
resetGame();
requestAnimationFrame(loop);

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  const sx = canvas.width / rect.width;
  const sy = canvas.height / rect.height;
  mouse.x = (e.clientX - rect.left) * sx;
  mouse.y = (e.clientY - rect.top) * sy;
});

canvas.addEventListener("click", () => {
  if (gameOver) {
    if (isWin) resetGame(false);
    return;
  }
  if (shot || nextSyllable === null) return;
  const dx = mouse.x - spawn.x;
  const dy = mouse.y - spawn.y;
  const len = Math.hypot(dx, dy) || 1;
  shot = {
    x: spawn.x,
    y: spawn.y,
    vx: (dx / len) * SHOOT_SPEED,
    vy: (dy / len) * SHOOT_SPEED,
    syllable: nextSyllable
  };
  nextSyllable = pickNextSyllable();
});

btnHira.addEventListener("click", () => {
  state = state === "hira" ? "base" : "hira";
  updateModeText();
});

btnKata.addEventListener("click", () => {
  if (state === "kataA") {
    state = "kataB";
  } else if (state === "kataB") {
    state = "kataA";
  } else {
    state = "kataA";
  }
  updateModeText();
});

btnReset.addEventListener("click", () => resetGame(false));
rowButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    activeRow = btn.dataset.row;
    resetGame(false);
  });
});

function resetGame(resetMode = true) {
  chain = Array.from({ length: START_CHAIN }, randRowSyllable);
  headDist = 80;
  recoilDistanceRemaining = 0;
  shot = null;
  particles = [];
  scorePopups = [];
  nextSyllable = pickNextSyllable();
  if (resetMode) state = "base";
  gameOver = false;
  isWin = false;
  score = 0;
  updateModeText();
  updateRowText();
  updateRowButtons();
}

function loop(ts) {
  const dt = Math.min(0.033, (ts - last) / 1000);
  last = ts;

  update(dt);
  draw();

  requestAnimationFrame(loop);
}

function update(dt) {
  updateParticles(dt);
  updateScorePopups(dt);
  if (gameOver) return;

  headDist += getChainSpeed() * dt;
  if (recoilDistanceRemaining > 0) {
    const step = Math.min(recoilDistanceRemaining, RECOIL_SPEED * dt);
    headDist -= step;
    recoilDistanceRemaining -= step;
  }
  feedTrack();

  if (shot) {
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;

    if (shot.x < -80 || shot.x > canvas.width + 80 || shot.y < -80 || shot.y > canvas.height + 80) {
      shot = null;
    } else {
      const idx = findHitIndex(shot.x, shot.y);
      if (idx !== -1) {
        chain.splice(idx, 0, shot.syllable);
        resolveMatches(idx);
        ensureNextSyllableValid();
        shot = null;
      }
    }
  }

  if (chain.length === 0) {
    gameOver = true;
    isWin = true;
    return;
  }

  const front = headDist;
  if (front >= pathLen - 8) {
    gameOver = true;
    isWin = false;
  }
}

function resolveMatches(index) {
  const v = chain[index];
  let l = index;
  let r = index;

  while (l > 0 && chain[l - 1] === v) l -= 1;
  while (r < chain.length - 1 && chain[r + 1] === v) r += 1;

  const count = r - l + 1;
  if (count >= 3) {
    for (let i = l; i <= r; i += 1) {
      const p = pointAtDist(headDist - i * SPACING);
      spawnExplosion(p.x, p.y, getTrackColor(chain[i]));
    }
    chain.splice(l, count);
    const extra = count - 3;
    recoilDistanceRemaining += BASE_RECOIL_DISTANCE + extra * (2 * SPACING);
    const gained = BASE_CLEAR_SCORE + extra * EXTRA_CLEAR_SCORE;
    score += gained;
    spawnScorePopup(gained);

    if (l > 0 && l < chain.length && chain[l - 1] === chain[l]) {
      resolveMatches(l);
    }
  }
}

function findHitIndex(x, y) {
  let best = -1;
  let bestDist = Infinity;

  for (let i = 0; i < chain.length; i += 1) {
    const p = pointAtDist(headDist - i * SPACING);
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < BALL_R * 1.7 && d < bestDist) {
      best = i;
      bestDist = d;
    }
  }

  return best;
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  drawPath();
  drawChain();
  drawParticles();
  drawScoreboard();
  drawScorePopups();
  drawShooter();

  if (shot) {
    drawBall(shot.x, shot.y, shot.syllable, getShooterLabel, getCyclingColor());
  }

  if (gameOver) {
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 56px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(isWin ? "恭喜通关" : "游戏结束", canvas.width / 2, canvas.height / 2 - 10);
    ctx.font = "24px sans-serif";
    ctx.fillText(isWin ? "左键继续下一局" : "点击重置重新开始", canvas.width / 2, canvas.height / 2 + 36);
  }
}

function drawPath() {
  ctx.beginPath();
  for (let i = 0; i < path.length; i += 1) {
    const p = path[i];
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = "#d9c8a9";
  ctx.lineWidth = BALL_R * 2 + 8;
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.strokeStyle = "#bda176";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawChain() {
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    const p = pointAtDist(headDist - i * SPACING);
    if (!p) continue;
    drawBall(p.x, p.y, chain[i], getTrackLabel, getTrackColor(chain[i]));
  }
}

function drawShooter() {
  const angle = Math.atan2(mouse.y - spawn.y, mouse.x - spawn.x);

  ctx.save();
  ctx.translate(spawn.x, spawn.y);
  ctx.rotate(angle);
  ctx.fillStyle = "#6b4e2e";
  ctx.fillRect(0, -8, 70, 16);
  ctx.restore();

  ctx.beginPath();
  ctx.arc(spawn.x, spawn.y, 36, 0, Math.PI * 2);
  ctx.fillStyle = "#8b5e34";
  ctx.fill();

  if (nextSyllable !== null) {
    drawBall(spawn.x, spawn.y, nextSyllable, getShooterLabel, getCyclingColor());
  }
}

function drawBall(x, y, syllable, labelFn, fillColor) {
  const palette = fillColor || getTrackColor(syllable);

  ctx.beginPath();
  ctx.arc(x, y, BALL_R, 0, Math.PI * 2);
  ctx.fillStyle = palette;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(0,0,0,0.2)";
  ctx.stroke();

  ctx.fillStyle = "#fff";
  ctx.font = "bold 18px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(labelFn(syllable), x, y + 1);
}

function getTrackLabel(i) {
  const [romaji, hira, kata] = GOJUON[i];
  if (state === "base") return romaji;
  if (state === "hira") return hira;
  if (state === "kataA") return kata;
  return hira; // kataB
}

function getShooterLabel(i) {
  const [romaji, hira, kata] = GOJUON[i];
  if (state === "base") return hira;
  if (state === "hira") return romaji;
  if (state === "kataA") return hira;
  return kata; // kataB
}

function updateModeText() {
  if (state === "base") {
    modeText.textContent = "模式：待发球=平假名，轨道球=罗马音";
  } else if (state === "hira") {
    modeText.textContent = "模式：待发球=罗马音，轨道球=平假名";
  } else if (state === "kataA") {
    modeText.textContent = "模式：待发球=平假名，轨道球=片假名";
  } else {
    modeText.textContent = "模式：待发球=片假名，轨道球=平假名";
  }
}

function updateRowText() {
  rowText.textContent = `当前练习行：${activeRow}行`;
}

function updateRowButtons() {
  rowButtons.forEach((btn) => {
    btn.style.outline = btn.dataset.row === activeRow ? "3px solid #1f2933" : "none";
    btn.style.outlineOffset = "1px";
  });
}

function spawnScorePopup(gained) {
  scorePopups.push({
    x: spawn.x,
    y: spawn.y - 52,
    vy: -56,
    life: 0.9,
    maxLife: 0.9,
    text: `+${gained}`
  });
}

function updateScorePopups(dt) {
  for (let i = scorePopups.length - 1; i >= 0; i -= 1) {
    const p = scorePopups[i];
    p.life -= dt;
    if (p.life <= 0) {
      scorePopups.splice(i, 1);
      continue;
    }
    p.y += p.vy * dt;
  }
}

function drawScorePopups() {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 28px sans-serif";
  for (const p of scorePopups) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#ffe8a3";
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = 3;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

function drawScoreboard() {
  const x = 16;
  const y = 16;
  const w = 172;
  const h = 56;
  ctx.fillStyle = "rgba(20, 20, 20, 0.35)";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText("得分", x + 12, y + 18);
  ctx.font = "bold 24px sans-serif";
  ctx.fillText(String(score), x + 12, y + 40);
}

function buildSpiralPath() {
  const outward = [{ x: spawn.x, y: spawn.y }];
  const maxT = 18.5;
  for (let t = 0.05; t < maxT; t += 0.03) {
    const r = 14 + 19 * t;
    const a = t * 1.62 + Math.PI * 0.78;
    const x = spawn.x + Math.cos(a) * r;
    const y = spawn.y + Math.sin(a) * r;
    outward.push({ x, y });
  }

  path = outward.reverse();

  pathLen = 0;
  for (let i = 1; i < path.length; i += 1) {
    const dx = path[i].x - path[i - 1].x;
    const dy = path[i].y - path[i - 1].y;
    pathLen += Math.hypot(dx, dy);
  }
}

function pointAtDist(dist) {
  if (dist < 0) return path[0];
  if (dist >= pathLen) return path[path.length - 1];

  let remain = dist;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1];
    const b = path[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (remain <= seg) {
      const t = remain / seg;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t
      };
    }
    remain -= seg;
  }
  return path[path.length - 1];
}

function feedTrack() {
  if (chain.length === 0) return;
  let tailDist = headDist - (chain.length - 1) * SPACING;
  while (tailDist > SPACING) {
    chain.push(randRowSyllable());
    tailDist -= SPACING;
  }
}

function getChainSpeed() {
  const level = Math.floor(score / SCORE_SPEED_INTERVAL);
  return BASE_CHAIN_SPEED + level * SCORE_SPEED_STEP;
}

function randRowSyllable() {
  const pool = ROW_INDEXES[activeRow];
  return pool[Math.floor(Math.random() * pool.length)];
}

function pickNextSyllable() {
  if (chain.length === 0) return null;
  const available = Array.from(new Set(chain));
  return available[Math.floor(Math.random() * available.length)];
}

function ensureNextSyllableValid() {
  if (nextSyllable === null) return;
  if (!chain.includes(nextSyllable)) {
    nextSyllable = pickNextSyllable();
  }
}

function getTrackColor(i) {
  const [romaji] = GOJUON[i];
  const col = getVowelColumnIndex(romaji);
  if (col === -1) return "#64748b";
  return COLUMN_COLORS[col];
}

function getVowelColumnIndex(romaji) {
  if (romaji === "n") return -1;
  const last = romaji[romaji.length - 1];
  if (last === "a") return 0;
  if (last === "i") return 1;
  if (last === "u") return 2;
  if (last === "e") return 3;
  if (last === "o") return 4;
  return -1;
}

function getCyclingColor() {
  const hue = (performance.now() * 0.14) % 360;
  return `hsl(${hue}, 90%, 55%)`;
}

function spawnExplosion(x, y, color) {
  const count = 14;
  for (let i = 0; i < count; i += 1) {
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const speed = 110 + Math.random() * 130;
    particles.push({
      x,
      y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      life: 0.35 + Math.random() * 0.15,
      maxLife: 0.5,
      size: 2 + Math.random() * 4,
      color
    });
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.97;
    p.vy = p.vy * 0.97 + 130 * dt;
  }
}

function drawParticles() {
  for (const p of particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
