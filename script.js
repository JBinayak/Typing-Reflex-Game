// ---------- Background scroll ----------
const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d", { alpha: false });

const playBtn = document.getElementById("playBtn");
const scoreEl = document.getElementById("score");

// music
const music = document.getElementById("music");
const musicBtn = document.getElementById("musicBtn");
let musicOn = false;

// Make sure your image file is named bg.png and is in the same folder
const img = new Image();
img.src = "bg.png";

// Background speed (px/sec)
let bgSpeed = 140;

// Canvas sizing
let W = 0, H = 0, DPR = 1;
let drawW = 0, drawH = 0;

// Background offset
let bgOffset = 0;
let last = performance.now();

// Game state
let started = false;
let paused = true;      // start paused
let gameOverFlag = false;
let score = 0;

// ---------- Typing words game ----------
const WORDS = [
    // cozy / calm
    "mellow","warmth","gentle","simple","cozily","comfy","snugly","softly","calmer","quiet",
    "peace","serene","soothe","mildly","rested","relax","easeup","steady","smooth","hushed",
    "lounge","simmer","slowly","settle","unwind","dreamy","drowse","cosmic","glowly","kindly",
  
    // nature / sky
    "breeze","clouds","sunlit","sunset","sunrise","dusked","dawned","morning","evenly","twilit",
    "starry","moons","mossy","meadow","willow","maple","petals","blooms","sprout","garden",
    "fields","stream","ripple","waves","tides","drift","float","glows","shine","shimmer",
  
    // music / vibe
    "rhythm","tempo","melody","harmony","chord","beats","groove","verse","chorus","synths",
    "lofis","vinyls","strums","humms","notes","tunes","vibes","moods","pulse","echoes",
  
    // café / small joys
    "coffee","latte","matcha","cocoa","honey","sugar","butter","toasty","cookie","muggy",
    "kettle","teacup","ginger","vanila","cinnam","jammy","peachy","berrys","minty","citrus",
  
    // paper / cozy objects
    "paper","sketch","inked","noted","postal","letter","stampy","nooks","porch","cabin",
    "lampy","lantern","fairys","blanky","pillow","linen","socks","slippy","hoodie","cardie"
  ];
  

// Global synced speed for ALL words (ramps together)
const WORD_SPEED_BASE = 220;     // px/sec
const WORD_SPEED_STEP = 18;      // increase per ramp
const WORDS_PER_RAMP = 5;        // every N points, speed increases
let wordSpeed = WORD_SPEED_BASE;

// Spawn pacing
const SPAWN_EVERY = 1400;        // ms (base)
const MIN_GAP = 80;              // px gap between word pills
const SPAWN_X_PAD = 60;          // spawn offscreen right
const LEFT_FAIL_X = -30;         // fail line

const wordEntities = []; // { text, x, y, done, progress, pillW }
let spawnTimer = 0;

function rand(a, b) { return a + Math.random() * (b - a); }
function pickWord() { return WORDS[Math.floor(Math.random() * WORDS.length)]; }

function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = Math.floor(window.innerWidth);
  H = Math.floor(window.innerHeight);

  canvas.width = Math.floor(W * DPR);
  canvas.height = Math.floor(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

  if (img.complete && img.naturalWidth) {
    const scale = H / img.naturalHeight;
    drawH = H;
    drawW = img.naturalWidth * scale;
  }
}
window.addEventListener("resize", resize);

function setScore(val) {
  score = val;
  scoreEl.textContent = String(score);

  // ramp wordSpeed globally every few points
  const ramps = Math.floor(score / WORDS_PER_RAMP);
  wordSpeed = WORD_SPEED_BASE + ramps * WORD_SPEED_STEP;
}

function resetGame() {
  wordEntities.length = 0;
  spawnTimer = 0;
  setScore(0);
  started = false;
  paused = true;
  gameOverFlag = false;
  playBtn.textContent = "Play";
  playBtn.classList.remove("hidden");
}

function ensureMusicStarts() {
  if (!musicOn) return;
  music.play().catch(() => {});
}

function syncMusicUI() {
  const playing = musicOn && !music.paused;
  musicBtn.textContent = playing ? "🎧" : "🎧";
  musicBtn.classList.toggle("on", playing);
}

function toggleMusic() {
  musicOn = !musicOn;
  if (musicOn) ensureMusicStarts();
  else music.pause();
  syncMusicUI();
}

musicBtn.addEventListener("click", toggleMusic);
music.addEventListener("play", syncMusicUI);
music.addEventListener("pause", syncMusicUI);
music.addEventListener("ended", syncMusicUI);
syncMusicUI();

function start() {
  started = true;
  paused = false;
  gameOverFlag = false;
  playBtn.classList.add("hidden");
  ensureMusicStarts();
}

function togglePause() {
  if (!started || gameOverFlag) return;
  paused = !paused;

  if (paused) {
    playBtn.textContent = "Resume";
    playBtn.classList.remove("hidden");
  } else {
    playBtn.classList.add("hidden");
  }
}

function gameOver() {
  paused = true;
  gameOverFlag = true;
  playBtn.textContent = "Restart";
  playBtn.classList.remove("hidden");
}

