"use strict";

const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const VIEW_W = 1280;
const VIEW_H = 720;
const TILE = 48;
const FLOOR_ROW = 13;
const FIXED_STEP = 1 / 120;
const BPM = 140;
const BASE_SPEED = 328;
const FAST_SPEED = 449;
const JUMP_SPEED = 735;
const JUMP_BUFFER_TIME = .18;
const COYOTE_TIME = .12;
const CUBE_RISE_GRAVITY = 1650;
const CUBE_FALL_GRAVITY = 2050;
const JUMP_RELEASE_CUT = .72;
const INITIAL_EDITOR_WIDTH = 180;
const EDITOR_EXPAND_BY = 60;

const State = Object.freeze({ IDLE: "idle", PLAYING: "playing", PAUSED: "paused", COMPLETE: "complete", DEAD: "dead" });
const input = { held: false, blockUntilRelease: false, jumpBuffer: 0 };
const game = { state: State.IDLE, time: 0, beat: 0, cameraX: 0, shake: 0, progress: 0, sessionBest: 0, deathTimer: 0, runTime: 0, attempt: 0, attemptFlash: 0, runId: "", completionReward: 0, practice: false, checkpoint: null, checkpointProgress: 0, flowScore: 0, flowRank: "" };
const player = { x: 0, y: 0, w: 38, h: 38, vx: BASE_SPEED, vy: 0, grounded: true, coyoteTime: COYOTE_TIME, rotation: 0, trailClock: 0 };
const solids = [];
const spikes = [];
const pads = [];
const portals = [];
const slopes = [];
const finishes = [];
const levelTexts = [];
const particles = [];
const trail = [];
let levelWidth = 0;
let levelGravity = 1;
let currentLevel = null;
let returnScreen = "levels";
let communityLevels = [];
let selectedCommunityLevel = null;
let toastTimer = 0;
let audio;
function savedVolume(key, fallback) {
  const stored = localStorage.getItem(key);
  const value = Number(stored);
  return stored === null || !Number.isFinite(value) ? fallback : Math.max(0, Math.min(1, value));
}
const audioSettings = {
  muted: localStorage.getItem("neon-audio-muted") === "true",
  music: savedVolume("neon-music-volume", .4),
  sfx: savedVolume("neon-sfx-volume", .65),
};

const account = {
  username: localStorage.getItem("neon-token-user") || "",
  token: localStorage.getItem("neon-token") || "",
  progress: JSON.parse(localStorage.getItem("neon-progress") || "{}"),
  flowScores: JSON.parse(localStorage.getItem("neon-flow-scores") || "{}"),
  flowRanks: JSON.parse(localStorage.getItem("neon-flow-ranks") || "{}"),
  bio: "",
  coins: 0,
  ownedSkins: ["classic"],
  ownedCosmetics: ["classic", "hat_none", "glasses_none"],
  equippedSkin: "classic",
  equippedHat: "hat_none",
  equippedGlasses: "glasses_none",
  friends: [],
  quests: [],
};
let cosmeticCatalog = [
  { id: "classic", type: "skin", name: "Classic Cube", price: 0, primary: "#5cffff", secondary: "#ad39ff", trail: "#36eaff", shape: "cube", hitbox: { w: 36, h: 36 } },
  { id: "prism", type: "skin", name: "Prism Core", price: 450, primary: "#ffe85c", secondary: "#ff54d9", trail: "#ffb74d", shape: "diamond", hitbox: { w: 30, h: 30 } },
  { id: "inferno", type: "skin", name: "Inferno Fang", price: 650, primary: "#ff5b38", secondary: "#ffd43b", trail: "#ff4438", shape: "fang", hitbox: { w: 36, h: 34 } },
  { id: "mint", type: "skin", name: "Mint Circuit", price: 550, primary: "#65ffba", secondary: "#37a8ff", trail: "#65ffba", shape: "circuit", hitbox: { w: 34, h: 34 } },
  { id: "void", type: "skin", name: "Void Crown", price: 900, primary: "#bf69ff", secondary: "#301060", trail: "#d66cff", shape: "crown", hitbox: { w: 36, h: 35 } },
  { id: "comet", type: "skin", name: "Comet Orb", price: 725, primary: "#fff177", secondary: "#ff6cbd", trail: "#ffe15c", shape: "orb", hitbox: { w: 33, h: 33 } },
  { id: "glacier", type: "skin", name: "Glacier Shard", price: 800, primary: "#8fe9ff", secondary: "#2468ff", trail: "#70dfff", shape: "shard", hitbox: { w: 29, h: 37 } },
  { id: "volt", type: "skin", name: "Volt Bolt", price: 850, primary: "#f7ff4f", secondary: "#20d9ff", trail: "#dfff38", shape: "bolt", hitbox: { w: 31, h: 36 } },
  { id: "rose", type: "skin", name: "Rose Hex", price: 775, primary: "#ff68b9", secondary: "#8d36ff", trail: "#ff63c8", shape: "hex", hitbox: { w: 34, h: 34 } },
  { id: "hat_none", type: "hat", name: "No Hat", price: 0, style: "none" },
  { id: "glasses_none", type: "glasses", name: "No Glasses", price: 0, style: "none" },
];

function seeded(seed) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function resetLevelZone(rows, start, end, restoreGround = true) {
  for (let x = Math.max(0, start); x < Math.min(rows[0].length, end); x++) {
    for (let y = 0; y < FLOOR_ROW; y++) rows[y][x] = ".";
    if (restoreGround) {
      rows[13][x] = "#";
      rows[14][x] = "#";
    }
  }
}

function placeTimingPattern(rows, x, pattern) {
  const spike = (at) => { rows[12][at] = "^"; };
  const saw = (at) => { rows[12][at] = "X"; };
  const pit = (from, width) => {
    for (let column = from; column < from + width; column++) {
      rows[13][column] = ".";
      rows[14][column] = ".";
    }
  };
  if (pattern === "single") spike(x);
  else if (pattern === "double") { spike(x); spike(x + 1); }
  else if (pattern === "triple") { spike(x); spike(x + 1); spike(x + 2); }
  else if (pattern === "stagger") { spike(x); spike(x + 7); }
  else if (pattern === "late-pair") { spike(x); spike(x + 1); spike(x + 8); spike(x + 9); }
  else if (pattern === "pit-2") pit(x, 2);
  else if (pattern === "pit-3") pit(x, 3);
  else if (pattern === "saw-pair") { saw(x); saw(x + 7); }
  else if (pattern === "platform") {
    spike(x);
    for (let column = x + 6; column < x + 10; column++) rows[12][column] = "#";
    spike(x + 12);
  } else if (pattern === "precision-gate") {
    spike(x);
    for (let column = x + 7; column < x + 11; column++) rows[11][column] = "#";
    spike(x + 14);
  } else if (pattern === "slope-timing") {
    rows[12][x] = "/";
    rows[12][x + 1] = "#";
    rows[12][x + 6] = "\\";
    spike(x + 10);
  } else if (pattern === "reflex-chain") {
    spike(x);
    spike(x + 6);
    saw(x + 12);
    spike(x + 18);
  } else if (pattern === "ground-feint") {
    for (let column = x; column < x + 4; column++) rows[11][column] = "#";
    spike(x + 6);
    spike(x + 12);
  } else if (pattern === "split-pits") {
    pit(x, 2);
    spike(x + 6);
    pit(x + 11, 3);
  } else if (pattern === "saw-slalom") {
    saw(x);
    spike(x + 6);
    saw(x + 12);
    spike(x + 18);
  } else if (pattern === "chaos-burst") {
    for (let column = x; column < x + 4; column++) rows[11][column] = "#";
    spike(x + 6);
    pit(x + 12, 2);
    saw(x + 18);
    rows[12][x + 24] = "/";
    spike(x + 30);
  }
  return {
    single: 4, double: 5, triple: 6, stagger: 11, "late-pair": 13,
    "pit-2": 5, "pit-3": 6, "saw-pair": 11, platform: 16,
    "precision-gate": 18, "slope-timing": 14, "reflex-chain": 22,
    "ground-feint": 16, "split-pits": 17, "saw-slalom": 22, "chaos-burst": 34,
  }[pattern] || 5;
}

function makeBuiltInLevel(number) {
  const width = 320 + Math.floor(number * .85);
  const intensity = Math.min(1, (number - 1) / 1200);
  const rows = Array.from({ length: 15 }, () => Array(width).fill("."));
  for (let x = 0; x < width; x++) {
    rows[13][x] = "#";
    rows[14][x] = "#";
  }
  const random = seeded(number * 8137);
  const patterns = ["single", "double", "stagger", "pit-2"];
  if (number >= 5) patterns.push("triple", "saw-pair");
  if (number >= 12) patterns.push("platform", "slope-timing");
  if (number >= 25) patterns.push("late-pair", "precision-gate");
  if (number >= 55) patterns.push("pit-3", "precision-gate", "late-pair");
  if (number >= 180) patterns.push("precision-gate", "platform", "saw-pair");
  if (number >= 500) patterns.push("precision-gate", "precision-gate", "late-pair", "pit-3");
  if (number >= 250) patterns.push("reflex-chain", "ground-feint");
  if (number >= 500) patterns.push("split-pits", "saw-slalom", "reflex-chain");
  if (number >= 800) patterns.push("chaos-burst", "chaos-burst", "ground-feint", "saw-slalom", "split-pits", "reflex-chain");
  const minimumRest = Math.max(2, 6 - Math.floor(intensity * 4));
  const maximumRest = Math.max(minimumRest + 2, 11 - Math.floor(intensity * 5));
  const gateEvery = Math.max(2, 7 - Math.floor(intensity * 5));
  for (let x = 13, patternIndex = 0; x < width - 36; patternIndex++) {
    const chaosEvery = number >= 800 ? Math.max(3, 7 - Math.floor(intensity * 4)) : Infinity;
    const pattern = patternIndex > 0 && patternIndex % chaosEvery === chaosEvery - 1
      ? "chaos-burst"
      : patternIndex % gateEvery === gateEvery - 1
      ? "precision-gate"
      : patterns[Math.floor(random() * patterns.length)];
    const patternWidth = placeTimingPattern(rows, x, pattern);
    const recovery = pattern === "chaos-burst"
      ? Math.max(6, 10 - Math.floor(intensity * 4))
      : minimumRest + Math.floor(random() * (maximumRest - minimumRest + 1));
    x += patternWidth + recovery;
  }
  if (number >= 12) {
    const shipStart = Math.floor(width * .38);
    const shipEnd = Math.floor(width * .61);
    resetLevelZone(rows, shipStart - 3, shipEnd + 3);
    rows[11][shipStart] = "S";
    rows[11][shipEnd] = "C";
    for (let x = shipStart + 5, high = false; x < shipEnd - 3; x += Math.max(number >= 700 ? 5 : 6, 9 - Math.floor(number / 30)), high = !high) {
      if (high) for (let y = 0; y < (number >= 180 ? 6 : 5); y++) rows[y][x] = "#";
      else for (let y = number >= 180 ? 9 : 10; y < 13; y++) rows[y][x] = "#";
    }
  }
  if (number >= 35) {
    const speedAt = Math.floor(width * .7);
    rows[11][speedAt] = "V";
    if (number >= 350) rows[11][Math.floor(width * .25)] = "V";
    if (number >= 750) rows[11][Math.floor(width * .9)] = "V";
    if (number >= 1050) rows[11][Math.floor(width * .95)] = "V";
  }
  if (number >= 70) {
    const gravityStart = Math.floor(width * .73);
    const gravityEnd = Math.floor(width * .86);
    resetLevelZone(rows, gravityStart - 2, gravityEnd + 3);
    for (let x = gravityStart - 2; x <= gravityEnd + 2; x++) {
      rows[1][x] = "#";
      rows[2][x] = "#";
    }
    rows[11][gravityStart] = number > 120 ? "U" : "G";
    rows[3][gravityEnd] = number > 120 ? "D" : "G";
    if (number >= 120) {
      for (let x = gravityStart + 7; x < gravityEnd - 5; x += Math.max(6, 10 - Math.floor(intensity * 4))) {
        rows[3][x] = "#";
        if (number >= 450 && x + 1 < gravityEnd - 4) rows[3][x + 1] = "#";
      }
    }
  }
  if (number >= 800) {
    const chaosStart = Math.floor(width * .87);
    const chaosEnd = width - 30;
    resetLevelZone(rows, chaosStart, chaosEnd);
    for (let x = chaosStart; x < chaosEnd - 34; x += Math.max(39, 45 - Math.floor(intensity * 6))) {
      placeTimingPattern(rows, x, "chaos-burst");
    }
    rows[11][Math.floor(width * .9)] = "V";
    if (number >= 1050) rows[11][Math.floor(width * .95)] = "V";
  }
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < width; x++) {
      if (!"SCGVUD".includes(rows[y][x])) continue;
      for (let clearX = Math.max(4, x - 2); clearX <= Math.min(width - 5, x + 2); clearX++) {
        for (let clearY = 3; clearY < FLOOR_ROW; clearY++) {
          if (clearX !== x || clearY !== y) rows[clearY][clearX] = ".";
        }
      }
    }
  }
  const finalGateX = width - 23;
  resetLevelZone(rows, finalGateX - 2, width - 4);
  placeTimingPattern(rows, finalGateX, "precision-gate");
  easeLevel200Start(rows, number);
  easeFinalLevel(rows, number);
  return rows.map((row) => row.join(""));
}

