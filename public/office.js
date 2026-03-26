// ── Canvas setup ────────────────────────────────────────

const canvas = document.getElementById("office");
const ctx = canvas.getContext("2d");

const TILE = 16;
const SCALE = 3;
const S = TILE * SCALE; // scaled tile size
const COLS = 18;
const ROWS = 12;

canvas.width = COLS * S;
canvas.height = ROWS * S;

// ── Colors ──────────────────────────────────────────────

const C = {
  floor: "#3d3846",
  floorAlt: "#3a3540",
  wall: "#1a1a2e",
  wallFace: "#16213e",
  desk: "#8b6914",
  deskTop: "#a07828",
  deskLeg: "#6b4f10",
  monitor: "#2d2d2d",
  monitorScreen: "#4ecca3",
  monitorScreenOff: "#1a3a2e",
  chair: "#555",
  chairSeat: "#666",
  plant: "#2d6b3f",
  plantPot: "#8b5e3c",
  skin: "#f0c090",
  hair: "#4a3728",
  shirt: "#4ecca3",
  pants: "#2c3e6b",
  shoe: "#333",
  bubble: "#ffffff",
  bubbleText: "#1a1a2e",
  thought: "#cccccc",
  // Subagent colors
  subShirt: "#e07050",
  subHair: "#222",
  subPants: "#3b4f7a",
  selection: "#ffcc00",
};

// ── State ───────────────────────────────────────────────

// Main worker: idle, thinking, coding, asking, talking
let workerState = "idle";
let thinkingFrame = 0;
let thinkingTimer = 0;
let speechText = "";
let speechLines = [];
let speechScroll = 0;
let speechTimer = 0;
let animFrame = 0;
let animTimer = 0;
let codingTimer = 0;

// Subagent: absent, arriving, idle, thinking, coding, asking, talking, leaving
let subState = "absent";
let subSpeechLines = [];
let subSpeechScroll = 0;
let subResponse = "";
let subCodingTimer = 0;
let subThinkingTimer = 0;
let subThinkingFrame = 0;

// Walking animation
let subWalkProgress = 0;
let subWalkDir = "in"; // "in" or "out"

// Selection
let selectedAgent = "main"; // "main" or "sub"

// ── Drawing helpers ─────────────────────────────────────

function rect(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x * SCALE, y * SCALE, w * SCALE, h * SCALE);
}

function pixel(x, y, color) {
  rect(x, y, 1, 1, color);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// ── Floor & Walls ───────────────────────────────────────

function drawRoom() {
  for (let r = 2; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const color = (r + c) % 2 === 0 ? C.floor : C.floorAlt;
      ctx.fillStyle = color;
      ctx.fillRect(c * S, r * S, S, S);
    }
  }

  ctx.fillStyle = C.wall;
  ctx.fillRect(0, 0, COLS * S, 2 * S);

  ctx.fillStyle = C.wallFace;
  ctx.fillRect(0, 2 * S - 4 * SCALE, COLS * S, 4 * SCALE);

  // Window
  ctx.fillStyle = "#0f3460";
  ctx.fillRect(3 * S, 4 * SCALE, 4 * S, S + 8 * SCALE);
  ctx.fillStyle = "#1a3a5e";
  ctx.fillRect(3 * S + 2 * SCALE, 6 * SCALE, 4 * S - 4 * SCALE, S + 4 * SCALE);
  ctx.fillStyle = "#0f3460";
  ctx.fillRect(5 * S - 1 * SCALE, 6 * SCALE, 2 * SCALE, S + 4 * SCALE);
  ctx.fillRect(3 * S + 2 * SCALE, S, 4 * S - 4 * SCALE, 2 * SCALE);

  // Whiteboard
  ctx.fillStyle = "#ddd";
  ctx.fillRect(11 * S, 4 * SCALE, 5 * S, S + 8 * SCALE);
  ctx.fillStyle = "#eee";
  ctx.fillRect(11 * S + 2 * SCALE, 6 * SCALE, 5 * S - 4 * SCALE, S + 4 * SCALE);
  ctx.fillStyle = "#4ecca3";
  ctx.fillRect(12 * S, 12 * SCALE, 3 * S, 2 * SCALE);
  ctx.fillStyle = "#e74c3c";
  ctx.fillRect(12 * S, 18 * SCALE, 2 * S, 2 * SCALE);
  ctx.fillStyle = "#3498db";
  ctx.fillRect(12 * S, 24 * SCALE, 2.5 * S, 2 * SCALE);
}

// ── Furniture ───────────────────────────────────────────

