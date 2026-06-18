"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
let DB_FILE = path.join(ROOT, "data.json");
if (process.env.VERCEL) {
  DB_FILE = path.join("/tmp", "data.json");
  if (!fs.existsSync(DB_FILE) && fs.existsSync(path.join(ROOT, "data.json"))) {
    fs.copyFileSync(path.join(ROOT, "data.json"), DB_FILE);
  }
}
const db = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, "utf8")) : { users: {}, levels: [] };
const sessions = new Map();
const commentActivity = new Map();
const BLOCKED_COMMENT_PATTERNS = [
  /\b(?:kill yourself|go die|kys)\b/i,
  /\b(?:fuck|shit|bitch|cunt|n[i1]gg+er|f[a@]gg+ot)\b/i,
];
const COSMETICS = [
  { id: "classic", type: "skin", name: "Classic Cube", price: 0, primary: "#5cffff", secondary: "#ad39ff", trail: "#36eaff", shape: "cube", hitbox: { w: 36, h: 36 } },
  { id: "prism", type: "skin", name: "Prism Core", price: 450, primary: "#ffe85c", secondary: "#ff54d9", trail: "#ffb74d", shape: "diamond", hitbox: { w: 30, h: 30 } },
  { id: "inferno", type: "skin", name: "Inferno Fang", price: 650, primary: "#ff5b38", secondary: "#ffd43b", trail: "#ff4438", shape: "fang", hitbox: { w: 36, h: 34 } },
  { id: "mint", type: "skin", name: "Mint Circuit", price: 550, primary: "#65ffba", secondary: "#37a8ff", trail: "#65ffba", shape: "circuit", hitbox: { w: 34, h: 34 } },
  { id: "void", type: "skin", name: "Void Crown", price: 900, primary: "#bf69ff", secondary: "#301060", trail: "#d66cff", shape: "crown", hitbox: { w: 36, h: 35 } },
  { id: "comet", type: "skin", name: "Comet Orb", price: 725, primary: "#fff177", secondary: "#ff6cbd", trail: "#ffe15c", shape: "orb", hitbox: { w: 33, h: 33 } },
  { id: "glacier", type: "skin", name: "Glacier Shard", price: 800, primary: "#8fe9ff", secondary: "#2468ff", trail: "#70dfff", shape: "shard", hitbox: { w: 29, h: 37 } },
  { id: "volt", type: "skin", name: "Volt Bolt", price: 850, primary: "#f7ff4f", secondary: "#20d9ff", trail: "#dfff38", shape: "bolt", hitbox: { w: 31, h: 36 } },
  { id: "rose", type: "skin", name: "Rose Hex", price: 775, primary: "#ff68b9", secondary: "#8d36ff", trail: "#ff63c8", shape: "hex", hitbox: { w: 34, h: 34 } },
  { id: "solar", type: "skin", name: "Solar Flare", price: 950, primary: "#fff36c", secondary: "#ff7b24", trail: "#ffd84a", shape: "orb", hitbox: { w: 33, h: 33 } },
  { id: "toxic", type: "skin", name: "Toxic Core", price: 975, primary: "#b4ff45", secondary: "#238c52", trail: "#92ff4a", shape: "hex", hitbox: { w: 34, h: 34 } },
  { id: "ocean", type: "skin", name: "Abyss Wave", price: 1050, primary: "#4be8ff", secondary: "#183dba", trail: "#43cfff", shape: "shard", hitbox: { w: 29, h: 37 } },
  { id: "magma", type: "skin", name: "Magma Bolt", price: 1100, primary: "#ffb038", secondary: "#d52035", trail: "#ff6a35", shape: "bolt", hitbox: { w: 31, h: 36 } },
  { id: "phantom", type: "skin", name: "Phantom Fang", price: 1200, primary: "#dcb8ff", secondary: "#46207e", trail: "#bd82ff", shape: "fang", hitbox: { w: 36, h: 34 } },
  { id: "candy", type: "skin", name: "Candy Prism", price: 1000, primary: "#ff9ee4", secondary: "#6af7ff", trail: "#ff8ce5", shape: "diamond", hitbox: { w: 30, h: 30 } },
  { id: "hat_none", type: "hat", name: "No Hat", price: 0, style: "none" },
  { id: "hat_cap", type: "hat", name: "Neon Cap", price: 325, style: "cap", color: "#54efff", accent: "#b83fff" },
  { id: "hat_crown", type: "hat", name: "Arcade Crown", price: 700, style: "crown", color: "#ffe25e", accent: "#ff58c7" },
  { id: "hat_wizard", type: "hat", name: "Arcade Wizard", price: 850, style: "wizard", color: "#a34fff", accent: "#63f4ff" },
  { id: "hat_halo", type: "hat", name: "Laser Halo", price: 600, style: "halo", color: "#72fff0", accent: "#ffffff" },
  { id: "hat_horns", type: "hat", name: "Inferno Horns", price: 775, style: "horns", color: "#ff5b38", accent: "#ffd43b" },
  { id: "hat_royal", type: "hat", name: "Royal Voltage", price: 1050, style: "crown", color: "#7e5cff", accent: "#ffe467" },
  { id: "hat_frost", type: "hat", name: "Frost Wizard", price: 950, style: "wizard", color: "#6deaff", accent: "#ffffff" },
  { id: "hat_solar", type: "hat", name: "Solar Halo", price: 875, style: "halo", color: "#ffe65c", accent: "#fff9d5" },
  { id: "hat_toxic", type: "hat", name: "Toxic Horns", price: 925, style: "horns", color: "#8fff45", accent: "#e7ff9c" },
  { id: "hat_retro", type: "hat", name: "Retro Cap", price: 700, style: "cap", color: "#ff69ca", accent: "#65f4ff" },
  { id: "glasses_none", type: "glasses", name: "No Glasses", price: 0, style: "none" },
  { id: "glasses_shades", type: "glasses", name: "Night Shades", price: 350, style: "shades", color: "#141126", accent: "#ff58d1" },
  { id: "glasses_star", type: "glasses", name: "Star Specs", price: 575, style: "star", color: "#ffe85c", accent: "#ff68c5" },
  { id: "glasses_visor", type: "glasses", name: "Cyber Visor", price: 725, style: "visor", color: "#52faff", accent: "#ffffff" },
  { id: "glasses_heart", type: "glasses", name: "Heart Beams", price: 650, style: "heart", color: "#ff5cae", accent: "#fff0fa" },
  { id: "glasses_pixel", type: "glasses", name: "Pixel Glasses", price: 500, style: "pixel", color: "#f8f8ff", accent: "#272039" },
  { id: "glasses_solar", type: "glasses", name: "Solar Shades", price: 800, style: "shades", color: "#3b1b16", accent: "#ffd95c" },
  { id: "glasses_frost", type: "glasses", name: "Frost Visor", price: 900, style: "visor", color: "#baf8ff", accent: "#ffffff" },
  { id: "glasses_toxic", type: "glasses", name: "Toxic Pixels", price: 775, style: "pixel", color: "#171f12", accent: "#9dff45" },
  { id: "glasses_royal", type: "glasses", name: "Royal Stars", price: 925, style: "star", color: "#ffe45c", accent: "#9b68ff" },
  { id: "glasses_candy", type: "glasses", name: "Candy Hearts", price: 850, style: "heart", color: "#ff80d5", accent: "#d7fbff" },
];
const QUESTS = [
  { id: "finish_line", title: "Finish Line", description: "Complete 1 level", event: "complete", target: 1, reward: 40 },
  { id: "neon_marathon", title: "Neon Marathon", description: "Complete 5 levels", event: "complete", target: 5, reward: 100 },
  { id: "keep_moving", title: "Keep Moving", description: "Make 10 attempts", event: "attempt", target: 10, reward: 50 },
  { id: "community_tour", title: "Community Tour", description: "Play 3 community levels", event: "community_play", target: 3, reward: 60 },
  { id: "level_architect", title: "Level Architect", description: "Publish a custom level", event: "publish", target: 1, reward: 100 },
];
const RANDOM_QUEST_TEMPLATES = [
  { event: "complete", titles: ["Finish Frenzy", "Victory Circuit", "Dash Champion"], targets: [2, 3, 5, 8], reward: 28, verb: "Complete" },
  { event: "attempt", titles: ["Never Give Up", "Practice Loop", "Retry Rush"], targets: [8, 15, 25, 40], reward: 4, verb: "Make" },
  { event: "community_play", titles: ["Community Explorer", "Neon Tourist", "Creator Crawl"], targets: [2, 4, 6, 10], reward: 18, verb: "Play" },
  { event: "publish", titles: ["Level Machine", "Builder Burst", "Creative Spark"], targets: [1, 2, 3, 5], reward: 45, verb: "Publish" },
];