function easeLevel200Start(rows, number) {
  if (number !== 200) return;
  resetLevelZone(rows, 7, 50);
  rows[12][35] = "^";
}

function easeFinalLevel(rows, number) {
  if (number !== 200 && number !== 201) return;
  const hazards = [];
  for (let x = 8; x < rows[0].length - 8; x++) {
    if (rows[12][x] === "^" || rows[12][x] === "X") hazards.push({ x, y: 12 });
    if (rows[11][x] === "#" && rows[12][x] === "#") hazards.push({ x, y: 11 });
  }
  const random = seeded(number * 99173);
  const ranked = hazards.map((hazard) => ({ ...hazard, score: random() })).sort((a, b) => a.score - b.score);
  const removeCount = Math.max(1, Math.round(hazards.length * .05));
  ranked.slice(0, removeCount).forEach(({ x, y }) => { rows[y][x] = "."; });
}

const builtInLevels = Array.from({ length: 1201 }, (_, index) => ({
  id: `official-${index + 1}`,
  title: index === 0 ? "First Steps" : `Neon Run ${index + 1}`,
  author: "Neon Dash",
  difficulty: index < 10 ? "Easy" : index < 45 ? "Normal" : index < 100 ? "Hard" : index < 160 ? "Insane" : index < 350 ? "Extreme" : index < 700 ? "Nightmare" : index < 1000 ? "Impossible" : "Legendary",
  chaos: Math.round(index / 1200 * 100),
  data: makeBuiltInLevel(index + 1),
}));

function parseLevel(data, objects = [], settings = {}) {
  solids.length = spikes.length = pads.length = portals.length = slopes.length = finishes.length = levelTexts.length = 0;
  levelGravity = Math.max(.35, Math.min(2.5, Number(settings.gravity) || 1));
  const objectMap = new Map(objects.map((object) => [`${object.x},${object.y}`, object]));
  data.forEach((row, y) => [...row].forEach((cell, x) => {
    if (x < 7 && y < FLOOR_ROW) return;
    const meta = objectMap.get(`${x},${y}`) || {};
    const scale = Math.max(.25, Math.min(2, Number(meta.scale) || 1));
    const size = TILE * scale;
    const body = { x: x * TILE + (TILE - size) / 2, y: y * TILE + (TILE - size) / 2, w: size, h: size, rotation: (Number(meta.rotation) || 0) * Math.PI / 180, scale };
    if (cell === "#") solids.push({ ...body, kind: "block" });
    if (cell === "-") solids.push({ ...body, y: body.y + body.h / 2, h: body.h / 2, kind: "slab" });
    if (cell === "T") solids.push({ ...body, h: body.h / 2, kind: "top-slab" });
    if (cell === "B") solids.push({ ...body, kind: "bounce" });
    if (cell === "/" || cell === "\\") slopes.push({ ...body, kind: cell });
    if (cell === "^" || cell === "X") spikes.push({ ...body, kind: cell === "X" ? "saw" : "spike" });
    if (cell === "P") pads.push(body);
    if (cell === "E") finishes.push(body);
    if ("SCGVUD".includes(cell)) portals.push({ ...body, type: cell, used: false });
  }));
  for (const object of objects) {
    if (object.text) {
      const width = Math.max(.5, Math.min(12, Number(object.width) || 3)) * TILE;
      const height = Math.max(.5, Math.min(6, Number(object.height) || 1.5)) * TILE;
      levelTexts.push({
        x: object.x * TILE + width / 2,
        y: object.y * TILE + height / 2,
        w: width,
        h: height,
        text: object.text,
        rotation: (Number(object.rotation) || 0) * Math.PI / 180,
        scale: Math.max(.25, Math.min(2, Number(object.scale) || 1)),
      });
    }
  }
  levelWidth = finishes.length ? Math.max(TILE * 8, Math.min(...finishes.map((finish) => finish.x + finish.w))) : data[0].length * TILE;
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach((screen) => screen.classList.toggle("active", screen.id === id));
  document.querySelector("#game-controls").classList.add("hidden");
  game.state = State.IDLE;
  input.held = false;
  input.blockUntilRelease = false;
  input.jumpBuffer = 0;
  if (id === "levels") renderLevelCards();
  if (id === "community") loadCommunity();
  if (id === "profile") renderProfile();
  if (id === "shop") loadShop();
  if (id === "quests") loadQuests();
  if (id === "auth") checkBackend();
  updateAccountSummary();
}

function startLevel(level, source = "levels") {
  currentLevel = level;
  returnScreen = source;
  parseLevel(level.data, level.objects, level.settings);
  game.attempt = 0;
  game.practice = false;
  game.checkpoint = null;
  game.checkpointProgress = 0;
  game.sessionBest = Number(account.progress[level.id] || 0);
  beginAttempt();
  ensureAudio();
  document.querySelectorAll(".screen").forEach((screen) => screen.classList.remove("active"));
  document.querySelector("#game-controls").classList.remove("hidden");
  document.querySelector("#home-button").textContent = source === "builder" ? "Go to Level Builder" : "Return to Home";
  document.querySelector("#pause-button").textContent = "Pause";
  document.querySelector("#practice-button").textContent = "Practice: Off";
  document.querySelector("#practice-button").classList.remove("active-mode");
  document.querySelector("#playing-title").textContent = level.title;
  game.state = State.PLAYING;
  playSfx("start");
  if (source === "community") recordQuestEvent("community_play");
}

function resetPlayer() {
  const bounds = activeSkin().hitbox || { w: 36, h: 36 };
  Object.assign(player, {
    x: TILE * 3, y: FLOOR_ROW * TILE - bounds.h, w: bounds.w, h: bounds.h, vx: BASE_SPEED, vy: 0, grounded: true,
    coyoteTime: COYOTE_TIME, rotation: 0, trailClock: 0, mode: "cube", gravity: 1, portalGrace: 0, spawnGrace: .55,
    scaleX: 1, scaleY: 1,
  });
  portals.forEach((portal) => { portal.used = false; });
  game.cameraX = 0;
  game.progress = 0;
  game.runTime = 0;
  game.flowScore = 0;
  game.flowRank = "";
  particles.length = trail.length = 0;
}

function beginAttempt() {
  game.attempt += 1;
  game.attemptFlash = 1.35;
  game.runId = `${Date.now()}-${Math.random().toString(36).slice(2)}-${game.attempt}`;
  game.completionReward = 0;
  game.checkpoint = null;
  game.checkpointProgress = 0;
  resetPlayer();
  recordQuestEvent("attempt");
}

function retry() {
  input.held = false;
  input.jumpBuffer = 0;
  if (game.practice && game.checkpoint) restorePracticeCheckpoint();
  else {
    beginAttempt();
    if (game.practice) createPracticeCheckpoint(true);
  }
  game.state = State.PLAYING;
  playSfx("start");
}

function createPracticeCheckpoint(force = false) {
  if (!game.practice || player.mode !== "cube" || !player.grounded) return false;
  if (!force && game.progress < game.checkpointProgress + .1) return false;
  const dangerStart = player.x - TILE;
  const dangerEnd = player.x + TILE * 6;
  const dangerAhead = spikes.some((spike) => spike.x < dangerEnd && spike.x + spike.w > dangerStart)
    || portals.some((portal) => portal.x < player.x + TILE * 4 && portal.x + portal.w > dangerStart);
  if (!force && dangerAhead) return false;
  game.checkpoint = {
    player: { ...player, vy: 0, grounded: true, coyoteTime: COYOTE_TIME, portalGrace: 0, spawnGrace: .45 },
    portals: portals.map((portal) => portal.used),
    cameraX: game.cameraX,
    progress: game.progress,
  };
  game.checkpointProgress = game.progress;
  if (!force) {
    playSfx("coin");
    showToast(`Practice checkpoint: ${Math.floor(game.progress * 100)}%`);
  }
  return true;
}

function restorePracticeCheckpoint() {
  game.attempt += 1;
  game.attemptFlash = 1.1;
  game.runId = `${Date.now()}-${Math.random().toString(36).slice(2)}-${game.attempt}-practice`;
  Object.assign(player, game.checkpoint.player);
  portals.forEach((portal, index) => { portal.used = Boolean(game.checkpoint.portals[index]); });
  game.cameraX = game.checkpoint.cameraX;
  game.progress = game.checkpoint.progress;
  game.runTime = 0;
  particles.length = trail.length = 0;
}

function togglePractice() {
  if (!currentLevel || ![State.PLAYING, State.PAUSED, State.DEAD].includes(game.state)) return;
  game.practice = !game.practice;
  game.checkpoint = null;
  game.checkpointProgress = 0;
  const button = document.querySelector("#practice-button");
  button.textContent = `Practice: ${game.practice ? "On" : "Off"}`;
  button.classList.toggle("active-mode", game.practice);
  if (game.practice) {
    if (game.state === State.DEAD) {
      beginAttempt();
      game.state = State.PLAYING;
    }
    createPracticeCheckpoint(true);
    showToast("Practice Mode: safe checkpoints enabled");
  } else showToast("Practice Mode disabled");
}

function calculateFlowScore() {
  const progressPoints = Math.round(game.progress * 10000);
  const survivalBonus = Math.round(Math.min(2500, game.runTime * 45));
  const retryPenalty = Math.max(0, game.attempt - 1) * 180;
  return Math.max(0, progressPoints + survivalBonus - retryPenalty);
}

function calculateFlowRank() {
  if (game.practice) return "P";
  if (game.attempt === 1) return "S";
  if (game.attempt <= 3) return "A";
  if (game.attempt <= 7) return "B";
  if (game.attempt <= 15) return "C";
  return "D";
}

function saveFlowResult() {
  if (!currentLevel || game.practice) return;
  const rankOrder = { D: 1, C: 2, B: 3, A: 4, S: 5 };
  account.flowScores[currentLevel.id] = Math.max(Number(account.flowScores[currentLevel.id] || 0), game.flowScore);
  const previousRank = account.flowRanks[currentLevel.id] || "";
  if ((rankOrder[game.flowRank] || 0) > (rankOrder[previousRank] || 0)) account.flowRanks[currentLevel.id] = game.flowRank;
  localStorage.setItem("neon-flow-scores", JSON.stringify(account.flowScores));
  localStorage.setItem("neon-flow-ranks", JSON.stringify(account.flowRanks));
}

function setDead() {
  if (game.state !== State.PLAYING) return;
  game.state = State.DEAD;
  game.deathTimer = 0;
  game.shake = 18;
  playSfx("death");
  spawnBurst(player.x + player.w / 2, player.y + player.h / 2, 38, "#ff3fd2");
  game.flowScore = calculateFlowScore();
  showToast(`Attempt ${game.attempt}: ${Math.floor(game.progress * 100)}% | Flow ${game.flowScore}`);
  if (!game.practice) saveProgress(false);
}

function completeLevel() {
  game.state = State.COMPLETE;
  game.progress = 1;
  game.flowScore = calculateFlowScore();
  game.flowRank = calculateFlowRank();
  saveFlowResult();
  playSfx("complete");
  spawnBurst(player.x, player.y, 65, "#52faff");
  showToast(game.practice ? "Practice complete!" : `Level complete! Flow Rank ${game.flowRank}`);
  if (!game.practice) saveProgress(true);
}

async function saveProgress(completed = false) {
  if (!currentLevel || game.practice) return;
  account.progress[currentLevel.id] = Math.max(Number(account.progress[currentLevel.id] || 0), game.progress);
  localStorage.setItem("neon-progress", JSON.stringify(account.progress));
  if (!account.token) return;
  try {
    const result = await api("/api/progress", { method: "POST", body: { levelId: currentLevel.id, progress: game.progress, completed, runId: game.runId } });
    account.coins = result.coins ?? account.coins;
    account.quests = result.quests || account.quests;
    game.completionReward = result.reward || game.completionReward;
    if (result.reward) document.querySelector("#playing-title").textContent = `+${result.reward} NEON COINS`;
    updateAccountSummary();
  } catch (_) {}
}

function press() {
  if (game.state === State.IDLE) return;
  if (game.state === State.DEAD && game.deathTimer > 0.25) {
    input.held = false;
    input.blockUntilRelease = true;
    input.jumpBuffer = 0;
    retry();
    return;
  }
  if (game.state === State.COMPLETE) {
    showScreen(returnScreen);
    return;
  }
  if (!input.blockUntilRelease) {
    if (game.state === State.PLAYING && player.mode === "cube" && !player.grounded && player.coyoteTime <= 0) return;
    input.held = true;
    input.jumpBuffer = JUMP_BUFFER_TIME;
    if (game.state === State.PLAYING) tryCubeJump();
  }
}

function release() {
  input.held = false;
  input.blockUntilRelease = false;
  if (game.state === State.PLAYING && player.mode === "cube" && player.vy * player.gravity < 0) player.vy *= JUMP_RELEASE_CUT;
}

function togglePause() {
  if (game.state === State.PLAYING) {
    game.state = State.PAUSED;
    input.held = false;
    document.querySelector("#pause-button").textContent = "Resume";
  } else if (game.state === State.PAUSED) {
    game.state = State.PLAYING;
    document.querySelector("#pause-button").textContent = "Pause";
  }
}