function drawDesk(tx, ty, agentState) {
  rect(tx, ty + 8, 32, 3, C.deskTop);
  rect(tx, ty + 11, 32, 2, C.desk);
  rect(tx + 1, ty + 13, 2, 6, C.deskLeg);
  rect(tx + 29, ty + 13, 2, 6, C.deskLeg);

  // Monitor
  rect(tx + 10, ty, 12, 8, C.monitor);

  if (agentState === "coding") {
    rect(tx + 11, ty + 1, 10, 6, "#1a2a1a");
    const codeColors = ["#4ecca3", "#3ab88a", "#8be9c9", "#2a9d6e"];
    const timer = agentState === "coding" ? codingTimer : subCodingTimer;
    for (let row = 0; row < 5; row++) {
      const offset = (timer + row * 3) % 10;
      const w = 2 + ((row * 7 + offset) % 6);
      const indent = (row % 3) * 2;
      ctx.fillStyle = codeColors[row % codeColors.length];
      ctx.fillRect((tx + 12 + indent) * SCALE, (ty + 1.5 + row) * SCALE, w * SCALE, 0.8 * SCALE);
    }
  } else if (agentState === "thinking") {
    const screenColor = animFrame % 2 === 0 ? C.monitorScreen : "#3ab88a";
    rect(tx + 11, ty + 1, 10, 6, screenColor);
  } else {
    rect(tx + 11, ty + 1, 10, 6, C.monitorScreen);
  }

  rect(tx + 14, ty + 8, 4, 1, C.monitor);
  rect(tx + 9, ty + 9, 14, 2, "#555");
  rect(tx + 10, ty + 9, 12, 1, "#777");
}

function drawChair(tx, ty) {
  rect(tx, ty, 12, 4, C.chairSeat);
  rect(tx, ty - 8, 12, 8, C.chair);
  rect(tx + 1, ty - 7, 10, 6, "#4a4a4a");
  rect(tx + 2, ty + 4, 2, 4, "#444");
  rect(tx + 8, ty + 4, 2, 4, "#444");
  pixel(tx + 1, ty + 8, "#333");
  pixel(tx + 9, ty + 8, "#333");
}

function drawPlant(tx, ty) {
  rect(tx + 2, ty + 6, 8, 6, C.plantPot);
  rect(tx + 3, ty + 5, 6, 1, C.plantPot);
  rect(tx + 3, ty, 6, 6, C.plant);
  rect(tx + 1, ty + 1, 3, 4, C.plant);
  rect(tx + 8, ty + 1, 3, 4, C.plant);
  pixel(tx + 5, ty - 1, "#3a8a55");
  pixel(tx + 7, ty - 2, "#3a8a55");
}

function drawCoffeeMug(tx, ty) {
  rect(tx, ty + 1, 5, 5, "#ddd");
  rect(tx + 1, ty + 2, 3, 3, "#6b3a1a");
  rect(tx + 5, ty + 2, 2, 1, "#ddd");
  rect(tx + 6, ty + 2, 1, 3, "#ddd");
  rect(tx + 5, ty + 4, 2, 1, "#ddd");
  if (animFrame % 4 < 2) {
    pixel(tx + 2, ty, "#aaa");
    pixel(tx + 3, ty - 1, "#999");
  }
}

// ── Worker sprites ──────────────────────────────────────