function save() {
  const temporary = `${DB_FILE}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(db, null, 2));
  fs.renameSync(temporary, DB_FILE);
}

function hash(password, salt = crypto.randomBytes(16).toString("hex")) {
  return { salt, hash: crypto.scryptSync(password, salt, 64).toString("hex") };
}

function ensureUser(user) {
  user.progress ||= {};
  user.bio ||= "";
  user.coins = Number.isFinite(user.coins) ? user.coins : 150;
  user.ownedSkins ||= ["classic"];
  user.equippedSkin ||= "classic";
  user.ownedCosmetics ||= [...new Set([...user.ownedSkins, "hat_none", "glasses_none"])];
  user.ownedCosmetics = [...new Set([...user.ownedCosmetics, ...user.ownedSkins, "hat_none", "glasses_none"])];
  user.equippedHat ||= "hat_none";
  user.equippedGlasses ||= "glasses_none";
  user.friends ||= [];
  user.rewardedLevels ||= [];
  user.rewardedRuns ||= [];
  user.questProgress ||= {};
  user.claimedQuests ||= [];
  user.randomQuests ||= [];
  ensureRandomQuests(user);
  return user;
}

function ensureLevel(level) {
  level.objects ||= [];
  level.settings ||= { gravity: 1 };
  level.likes ||= [];
  level.dislikes ||= [];
  level.comments ||= [];
  level.comments = level.comments.map((comment) => ({
    ...comment,
    reports: Array.isArray(comment.reports) ? comment.reports : [],
    hidden: Boolean(comment.hidden) || Boolean(moderateComment(comment.text).error),
  }));
  level.remixOf ||= null;
  return level;
}

for (const user of Object.values(db.users)) ensureUser(user);
for (const level of db.levels) ensureLevel(level);
save();

function tokenFor(username) {
  const token = crypto.randomBytes(24).toString("hex");
  sessions.set(token, username);
  return token;
}

function userFrom(req) {
  return sessions.get((req.headers.authorization || "").replace("Bearer ", ""));
}

function requireUser(req, res) {
  const username = userFrom(req);
  if (!username || !db.users[username]) {
    send(res, 401, { error: "Sign in to use this feature." });
    return null;
  }
  return username;
}

function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
  });
  res.end(status === 204 ? "" : JSON.stringify(data));
}

async function body(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 2_000_000) throw new Error("Request too large");
  }
  return JSON.parse(raw || "{}");
}

function validLevel(data) {
  if (!Array.isArray(data) || data.length !== 15 || typeof data[0] !== "string") return false;
  const width = data[0].length;
  return width >= 60 && width <= 20000 && data.every((row) => typeof row === "string" && row.length === width && /^[.#^PSCEGVUDTBX\/\\-]+$/.test(row));
}

function cleanObjects(objects, width) {
  if (!Array.isArray(objects)) return [];
  return objects.slice(0, 1000).map((object) => ({
    x: Math.max(0, Math.min(width - 1, Math.floor(Number(object.x) || 0))),
    y: Math.max(0, Math.min(14, Math.floor(Number(object.y) || 0))),
    rotation: Math.max(-180, Math.min(180, Number(object.rotation) || 0)),
    scale: Math.max(0.25, Math.min(2, Number(object.scale) || 1)),
    text: String(object.text || "").slice(0, 80),
    width: Math.max(0.5, Math.min(12, Number(object.width) || 3)),
    height: Math.max(0.5, Math.min(6, Number(object.height) || 1.5)),
  })).filter((object) => object.text || object.rotation || object.scale !== 1);
}

function moderateComment(value) {
  const text = String(value || "").replace(/\s+/g, " ").trim().slice(0, 240);
  if (!text) return { error: "Comment cannot be empty." };
  if (text.length < 2) return { error: "Comment is too short." };
  if (/(https?:\/\/|www\.|discord\.gg\/)/i.test(text)) return { error: "Links are not allowed in comments." };
  if (/(.)\1{8,}/i.test(text) || /\b(\w+)(?:\s+\1){5,}\b/i.test(text)) return { error: "That comment looks like spam." };
  if (BLOCKED_COMMENT_PATTERNS.some((pattern) => pattern.test(text))) return { error: "That comment was blocked by moderation." };
  return { text };
}

function canPostComment(username) {
  const now = Date.now();
  const recent = (commentActivity.get(username) || []).filter((time) => now - time < 60_000);
  if (recent.length >= 4) return false;
  recent.push(now);
  commentActivity.set(username, recent);
  return true;
}

function cleanSettings(settings) {
  return { gravity: Math.max(0.35, Math.min(2.5, Number(settings?.gravity) || 1)) };
}

function profile(username, includePrivate = false) {
  const user = ensureUser(db.users[username]);
  const result = {
    username,
    bio: user.bio,
    coins: user.coins,
    equippedSkin: user.equippedSkin,
    equippedHat: user.equippedHat,
    equippedGlasses: user.equippedGlasses,
    friends: user.friends,
  };
  if (includePrivate) {
    result.progress = user.progress;
    result.ownedSkins = user.ownedSkins;
    result.ownedCosmetics = user.ownedCosmetics;
    result.quests = questStatus(user);
  }
  return result;
}

function questStatus(user) {
  ensureUser(user);
  return [...QUESTS, ...user.randomQuests].map((quest) => ({
    ...quest,
    progress: Math.min(quest.target, Math.max(0, Number(user.questProgress[quest.event] || 0) - Number(quest.start || 0))),
    claimed: !quest.random && user.claimedQuests.includes(quest.id),
  }));
}

function ensureRandomQuests(user, count = 10) {
  user.randomQuests ||= [];
  while (user.randomQuests.length < count) {
    const template = RANDOM_QUEST_TEMPLATES[crypto.randomInt(RANDOM_QUEST_TEMPLATES.length)];
    const target = template.targets[crypto.randomInt(template.targets.length)];
    const title = template.titles[crypto.randomInt(template.titles.length)];
    user.randomQuests.push({
      id: `random_${crypto.randomUUID()}`,
      title,
      description: `${template.verb} ${target} ${template.event === "attempt" ? "attempts" : template.event === "complete" ? "levels" : template.event === "community_play" ? "community levels" : "custom levels"}`,
      event: template.event,
      target,
      reward: Math.max(35, target * template.reward + crypto.randomInt(10, 41)),
      start: Number(user.questProgress[template.event] || 0),
      random: true,
    });
  }
}

function progressQuest(user, event, amount = 1) {
  ensureUser(user);
  user.questProgress[event] = Number(user.questProgress[event] || 0) + amount;
}

function publicLevel(level, viewer = "") {
  ensureLevel(level);
  const comments = level.comments
    .filter((comment) => !comment.hidden)
    .slice(-50)
    .map(({ reports, hidden, ...comment }) => ({ ...comment, reported: reports.includes(viewer) }));
  return {
    id: level.id,
    title: level.title,
    author: level.author,
    data: level.data,
    objects: level.objects,
    settings: level.settings,
    remixOf: level.remixOf,
    createdAt: level.createdAt,
    updatedAt: level.updatedAt,
    likes: level.likes.length,
    dislikes: level.dislikes.length,
    reaction: level.likes.includes(viewer) ? "like" : level.dislikes.includes(viewer) ? "dislike" : "",
    comments,
    canEdit: level.author === viewer,
  };
}

function findLevel(id) {
  return db.levels.find((level) => level.id === id);
}

function cleanLevelPayload(data, author, existing = null) {
  if (!validLevel(data.data)) return null;
  const width = data.data[0].length;
  return {
    ...(existing || {}),
    id: existing?.id || crypto.randomUUID(),
    title: String(data.title || "Untitled").trim().slice(0, 30) || "Untitled",
    author,
    data: data.data,
    objects: cleanObjects(data.objects, width),
    settings: cleanSettings(data.settings),
    remixOf: existing?.remixOf || data.remixOf || null,
    createdAt: existing?.createdAt || Date.now(),
    updatedAt: Date.now(),
    likes: existing?.likes || [],
    dislikes: existing?.dislikes || [],
    comments: existing?.comments || [],
  };
}

async function api(req, res, url) {
  const data = await body(req);
  const pathname = url.pathname;

  if (pathname === "/api/register" && req.method === "POST") {
    const username = String(data.username || "").trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username) || String(data.password || "").length < 6) return send(res, 400, { error: "Use a 3-20 character username and a password of at least 6 characters." });
    if (db.users[username]) return send(res, 409, { error: "That username is already taken." });
    db.users[username] = ensureUser({ ...hash(data.password), progress: {} });
    save();
    return send(res, 201, { ...profile(username, true), token: tokenFor(username) });
  }

  if (pathname === "/api/login" && req.method === "POST") {
    const username = String(data.username || "").trim().toLowerCase();
    const user = db.users[username];
    if (!user || hash(String(data.password || ""), user.salt).hash !== user.hash) return send(res, 401, { error: "Incorrect username or password." });
    return send(res, 200, { ...profile(username, true), token: tokenFor(username) });
  }

  if (pathname === "/api/me" && req.method === "GET") {
    const username = requireUser(req, res);
    if (!username) return;
    return send(res, 200, profile(username, true));
  }

  if (pathname === "/api/profile" && req.method === "POST") {
    const username = requireUser(req, res);
    if (!username) return;
    db.users[username].bio = String(data.bio || "").trim().slice(0, 160);
    save();
    return send(res, 200, profile(username, true));
  }

  if (pathname === "/api/users" && req.method === "GET") {
    const query = String(url.searchParams.get("q") || "").trim().toLowerCase();
    const viewer = userFrom(req);
    const users = Object.keys(db.users).filter((username) => username !== viewer && username.includes(query)).slice(0, 30);
    return send(res, 200, users.map((username) => profile(username)));
  }

  const friendMatch = pathname.match(/^\/api\/friends\/([a-z0-9_]+)$/);
  if (friendMatch && req.method === "POST") {
    const username = requireUser(req, res);
    if (!username) return;
    const target = friendMatch[1];
    if (!db.users[target] || target === username) return send(res, 404, { error: "Player not found." });
    const friends = db.users[username].friends;
    const index = friends.indexOf(target);
    if (index >= 0) friends.splice(index, 1);
    else friends.push(target);
    save();
    return send(res, 200, profile(username, true));
  }

  if (pathname === "/api/shop" && req.method === "GET") return send(res, 200, COSMETICS);

  if (pathname === "/api/quests" && req.method === "GET") {
    const username = requireUser(req, res);
    if (!username) return;
    const user = ensureUser(db.users[username]);
    return send(res, 200, { quests: questStatus(user), coins: user.coins });
  }

  if (pathname === "/api/quests/event" && req.method === "POST") {
    const username = requireUser(req, res);
    if (!username) return;
    const user = ensureUser(db.users[username]);
    if (!["attempt", "community_play"].includes(data.event)) return send(res, 400, { error: "Invalid quest event." });
    progressQuest(user, data.event);
    save();
    return send(res, 200, { quests: questStatus(user), coins: user.coins });
  }

  const claimMatch = pathname.match(/^\/api\/quests\/([^/]+)\/claim$/);
  if (claimMatch && req.method === "POST") {
    const username = requireUser(req, res);
    if (!username) return;
    const user = ensureUser(db.users[username]);
    const quest = QUESTS.find((item) => item.id === claimMatch[1]) || user.randomQuests.find((item) => item.id === claimMatch[1]);
    if (!quest) return send(res, 404, { error: "Quest not found." });
    if (!quest.random && user.claimedQuests.includes(quest.id)) return send(res, 409, { error: "Quest reward already claimed." });
    const progress = Math.max(0, Number(user.questProgress[quest.event] || 0) - Number(quest.start || 0));
    if (progress < quest.target) return send(res, 400, { error: "Quest is not complete yet." });
    if (quest.random) {
      user.randomQuests = user.randomQuests.filter((item) => item.id !== quest.id);
      ensureRandomQuests(user);
    } else user.claimedQuests.push(quest.id);
    user.coins += quest.reward;
    save();
    return send(res, 200, { quests: questStatus(user), coins: user.coins, reward: quest.reward });
  }

  if (pathname === "/api/shop/buy" && req.method === "POST") {
    const username = requireUser(req, res);
    if (!username) return;
    const user = ensureUser(db.users[username]);
    const item = COSMETICS.find((cosmetic) => cosmetic.id === (data.itemId || data.skinId));
    if (!item) return send(res, 404, { error: "Cosmetic not found." });
    if (user.ownedCosmetics.includes(item.id)) return send(res, 409, { error: "You already own this cosmetic." });
    if (user.coins < item.price) return send(res, 400, { error: "Not enough Neon Coins." });
    user.coins -= item.price;
    user.ownedCosmetics.push(item.id);
    if (item.type === "skin" && !user.ownedSkins.includes(item.id)) user.ownedSkins.push(item.id);
    save();
    return send(res, 200, profile(username, true));
  }

  if (pathname === "/api/shop/equip" && req.method === "POST") {
    const username = requireUser(req, res);
    if (!username) return;
    const user = ensureUser(db.users[username]);
    const item = COSMETICS.find((cosmetic) => cosmetic.id === (data.itemId || data.skinId));
    if (!item) return send(res, 404, { error: "Cosmetic not found." });
    if (!user.ownedCosmetics.includes(item.id)) return send(res, 403, { error: "Buy this cosmetic first." });
    if (item.type === "skin") user.equippedSkin = item.id;
    if (item.type === "hat") user.equippedHat = item.id;
    if (item.type === "glasses") user.equippedGlasses = item.id;
    save();
    return send(res, 200, profile(username, true));
  }

  if (pathname === "/api/progress" && req.method === "POST") {
    const username = requireUser(req, res);
    if (!username) return;
    const user = ensureUser(db.users[username]);
    const oldProgress = Number(user.progress[data.levelId] || 0);
    const newProgress = Math.max(oldProgress, Math.min(1, Number(data.progress || 0)));
    user.progress[data.levelId] = newProgress;
    let reward = 0;
    const runId = String(data.runId || "").slice(0, 80);
    if (data.completed && runId && !user.rewardedRuns.includes(runId)) {
      reward = 25;
      user.coins += reward;
      user.rewardedRuns.push(runId);
      user.rewardedRuns = user.rewardedRuns.slice(-500);
      progressQuest(user, "complete");
    }
    save();
    return send(res, 200, { ok: true, reward, coins: user.coins, quests: questStatus(user) });
  }

  if (pathname === "/api/levels" && req.method === "POST") {
    const username = requireUser(req, res);
    if (!username) return;
    const level = cleanLevelPayload(data, username);
    if (!level) return send(res, 400, { error: "Invalid level data." });
    db.levels.unshift(level);
    progressQuest(db.users[username], "publish");
    save();
    return send(res, 201, publicLevel(level, username));
  }

  const levelMatch = pathname.match(/^\/api\/levels\/([a-f0-9-]+)$/);
  if (levelMatch && req.method === "PUT") {
    const username = requireUser(req, res);
    if (!username) return;
    const level = findLevel(levelMatch[1]);
    if (!level) return send(res, 404, { error: "Level not found." });
    if (level.author !== username) return send(res, 403, { error: "Only the creator can edit this level." });
    const updated = cleanLevelPayload(data, username, level);
    if (!updated) return send(res, 400, { error: "Invalid level data." });
    Object.assign(level, updated);
    save();
    return send(res, 200, publicLevel(level, username));
  }

  const reactMatch = pathname.match(/^\/api\/levels\/([a-f0-9-]+)\/react$/);
  if (reactMatch && req.method === "POST") {
    const username = requireUser(req, res);
    if (!username) return;
    const level = findLevel(reactMatch[1]);
    if (!level) return send(res, 404, { error: "Level not found." });
    ensureLevel(level);
    level.likes = level.likes.filter((name) => name !== username);
    level.dislikes = level.dislikes.filter((name) => name !== username);
    if (data.reaction === "like") level.likes.push(username);
    if (data.reaction === "dislike") level.dislikes.push(username);
    save();
    return send(res, 200, publicLevel(level, username));
  }

  const commentMatch = pathname.match(/^\/api\/levels\/([a-f0-9-]+)\/comments$/);
  if (commentMatch && req.method === "POST") {
    const username = requireUser(req, res);
    if (!username) return;
    const level = findLevel(commentMatch[1]);
    if (!level) return send(res, 404, { error: "Level not found." });
    const moderated = moderateComment(data.text);
    if (moderated.error) return send(res, 400, { error: moderated.error });
    ensureLevel(level);
    if (level.comments.some((comment) => comment.author === username && comment.text.toLowerCase() === moderated.text.toLowerCase())) {
      return send(res, 409, { error: "You already posted that comment." });
    }
    if (!canPostComment(username)) return send(res, 429, { error: "Slow down. You can post up to 4 comments per minute." });
    level.comments.push({ id: crypto.randomUUID(), author: username, text: moderated.text, createdAt: Date.now(), reports: [], hidden: false });
    level.comments = level.comments.slice(-100);
    save();
    return send(res, 201, publicLevel(level, username));
  }

  const reportCommentMatch = pathname.match(/^\/api\/levels\/([a-f0-9-]+)\/comments\/([a-f0-9-]+)\/report$/);
  if (reportCommentMatch && req.method === "POST") {
    const username = requireUser(req, res);
    if (!username) return;
    const level = findLevel(reportCommentMatch[1]);
    if (!level) return send(res, 404, { error: "Level not found." });
    const comment = ensureLevel(level).comments.find((item) => item.id === reportCommentMatch[2]);
    if (!comment) return send(res, 404, { error: "Comment not found." });
    if (comment.author === username) return send(res, 400, { error: "You cannot report your own comment." });
    if (comment.reports.includes(username)) return send(res, 409, { error: "You already reported this comment." });
    comment.reports.push(username);
    if (comment.reports.length >= 3) comment.hidden = true;
    save();
    return send(res, 200, publicLevel(level, username));
  }

  const remixMatch = pathname.match(/^\/api\/levels\/([a-f0-9-]+)\/remix$/);
  if (remixMatch && req.method === "POST") {
    const username = requireUser(req, res);
    if (!username) return;
    const source = findLevel(remixMatch[1]);
    if (!source) return send(res, 404, { error: "Level not found." });
    const remix = cleanLevelPayload({ ...source, title: `${source.title} Remix`, remixOf: source.id }, username);
    db.levels.unshift(remix);
    save();
    return send(res, 201, publicLevel(remix, username));
  }

  return send(res, 404, { error: "Not found" });
}

const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const publicFiles = new Set(["index.html", "styles.css", "game.js"]);

const handler = async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (req.method === "OPTIONS") return send(res, 204, {});
    if (url.pathname === "/api/health" && req.method === "GET") return send(res, 200, { ok: true });
    if (url.pathname === "/api/levels" && req.method === "GET") {
      const viewer = userFrom(req);
      return send(res, 200, db.levels.slice(0, 500).map((level) => publicLevel(level, viewer)));
    }
    if (url.pathname.startsWith("/api/")) return await api(req, res, url);
    const requested = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    if (!publicFiles.has(requested)) return send(res, 404, { error: "Not found" });
    const file = path.join(ROOT, requested);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, { error: "Not found" });
    res.writeHead(200, {
      "Content-Type": mime[path.extname(file)] || "application/octet-stream",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    });
    fs.createReadStream(file).pipe(res);
  } catch (error) {
    send(res, 500, { error: error.message });
  }
};

if (!process.env.VERCEL) {
  http.createServer(handler).listen(PORT, () => console.log(`Neon Dash running at http://localhost:${PORT}`));
}

module.exports = handler;