window.addEventListener("keydown", (event) => {
  if (event.target.matches?.("input, textarea, select") || event.target.isContentEditable) return;
  if (["Space", "ArrowUp"].includes(event.code)) {
    event.preventDefault();
    if (!event.repeat) press();
  }
  if (event.code === "Escape" || event.code === "KeyP") {
    togglePause();
  }
  if (event.code === "KeyQ") togglePractice();
  if (event.code === "KeyR" && currentLevel) {
    input.blockUntilRelease = input.held;
    input.held = false;
    input.jumpBuffer = 0;
    retry();
  }
});
window.addEventListener("keyup", (event) => { if (["Space", "ArrowUp"].includes(event.code)) release(); });
document.querySelector(".game-shell").addEventListener("pointerdown", (event) => {
  if (event.target.closest?.("button, input, textarea, select, label")) return;
  press();
});
window.addEventListener("pointerup", release);
window.addEventListener("blur", () => {
  input.held = false;
  input.blockUntilRelease = false;
  input.jumpBuffer = 0;
  if (game.state === State.PLAYING) game.state = State.PAUSED;
});

function overlaps(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
function nearby(list, body, padding = TILE) {
  return list.filter((item) => item.x < body.x + body.w + padding && item.x + item.w > body.x - padding && item.y < body.y + body.h + padding && item.y + item.h > body.y - padding);
}

function tryCubeJump() {
  if (player.mode !== "cube" || (!player.grounded && player.coyoteTime <= 0) || (!input.held && input.jumpBuffer <= 0)) return false;
  player.vy = -JUMP_SPEED * player.gravity;
  player.grounded = false;
  player.coyoteTime = 0;
  input.jumpBuffer = 0;
  playSfx("jump");
  player.scaleX = .82;
  player.scaleY = 1.2;
  return true;
}

function landCube(impact, wasGrounded) {
  player.grounded = true;
  player.coyoteTime = COYOTE_TIME;
  if (tryCubeJump()) return;
  if (impact > 520) {
    player.vy = -125 * player.gravity;
    player.grounded = false;
    player.scaleX = 1.28;
    player.scaleY = .72;
  } else {
    player.vy = 0;
    if (!wasGrounded && impact > 110) playSfx("land");
  }
}

function movePlayer(dt) {
  const wasGrounded = player.grounded;
  input.jumpBuffer = Math.max(0, input.jumpBuffer - dt);
  player.coyoteTime = wasGrounded ? COYOTE_TIME : Math.max(0, player.coyoteTime - dt);
  tryCubeJump();
  player.portalGrace = Math.max(0, player.portalGrace - dt);
  player.spawnGrace = Math.max(0, player.spawnGrace - dt);
  player.grounded = false;
  if (player.mode === "ship") {
    player.vy += (input.held ? -1050 : 750) * player.gravity * levelGravity * dt;
    player.vy = Math.max(-480, Math.min(480, player.vy));
  } else {
    const gravityStrength = player.vy * player.gravity < 0 ? CUBE_RISE_GRAVITY : CUBE_FALL_GRAVITY;
    player.vy += gravityStrength * player.gravity * levelGravity * dt;
  }
  player.x += player.vx * dt;
  if (finishes.some((finish) => player.x + player.w / 2 >= finish.x + finish.w / 2)) return completeLevel();
  for (const block of nearby(solids, player)) {
    if (overlaps(player, block) && player.portalGrace <= 0 && player.spawnGrace <= 0) return setDead();
  }
  const oldBottom = player.y + player.h;
  const oldTop = player.y;
  player.y += player.vy * dt;
  for (const block of nearby(solids, player)) {
    if (!overlaps(player, block)) continue;
    if (player.mode === "ship") {
      if (player.portalGrace <= 0 && player.spawnGrace <= 0) return setDead();
      continue;
    }
    if (player.gravity > 0 && player.vy >= 0 && oldBottom <= block.y + 3) {
      const impact = player.vy;
      player.y = block.y - player.h;
      if (block.kind === "bounce") {
        player.vy = -880;
        playSfx("bounce");
        player.scaleX = .72;
        player.scaleY = 1.38;
        spawnBurst(block.x + TILE / 2, block.y, 12, "#77ff9c");
      } else landCube(impact, wasGrounded);
    } else if (player.gravity < 0 && player.vy <= 0 && oldTop >= block.y + block.h - 3) {
      const impact = Math.abs(player.vy);
      player.y = block.y + block.h;
      if (block.kind === "bounce") {
        player.vy = 880;
        playSfx("bounce");
        player.scaleX = .72;
        player.scaleY = 1.38;
        spawnBurst(block.x + TILE / 2, block.y + block.h, 12, "#77ff9c");
      } else landCube(impact, wasGrounded);
    } else if (player.portalGrace <= 0 && player.spawnGrace <= 0) return setDead();
  }
  for (const slope of nearby(slopes, player, 8)) {
    if (player.portalGrace > 0) continue;
    if (player.mode === "ship" || player.gravity < 0) {
      if (overlaps(player, slope) && player.spawnGrace <= 0) return setDead();
      continue;
    }
    const centerX = Math.max(0, Math.min(slope.w, player.x + player.w / 2 - slope.x));
    const surfaceY = slope.kind === "/" ? slope.y + slope.h - centerX * (slope.h / slope.w) : slope.y + centerX * (slope.h / slope.w);
    if (player.vy >= 0 && player.y + player.h >= surfaceY && oldBottom <= surfaceY + 10) {
      player.y = surfaceY - player.h;
      landCube(Math.abs(player.vy), wasGrounded);
    } else if (overlaps(player, slope) && player.y + player.h > surfaceY + 12 && player.spawnGrace <= 0) return setDead();
  }
  for (const spike of nearby(spikes, player, 8)) {
    if (player.portalGrace <= 0 && player.spawnGrace <= 0 && overlaps(player, { x: spike.x + spike.w * .25, y: spike.y + spike.h * .37, w: spike.w * .5, h: spike.h * .58 })) return setDead();
  }
  for (const pad of nearby(pads, player, 4)) {
    if (player.mode === "cube" && player.gravity > 0 && player.vy >= 0 && overlaps(player, { x: pad.x + pad.w * .08, y: pad.y + pad.h * .6, w: pad.w * .84, h: pad.h * .34 })) {
      player.y = pad.y - player.h + 2;
      player.vy = -800;
      playSfx("pad");
      player.scaleX = .76;
      player.scaleY = 1.3;
      spawnBurst(pad.x + TILE / 2, pad.y + 35, 12, "#fff45c");
    }
  }
  for (const portal of portals) {
    const hitbox = { x: portal.x + portal.w * .16, y: portal.y - portal.h * .5, w: portal.w * .68, h: portal.h * 2 };
    if (!portal.used && overlaps(player, hitbox)) activatePortal(portal);
  }
  if (player.mode === "cube" && player.grounded) {
    player.rotation = Math.round(player.rotation / (Math.PI / 2)) * (Math.PI / 2);
    if (!tryCubeJump() && Math.random() < dt * 13) spawnParticle(player.x, player.y + player.h, "#52faff", -90, -25, .3, 3);
  } else if (player.mode === "cube") player.rotation += 5.5 * player.gravity * dt;
  else player.rotation += (Math.atan2(player.vy, player.vx) - player.rotation) * Math.min(1, dt * 10);
  player.scaleX += (1 - player.scaleX) * Math.min(1, dt * 10);
  player.scaleY += (1 - player.scaleY) * Math.min(1, dt * 10);
  if (player.y > VIEW_H + TILE || player.y < -TILE * 2) setDead();
  if (!finishes.length && player.x > levelWidth - TILE * 5) completeLevel();
}

function activatePortal(portal) {
  portal.used = true;
  playSfx("portal");
  player.portalGrace = .24;
  if (portal.type === "S") {
    resizePlayerHitbox({ w: 40, h: 28 });
    player.mode = "ship";
    player.vy = 0;
    player.y = Math.max(TILE * 3, Math.min(FLOOR_ROW * TILE - player.h - TILE, portal.y + TILE / 2 - player.h / 2));
  } else if (portal.type === "C") {
    resizePlayerHitbox(activeSkin().hitbox || { w: 36, h: 36 });
    player.mode = "cube";
    player.vy *= .4;
  } else if (portal.type === "G") {
    player.gravity *= -1;
    player.vy = 120 * player.gravity;
  } else if (portal.type === "U") {
    player.gravity = -1;
    player.vy = -120;
  } else if (portal.type === "D") {
    player.gravity = 1;
    player.vy = 120;
  } else if (portal.type === "V") {
    player.vx = player.vx < 400 ? FAST_SPEED : BASE_SPEED;
  }
  player.x = Math.max(player.x, portal.x + portal.w * .55);
  player.scaleX = .68;
  player.scaleY = 1.38;
  spawnBurst(portal.x + TILE / 2, player.y + player.h / 2, 20, portalColor(portal.type));
}

function portalColor(type) {
  return { S: "#64f4ff", C: "#77ff9c", G: "#ff63d8", U: "#ff8eed", D: "#9e85ff", V: "#ffdf61" }[type];
}

function update(dt) {
  game.time += dt;
  game.attemptFlash = Math.max(0, game.attemptFlash - dt);
  game.beat = game.time * BPM / 60;
  game.shake = Math.max(0, game.shake - 48 * dt);
  if (game.state === State.PLAYING) {
    game.runTime += dt;
    movePlayer(dt);
    game.progress = Math.min(1, (player.x - TILE * 3) / Math.max(TILE, levelWidth - TILE * 8));
    game.flowScore = calculateFlowScore();
    game.sessionBest = Math.max(game.sessionBest, game.progress);
    createPracticeCheckpoint();
    game.cameraX += (Math.max(0, player.x - VIEW_W * .28) - game.cameraX) * Math.min(1, dt * 7);
    player.trailClock -= dt;
    if (player.trailClock <= 0) {
      player.trailClock = .03;
      trail.push({ x: player.x + player.w / 2, y: player.y + player.h / 2, life: 1, color: activeSkin().trail });
      if (trail.length > 180) trail.splice(0, trail.length - 180);
    }
  } else if (game.state === State.DEAD) game.deathTimer += dt;
  for (const p of particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 620 * dt;
  }
  for (const t of trail) t.life -= dt * 2.8;
  removeDead(particles); removeDead(trail);
}

function removeDead(list) { for (let i = list.length - 1; i >= 0; i--) if (list[i].life <= 0) list.splice(i, 1); }
function spawnParticle(x, y, color, vx, vy, life, size) {
  if (particles.length >= 650) particles.splice(0, particles.length - 649);
  particles.push({ x, y, color, vx, vy, life, maxLife: life, size, rotation: Math.random() * Math.PI });
}
function spawnBurst(x, y, count, color) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 90 + Math.random() * 360;
    spawnParticle(x, y, color, Math.cos(angle) * speed, Math.sin(angle) * speed, .35 + Math.random() * .55, 3 + Math.random() * 7);
  }
}