function drawWorkerSitting(tx, ty, state, shirtColor, hairColor, pantsColor) {
  const isCoding = state === "coding";
  const isThinking = state === "thinking";
  const timer = shirtColor === C.shirt ? thinkingTimer : subThinkingTimer;
  const bob = (isThinking || isCoding) ? Math.sin(timer * 0.1) * 0.5 : 0;
  const by = Math.round(bob);

  // Legs
  rect(tx + 2, ty + 14, 4, 3, pantsColor);
  rect(tx + 8, ty + 14, 4, 3, pantsColor);
  rect(tx + 1, ty + 17, 5, 2, C.shoe);
  rect(tx + 8, ty + 17, 5, 2, C.shoe);

  // Body
  rect(tx + 2, ty + 6 + by, 10, 8, shirtColor);
  rect(tx, ty + 7 + by, 2, 6, shirtColor);
  rect(tx + 12, ty + 7 + by, 2, 6, shirtColor);

  // Hands
  if (isCoding) {
    if (animFrame % 3 === 0) {
      rect(tx - 1, ty + 12 + by, 3, 2, C.skin);
      rect(tx + 13, ty + 13 + by, 3, 2, C.skin);
    } else if (animFrame % 3 === 1) {
      rect(tx, ty + 13 + by, 3, 2, C.skin);
      rect(tx + 12, ty + 12 + by, 3, 2, C.skin);
    } else {
      rect(tx - 1, ty + 13 + by, 3, 2, C.skin);
      rect(tx + 13, ty + 12 + by, 3, 2, C.skin);
    }
  } else if (isThinking && animFrame % 2 === 0) {
    rect(tx - 1, ty + 12 + by, 3, 2, C.skin);
    rect(tx + 12, ty + 13 + by, 3, 2, C.skin);
  } else {
    rect(tx, ty + 13 + by, 2, 2, C.skin);
    rect(tx + 12, ty + 13 + by, 2, 2, C.skin);
  }

  // Head
  rect(tx + 3, ty + by, 8, 6, C.skin);
  rect(tx + 3, ty - 1 + by, 8, 3, hairColor);
  rect(tx + 2, ty + by, 2, 3, hairColor);
  rect(tx + 10, ty + by, 2, 3, hairColor);
  pixel(tx + 5, ty + 3 + by, "#333");
  pixel(tx + 8, ty + 3 + by, "#333");

  if (animFrame % 40 >= 38) {
    pixel(tx + 5, ty + 3 + by, C.skin);
    pixel(tx + 8, ty + 3 + by, C.skin);
  }

  if (state === "talking") {
    if (animFrame % 4 < 2) {
      rect(tx + 6, ty + 4 + by, 2, 1, "#c0775a");
    } else {
      pixel(tx + 6, ty + 4 + by, "#c0775a");
    }
  }
}

// Worker facing forward (for asking questions)
function drawWorkerFacing(tx, ty, shirtColor, hairColor, pantsColor) {
  const bob = Math.sin(animTimer * 0.06) * 0.5;
  const by = Math.round(bob);

  rect(tx + 2, ty + 14, 4, 3, pantsColor);
  rect(tx + 8, ty + 14, 4, 3, pantsColor);
  rect(tx + 1, ty + 17, 5, 2, C.shoe);
  rect(tx + 8, ty + 17, 5, 2, C.shoe);

  rect(tx + 2, ty + 6 + by, 10, 8, shirtColor);
  rect(tx, ty + 7 + by, 2, 6, shirtColor);
  rect(tx, ty + 13 + by, 2, 2, C.skin);

  // Right arm raised
  rect(tx + 12, ty + 7 + by, 2, 3, shirtColor);
  rect(tx + 13, ty + 4 + by, 2, 4, shirtColor);
  rect(tx + 14, ty + 2 + by, 2, 3, C.skin);

  // Head facing forward
  rect(tx + 2, ty + by, 10, 7, C.skin);
  rect(tx + 2, ty - 1 + by, 10, 3, hairColor);
  rect(tx + 1, ty + by, 2, 3, hairColor);
  rect(tx + 11, ty + by, 2, 3, hairColor);
  rect(tx + 4, ty + 3 + by, 2, 2, "#fff");
  rect(tx + 8, ty + 3 + by, 2, 2, "#fff");
  pixel(tx + 5, ty + 3 + by, "#333");
  pixel(tx + 9, ty + 3 + by, "#333");
  rect(tx + 6, ty + 5 + by, 2, 1, "#c0775a");
}

// Walking worker sprite
function drawWorkerWalking(tx, ty, shirtColor, hairColor, pantsColor) {
  const walkFrame = Math.floor(animTimer / 6) % 4;
  const legOffsets = [[0, 2], [1, 0], [2, 0], [0, 1]];
  const [leftOff, rightOff] = legOffsets[walkFrame];

  // Legs with walk cycle
  rect(tx + 3, ty + 14 - leftOff, 3, 5 + leftOff, pantsColor);
  rect(tx + 8, ty + 14 - rightOff, 3, 5 + rightOff, pantsColor);
  rect(tx + 2, ty + 19, 4, 2, C.shoe);
  rect(tx + 8, ty + 19, 4, 2, C.shoe);

  // Body bob
  const bob = Math.sin(animTimer * 0.15) * 0.5;
  const by = Math.round(bob);

  rect(tx + 2, ty + 6 + by, 10, 8, shirtColor);
  // Arms swinging
  const armSwing = Math.sin(animTimer * 0.15) * 2;
  rect(tx, ty + 7 + by + Math.round(armSwing), 2, 6, shirtColor);
  rect(tx + 12, ty + 7 + by - Math.round(armSwing), 2, 6, shirtColor);
  rect(tx, ty + 13 + by + Math.round(armSwing), 2, 2, C.skin);
  rect(tx + 12, ty + 13 + by - Math.round(armSwing), 2, 2, C.skin);

  // Head
  rect(tx + 3, ty + by, 8, 6, C.skin);
  rect(tx + 3, ty - 1 + by, 8, 3, hairColor);
  rect(tx + 2, ty + by, 2, 3, hairColor);
  rect(tx + 10, ty + by, 2, 3, hairColor);
  pixel(tx + 5, ty + 3 + by, "#333");
  pixel(tx + 8, ty + 3 + by, "#333");
}