function getPillWidth(text) {
  // must match drawWords font size/weight
  ctx.font = "900 28px ui-sans-serif, system-ui, -apple-system, Segoe UI";
  const paddingX = 14;
  return ctx.measureText(text).width + paddingX * 2;
}

function canSpawnNewWord(pillW) {
  const spawnX = W + SPAWN_X_PAD;

  // Find rightmost word (most recently spawned)
  let rightmost = null;
  for (const w of wordEntities) {
    if (w.done) continue;
    if (!rightmost || w.x > rightmost.x) rightmost = w;
  }

  if (!rightmost) return true;

  const rightmostRightEdge = rightmost.x + rightmost.pillW;
  const gap = spawnX - rightmostRightEdge;

  // Only spawn if there's enough gap so words don't overlap/bunch
  return gap >= MIN_GAP;
}

function spawnWord() {
  const text = pickWord();
  const pillW = getPillWidth(text);
  if (!canSpawnNewWord(pillW)) return;

  const y = rand(H * 0.22, H * 0.68);

  wordEntities.push({
    text,
    x: W + SPAWN_X_PAD,
    y,
    done: false,
    progress: 0,
    pillW
  });
}

function getActiveWord() {
  // Active = leftmost not done (earliest word)
  let best = null;
  for (const w of wordEntities) {
    if (w.done) continue;
    if (!best || w.x < best.x) best = w;
  }
  return best;
}

// Wrong letters are ignored until correct next letter is typed
function handleTypingKey(e) {
  if (!started || paused || gameOverFlag) return;

  const active = getActiveWord();
  if (!active) return;

  if (e.key === "Backspace") {
    e.preventDefault();
    active.progress = Math.max(0, active.progress - 1);
    return;
  }

  if (e.key.length !== 1) return;

  const ch = e.key.toLowerCase();
  const needed = active.text[active.progress]?.toLowerCase();

  if (needed && ch === needed) {
    active.progress += 1;

    if (active.progress >= active.text.length) {
      active.done = true;
      setScore(score + 1);

      const idx = wordEntities.indexOf(active);
      if (idx !== -1) wordEntities.splice(idx, 1);
    }
  }
}

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    e.preventDefault();
    if (!started || gameOverFlag) return;
    togglePause();
    return;
  }

  // prevent space from scrolling the page
  if (e.code === "Space") e.preventDefault();

  handleTypingKey(e);
});

playBtn.addEventListener("click", () => {
  if (!started) {
    start();
    return;
  }

  if (gameOverFlag) {
    wordEntities.length = 0;
    spawnTimer = 0;
    setScore(0);
    gameOverFlag = false;
    paused = false;
    playBtn.classList.add("hidden");
    ensureMusicStarts();
    return;
  }

  if (paused) togglePause();
});

function drawBackground(dt) {
  if (!drawW) return;

  if (!paused) {
    bgOffset = (bgOffset + bgSpeed * dt) % drawW;
  }

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);

  ctx.imageSmoothingEnabled = false;

  let x = -bgOffset;
  while (x < W) {
    ctx.drawImage(img, x, 0, drawW, drawH);
    x += drawW;
  }
}

function roundRect(x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawWords() {
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = "900 28px ui-sans-serif, system-ui, -apple-system, Segoe UI";

  const active = getActiveWord();

  for (const w of wordEntities) {
    if (w.done) continue;

    const paddingX = 14;
    const pillH = 42;

    // pill background + glow
    ctx.save();
    ctx.shadowBlur = 18;
    ctx.shadowColor = "rgba(34,211,238,0.35)";
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    roundRect(w.x - paddingX, w.y - pillH / 2, w.pillW, pillH, 14);
    ctx.fill();
    ctx.restore();

    if (w === active) {
      // active outline
      ctx.save();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(34,197,94,0.65)";
      roundRect(w.x - paddingX, w.y - pillH / 2, w.pillW, pillH, 14);
      ctx.stroke();
      ctx.restore();

      const typedPart = w.text.slice(0, w.progress);
      const restPart = w.text.slice(w.progress);

      ctx.fillStyle = "rgba(34,197,94,0.95)";
      ctx.fillText(typedPart, w.x, w.y);

      const typedW = ctx.measureText(typedPart).width;
      ctx.fillStyle = "rgba(226,232,240,0.95)";
      ctx.fillText(restPart, w.x + typedW, w.y);

    } else {
      ctx.fillStyle = "rgba(226,232,240,0.92)";
      ctx.fillText(w.text, w.x, w.y);
    }
  }
}

function updateWords(dt) {
  if (!started || paused || gameOverFlag) return;

  // spawn timer (constant), but guarded by spacing so rhythm stays clean
  spawnTimer += dt * 1000;
  while (spawnTimer >= SPAWN_EVERY) {
    spawnTimer -= SPAWN_EVERY;
    spawnWord();
  }

  // move ALL words with the SAME speed (synced)
  for (const w of wordEntities) {
    w.x -= wordSpeed * dt;

    // fail if any unfinished word crosses left edge
    if (!w.done && w.x < LEFT_FAIL_X) {
      gameOver();
      return;
    }
  }
}

function tick(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;

  drawBackground(dt);
  updateWords(dt);
  drawWords();

  requestAnimationFrame(tick);
}

img.onload = () => {
  resize();
  resetGame();
  requestAnimationFrame((n) => { last = n; requestAnimationFrame(tick); });
};