function roundedRect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function visible(body) { return body.x + body.w > game.cameraX - TILE && body.x < game.cameraX + VIEW_W + TILE; }
function activeCosmetic(id, type) { return cosmeticCatalog.find((item) => item.type === type && item.id === id) || cosmeticCatalog.find((item) => item.type === type); }
function activeSkin() { return activeCosmetic(account.equippedSkin, "skin"); }
function activeHat() { return activeCosmetic(account.equippedHat, "hat"); }
function activeGlasses() { return activeCosmetic(account.equippedGlasses, "glasses"); }
function resizePlayerHitbox(bounds) {
  const centerX = player.x + player.w / 2;
  const centerY = player.y + player.h / 2;
  player.w = bounds.w;
  player.h = bounds.h;
  player.x = centerX - player.w / 2;
  player.y = centerY - player.h / 2;
}
function withObjectRotation(body, draw) {
  ctx.save();
  if (body.rotation) {
    ctx.translate(body.x + body.w / 2, body.y + body.h / 2);
    ctx.rotate(body.rotation);
    ctx.translate(-(body.x + body.w / 2), -(body.y + body.h / 2));
  }
  draw();
  ctx.restore();
}
function drawBackground() {
  const beatFlash = Math.max(0, 1 - (game.beat % 1) * 4);
  const chaos = Math.min(1, Math.max(0, Number(currentLevel?.chaos || 0) / 100));
  const hue = (250 + game.progress * 150) % 360;
  const gradient = ctx.createLinearGradient(0, 0, VIEW_W, VIEW_H);
  gradient.addColorStop(0, `hsl(${hue} 75% ${8 + beatFlash * 4}%)`);
  gradient.addColorStop(1, `hsl(${(hue + 75) % 360} 85% 5%)`);
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save(); ctx.globalAlpha = .16 + beatFlash * .06; ctx.strokeStyle = "#6ffaff"; ctx.lineWidth = 1;
  const offset = (-game.cameraX * .18) % 64;
  for (let x = offset - 64; x < VIEW_W + 64; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, VIEW_H); ctx.stroke(); }
  for (let y = 0; y < VIEW_H; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VIEW_W, y); ctx.stroke(); }
  ctx.restore();
  if (chaos > 0) {
    ctx.save();
    ctx.globalAlpha = .025 + chaos * .075 + beatFlash * chaos * .035;
    ctx.strokeStyle = `hsl(${(hue + 145) % 360} 100% 75%)`;
    ctx.lineWidth = 1 + chaos;
    const diagonalOffset = (game.time * (24 + chaos * 72)) % 120;
    for (let x = -VIEW_H + diagonalOffset; x < VIEW_W + VIEW_H; x += Math.max(42, 120 - chaos * 65)) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x - VIEW_H, VIEW_H); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawWorld() {
  ctx.save();
  ctx.translate(-game.cameraX + (Math.random() - .5) * game.shake, (Math.random() - .5) * game.shake);
  if (game.practice && game.checkpoint) {
    const checkpointX = game.checkpoint.player.x + game.checkpoint.player.w / 2;
    ctx.save();
    ctx.globalAlpha = .75 + Math.sin(game.time * 5) * .2;
    ctx.strokeStyle = "#ffe667";
    ctx.shadowColor = "#ffe667";
    ctx.shadowBlur = 18;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(checkpointX, 90); ctx.lineTo(checkpointX, FLOOR_ROW * TILE); ctx.stroke();
    ctx.fillStyle = "#ffe667";
    ctx.beginPath(); ctx.arc(checkpointX, FLOOR_ROW * TILE - 8, 8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const block of solids) {
    if (!visible(block)) continue;
    withObjectRotation(block, () => {
      const bounce = block.kind === "bounce";
      ctx.shadowColor = bounce ? "#77ff9c" : "#a34cff"; ctx.shadowBlur = 12; ctx.fillStyle = bounce ? "#23875b" : "#3c1978"; ctx.fillRect(block.x + 2, block.y + 2, block.w - 4, block.h - 4);
      ctx.shadowBlur = 0; ctx.strokeStyle = bounce ? "#aaffcb" : "#d48aff"; ctx.lineWidth = 2; ctx.strokeRect(block.x + 3, block.y + 3, block.w - 6, block.h - 6);
    });
  }
  for (const slope of slopes) {
    if (!visible(slope)) continue;
    withObjectRotation(slope, () => {
      ctx.beginPath();
      if (slope.kind === "/") {
        ctx.moveTo(slope.x, slope.y + slope.h); ctx.lineTo(slope.x + slope.w, slope.y); ctx.lineTo(slope.x + slope.w, slope.y + slope.h);
      } else {
        ctx.moveTo(slope.x, slope.y); ctx.lineTo(slope.x + slope.w, slope.y + slope.h); ctx.lineTo(slope.x, slope.y + slope.h);
      }
      ctx.closePath(); ctx.shadowColor = "#a34cff"; ctx.shadowBlur = 12; ctx.fillStyle = "#6732b3"; ctx.fill(); ctx.shadowBlur = 0; ctx.strokeStyle = "#d48aff"; ctx.stroke();
    });
  }
  for (const spike of spikes) {
    if (!visible(spike)) continue;
    ctx.save();
    if (spike.kind === "saw") {
      ctx.save(); ctx.translate(spike.x + spike.w / 2, spike.y + spike.h / 2); ctx.rotate(game.time * 3 + spike.rotation);
      ctx.shadowColor = "#ff315f"; ctx.shadowBlur = 18; ctx.fillStyle = "#ff416c";
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const angle = i * Math.PI / 8;
        const radius = (i % 2 ? 15 : 23) * spike.scale;
        ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
      ctx.closePath(); ctx.fill(); ctx.fillStyle = "#21071a"; ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      ctx.restore();
      continue;
    }
    withObjectRotation(spike, () => {
      ctx.beginPath(); ctx.moveTo(spike.x + 3, spike.y + spike.h - 2); ctx.lineTo(spike.x + spike.w / 2, spike.y + 3); ctx.lineTo(spike.x + spike.w - 3, spike.y + spike.h - 2); ctx.closePath();
      ctx.shadowColor = "#ff2ead"; ctx.shadowBlur = 18; ctx.fillStyle = "#ff3cae"; ctx.fill(); ctx.shadowBlur = 0; ctx.strokeStyle = "#ffd1f0"; ctx.stroke();
    });
    ctx.restore();
  }
  for (const pad of pads) {
    if (!visible(pad)) continue;
    ctx.shadowColor = "#fff43c"; ctx.shadowBlur = 20; ctx.fillStyle = "#ffe83c"; roundedRect(pad.x + 3, pad.y + 31, TILE - 6, 14, 7); ctx.fill();
  }
  for (const finish of finishes) {
    if (!visible(finish)) continue;
    ctx.save();
    ctx.translate(finish.x + finish.w / 2, finish.y + finish.h / 2);
    ctx.shadowColor = "#52faff"; ctx.shadowBlur = 20;
    for (let row = -2; row < 2; row++) for (let column = -2; column < 2; column++) {
      ctx.fillStyle = (row + column) % 2 ? "#15122b" : "#ffffff";
      ctx.fillRect(column * finish.w / 4, row * finish.h / 4, finish.w / 4, finish.h / 4);
    }
    ctx.strokeStyle = "#52faff"; ctx.lineWidth = 3; ctx.strokeRect(-finish.w / 2, -finish.h / 2, finish.w, finish.h);
    ctx.restore();
  }
  for (const portal of portals) {
    if (!visible(portal)) continue;
    const color = portalColor(portal.type);
    ctx.save(); ctx.translate(portal.x + TILE / 2, portal.y + TILE / 2); ctx.rotate(game.time * 1.8);
    ctx.strokeStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 22; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(0, 0, 17, 28, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.rotate(-game.time * 3.6); ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, 25, 35, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = color; ctx.font = "900 12px Trebuchet MS"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(portal.type, 0, 0); ctx.restore();
  }
  for (const label of levelTexts) {
    if (label.x + label.w < game.cameraX - 200 || label.x - label.w > game.cameraX + VIEW_W + 200) continue;
    ctx.save(); ctx.translate(label.x, label.y); ctx.rotate(label.rotation); ctx.scale(label.scale, label.scale);
    drawTextBox(ctx, label.text, label.w, label.h); ctx.restore();
  }
  for (const t of trail) { ctx.globalAlpha = Math.max(0, t.life) * .3; ctx.fillStyle = t.color || "#36eaff"; ctx.fillRect(t.x - 11, t.y - 11, 22, 22); }
  ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  for (const p of particles) {
    ctx.save(); ctx.globalAlpha = Math.max(0, p.life / p.maxLife); ctx.translate(p.x, p.y); ctx.rotate(p.rotation + p.life * 4); ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size); ctx.restore();
  }
  if (game.state !== State.DEAD && game.state !== State.IDLE) drawPlayer();
  ctx.restore();
}

function drawPlayer() {
  const skin = activeSkin();
  ctx.save(); ctx.translate(player.x + player.w / 2, player.y + player.h / 2); ctx.rotate(player.rotation); ctx.scale(player.scaleX, player.scaleY);
  ctx.shadowColor = skin.trail; ctx.shadowBlur = 22; ctx.fillStyle = skin.primary;
  if (player.mode === "ship") {
    ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(-17, -14); ctx.lineTo(-11, 0); ctx.lineTo(-17, 14); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0; ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = "#ff64d8"; ctx.fillRect(-23, -7, 10, 14);
  } else {
    traceSkinShape(ctx, skin.shape);
    ctx.fill();
    ctx.shadowBlur = 0; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = skin.secondary;
    if (skin.shape === "circuit") {
      ctx.fillRect(-12, -3, 24, 6); ctx.fillRect(-3, -12, 6, 24);
    } else {
      ctx.fillRect(-11, -8, 7, 8); ctx.fillRect(4, -8, 7, 8); ctx.fillRect(-9, 7, 18, 5);
    }
  }
  drawHat(ctx, activeHat());
  drawGlasses(ctx, activeGlasses());
  ctx.restore();
}

function traceSkinShape(drawContext, shape) {
  drawContext.beginPath();
  if (shape === "diamond") {
    drawContext.moveTo(0, -21); drawContext.lineTo(21, 0); drawContext.lineTo(0, 21); drawContext.lineTo(-21, 0);
  } else if (shape === "fang") {
    drawContext.moveTo(-19, -19); drawContext.lineTo(19, -19); drawContext.lineTo(13, 19); drawContext.lineTo(0, 10); drawContext.lineTo(-13, 19);
  } else if (shape === "crown") {
    drawContext.moveTo(-19, 17); drawContext.lineTo(-19, -14); drawContext.lineTo(-8, -3); drawContext.lineTo(0, -19); drawContext.lineTo(8, -3); drawContext.lineTo(19, -14); drawContext.lineTo(19, 17);
  } else if (shape === "orb") {
    drawContext.arc(0, 0, 19, 0, Math.PI * 2);
  } else if (shape === "shard") {
    drawContext.moveTo(0, -22); drawContext.lineTo(16, -5); drawContext.lineTo(11, 19); drawContext.lineTo(-10, 19); drawContext.lineTo(-16, -5);
  } else if (shape === "bolt") {
    drawContext.moveTo(-4, -21); drawContext.lineTo(17, -21); drawContext.lineTo(5, -3); drawContext.lineTo(17, -3); drawContext.lineTo(-10, 22); drawContext.lineTo(-4, 3); drawContext.lineTo(-17, 3);
  } else if (shape === "hex") {
    drawContext.moveTo(-11, -19); drawContext.lineTo(11, -19); drawContext.lineTo(20, 0); drawContext.lineTo(11, 19); drawContext.lineTo(-11, 19); drawContext.lineTo(-20, 0);
  } else {
    drawContext.rect(-19, -19, 38, 38);
  }
  drawContext.closePath();
}

function drawHat(drawContext, hat) {
  if (!hat || hat.style === "none") return;
  drawContext.save();
  drawContext.fillStyle = hat.color || "#ffe85c";
  drawContext.strokeStyle = hat.accent || "#fff";
  drawContext.lineWidth = 2;
  drawContext.shadowColor = hat.color || "#ffe85c";
  drawContext.shadowBlur = 9;
  if (hat.style === "cap") {
    drawContext.beginPath(); drawContext.arc(0, -19, 14, Math.PI, 0); drawContext.lineTo(14, -18); drawContext.lineTo(-14, -18); drawContext.closePath(); drawContext.fill(); drawContext.stroke();
    drawContext.fillRect(7, -19, 14, 4);
  } else if (hat.style === "crown") {
    drawContext.beginPath(); drawContext.moveTo(-17, -19); drawContext.lineTo(-14, -34); drawContext.lineTo(-5, -25); drawContext.lineTo(0, -38); drawContext.lineTo(7, -25); drawContext.lineTo(16, -34); drawContext.lineTo(17, -19); drawContext.closePath(); drawContext.fill(); drawContext.stroke();
  } else if (hat.style === "wizard") {
    drawContext.beginPath(); drawContext.moveTo(-17, -19); drawContext.lineTo(3, -46); drawContext.lineTo(14, -19); drawContext.closePath(); drawContext.fill(); drawContext.stroke();
    drawContext.fillStyle = hat.accent; drawContext.fillRect(-20, -21, 40, 4);
  } else if (hat.style === "halo") {
    drawContext.beginPath(); drawContext.ellipse(0, -30, 19, 5, 0, 0, Math.PI * 2); drawContext.stroke();
  } else if (hat.style === "horns") {
    drawContext.beginPath(); drawContext.moveTo(-17, -17); drawContext.lineTo(-22, -36); drawContext.lineTo(-7, -20); drawContext.moveTo(17, -17); drawContext.lineTo(22, -36); drawContext.lineTo(7, -20); drawContext.stroke();
  }
  drawContext.restore();
}

function drawGlasses(drawContext, glasses) {
  if (!glasses || glasses.style === "none") return;
  drawContext.save();
  drawContext.fillStyle = glasses.color || "#111";
  drawContext.strokeStyle = glasses.accent || "#fff";
  drawContext.lineWidth = 2.2;
  drawContext.shadowColor = glasses.accent || glasses.color;
  drawContext.shadowBlur = 7;
  if (glasses.style === "visor") {
    drawContext.beginPath(); drawContext.roundRect(-17, -10, 34, 13, 4); drawContext.fill(); drawContext.stroke();
  } else if (glasses.style === "star") {
    traceStar(drawContext, -9, -4, 8, 4); drawContext.fill(); drawContext.stroke();
    traceStar(drawContext, 9, -4, 8, 4); drawContext.fill(); drawContext.stroke();
  } else if (glasses.style === "heart") {
    drawContext.beginPath(); drawContext.moveTo(-17, -6); drawContext.bezierCurveTo(-17, -14, -5, -14, -5, -5); drawContext.lineTo(-11, 4); drawContext.lineTo(-17, -5);
    drawContext.moveTo(5, -5); drawContext.bezierCurveTo(5, -14, 17, -14, 17, -6); drawContext.lineTo(11, 4); drawContext.closePath(); drawContext.fill(); drawContext.stroke();
  } else {
    drawContext.fillRect(-17, -10, 14, 11); drawContext.fillRect(3, -10, 14, 11);
    drawContext.strokeRect(-17, -10, 14, 11); drawContext.strokeRect(3, -10, 14, 11);
    drawContext.fillRect(-4, -7, 8, 3);
    if (glasses.style === "pixel") {
      drawContext.fillStyle = glasses.accent; drawContext.fillRect(-13, -7, 4, 4); drawContext.fillRect(7, -7, 4, 4);
    }
  }
  drawContext.restore();
}

function traceStar(drawContext, x, y, outer, inner) {
  drawContext.beginPath();
  for (let point = 0; point < 10; point++) {
    const angle = -Math.PI / 2 + point * Math.PI / 5;
    const radius = point % 2 ? inner : outer;
    drawContext.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  }
  drawContext.closePath();
}

function text(value, x, y, size, color, align = "center") {
  ctx.save(); ctx.font = `900 ${size}px "NeonDash", "Arial Narrow", sans-serif`; ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = size * .25; ctx.fillText(value, x, y); ctx.restore();
}

function drawTextBox(drawContext, value, width, height) {
  drawContext.save();
  drawContext.fillStyle = "#10082fd9";
  drawContext.strokeStyle = "#65f4ff";
  drawContext.lineWidth = Math.max(2, Math.min(width, height) * .035);
  drawContext.shadowColor = "#52faff";
  drawContext.shadowBlur = Math.max(8, Math.min(width, height) * .18);
  drawContext.fillRect(-width / 2, -height / 2, width, height);
  drawContext.strokeRect(-width / 2 + 2, -height / 2 + 2, width - 4, height - 4);
  drawContext.shadowBlur = Math.max(6, height * .12);
  drawContext.fillStyle = "#ffffff";
  drawContext.textAlign = "center";
  drawContext.textBaseline = "middle";
  let fontSize = Math.max(8, Math.min(58, height * .43));
  do {
    drawContext.font = `900 ${fontSize}px "NeonDash", sans-serif`;
    if (drawContext.measureText(value).width <= width * .84) break;
    fontSize -= 1;
  } while (fontSize > 8);
  drawContext.fillText(value, 0, 0, width * .88);
  drawContext.restore();
}

function drawHUD() {
  if (game.state === State.IDLE) return;
  ctx.fillStyle = "#ffffff22"; roundedRect(390, 24, 500, 12, 6); ctx.fill();
  const gradient = ctx.createLinearGradient(390, 0, 890, 0); gradient.addColorStop(0, "#52faff"); gradient.addColorStop(1, "#ef4cff");
  ctx.fillStyle = gradient; roundedRect(390, 24, 500 * game.progress, 12, 6); ctx.fill(); text(`${Math.floor(game.progress * 100)}%`, 640, 57, 17, "#fff");
  if (game.sessionBest > 0) {
    const bestX = 390 + 500 * Math.min(1, game.sessionBest);
    ctx.fillStyle = "#ffe667"; ctx.fillRect(bestX - 1, 18, 3, 24);
  }
  text(`ATTEMPT ${game.attempt}`, 28, 66, 18, "#ffffff", "left");
  text(`${player.mode.toUpperCase()}  ${player.gravity < 0 ? "REVERSE" : "NORMAL"}  ${Math.round(player.vx)}  CHAOS ${currentLevel?.chaos || 0}%`, 1180, 32, 12, "#a9eaff");
  text(`FLOW ${game.flowScore}`, 1250, 62, 12, "#ffe667", "right");
  if (game.practice) text(`PRACTICE  CHECKPOINT ${Math.floor(game.checkpointProgress * 100)}%`, 28, 94, 13, "#ffe667", "left");
  text("TAP / CLICK ANYWHERE TO JUMP", 640, 670, 13, "#b9aee0");
  if (game.attemptFlash > 0 && game.state === State.PLAYING) {
    ctx.save(); ctx.globalAlpha = Math.min(1, game.attemptFlash * 2); text(`ATTEMPT ${game.attempt}`, 640, 300, 48, "#ffffff"); ctx.restore();
  }
  if ([State.DEAD, State.COMPLETE, State.PAUSED].includes(game.state)) {
    ctx.fillStyle = "#03010bbd"; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const label = game.state === State.DEAD ? "SHATTERED" : game.state === State.COMPLETE ? game.practice ? "PRACTICE COMPLETE" : "LEVEL COMPLETE" : "PAUSED";
    text(label, 640, 320, 64, game.state === State.DEAD ? "#ff4cbd" : "#52faff");
    text(`ATTEMPT ${game.attempt}`, 640, 365, 21, "#f0c8ff");
    if (game.state === State.COMPLETE) text(`FLOW RANK ${game.flowRank}  |  SCORE ${game.flowScore}`, 640, 402, 19, "#ffe667");
    if (game.state === State.COMPLETE) text(game.practice ? "NO REWARDS IN PRACTICE MODE" : game.completionReward ? `+${game.completionReward} NEON COINS` : "SIGN IN TO EARN 25 NEON COINS", 640, 435, 18, "#ffdf61");
    text(game.state === State.COMPLETE ? `CLICK TO RETURN TO ${returnScreen === "builder" ? "BUILDER" : "LEVELS"}` : game.state === State.DEAD ? `FLOW ${game.flowScore}  |  CLICK TO RETRY` : "PRESS P OR ESC TO RESUME", 640, 468, 18, "#fff");
  }
}

function render() { ctx.clearRect(0, 0, VIEW_W, VIEW_H); drawBackground(); drawWorld(); drawHUD(); }
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = VIEW_W * dpr; canvas.height = VIEW_H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resize);