// ── Bubbles ─────────────────────────────────────────────

function drawThinkingBubble(tx, ty) {
  const frame = (tx === WORKER_X) ? thinkingFrame : subThinkingFrame;
  const dots = ((frame % 12) / 4) | 0;

  pixel(tx + 8, ty - 6, C.thought);
  rect(tx + 6, ty - 10, 3, 3, C.thought);

  const bx = tx - 4;
  const by = ty - 28;
  roundRect(bx * SCALE, by * SCALE, 40 * SCALE, 16 * SCALE, 6 * SCALE, C.bubble);

  ctx.fillStyle = C.bubbleText;
  for (let i = 0; i <= dots; i++) {
    ctx.fillRect((bx + 8 + i * 10) * SCALE, (by + 5) * SCALE, 5 * SCALE, 5 * SCALE);
  }
}

function drawCodingBubble(tx, ty) {
  const bx = tx - 2;
  const by = ty - 24;
  roundRect(bx * SCALE, by * SCALE, 36 * SCALE, 14 * SCALE, 4 * SCALE, C.bubble);

  ctx.fillStyle = C.bubble;
  ctx.beginPath();
  ctx.moveTo((tx + 4) * SCALE, (by + 14) * SCALE);
  ctx.lineTo((tx + 12) * SCALE, (by + 14) * SCALE);
  ctx.lineTo((tx + 8) * SCALE, (by + 18) * SCALE);
  ctx.fill();

  ctx.fillStyle = "#4ecca3";
  ctx.font = `bold ${12 * SCALE}px "Courier New", monospace`;
  ctx.textBaseline = "top";
  ctx.fillText("</>", (bx + 6) * SCALE, (by + 2) * SCALE);

  const timer = (tx === WORKER_X) ? codingTimer : subCodingTimer;
  const dots = ((timer % 12) / 4) | 0;
  ctx.fillStyle = "#999";
  let dotStr = "";
  for (let i = 0; i <= dots; i++) dotStr += ".";
  ctx.font = `${10 * SCALE}px "Courier New", monospace`;
  ctx.fillText(dotStr, (bx + 24) * SCALE, (by + 4) * SCALE);
}

function drawQuestionBubble(tx, ty) {
  const bx = tx + 8;
  const by = ty - 20;
  roundRect(bx * SCALE, by * SCALE, 18 * SCALE, 16 * SCALE, 4 * SCALE, "#fff3cd");

  ctx.fillStyle = "#fff3cd";
  ctx.beginPath();
  ctx.moveTo((bx + 5) * SCALE, (by + 16) * SCALE);
  ctx.lineTo((bx + 13) * SCALE, (by + 16) * SCALE);
  ctx.lineTo((bx + 9) * SCALE, (by + 20) * SCALE);
  ctx.fill();

  ctx.fillStyle = "#e67e22";
  ctx.font = `bold ${14 * SCALE}px "Courier New", monospace`;
  ctx.textBaseline = "top";
  ctx.fillText("?", (bx + 5) * SCALE, (by + 1) * SCALE);
}