function ensureAudio() {
  if (audio) {
    resumeAudio();
    return;
  }
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  const context = new AudioCtx();
  const master = context.createGain();
  const music = context.createGain();
  const sfx = context.createGain();
  const compressor = context.createDynamicsCompressor();
  master.gain.value = 0;
  music.gain.value = 0;
  sfx.gain.value = 0;
  compressor.threshold.value = -18;
  compressor.knee.value = 18;
  compressor.ratio.value = 5;
  music.connect(master);
  sfx.connect(master);
  master.connect(compressor).connect(context.destination);
  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const noiseData = noise.getChannelData(0);
  for (let index = 0; index < noiseData.length; index++) noiseData[index] = Math.random() * 2 - 1;
  audio = { context, master, music, sfx, noise, step: 0, nextStep: context.currentTime + .05, timer: 0 };
  updateAudioGains();
  audio.timer = setInterval(scheduleMusic, 45);
  resumeAudio();
}

function resumeAudio() {
  if (audio?.context.state !== "running" && audio?.context.state !== "closed") audio.context.resume().catch(() => {});
}

function updateAudioGains() {
  if (!audio) return;
  const now = audio.context.currentTime;
  audio.master.gain.setTargetAtTime(audioSettings.muted ? 0 : 1, now, .02);
  audio.music.gain.setTargetAtTime(audioSettings.music * .42, now, .03);
  audio.sfx.gain.setTargetAtTime(audioSettings.sfx * .72, now, .02);
  document.querySelector("#audio-toggle").textContent = audioSettings.muted ? "SOUND OFF" : "SOUND ON";
}

function synthNote(frequency, time, duration, volume, type = "square", destination = audio?.music, slideTo = 0) {
  if (!audio || !destination) return;
  const oscillator = audio.context.createOscillator();
  const gain = audio.context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(Math.max(20, frequency), time);
  if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), time + duration);
  gain.gain.setValueAtTime(.0001, time);
  gain.gain.exponentialRampToValueAtTime(Math.max(.0002, volume), time + .008);
  gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
  oscillator.connect(gain).connect(destination);
  oscillator.start(time);
  oscillator.stop(time + duration + .03);
}

function noiseHit(time, duration, volume, cutoff = 1800, destination = audio?.music) {
  if (!audio || !destination) return;
  const source = audio.context.createBufferSource();
  const filter = audio.context.createBiquadFilter();
  const gain = audio.context.createGain();
  source.buffer = audio.noise;
  filter.type = "highpass";
  filter.frequency.value = cutoff;
  gain.gain.setValueAtTime(Math.max(.0002, volume), time);
  gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
  source.connect(filter).connect(gain).connect(destination);
  source.start(time);
  source.stop(time + duration);
}

function kick(time, volume = .65) {
  if (!audio) return;
  const oscillator = audio.context.createOscillator();
  const gain = audio.context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(145, time);
  oscillator.frequency.exponentialRampToValueAtTime(42, time + .13);
  gain.gain.setValueAtTime(volume, time);
  gain.gain.exponentialRampToValueAtTime(.0001, time + .16);
  oscillator.connect(gain).connect(audio.music);
  oscillator.start(time);
  oscillator.stop(time + .18);
}

function scheduleMusic() {
  if (!audio || audio.context.state !== "running") return;
  const stepTime = 60 / BPM / 4;
  if (audio.nextStep < audio.context.currentTime - .2) audio.nextStep = audio.context.currentTime + .03;
  while (audio.nextStep < audio.context.currentTime + .18) {
    scheduleMusicStep(audio.step, audio.nextStep);
    audio.nextStep += stepTime;
    audio.step = (audio.step + 1) % 32;
  }
}

function scheduleMusicStep(step, time) {
  const active = game.state === State.PLAYING;
  const bass = [55, 55, 65.41, 55, 73.42, 65.41, 49, 49, 55, 55, 65.41, 73.42, 82.41, 73.42, 65.41, 49];
  const lead = [440, 523.25, 659.25, 587.33, 493.88, 587.33, 659.25, 783.99];
  if (step % (active ? 4 : 8) === 0) kick(time, active ? .58 : .28);
  if (active && step % 8 === 4) noiseHit(time, .12, .12, 650);
  if (step % 2 === 1) noiseHit(time, .035, active ? .045 : .018, 5000);
  if (step % 2 === 0) synthNote(bass[(step / 2) % bass.length], time, .16, active ? .13 : .07, "sawtooth");
  if (step % 4 === 2) synthNote(lead[Math.floor(step / 4) % lead.length], time, active ? .14 : .3, active ? .055 : .026, "square");
  if (step % 16 === 0) {
    const root = step ? 65.41 : 55;
    [root * 2, root * 2.5, root * 3].forEach((note, index) => synthNote(note, time + index * .012, 1.35, active ? .022 : .032, "triangle"));
  }
}

function playSfx(name) {
  ensureAudio();
  if (!audio || audioSettings.muted) return;
  const now = audio.context.currentTime + .002;
  const tone = (frequency, duration, volume, type = "square", slideTo = 0, delay = 0) => synthNote(frequency, now + delay, duration, volume, type, audio.sfx, slideTo);
  if (name === "jump") tone(330, .11, .16, "square", 620);
  else if (name === "land") { tone(105, .07, .09, "triangle", 70); noiseHit(now, .045, .035, 900, audio.sfx); }
  else if (name === "bounce") { tone(190, .16, .2, "square", 760); tone(380, .12, .1, "triangle", 920, .04); }
  else if (name === "pad") { tone(260, .18, .2, "square", 980); tone(520, .14, .1, "triangle", 1250, .035); }
  else if (name === "portal") { tone(220, .22, .12, "sine", 880); noiseHit(now, .16, .055, 2400, audio.sfx); }
  else if (name === "death") { tone(240, .42, .24, "sawtooth", 42); noiseHit(now, .42, .16, 300, audio.sfx); }
  else if (name === "complete") [523.25, 659.25, 783.99, 1046.5].forEach((note, index) => tone(note, .32, .13, "square", 0, index * .1));
  else if (name === "purchase") [440, 659.25, 880].forEach((note, index) => tone(note, .18, .11, "triangle", 0, index * .065));
  else if (name === "coin") [660, 880, 1320].forEach((note, index) => tone(note, .12, .09, "square", 0, index * .045));
  else if (name === "start") { tone(165, .24, .12, "sawtooth", 440); tone(440, .22, .08, "square", 0, .12); }
  else if (name === "click") tone(520, .045, .045, "square", 680);
  else if (name === "error") tone(170, .14, .09, "sawtooth", 110);
}

const API_BASE = location.protocol === "file:" ? "http://localhost:3000" : "";
async function api(url, options = {}) {
  try {
    const response = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers: { "Content-Type": "application/json", ...(account.token ? { Authorization: `Bearer ${account.token}` } : {}) },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Request failed");
    return data;
  } catch (error) {
    if (error instanceof TypeError) throw new Error("Backend is offline. Run start-server.bat, then try again.");
    throw error;
  }
}

async function checkBackend() {
  const status = document.querySelector("#backend-status");
  try {
    await api("/api/health");
    status.textContent = "Backend online. Accounts and publishing are ready.";
    status.classList.add("online");
  } catch (_) {
    status.textContent = "Backend offline. Run start-server.bat before creating an account.";
    status.classList.remove("online");
  }
}

function renderLevelCards() {
  const grid = document.querySelector("#level-grid");
  grid.innerHTML = "";
  const query = document.querySelector("#official-search").value.trim().toLowerCase();
  const difficulty = document.querySelector("#difficulty-filter").value;
  const completion = document.querySelector("#completion-filter").value;
  const levels = builtInLevels.filter((level, index) => {
    const progress = Number(account.progress[level.id] || 0);
    const matchesQuery = !query || level.title.toLowerCase().includes(query) || String(index + 1).includes(query);
    const matchesDifficulty = !difficulty || level.difficulty === difficulty;
    const matchesCompletion = !completion || (completion === "complete" ? progress >= 1 : progress < 1);
    return matchesQuery && matchesDifficulty && matchesCompletion;
  });
  const fragment = document.createDocumentFragment();
  for (const level of levels) fragment.append(makeCard(level, "levels"));
  grid.append(fragment);
  document.querySelector("#level-results").textContent = `Showing all ${levels.length} levels`;
}