function drawSpeechBubble(tx, ty, lines, scroll) {
  if (!lines.length) return;

  const maxChars = Math.max(...lines.map((l) => l.length), 10);
  const charW = 6;
  const lineH = 12;
  const padX = 8;
  const padY = 6;
  const bubW = maxChars * charW + padX * 2;
  const maxLines = 8;
  const maxScroll = Math.max(0, lines.length - maxLines);
  const clampedScroll = Math.min(scroll, maxScroll);
  const displayLines = lines.slice(clampedScroll, clampedScroll + maxLines);
  const hasMore = lines.length > maxLines;
  const bubH = displayLines.length * lineH + padY * 2 + (hasMore ? 12 : 0);

  const bx = tx - bubW / 2 + 8;
  const by = ty - bubH - 20;

  roundRect(bx * SCALE, by * SCALE, bubW * SCALE, bubH * SCALE, 4 * SCALE, C.bubble);

  ctx.fillStyle = C.bubble;
  ctx.beginPath();
  ctx.moveTo((tx + 4) * SCALE, (by + bubH) * SCALE);
  ctx.lineTo((tx + 12) * SCALE, (by + bubH) * SCALE);
  ctx.lineTo((tx + 8) * SCALE, (by + bubH + 6) * SCALE);
  ctx.fill();

  ctx.fillStyle = C.bubbleText;
  ctx.font = `${10 * SCALE}px "Courier New", monospace`;
  ctx.textBaseline = "top";
  for (let i = 0; i < displayLines.length; i++) {
    ctx.fillText(displayLines[i], (bx + padX) * SCALE, (by + padY + i * lineH) * SCALE);
  }

  if (hasMore) {
    ctx.fillStyle = "#999";
    const indicatorY = by + padY + displayLines.length * lineH;
    const scrollInfo = `▲▼ scroll (${clampedScroll + 1}-${clampedScroll + displayLines.length}/${lines.length})`;
    ctx.fillText(scrollInfo, (bx + padX) * SCALE, indicatorY * SCALE);
  }
}

function roundRect(x, y, w, h, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.fill();
}

// ── Selection indicator ─────────────────────────────────

function drawSelectionArrow(tx, ty) {
  // Small bouncing arrow above selected worker
  const bounce = Math.sin(animTimer * 0.1) * 2;
  const ax = tx + 5;
  const ay = ty - 8 + Math.round(bounce);

  ctx.fillStyle = C.selection;
  ctx.beginPath();
  ctx.moveTo((ax + 2) * SCALE, ay * SCALE);
  ctx.lineTo((ax + 5) * SCALE, (ay + 3) * SCALE);
  ctx.lineTo((ax - 1) * SCALE, (ay + 3) * SCALE);
  ctx.fill();
}

// ── "Click to call" indicator ───────────────────────────

function drawCallIndicator(tx, ty) {
  const pulse = 0.5 + Math.sin(animTimer * 0.05) * 0.3;
  ctx.globalAlpha = pulse;

  const bx = tx + 2;
  const by = ty - 6;
  roundRect(bx * SCALE, by * SCALE, 44 * SCALE, 10 * SCALE, 3 * SCALE, "#4ecca3");

  ctx.fillStyle = "#1a1a2e";
  ctx.font = `${7 * SCALE}px "Courier New", monospace`;
  ctx.textBaseline = "top";
  ctx.fillText("+ call helper", (bx + 3) * SCALE, (by + 2) * SCALE);

  ctx.globalAlpha = 1;
}

// ── Name labels ─────────────────────────────────────────

function drawNameLabel(tx, ty, name, color) {
  ctx.fillStyle = color;
  ctx.font = `${7 * SCALE}px "Courier New", monospace`;
  ctx.textBaseline = "top";
  ctx.textAlign = "center";
  ctx.fillText(name, (tx + 7) * SCALE, (ty + 21) * SCALE);
  ctx.textAlign = "left";
}

// ── State detection ─────────────────────────────────────