function makeCard(level, source) {
  const progress = Number(account.progress[level.id] || 0);
  const bestFlow = Number(account.flowScores[level.id] || 0);
  const bestRank = account.flowRanks[level.id] || "";
  const card = document.createElement(source === "community" ? "article" : "button");
  card.className = `level-card difficulty-${String(level.difficulty || "community").toLowerCase().replace(/\s+/g, "-")}`;
  const levelNumber = source === "levels" ? Number(level.id.replace("official-", "")) : 0;
  card.innerHTML = `${levelNumber ? `<span class="level-number">LEVEL ${levelNumber}${bestRank ? ` | FLOW ${bestRank} ${bestFlow}` : ""}</span>` : ""}<strong>${escapeText(level.title)}</strong><small>${escapeText(level.difficulty || `by ${level.author}`)}${levelNumber ? ` | CHAOS ${level.chaos}%` : ""}${progress > 0 && progress < 1 ? ` | BEST ${Math.floor(progress * 100)}%` : ""}</small>${level.remixOf ? '<small>REMIX</small>' : ""}${progress >= 1 ? '<b class="complete">COMPLETE</b>' : ""}<span class="bar"><i style="width:${progress * 100}%"></i></span>`;
  if (source === "community") {
    const stats = document.createElement("div");
    stats.className = "mini-stats";
    stats.textContent = `+${level.likes || 0}  -${level.dislikes || 0}  ${level.comments?.length || 0} comments`;
    const actions = document.createElement("div");
    actions.className = "mini-actions";
    const play = document.createElement("button"); play.textContent = "Play"; play.className = "primary";
    const details = document.createElement("button"); details.textContent = "Details";
    play.addEventListener("click", () => startLevel(level, source));
    details.addEventListener("click", () => openLevelDetail(level));
    actions.append(play, details);
    card.append(stats, actions);
  } else card.addEventListener("click", () => startLevel(level, source));
  return card;
}

async function loadCommunity() {
  const grid = document.querySelector("#community-grid");
  grid.innerHTML = "<p>Loading levels...</p>";
  try {
    communityLevels = await api("/api/levels");
    renderCommunitySearch();
  } catch (_) {
    grid.innerHTML = "<p>Start the game through the local server to load community levels.</p>";
  }
}

function renderCommunitySearch() {
  const grid = document.querySelector("#community-grid");
  const query = document.querySelector("#community-search").value.trim().toLowerCase();
  const levels = communityLevels.filter((level) => `${level.title} ${level.author}`.toLowerCase().includes(query));
  grid.innerHTML = levels.length ? "" : `<p>${query ? "No levels match that search." : "No published levels yet. Build the first one."}</p>`;
  levels.forEach((level) => grid.append(makeCard(level, "community")));
}

function openLevelDetail(level) {
  selectedCommunityLevel = level;
  document.querySelector("#detail-title").textContent = level.title;
  document.querySelector("#detail-author").textContent = `Created by ${level.author}${level.remixOf ? " · Remix" : ""}`;
  document.querySelector("#detail-stats").innerHTML = `<span>${level.likes || 0} likes</span><span>${level.dislikes || 0} dislikes</span><span>${level.comments?.length || 0} comments</span>`;
  document.querySelector("#detail-like").textContent = level.reaction === "like" ? "Liked" : "Like";
  document.querySelector("#detail-dislike").textContent = level.reaction === "dislike" ? "Disliked" : "Dislike";
  document.querySelector("#detail-edit").classList.toggle("hidden", !level.canEdit);
  const comments = document.querySelector("#comments-list");
  comments.innerHTML = level.comments?.length ? "" : "<p>No comments yet.</p>";
  for (const comment of level.comments || []) {
    const item = document.createElement("div");
    item.className = "comment";
    item.innerHTML = `<strong>${escapeText(comment.author)}</strong><p>${escapeText(comment.text)}</p>`;
    if (comment.author !== account.username) {
      const actions = document.createElement("div");
      actions.className = "comment-actions";
      const report = document.createElement("button");
      report.textContent = comment.reported ? "Reported" : "Report";
      report.disabled = Boolean(comment.reported);
      report.addEventListener("click", () => reportComment(comment.id));
      actions.append(report);
      item.append(actions);
    }
    comments.append(item);
  }
  showScreen("level-detail");
}

async function reactToLevel(reaction) {
  if (!selectedCommunityLevel) return;
  try {
    const next = selectedCommunityLevel.reaction === reaction ? "" : reaction;
    selectedCommunityLevel = await api(`/api/levels/${selectedCommunityLevel.id}/react`, { method: "POST", body: { reaction: next } });
    replaceCommunityLevel(selectedCommunityLevel);
    openLevelDetail(selectedCommunityLevel);
  } catch (error) { document.querySelector("#detail-message").textContent = error.message; }
}

function replaceCommunityLevel(level) {
  const index = communityLevels.findIndex((item) => item.id === level.id);
  if (index >= 0) communityLevels[index] = level;
  else communityLevels.unshift(level);
}

async function postComment() {
  if (!selectedCommunityLevel) return;
  try {
    selectedCommunityLevel = await api(`/api/levels/${selectedCommunityLevel.id}/comments`, { method: "POST", body: { text: document.querySelector("#comment-input").value } });
    document.querySelector("#comment-input").value = "";
    replaceCommunityLevel(selectedCommunityLevel);
    openLevelDetail(selectedCommunityLevel);
  } catch (error) { document.querySelector("#detail-message").textContent = error.message; }
}

async function reportComment(commentId) {
  if (!selectedCommunityLevel) return;
  try {
    selectedCommunityLevel = await api(`/api/levels/${selectedCommunityLevel.id}/comments/${commentId}/report`, { method: "POST" });
    replaceCommunityLevel(selectedCommunityLevel);
    openLevelDetail(selectedCommunityLevel);
    document.querySelector("#detail-message").textContent = "Comment reported for moderation.";
  } catch (error) { document.querySelector("#detail-message").textContent = error.message; }
}

async function remixSelectedLevel() {
  if (!selectedCommunityLevel) return;
  try {
    const remix = await api(`/api/levels/${selectedCommunityLevel.id}/remix`, { method: "POST" });
    loadLevelIntoEditor(remix);
    showScreen("builder");
    document.querySelector("#builder-message").textContent = "Remix created. It is yours to edit.";
  } catch (error) { document.querySelector("#detail-message").textContent = error.message; }
}

function escapeText(value) {
  const span = document.createElement("span"); span.textContent = value; return span.innerHTML;
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 1800);
}

function updateAccountSummary() {
  const completed = Object.values(account.progress).filter((progress) => Number(progress) >= 1).length;
  const best = Math.max(0, ...Object.values(account.progress).map((progress) => Number(progress) || 0));
  const sRanks = Object.values(account.flowRanks).filter((rank) => rank === "S").length;
  document.querySelector("#home-stats").innerHTML = `<span>${completed} levels complete</span><span>${Math.floor(best * 100)}% best run</span><span>${sRanks} S ranks</span><span>${builtInLevels.length} official levels</span>`;
  document.querySelector("#account-summary").textContent = account.username ? `${account.username} · ${account.coins} Neon Coins` : "Playing as guest";
}

function applyAccount(data) {
  Object.assign(account, {
    username: data.username ?? account.username,
    token: data.token ?? account.token,
    progress: { ...account.progress, ...(data.progress || {}) },
    bio: data.bio ?? account.bio,
    coins: data.coins ?? account.coins,
    ownedSkins: data.ownedSkins || account.ownedSkins,
    ownedCosmetics: data.ownedCosmetics || account.ownedCosmetics,
    equippedSkin: data.equippedSkin || account.equippedSkin,
    equippedHat: data.equippedHat || account.equippedHat,
    equippedGlasses: data.equippedGlasses || account.equippedGlasses,
    friends: data.friends || account.friends,
    quests: data.quests || account.quests,
  });
  localStorage.setItem("neon-token-user", account.username);
  localStorage.setItem("neon-token", account.token);
  localStorage.setItem("neon-progress", JSON.stringify(account.progress));
  updateAccountSummary();
}

async function authenticate(mode) {
  const message = document.querySelector("#auth-message");
  try {
    const data = await api(`/api/${mode}`, { method: "POST", body: { username: document.querySelector("#username").value, password: document.querySelector("#password").value } });
    applyAccount(data);
    message.textContent = `Welcome, ${account.username}.`; setTimeout(() => showScreen("home"), 500);
  } catch (error) { message.textContent = error.message; }
}

async function refreshMe() {
  if (!account.token) return;
  try { applyAccount(await api("/api/me")); } catch (_) {}
}

async function renderProfile() {
  await refreshMe();
  document.querySelector("#profile-name").textContent = account.username || "Guest";
  document.querySelector("#profile-coins").textContent = `${account.coins} Neon Coins`;
  document.querySelector("#profile-bio").value = account.bio || "";
  const skin = activeSkin();
  document.querySelector("#profile-avatar").style.background = `linear-gradient(135deg, ${skin.primary}, ${skin.secondary})`;
  const friends = document.querySelector("#friends-list");
  friends.innerHTML = account.friends.length ? "" : "<p>No friends yet.</p>";
  account.friends.forEach((username) => friends.append(makePerson({ username, bio: "" }, true)));
}

function makePerson(person, friend = false) {
  const row = document.createElement("div"); row.className = "person";
  row.innerHTML = `<div><strong>${escapeText(person.username)}</strong><p>${escapeText(person.bio || "No bio yet.")}</p></div>`;
  const button = document.createElement("button"); button.textContent = friend ? "Remove" : account.friends.includes(person.username) ? "Friends" : "Add Friend";
  button.addEventListener("click", async () => {
    try { applyAccount(await api(`/api/friends/${person.username}`, { method: "POST" })); renderProfile(); } catch (error) { document.querySelector("#profile-message").textContent = error.message; }
  });
  row.append(button);
  return row;
}

async function searchPlayers() {
  const results = document.querySelector("#player-results");
  try {
    const users = await api(`/api/users?q=${encodeURIComponent(document.querySelector("#player-search").value)}`);
    results.innerHTML = users.length ? "" : "<p>No players found.</p>";
    users.forEach((user) => results.append(makePerson(user)));
  } catch (error) { results.innerHTML = `<p>${escapeText(error.message)}</p>`; }
}

async function loadShop() {
  await refreshCosmeticCatalog();
  await refreshMe();
  document.querySelector("#shop-coins").textContent = `${account.coins} Neon Coins`;
  const grid = document.querySelector("#shop-grid"); grid.innerHTML = "";
  for (const type of ["skin", "hat", "glasses"]) {
    const heading = document.createElement("h3");
    heading.className = "shop-section-title";
    heading.textContent = type === "skin" ? "Body Skins" : type === "hat" ? "Hats" : "Sunglasses";
    grid.append(heading);
    for (const item of cosmeticCatalog.filter((cosmetic) => cosmetic.type === type)) {
    const owned = account.ownedCosmetics.includes(item.id);
    const equipped = type === "skin" ? account.equippedSkin === item.id : type === "hat" ? account.equippedHat === item.id : account.equippedGlasses === item.id;
    const card = document.createElement("article"); card.className = `skin-card${equipped ? " equipped" : ""}`;
    card.innerHTML = `<div class="skin-preview">${cosmeticPreview(item)}</div><h3>${escapeText(item.name)}</h3><p>${owned ? "Owned" : `${item.price} Neon Coins`}</p>`;
    const button = document.createElement("button"); button.className = equipped ? "" : "primary"; button.textContent = equipped ? "Equipped" : owned ? "Equip" : "Buy";
    button.disabled = equipped;
    button.addEventListener("click", async () => {
      try {
        applyAccount(await api(owned ? "/api/shop/equip" : "/api/shop/buy", { method: "POST", body: { itemId: item.id } }));
        if (!owned) playSfx("purchase");
        loadShop();
      } catch (error) { playSfx("error"); document.querySelector("#shop-message").textContent = error.message; }
    });
    card.append(button); grid.append(card);
    }
  }
}

async function refreshCosmeticCatalog() {
  try { cosmeticCatalog = await api("/api/shop"); } catch (_) {}
}

function cosmeticPreview(item) {
  const skin = item.type === "skin" ? item : activeSkin();
  const hat = item.type === "hat" ? item : activeHat();
  const glasses = item.type === "glasses" ? item : activeGlasses();
  const hatMarkup = hat?.style && hat.style !== "none" ? `<i class="preview-hat ${hat.style}" style="--color:${hat.color};--accent:${hat.accent}"></i>` : "";
  const glassesMarkup = glasses?.style && glasses.style !== "none" ? `<i class="preview-glasses ${glasses.style}" style="--color:${glasses.color};--accent:${glasses.accent}"></i>` : "";
  return `<div class="shop-avatar shape-${skin.shape}" style="--primary:${skin.primary};--secondary:${skin.secondary};--trail:${skin.trail}"><b></b>${hatMarkup}${glassesMarkup}</div>`;
}

async function recordQuestEvent(event) {
  if (!account.token) return;
  try {
    const result = await api("/api/quests/event", { method: "POST", body: { event } });
    account.quests = result.quests;
    account.coins = result.coins;
    updateAccountSummary();
  } catch (_) {}
}

async function loadQuests() {
  const grid = document.querySelector("#quest-grid");
  if (!account.token) {
    grid.innerHTML = "<p>Sign in to progress and claim Neon Coin quests.</p>";
    document.querySelector("#quest-coins").textContent = "Guest";
    return;
  }
  try {
    const result = await api("/api/quests");
    account.quests = result.quests;
    account.coins = result.coins;
    document.querySelector("#quest-coins").textContent = `${account.coins} Neon Coins`;
    grid.innerHTML = "";
    for (const quest of account.quests) {
      const ready = quest.progress >= quest.target && !quest.claimed;
      const card = document.createElement("article");
      card.className = `quest-card${ready ? " ready" : ""}${quest.claimed ? " claimed" : ""}`;
      card.innerHTML = `${quest.random ? '<b class="random-quest-tag">RANDOM QUEST</b>' : ""}<h3>${escapeText(quest.title)}</h3><p>${escapeText(quest.description)}</p><strong>${quest.progress} / ${quest.target}</strong><div class="quest-progress"><i style="width:${Math.min(100, quest.progress / quest.target * 100)}%"></i></div><p>Reward: ${quest.reward} Neon Coins</p>`;
      const button = document.createElement("button");
      button.textContent = quest.claimed ? "Claimed" : ready ? "Claim Reward" : "In Progress";
      button.className = ready ? "primary" : "";
      button.disabled = !ready;
      button.addEventListener("click", () => claimQuest(quest.id));
      card.append(button);
      grid.append(card);
    }
    updateAccountSummary();
  } catch (error) {
    grid.innerHTML = `<p>${escapeText(error.message)}</p>`;
  }
}

async function claimQuest(questId) {
  try {
    const result = await api(`/api/quests/${questId}/claim`, { method: "POST" });
    account.quests = result.quests;
    account.coins = result.coins;
    playSfx("coin");
    document.querySelector("#quest-message").textContent = `Claimed ${result.reward} Neon Coins.`;
    loadQuests();
  } catch (error) { document.querySelector("#quest-message").textContent = error.message; }
}

function blankEditorRows() {
  return Array.from({ length: 15 }, (_, y) => Array(INITIAL_EDITOR_WIDTH).fill(y >= FLOOR_ROW ? "#" : "."));
}

function normalizeEditorRows(rows, minimumWidth = INITIAL_EDITOR_WIDTH) {
  const width = Math.max(minimumWidth, ...rows.map((row) => row.length));
  return Array.from({ length: 15 }, (_, y) => Array.from({ length: width }, (_, x) => rows[y]?.[x] || (y >= FLOOR_ROW ? "#" : ".")));
}

function expandEditor(columns = EDITOR_EXPAND_BY) {
  if (editor.expanding) return;
  editor.expanding = true;
  for (let y = 0; y < editor.rows.length; y++) {
    editor.rows[y].push(...Array(columns).fill(y >= FLOOR_ROW ? "#" : "."));
  }
  const grid = document.querySelector("#builder-grid");
  const scrollLeft = grid.scrollLeft;
  renderBuilder(scrollLeft);
  saveDraft(false);
  document.querySelector("#builder-message").textContent = `Workspace expanded to ${editor.rows[0].length} columns.`;
  requestAnimationFrame(() => { editor.expanding = false; });
}

function loadDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem("neon-level-draft") || "null");
    if (draft?.rows?.length === 15) {
      draft.rows = normalizeEditorRows(draft.rows);
      draft.objects ||= [];
      draft.settings ||= { gravity: 1 };
      return draft;
    }
  } catch (_) {}
  return { title: "My Neon Level", rows: blankEditorRows(), objects: [], settings: { gravity: 1 } };
}

const savedDraft = loadDraft();
const editor = {
  tool: ".", painting: false, history: [], future: [], rows: savedDraft.rows,
  objects: savedDraft.objects || [], settings: savedDraft.settings || { gravity: 1 },
  rotation: 0, scale: 1, boxWidth: 3, boxHeight: 1.5, selected: null,
  editingId: savedDraft.editingId || null, remixOf: savedDraft.remixOf || null, expanding: false,
};
document.querySelector("#level-title").value = savedDraft.title;
document.querySelector("#level-gravity").value = editor.settings.gravity;

function snapshotEditor() {
  return {
    rows: editor.rows.map((row) => [...row]),
    objects: editor.objects.map((object) => ({ ...object })),
    settings: { ...editor.settings },
  };
}

function pushEditorHistory() {
  editor.history.push(snapshotEditor());
  if (editor.history.length > 50) editor.history.shift();
  editor.future.length = 0;
}

function restoreEditorSnapshot(snapshot) {
  editor.rows = snapshot.rows;
  editor.objects = snapshot.objects;
  editor.settings = snapshot.settings;
  document.querySelector("#level-gravity").value = editor.settings.gravity;
  document.querySelector("#gravity-value").textContent = `${editor.settings.gravity.toFixed(2)}x`;
}

function saveDraft(showMessage = true) {
  localStorage.setItem("neon-level-draft", JSON.stringify({
    title: document.querySelector("#level-title").value,
    rows: editor.rows,
    objects: editor.objects,
    settings: editor.settings,
    editingId: editor.editingId,
    remixOf: editor.remixOf,
  }));
  if (showMessage) document.querySelector("#builder-message").textContent = "Draft saved locally.";
}

function cellClass(value) {
  const classes = {
    "#": "block", "-": "slab", T: "top-slab", "/": "slope-up", "\\": "slope-down",
    "^": "spike", X: "saw", P: "pad", B: "bounce", S: "ship", C: "cube",
    G: "gravity", U: "gravity-up", D: "gravity-down", V: "speed", E: "finish", "@": "text-object",
  };
  return `cell ${classes[value] || ""}`;
}

function renderObjectPreview(host, value, tool = false, meta = {}) {
  host.replaceChildren();
  if (value === ".") return;
  const preview = document.createElement("canvas");
  preview.className = tool ? "tool-preview" : "cell-preview";
  preview.width = 60;
  preview.height = 60;
  host.append(preview);
  if (value === "@") {
    const width = tool ? 1 : Math.max(.5, Math.min(12, Number(meta.width) || 3));
    const height = tool ? 1 : Math.max(.5, Math.min(6, Number(meta.height) || 1.5));
    preview.width = Math.round(width * 60);
    preview.height = Math.round(height * 60);
    if (!tool) {
      preview.style.width = `${width * 31 - 1}px`;
      preview.style.height = `${height * 31 - 1}px`;
      preview.style.transform = `rotate(${Number(meta.rotation) || 0}deg) scale(${Number(meta.scale) || 1})`;
    }
    const textContext = preview.getContext("2d");
    textContext.scale(60 / TILE, 60 / TILE);
    textContext.translate(width * TILE / 2, height * TILE / 2);
    drawTextBox(textContext, meta.text || "TEXT", width * TILE, height * TILE);
    return;
  }
  const pctx = preview.getContext("2d");
  const scale = 60 / TILE;
  pctx.scale(scale, scale);
  pctx.translate(24, 24);
  pctx.rotate((Number(meta.rotation) || 0) * Math.PI / 180);
  pctx.scale(Number(meta.scale) || 1, Number(meta.scale) || 1);
  pctx.translate(-24, -24);
  pctx.lineWidth = 2;

  const block = (y = 2, h = TILE - 4, fill = "#3c1978", stroke = "#d48aff") => {
    pctx.fillStyle = fill; pctx.fillRect(2, y, TILE - 4, h);
    pctx.strokeStyle = stroke; pctx.strokeRect(3, y + 1, TILE - 6, Math.max(2, h - 2));
  };
  if (value === "#") block();
  else if (value === "-") block(TILE / 2 + 2, TILE / 2 - 4, "#315f91", "#80d8ff");
  else if (value === "T") block(2, TILE / 2 - 4, "#315f91", "#80d8ff");
  else if (value === "B") block(2, TILE - 4, "#23875b", "#aaffcb");
  else if (value === "/" || value === "\\") {
    pctx.beginPath();
    if (value === "/") { pctx.moveTo(1, 47); pctx.lineTo(47, 1); pctx.lineTo(47, 47); }
    else { pctx.moveTo(1, 1); pctx.lineTo(47, 47); pctx.lineTo(1, 47); }
    pctx.closePath(); pctx.fillStyle = "#6732b3"; pctx.fill(); pctx.strokeStyle = "#d48aff"; pctx.stroke();
  } else if (value === "^") {
    pctx.beginPath(); pctx.moveTo(3, 46); pctx.lineTo(24, 3); pctx.lineTo(45, 46); pctx.closePath();
    pctx.fillStyle = "#ff3cae"; pctx.fill(); pctx.strokeStyle = "#ffd1f0"; pctx.stroke();
  } else if (value === "X") {
    pctx.save(); pctx.translate(24, 24); pctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const angle = i * Math.PI / 8; const radius = i % 2 ? 15 : 23;
      pctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    pctx.closePath(); pctx.fillStyle = "#ff416c"; pctx.fill(); pctx.fillStyle = "#21071a"; pctx.beginPath(); pctx.arc(0, 0, 7, 0, Math.PI * 2); pctx.fill(); pctx.restore();
  } else if (value === "P") {
    pctx.fillStyle = "#ffe83c"; pctx.beginPath(); pctx.roundRect(3, 31, TILE - 6, 14, 7); pctx.fill();
  } else if (value === "E") {
    for (let row = 0; row < 4; row++) for (let column = 0; column < 4; column++) {
      pctx.fillStyle = (row + column) % 2 ? "#15122b" : "#ffffff";
      pctx.fillRect(column * 12, row * 12, 12, 12);
    }
    pctx.strokeStyle = "#52faff"; pctx.lineWidth = 3; pctx.strokeRect(1, 1, 46, 46);
  } else if ("SCGVUD".includes(value)) {
    const color = portalColor(value);
    pctx.translate(24, 24); pctx.strokeStyle = color; pctx.lineWidth = 5; pctx.beginPath(); pctx.ellipse(0, 0, 14, 22, 0, 0, Math.PI * 2); pctx.stroke();
    pctx.lineWidth = 2; pctx.beginPath(); pctx.ellipse(0, 0, 20, 27, 0, 0, Math.PI * 2); pctx.stroke();
    pctx.fillStyle = color; pctx.font = '900 11px "NeonDash", sans-serif'; pctx.textAlign = "center"; pctx.textBaseline = "middle"; pctx.fillText(value, 0, 0);
  }
}

function objectAt(x, y) {
  return editor.objects.find((object) => object.x === x && object.y === y);
}

function removeObjectAt(x, y) {
  editor.objects = editor.objects.filter((object) => object.x !== x || object.y !== y);
}

function setObjectAt(x, y, values) {
  removeObjectAt(x, y);
  if (values.text || values.rotation || values.scale !== 1) editor.objects.push({ x, y, ...values });
}

function updateBuilderStatus() {
  const used = editor.rows.slice(0, FLOOR_ROW).reduce((count, row) => count + row.filter((value) => value !== ".").length, 0);
  const finishesPlaced = editor.rows.slice(0, FLOOR_ROW).reduce((count, row) => count + row.filter((value) => value === "E").length, 0);
  const toolName = document.querySelector(`.tool[data-tool="${CSS.escape(editor.tool)}"]`)?.textContent.trim() || "Tool";
  document.querySelector("#builder-status").innerHTML = `<b>${escapeText(toolName)}</b> | ${editor.rows[0].length} columns | ${used} blocks | ${editor.objects.length} custom objects | ${finishesPlaced ? `${finishesPlaced} finish` : "NO FINISH"}`;
}

function paintCell(cell, x, y) {
  editor.selected = { x, y };
  document.querySelector(".cell.selected")?.classList.remove("selected");
  if (editor.tool === ".") {
    editor.rows[y][x] = ".";
    removeObjectAt(x, y);
  } else if (editor.tool === "@") {
    editor.rows[y][x] = ".";
    setObjectAt(x, y, {
      text: document.querySelector("#object-text").value || "TEXT",
      rotation: editor.rotation,
      scale: editor.scale,
      width: editor.boxWidth,
      height: editor.boxHeight,
    });
  } else {
    editor.rows[y][x] = editor.tool;
    setObjectAt(x, y, { text: "", rotation: editor.rotation, scale: editor.scale });
  }
  const meta = objectAt(x, y) || {};
  const value = meta.text ? "@" : editor.rows[y][x];
  cell.className = `${cellClass(value)}${value === "." ? "" : " has-preview"}`;
  cell.classList.add("selected");
  renderObjectPreview(cell, value, false, meta);
  updateBuilderStatus();
}

function renderBuilder(scrollLeft = null) {
  const grid = document.querySelector("#builder-grid");
  const previousScroll = scrollLeft ?? grid.scrollLeft;
  grid.innerHTML = "";
  const width = editor.rows[0].length;
  grid.style.gridTemplateColumns = `repeat(${width}, 30px)`;
  for (let y = 0; y < FLOOR_ROW; y++) for (let x = 0; x < width; x++) {
    const cell = document.createElement("button");
    const meta = objectAt(x, y) || {};
    const value = meta.text ? "@" : editor.rows[y][x];
    cell.className = `${cellClass(value)}${value === "." ? "" : " has-preview"}${editor.selected?.x === x && editor.selected?.y === y ? " selected" : ""}`;
    cell.title = `Column ${x + 1}`;
    cell.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      if (!editor.painting) pushEditorHistory();
      editor.painting = true;
      paintCell(cell, x, y);
    });
    cell.addEventListener("pointerenter", () => { if (editor.painting) paintCell(cell, x, y); });
    cell.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      pushEditorHistory();
      const activeTool = editor.tool;
      editor.tool = ".";
      paintCell(cell, x, y);
      editor.tool = activeTool;
      editor.painting = false;
      saveDraft(false);
    });
    renderObjectPreview(cell, value, false, meta);
    grid.append(cell);
  }
  grid.scrollLeft = previousScroll;
  updateBuilderStatus();
}