const CODE_PATTERNS = /```|edited|created|wrote to|modified|writing to|moving|renaming|deleted/i;
const QUESTION_PATTERNS = /\?\s*$|\?\n|could you|should I|would you like|do you want|what would|which (one|option)|can you (confirm|clarify|approve|tell me)|let me know|your (preference|thoughts)/i;

function detectStateFromText(text) {
  const lastPart = text.slice(-200);
  if (QUESTION_PATTERNS.test(lastPart)) return "asking";
  if (CODE_PATTERNS.test(text)) return "coding";
  return "talking";
}

// ── Positions ───────────────────────────────────────────

const WORKER_X = 8 * TILE + 4;
const WORKER_Y = 5 * TILE;
const DESK_X = 8 * TILE;
const DESK_Y = 3 * TILE + 8;
const CHAIR_X = 8 * TILE + 1;
const CHAIR_Y = 5 * TILE + 8;

const DESK2_X = 2 * TILE;
const DESK2_Y = 6 * TILE;
const CHAIR2_X = 2 * TILE + 1;
const CHAIR2_Y = 6 * TILE + 20;
const WORKER2_X = 2 * TILE + 4;
const WORKER2_Y = 7 * TILE + 8;

// Walk endpoints
const WALK_START_X = COLS * TILE + 8;
const WALK_END_X = WORKER2_X;
const WALK_Y = WORKER2_Y;

// ── Main draw ───────────────────────────────────────────

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  drawRoom();
  drawPlant(15 * TILE, 2 * TILE + 4);
  drawPlant(0 * TILE + 4, 2 * TILE + 4);

  // ── Second desk area ──
  drawDesk(DESK2_X, DESK2_Y, subState);
  drawChair(CHAIR2_X, CHAIR2_Y);

  // Subagent drawing
  if (subState === "absent") {
    drawCallIndicator(DESK2_X, DESK2_Y);
  } else if (subState === "arriving" || subState === "leaving") {
    const startX = subWalkDir === "in" ? WALK_START_X : WALK_END_X;
    const endX = subWalkDir === "in" ? WALK_END_X : WALK_START_X;
    const wx = lerp(startX, endX, subWalkProgress);
    drawWorkerWalking(wx, WALK_Y, C.subShirt, C.subHair, C.subPants);
  } else {
    // Subagent is seated
    if (subState === "asking") {
      drawWorkerFacing(WORKER2_X, WORKER2_Y, C.subShirt, C.subHair, C.subPants);
    } else {
      drawWorkerSitting(WORKER2_X, WORKER2_Y, subState, C.subShirt, C.subHair, C.subPants);
    }
    drawNameLabel(WORKER2_X, WORKER2_Y, "Helper", "#e07050");
    if (selectedAgent === "sub") {
      drawSelectionArrow(WORKER2_X, WORKER2_Y);
    }
  }

  // ── Main desk area ──
  drawDesk(DESK_X, DESK_Y, workerState);
  drawChair(CHAIR_X, CHAIR_Y);
  drawCoffeeMug(DESK_X + 26, DESK_Y + 8);

  if (workerState === "asking") {
    drawWorkerFacing(WORKER_X, WORKER_Y, C.shirt, C.hair, C.pants);
  } else {
    drawWorkerSitting(WORKER_X, WORKER_Y, workerState, C.shirt, C.hair, C.pants);
  }
  drawNameLabel(WORKER_X, WORKER_Y, "Claude", "#4ecca3");
  if (selectedAgent === "main") {
    drawSelectionArrow(WORKER_X, WORKER_Y);
  }

  // ── Bubbles ──
  // Main worker bubble
  if (workerState === "thinking") {
    drawThinkingBubble(WORKER_X, WORKER_Y);
  } else if (workerState === "coding") {
    drawCodingBubble(WORKER_X, WORKER_Y);
  } else if (workerState === "asking") {
    drawQuestionBubble(WORKER_X, WORKER_Y);
  } else if (workerState === "talking" && speechLines.length) {
    drawSpeechBubble(WORKER_X, WORKER_Y, speechLines, speechScroll);
  }

  // Subagent bubble
  if (subState === "thinking") {
    drawThinkingBubble(WORKER2_X, WORKER2_Y);
  } else if (subState === "coding") {
    drawCodingBubble(WORKER2_X, WORKER2_Y);
  } else if (subState === "asking") {
    drawQuestionBubble(WORKER2_X, WORKER2_Y);
  } else if (subState === "talking" && subSpeechLines.length) {
    drawSpeechBubble(WORKER2_X, WORKER2_Y, subSpeechLines, subSpeechScroll);
  }
}

// ── Animation loop ──────────────────────────────────────

function update() {
  animTimer++;
  if (animTimer % 8 === 0) animFrame++;

  if (workerState === "thinking") {
    thinkingTimer++;
    if (thinkingTimer % 4 === 0) thinkingFrame++;
  }
  if (workerState === "coding") {
    codingTimer++;
    thinkingTimer++;
  }

  if (subState === "thinking") {
    subThinkingTimer++;
    if (subThinkingTimer % 4 === 0) subThinkingFrame++;
  }
  if (subState === "coding") {
    subCodingTimer++;
    subThinkingTimer++;
  }

  // Walking animation
  if (subState === "arriving" || subState === "leaving") {
    subWalkProgress += 0.015;
    if (subWalkProgress >= 1) {
      subWalkProgress = 0;
      if (subWalkDir === "in") {
        subState = "idle";
        updatePlaceholder();
      } else {
        subState = "absent";
        if (selectedAgent === "sub") {
          selectedAgent = "main";
          updatePlaceholder();
        }
      }
    }
  }
}

function gameLoop() {
  update();
  draw();
  requestAnimationFrame(gameLoop);
}

// ── WebSocket ───────────────────────────────────────────

const protocol = location.protocol === "https:" ? "wss:" : "ws:";
const ws = new WebSocket(`${protocol}//${location.host}`);

const messagesDiv = document.getElementById("chat-messages");
const chatInput = document.getElementById("chat-input");
const sendBtn = document.getElementById("send-btn");
const statusCwd = document.getElementById("status-cwd");
const statusSession = document.getElementById("status-session");
const restartBtn = document.getElementById("restart-btn");

let mainResponse = "";
let subResponseBuffer = "";
let mainBusy = false;
let subBusy = false;

function addMessage(cls, text) {
  const div = document.createElement("div");
  div.className = cls;
  div.textContent = text;
  messagesDiv.appendChild(div);
  messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

function wrapText(text, maxChars) {
  const lines = [];
  for (const paragraph of text.split("\n")) {
    if (paragraph.length <= maxChars) {
      lines.push(paragraph);
    } else {
      const words = paragraph.split(" ");
      let line = "";
      for (const word of words) {
        if (line.length + word.length + 1 > maxChars) {
          lines.push(line);
          line = word;
        } else {
          line = line ? line + " " + word : word;
        }
      }
      if (line) lines.push(line);
    }
  }
  return lines;
}

function updatePlaceholder() {
  if (selectedAgent === "sub" && subState !== "absent") {
    chatInput.placeholder = "Talk to Helper...";
  } else {
    chatInput.placeholder = "Ask Claude something...";
  }
  updateInputState();
}

function updateInputState() {
  const busy = selectedAgent === "sub" ? subBusy : mainBusy;
  sendBtn.disabled = busy;
  chatInput.disabled = busy;
}

function send() {
  const text = chatInput.value.trim();
  if (!text) return;

  const agent = selectedAgent;
  const busy = agent === "sub" ? subBusy : mainBusy;
  if (busy) return;

  const label = agent === "sub" ? "You (to Helper)" : "You";
  addMessage("msg-user", `${label} > ${text}`);
  chatInput.value = "";

  if (agent === "sub") {
    subResponseBuffer = "";
    subBusy = true;
  } else {
    mainResponse = "";
    mainBusy = true;
  }

  ws.send(JSON.stringify({ type: "chat", text, agent }));
  updateInputState();
}

ws.addEventListener("message", (e) => {
  const msg = JSON.parse(e.data);
  const agent = msg.agent || "main";

  switch (msg.type) {
    case "init":
      statusCwd.textContent = msg.cwd;
      statusSession.textContent = `Session: ${msg.session}`;
      addMessage("msg-system", `Connected. Working directory: ${msg.cwd}`);
      break;

    case "thinking":
      if (agent === "sub") {
        subState = "thinking";
        subThinkingTimer = 0;
        subThinkingFrame = 0;
        subCodingTimer = 0;
      } else {
        workerState = "thinking";
        thinkingTimer = 0;
        thinkingFrame = 0;
        codingTimer = 0;
      }
      break;

    case "chunk":
      if (agent === "sub") {
        subResponseBuffer += msg.text;
        subSpeechLines = wrapText(subResponseBuffer, 30);
        subState = detectStateFromText(subResponseBuffer);
      } else {
        mainResponse += msg.text;
        speechLines = wrapText(mainResponse, 30);
        workerState = detectStateFromText(mainResponse);
      }
      break;

    case "done": {
      if (agent === "sub") {
        const response = subResponseBuffer || msg.response;
        subState = "talking";
        subSpeechLines = wrapText(response, 30);
        subSpeechScroll = 0;
        subResponse = response;
        subBusy = false;
        addMessage("msg-sub", `Helper > ${response}`);
      } else {
        const response = mainResponse || msg.response;
        workerState = "talking";
        speechLines = wrapText(response, 30);
        speechScroll = 0;
        speechText = response;
        mainBusy = false;
        addMessage("msg-claude", `Claude > ${response}`);
      }
      updateInputState();
      chatInput.focus();
      break;
    }

    case "error":
      if (agent === "sub") {
        subState = "idle";
        subBusy = false;
      } else {
        workerState = "idle";
        mainBusy = false;
      }
      addMessage("msg-error", `Error (${agent}): ${msg.message}`);
      updateInputState();
      chatInput.focus();
      break;

    case "cancelled":
      if (agent === "sub") {
        subState = "idle";
        subBusy = false;
      } else {
        workerState = "idle";
        mainBusy = false;
      }
      addMessage("msg-system", `(${agent} cancelled)`);
      updateInputState();
      chatInput.focus();
      break;

    case "cleared":
      if (agent === "sub") {
        subState = "idle";
        subSpeechLines = [];
      } else {
        workerState = "idle";
        speechLines = [];
      }
      statusSession.textContent = `Session: ${msg.session}`;
      addMessage("msg-system", `${agent} session cleared.`);
      break;

    case "sub-state":
      if (msg.state === "arriving") {
        subState = "arriving";
        subWalkDir = "in";
        subWalkProgress = 0;
        addMessage("msg-system", "Helper is on the way...");
      } else if (msg.state === "arrived") {
        // Walk animation handles transition to idle
      } else if (msg.state === "leaving") {
        subState = "leaving";
        subWalkDir = "out";
        subWalkProgress = 0;
        addMessage("msg-system", "Helper is leaving...");
      } else if (msg.state === "left") {
        subState = "absent";
        subSpeechLines = [];
        subResponse = "";
        if (selectedAgent === "sub") {
          selectedAgent = "main";
          updatePlaceholder();
        }
        addMessage("msg-system", "Helper has left the office.");
      }
      break;
  }
});

ws.addEventListener("close", () => {
  addMessage("msg-error", "Disconnected from server.");
});

// ── Click detection ─────────────────────────────────────

function getClickPos(e) {
  const r = canvas.getBoundingClientRect();
  const scaleX = canvas.width / r.width;
  const scaleY = canvas.height / r.height;
  return {
    px: (e.clientX - r.left) * scaleX / SCALE,
    py: (e.clientY - r.top) * scaleY / SCALE,
  };
}

function inBox(px, py, x, y, w, h) {
  return px >= x && px <= x + w && py >= y && py <= y + h;
}

canvas.addEventListener("click", (e) => {
  const { px, py } = getClickPos(e);

  // Click on main worker
  if (inBox(px, py, WORKER_X - 2, WORKER_Y - 2, 18, 24)) {
    if (workerState === "talking" || workerState === "asking") {
      workerState = "idle";
      speechLines = [];
      speechScroll = 0;
    }
    selectedAgent = "main";
    updatePlaceholder();
    chatInput.focus();
    return;
  }

  // Click on second desk area
  if (inBox(px, py, DESK2_X - 4, DESK2_Y - 4, 50, 40)) {
    if (subState === "absent") {
      // Summon subagent
      ws.send(JSON.stringify({ type: "summon-sub" }));
      selectedAgent = "sub";
      updatePlaceholder();
    } else if (subState === "talking" || subState === "asking") {
      subState = "idle";
      subSpeechLines = [];
      subSpeechScroll = 0;
      selectedAgent = "sub";
      updatePlaceholder();
    } else if (subState !== "arriving" && subState !== "leaving") {
      selectedAgent = "sub";
      updatePlaceholder();
    }
    chatInput.focus();
    return;
  }
});

// Hover cursor
canvas.addEventListener("mousemove", (e) => {
  const { px, py } = getClickPos(e);

  const overMain = inBox(px, py, WORKER_X - 2, WORKER_Y - 2, 18, 24);
  const overDesk2 = inBox(px, py, DESK2_X - 4, DESK2_Y - 4, 50, 40);
  const clickable = overMain || (overDesk2 && subState !== "arriving" && subState !== "leaving");

  canvas.style.cursor = clickable ? "pointer" : "default";
});

// ── Input handling ──────────────────────────────────────

sendBtn.addEventListener("click", send);
restartBtn.addEventListener("click", () => {
  ws.send(JSON.stringify({ type: "chat", text: "/clear", agent: selectedAgent }));
  messagesDiv.innerHTML = "";
});
chatInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") send();
  if (e.key === "Escape") {
    ws.send(JSON.stringify({ type: "cancel", agent: selectedAgent }));
  }
});

// Scroll speech bubble with mouse wheel
canvas.addEventListener("wheel", (e) => {
  const activeLines = selectedAgent === "sub" ? subSpeechLines : speechLines;
  const activeState = selectedAgent === "sub" ? subState : workerState;

  if (activeState === "talking" && activeLines.length > 8) {
    e.preventDefault();
    const maxScroll = activeLines.length - 8;
    if (selectedAgent === "sub") {
      if (e.deltaY > 0) subSpeechScroll = Math.min(subSpeechScroll + 2, maxScroll);
      else subSpeechScroll = Math.max(subSpeechScroll - 2, 0);
    } else {
      if (e.deltaY > 0) speechScroll = Math.min(speechScroll + 2, maxScroll);
      else speechScroll = Math.max(speechScroll - 2, 0);
    }
  }
}, { passive: false });

// ── Start ───────────────────────────────────────────────

chatInput.focus();
gameLoop();