function hydrateToolPreviews() {
  document.querySelectorAll(".tool[data-tool]").forEach((button) => {
    const icon = button.querySelector("b");
    if (icon) renderObjectPreview(icon, button.dataset.tool, true, { text: "TEXT" });
  });
}
window.addEventListener("pointerup", () => {
  if (editor.painting) saveDraft(false);
  editor.painting = false;
});
document.querySelector("#builder-grid").addEventListener("scroll", (event) => {
  const grid = event.currentTarget;
  if (grid.scrollWidth - grid.scrollLeft - grid.clientWidth < 900) expandEditor();
});

function editorLevel() {
  return {
    id: editor.editingId || `draft-${Date.now()}`,
    title: document.querySelector("#level-title").value || "My Neon Level",
    author: account.username || "Guest",
    data: editor.rows.map((row) => row.join("")),
    objects: editor.objects.map((object) => ({ ...object })),
    settings: { ...editor.settings },
    remixOf: editor.remixOf,
  };
}

function loadLevelIntoEditor(level) {
  editor.rows = normalizeEditorRows(level.data.map((row) => [...row]));
  editor.objects = (level.objects || []).filter((object) => object.x < editor.rows[0].length).map((object) => ({ ...object }));
  editor.settings = { gravity: Number(level.settings?.gravity) || 1 };
  editor.editingId = level.canEdit || level.author === account.username ? level.id : null;
  editor.remixOf = level.remixOf || null;
  editor.history.length = editor.future.length = 0;
  document.querySelector("#level-title").value = level.title;
  document.querySelector("#level-gravity").value = editor.settings.gravity;
  document.querySelector("#gravity-value").textContent = `${editor.settings.gravity.toFixed(2)}x`;
  document.querySelector("#edit-status").textContent = editor.editingId ? `Editing published level ${level.id.slice(0, 8)}` : "New custom level";
  renderBuilder();
  saveDraft(false);
}

function updateSelectedTransform() {
  if (!editor.selected) return;
  const { x, y } = editor.selected;
  const existing = objectAt(x, y) || {};
  const textValue = existing.text || (editor.rows[y][x] === "." ? document.querySelector("#object-text").value : "");
  setObjectAt(x, y, {
    text: textValue,
    rotation: editor.rotation,
    scale: editor.scale,
    ...(textValue ? { width: editor.boxWidth, height: editor.boxHeight } : {}),
  });
  renderBuilder();
  saveDraft(false);
}

function setEditorTool(tool) {
  editor.tool = tool;
  document.querySelectorAll(".tool").forEach((button) => button.classList.toggle("active", button.dataset.tool === tool));
  updateBuilderStatus();
}

document.querySelectorAll("[data-screen]").forEach((button) => button.addEventListener("click", () => showScreen(button.dataset.screen)));
document.querySelectorAll("[data-home]").forEach((button) => button.addEventListener("click", () => showScreen("home")));
document.querySelector("#home-button").addEventListener("click", () => { saveProgress(); showScreen(returnScreen === "builder" ? "builder" : "home"); });
document.querySelector("#pause-button").addEventListener("click", togglePause);
document.querySelector("#practice-button").addEventListener("click", togglePractice);
document.querySelector("#retry-button").addEventListener("click", () => {
  if (!currentLevel) return;
  input.blockUntilRelease = input.held;
  retry();
});
document.querySelector("#official-search").addEventListener("input", renderLevelCards);
document.querySelector("#difficulty-filter").addEventListener("change", renderLevelCards);
document.querySelector("#completion-filter").addEventListener("change", renderLevelCards);
document.querySelector("#continue-level").addEventListener("click", () => {
  const next = builtInLevels.find((level) => Number(account.progress[level.id] || 0) < 1) || builtInLevels.at(-1);
  startLevel(next, "levels");
});
document.querySelector("#random-level").addEventListener("click", () => startLevel(builtInLevels[Math.floor(Math.random() * builtInLevels.length)], "levels"));
document.querySelector("#refresh-community").addEventListener("click", loadCommunity);
document.querySelector("#community-search").addEventListener("input", renderCommunitySearch);
document.querySelector("#detail-play").addEventListener("click", () => selectedCommunityLevel && startLevel(selectedCommunityLevel, "community"));
document.querySelector("#detail-like").addEventListener("click", () => reactToLevel("like"));
document.querySelector("#detail-dislike").addEventListener("click", () => reactToLevel("dislike"));
document.querySelector("#post-comment").addEventListener("click", postComment);
document.querySelector("#detail-remix").addEventListener("click", remixSelectedLevel);
document.querySelector("#detail-edit").addEventListener("click", () => {
  if (!selectedCommunityLevel) return;
  loadLevelIntoEditor(selectedCommunityLevel);
  showScreen("builder");
});
document.querySelector("#login").addEventListener("click", () => authenticate("login"));
document.querySelector("#register").addEventListener("click", () => authenticate("register"));
document.querySelector("#save-profile").addEventListener("click", async () => {
  try {
    applyAccount(await api("/api/profile", { method: "POST", body: { bio: document.querySelector("#profile-bio").value } }));
    document.querySelector("#profile-message").textContent = "Profile saved.";
  } catch (error) { document.querySelector("#profile-message").textContent = error.message; }
});
document.querySelector("#search-players").addEventListener("click", searchPlayers);
document.querySelectorAll(".tool").forEach((button) => button.addEventListener("click", () => setEditorTool(button.dataset.tool)));
document.querySelector("#clear-level").addEventListener("click", () => {
  pushEditorHistory();
  for (let y = 0; y < FLOOR_ROW; y++) editor.rows[y].fill(".");
  editor.objects.length = 0;
  editor.editingId = null;
  editor.remixOf = null;
  document.querySelector("#edit-status").textContent = "New custom level";
  renderBuilder();
  saveDraft(false);
});
document.querySelector("#undo-level").addEventListener("click", () => {
  if (!editor.history.length) return;
  editor.future.push(snapshotEditor());
  restoreEditorSnapshot(editor.history.pop());
  renderBuilder();
  saveDraft(false);
});
document.querySelector("#redo-level").addEventListener("click", () => {
  if (!editor.future.length) return;
  editor.history.push(snapshotEditor());
  restoreEditorSnapshot(editor.future.pop());
  renderBuilder();
  saveDraft(false);
});
document.querySelector("#rotate-left").addEventListener("click", () => { editor.rotation -= 15; updateSelectedTransform(); });
document.querySelector("#rotate-right").addEventListener("click", () => { editor.rotation += 15; updateSelectedTransform(); });
function changeEditorScale(delta) {
  editor.scale = Math.max(.25, Math.min(2, Math.round((editor.scale + delta) * 20) / 20));
  document.querySelector("#object-scale").value = editor.scale;
  document.querySelector("#scale-value").textContent = `${editor.scale.toFixed(2)}x`;
  updateSelectedTransform();
}
document.querySelector("#scale-down").addEventListener("click", () => changeEditorScale(-.1));
document.querySelector("#scale-up").addEventListener("click", () => changeEditorScale(.1));
document.querySelector("#object-scale").addEventListener("input", (event) => {
  editor.scale = Number(event.target.value);
  document.querySelector("#scale-value").textContent = `${editor.scale.toFixed(2)}x`;
  updateSelectedTransform();
});
function changeTextBoxSize(axis, delta) {
  const key = axis === "width" ? "boxWidth" : "boxHeight";
  const minimum = axis === "width" ? 1 : .5;
  const maximum = axis === "width" ? 12 : 6;
  editor[key] = Math.max(minimum, Math.min(maximum, Math.round((editor[key] + delta) * 2) / 2));
  document.querySelector(`#box-${axis}`).value = editor[key];
  document.querySelector(`#box-${axis}-value`).textContent = `${editor[key]} grids`;
  if (editor.selected && objectAt(editor.selected.x, editor.selected.y)?.text) updateSelectedTransform();
}
document.querySelector("#box-width-down").addEventListener("click", () => changeTextBoxSize("width", -.5));
document.querySelector("#box-width-up").addEventListener("click", () => changeTextBoxSize("width", .5));
document.querySelector("#box-height-down").addEventListener("click", () => changeTextBoxSize("height", -.5));
document.querySelector("#box-height-up").addEventListener("click", () => changeTextBoxSize("height", .5));
document.querySelector("#box-width").addEventListener("input", (event) => {
  editor.boxWidth = Number(event.target.value);
  document.querySelector("#box-width-value").textContent = `${editor.boxWidth} grids`;
  if (editor.selected && objectAt(editor.selected.x, editor.selected.y)?.text) updateSelectedTransform();
});
document.querySelector("#box-height").addEventListener("input", (event) => {
  editor.boxHeight = Number(event.target.value);
  document.querySelector("#box-height-value").textContent = `${editor.boxHeight} grids`;
  if (editor.selected && objectAt(editor.selected.x, editor.selected.y)?.text) updateSelectedTransform();
});
document.querySelector("#level-gravity").addEventListener("input", (event) => {
  editor.settings.gravity = Number(event.target.value);
  document.querySelector("#gravity-value").textContent = `${editor.settings.gravity.toFixed(2)}x`;
  saveDraft(false);
});
document.querySelector("#object-text").addEventListener("input", () => {
  if (editor.selected && objectAt(editor.selected.x, editor.selected.y)?.text) updateSelectedTransform();
});
document.querySelector("#save-draft").addEventListener("click", () => saveDraft(true));
document.querySelector("#test-level").addEventListener("click", () => startLevel(editorLevel(), "builder"));
document.querySelector("#publish-level").addEventListener("click", async () => {
  const message = document.querySelector("#builder-message");
  try {
    const level = editorLevel();
    const endpoint = editor.editingId ? `/api/levels/${editor.editingId}` : "/api/levels";
    const published = await api(endpoint, { method: editor.editingId ? "PUT" : "POST", body: level });
    playSfx("coin");
    editor.editingId = published.id;
    document.querySelector("#edit-status").textContent = `Editing published level ${published.id.slice(0, 8)}`;
    saveDraft(false);
    message.textContent = editor.editingId ? "Published level saved." : "Published successfully.";
  } catch (error) { message.textContent = error.message; }
});

window.addEventListener("keydown", (event) => {
  if (!document.querySelector("#builder").classList.contains("active")) return;
  if (event.target.matches?.("input, textarea, select") || event.target.isContentEditable) return;
  if (event.ctrlKey && event.code === "KeyZ") {
    event.preventDefault();
    document.querySelector(event.shiftKey ? "#redo-level" : "#undo-level").click();
    return;
  }
  if (event.ctrlKey && event.code === "KeyY") {
    event.preventDefault();
    document.querySelector("#redo-level").click();
    return;
  }
  const shortcuts = {
    Digit1: ".", Digit2: "#", Digit3: "^", Digit4: "P", Digit5: "B",
    Digit6: "/", Digit7: "X", Digit8: "E", Digit9: "@", KeyT: "@",
  };
  if (shortcuts[event.code]) {
    event.preventDefault();
    setEditorTool(shortcuts[event.code]);
    showToast(`Builder tool: ${document.querySelector(`.tool[data-tool="${CSS.escape(editor.tool)}"]`)?.textContent.trim()}`);
  }
});

function setupAudioControls() {
  const toggle = document.querySelector("#audio-toggle");
  const musicVolume = document.querySelector("#music-volume");
  const sfxVolume = document.querySelector("#sfx-volume");
  toggle.textContent = audioSettings.muted ? "SOUND OFF" : "SOUND ON";
  musicVolume.value = audioSettings.music;
  sfxVolume.value = audioSettings.sfx;
  toggle.addEventListener("click", () => {
    ensureAudio();
    audioSettings.muted = !audioSettings.muted;
    localStorage.setItem("neon-audio-muted", audioSettings.muted);
    updateAudioGains();
    if (!audioSettings.muted) playSfx("click");
  });
  musicVolume.addEventListener("input", (event) => {
    ensureAudio();
    audioSettings.music = Number(event.target.value);
    localStorage.setItem("neon-music-volume", audioSettings.music);
    updateAudioGains();
  });
  sfxVolume.addEventListener("input", (event) => {
    ensureAudio();
    audioSettings.sfx = Number(event.target.value);
    localStorage.setItem("neon-sfx-volume", audioSettings.sfx);
    updateAudioGains();
  });
}

document.addEventListener("pointerdown", ensureAudio, { once: true, capture: true });
document.addEventListener("keydown", ensureAudio, { once: true, capture: true });
document.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (button && !button.disabled && button.id !== "audio-toggle") playSfx("click");
});

let previous = performance.now();
let accumulator = 0;
function frame(now) {
  accumulator += Math.min(.1, (now - previous) / 1000); previous = now;
  while (accumulator >= FIXED_STEP) { update(FIXED_STEP); accumulator -= FIXED_STEP; }
  render(); requestAnimationFrame(frame);
}

resize();
setupAudioControls();
renderBuilder();
hydrateToolPreviews();
renderLevelCards();
document.querySelector("#scale-value").textContent = `${editor.scale.toFixed(2)}x`;
document.querySelector("#box-width-value").textContent = `${editor.boxWidth} grids`;
document.querySelector("#box-height-value").textContent = `${editor.boxHeight} grids`;
document.querySelector("#gravity-value").textContent = `${editor.settings.gravity.toFixed(2)}x`;
document.querySelector("#edit-status").textContent = editor.editingId ? `Editing published level ${editor.editingId.slice(0, 8)}` : "New custom level";
updateAccountSummary();
checkBackend();
refreshCosmeticCatalog();
refreshMe();
requestAnimationFrame(frame);
