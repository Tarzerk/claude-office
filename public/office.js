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
};

// ── State ───────────────────────────────────────────────

// States: idle, thinking, coding, asking, talking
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

// ── Drawing helpers ─────────────────────────────────────

function rect(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x * SCALE, y * SCALE, w * SCALE, h * SCALE);
}

function pixel(x, y, color) {
  rect(x, y, 1, 1, color);
}

// ── Floor & Walls ───────────────────────────────────────

function drawRoom() {
  // Floor tiles
  for (let r = 2; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const color = (r + c) % 2 === 0 ? C.floor : C.floorAlt;
      ctx.fillStyle = color;
      ctx.fillRect(c * S, r * S, S, S);
    }
  }

  // Back wall
  ctx.fillStyle = C.wall;
  ctx.fillRect(0, 0, COLS * S, 2 * S);

  // Wall bottom edge (3D effect)
  ctx.fillStyle = C.wallFace;
  ctx.fillRect(0, 2 * S - 4 * SCALE, COLS * S, 4 * SCALE);

  // Wall decorations - window
  ctx.fillStyle = "#0f3460";
  ctx.fillRect(3 * S, 4 * SCALE, 4 * S, S + 8 * SCALE);
  ctx.fillStyle = "#1a3a5e";
  ctx.fillRect(3 * S + 2 * SCALE, 6 * SCALE, 4 * S - 4 * SCALE, S + 4 * SCALE);
  // Window cross
  ctx.fillStyle = "#0f3460";
  ctx.fillRect(5 * S - 1 * SCALE, 6 * SCALE, 2 * SCALE, S + 4 * SCALE);
  ctx.fillRect(3 * S + 2 * SCALE, S, 4 * S - 4 * SCALE, 2 * SCALE);

  // Wall decoration - whiteboard
  ctx.fillStyle = "#ddd";
  ctx.fillRect(11 * S, 4 * SCALE, 5 * S, S + 8 * SCALE);
  ctx.fillStyle = "#eee";
  ctx.fillRect(11 * S + 2 * SCALE, 6 * SCALE, 5 * S - 4 * SCALE, S + 4 * SCALE);
  // Whiteboard scribbles
  ctx.fillStyle = "#4ecca3";
  ctx.fillRect(12 * S, 12 * SCALE, 3 * S, 2 * SCALE);
  ctx.fillStyle = "#e74c3c";
  ctx.fillRect(12 * S, 18 * SCALE, 2 * S, 2 * SCALE);
  ctx.fillStyle = "#3498db";
  ctx.fillRect(12 * S, 24 * SCALE, 2.5 * S, 2 * SCALE);
}

// ── Furniture ───────────────────────────────────────────

function drawDesk(tx, ty) {
  // Desk top surface
  rect(tx, ty + 8, 32, 3, C.deskTop);
  rect(tx, ty + 11, 32, 2, C.desk);
  // Legs
  rect(tx + 1, ty + 13, 2, 6, C.deskLeg);
  rect(tx + 29, ty + 13, 2, 6, C.deskLeg);

  // Monitor
  rect(tx + 10, ty, 12, 8, C.monitor);

  // Monitor screen - changes based on state
  if (workerState === "coding") {
    // Scrolling code effect on monitor
    rect(tx + 11, ty + 1, 10, 6, "#1a2a1a");
    const codeColors = ["#4ecca3", "#3ab88a", "#8be9c9", "#2a9d6e"];
    for (let row = 0; row < 5; row++) {
      const offset = (codingTimer + row * 3) % 10;
      const w = 2 + ((row * 7 + offset) % 6);
      const indent = (row % 3) * 2;
      ctx.fillStyle = codeColors[row % codeColors.length];
      ctx.fillRect((tx + 12 + indent) * SCALE, (ty + 1.5 + row) * SCALE, w * SCALE, 0.8 * SCALE);
    }
  } else if (workerState === "thinking") {
    const screenColor = animFrame % 2 === 0 ? C.monitorScreen : "#3ab88a";
    rect(tx + 11, ty + 1, 10, 6, screenColor);
  } else {
    rect(tx + 11, ty + 1, 10, 6, C.monitorScreen);
  }

  // Monitor stand
  rect(tx + 14, ty + 8, 4, 1, C.monitor);

  // Keyboard
  rect(tx + 9, ty + 9, 14, 2, "#555");
  rect(tx + 10, ty + 9, 12, 1, "#777");
}

function drawChair(tx, ty) {
  // Seat
  rect(tx, ty, 12, 4, C.chairSeat);
  // Back
  rect(tx, ty - 8, 12, 8, C.chair);
  rect(tx + 1, ty - 7, 10, 6, "#4a4a4a");
  // Legs
  rect(tx + 2, ty + 4, 2, 4, "#444");
  rect(tx + 8, ty + 4, 2, 4, "#444");
  // Wheels
  pixel(tx + 1, ty + 8, "#333");
  pixel(tx + 9, ty + 8, "#333");
}

function drawPlant(tx, ty) {
  // Pot
  rect(tx + 2, ty + 6, 8, 6, C.plantPot);
  rect(tx + 3, ty + 5, 6, 1, C.plantPot);
  // Leaves
  rect(tx + 3, ty, 6, 6, C.plant);
  rect(tx + 1, ty + 1, 3, 4, C.plant);
  rect(tx + 8, ty + 1, 3, 4, C.plant);
  pixel(tx + 5, ty - 1, "#3a8a55");
  pixel(tx + 7, ty - 2, "#3a8a55");
}

function drawCoffeeMug(tx, ty) {
  rect(tx, ty + 1, 5, 5, "#ddd");
  rect(tx + 1, ty + 2, 3, 3, "#6b3a1a");
  // Handle
  rect(tx + 5, ty + 2, 2, 1, "#ddd");
  rect(tx + 6, ty + 2, 1, 3, "#ddd");
  rect(tx + 5, ty + 4, 2, 1, "#ddd");
  // Steam
  if (animFrame % 4 < 2) {
    pixel(tx + 2, ty, "#aaa");
    pixel(tx + 3, ty - 1, "#999");
  }
}

// ── Worker character ────────────────────────────────────

function drawWorkerSitting(tx, ty) {
  const isCoding = workerState === "coding";
  const isThinking = workerState === "thinking";
  const bob = (isThinking || isCoding) ? Math.sin(thinkingTimer * 0.1) * 0.5 : 0;
  const by = Math.round(bob);

  // Legs (sitting, stretched forward)
  rect(tx + 2, ty + 14, 4, 3, C.pants);
  rect(tx + 8, ty + 14, 4, 3, C.pants);
  // Shoes
  rect(tx + 1, ty + 17, 5, 2, C.shoe);
  rect(tx + 8, ty + 17, 5, 2, C.shoe);

  // Body / torso
  rect(tx + 2, ty + 6 + by, 10, 8, C.shirt);
  // Arms
  rect(tx, ty + 7 + by, 2, 6, C.shirt);
  rect(tx + 12, ty + 7 + by, 2, 6, C.shirt);

  // Hands - fast typing when coding, slow when thinking
  if (isCoding) {
    // Fast typing - hands alternate rapidly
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
  // Hair
  rect(tx + 3, ty - 1 + by, 8, 3, C.hair);
  rect(tx + 2, ty + by, 2, 3, C.hair);
  rect(tx + 10, ty + by, 2, 3, C.hair);
  // Eyes
  pixel(tx + 5, ty + 3 + by, "#333");
  pixel(tx + 8, ty + 3 + by, "#333");

  // Blink occasionally
  if (animFrame % 40 >= 38) {
    pixel(tx + 5, ty + 3 + by, C.skin);
    pixel(tx + 8, ty + 3 + by, C.skin);
  }

  // Mouth
  if (workerState === "talking") {
    if (animFrame % 4 < 2) {
      rect(tx + 6, ty + 4 + by, 2, 1, "#c0775a");
    } else {
      pixel(tx + 6, ty + 4 + by, "#c0775a");
    }
  }
}

// Worker facing forward (for asking questions)
function drawWorkerFacing(tx, ty) {
  const bob = Math.sin(animTimer * 0.06) * 0.5;
  const by = Math.round(bob);

  // Legs
  rect(tx + 2, ty + 14, 4, 3, C.pants);
  rect(tx + 8, ty + 14, 4, 3, C.pants);
  // Shoes
  rect(tx + 1, ty + 17, 5, 2, C.shoe);
  rect(tx + 8, ty + 17, 5, 2, C.shoe);

  // Body
  rect(tx + 2, ty + 6 + by, 10, 8, C.shirt);

  // Left arm normal
  rect(tx, ty + 7 + by, 2, 6, C.shirt);
  rect(tx, ty + 13 + by, 2, 2, C.skin);

  // Right arm raised
  rect(tx + 12, ty + 7 + by, 2, 3, C.shirt);
  rect(tx + 13, ty + 4 + by, 2, 4, C.shirt);
  rect(tx + 14, ty + 2 + by, 2, 3, C.skin); // raised hand

  // Head - facing forward (wider face)
  rect(tx + 2, ty + by, 10, 7, C.skin);
  // Hair
  rect(tx + 2, ty - 1 + by, 10, 3, C.hair);
  rect(tx + 1, ty + by, 2, 3, C.hair);
  rect(tx + 11, ty + by, 2, 3, C.hair);
  // Eyes - facing us
  rect(tx + 4, ty + 3 + by, 2, 2, "#fff");
  rect(tx + 8, ty + 3 + by, 2, 2, "#fff");
  pixel(tx + 5, ty + 3 + by, "#333");
  pixel(tx + 9, ty + 3 + by, "#333");
  // Mouth - slightly open
  rect(tx + 6, ty + 5 + by, 2, 1, "#c0775a");
}

// ── Thought / Speech / Question bubbles ─────────────────

function drawThinkingBubble(tx, ty) {
  const dots = ((thinkingFrame % 12) / 4) | 0;

  // Small circles leading to thought
  pixel(tx + 8, ty - 6, C.thought);
  rect(tx + 6, ty - 10, 3, 3, C.thought);

  // Main thought cloud
  const bx = tx - 4;
  const by = ty - 28;
  roundRect(bx * SCALE, by * SCALE, 40 * SCALE, 16 * SCALE, 6 * SCALE, C.bubble);

  // Dots
  ctx.fillStyle = C.bubbleText;
  for (let i = 0; i <= dots; i++) {
    ctx.fillRect((bx + 8 + i * 10) * SCALE, (by + 5) * SCALE, 5 * SCALE, 5 * SCALE);
  }
}

function drawCodingBubble(tx, ty) {
  // Small gear/code icon bubble
  const bx = tx - 2;
  const by = ty - 24;
  roundRect(bx * SCALE, by * SCALE, 36 * SCALE, 14 * SCALE, 4 * SCALE, C.bubble);

  // Pointer
  ctx.fillStyle = C.bubble;
  ctx.beginPath();
  ctx.moveTo((tx + 4) * SCALE, (by + 14) * SCALE);
  ctx.lineTo((tx + 12) * SCALE, (by + 14) * SCALE);
  ctx.lineTo((tx + 8) * SCALE, (by + 18) * SCALE);
  ctx.fill();

  // Code brackets < / >
  ctx.fillStyle = "#4ecca3";
  ctx.font = `bold ${12 * SCALE}px "Courier New", monospace`;
  ctx.textBaseline = "top";
  ctx.fillText("</>", (bx + 6) * SCALE, (by + 2) * SCALE);

  // Animated dots to show progress
  const dots = ((codingTimer % 12) / 4) | 0;
  ctx.fillStyle = "#999";
  let dotStr = "";
  for (let i = 0; i <= dots; i++) dotStr += ".";
  ctx.font = `${10 * SCALE}px "Courier New", monospace`;
  ctx.fillText(dotStr, (bx + 24) * SCALE, (by + 4) * SCALE);
}

function drawQuestionBubble(tx, ty) {
  // Question mark bubble above the raised hand
  const bx = tx + 8;
  const by = ty - 20;
  roundRect(bx * SCALE, by * SCALE, 18 * SCALE, 16 * SCALE, 4 * SCALE, "#fff3cd");

  // Pointer
  ctx.fillStyle = "#fff3cd";
  ctx.beginPath();
  ctx.moveTo((bx + 5) * SCALE, (by + 16) * SCALE);
  ctx.lineTo((bx + 13) * SCALE, (by + 16) * SCALE);
  ctx.lineTo((bx + 9) * SCALE, (by + 20) * SCALE);
  ctx.fill();

  // Big question mark
  ctx.fillStyle = "#e67e22";
  ctx.font = `bold ${14 * SCALE}px "Courier New", monospace`;
  ctx.textBaseline = "top";
  ctx.fillText("?", (bx + 5) * SCALE, (by + 1) * SCALE);
}

function drawSpeechBubble(tx, ty, lines) {
  if (!lines.length) return;

  const maxChars = Math.max(...lines.map((l) => l.length), 10);
  const charW = 6;
  const lineH = 12;
  const padX = 8;
  const padY = 6;
  const bubW = maxChars * charW + padX * 2;
  const maxLines = 8;
  const maxScroll = Math.max(0, lines.length - maxLines);
  speechScroll = Math.min(speechScroll, maxScroll);
  const displayLines = lines.slice(speechScroll, speechScroll + maxLines);
  const hasMore = lines.length > maxLines;
  const bubH = displayLines.length * lineH + padY * 2 + (hasMore ? 12 : 0);

  const bx = tx - bubW / 2 + 8;
  const by = ty - bubH - 20;

  // Bubble background
  roundRect(bx * SCALE, by * SCALE, bubW * SCALE, bubH * SCALE, 4 * SCALE, C.bubble);

  // Pointer triangle
  ctx.fillStyle = C.bubble;
  ctx.beginPath();
  ctx.moveTo((tx + 4) * SCALE, (by + bubH) * SCALE);
  ctx.lineTo((tx + 12) * SCALE, (by + bubH) * SCALE);
  ctx.lineTo((tx + 8) * SCALE, (by + bubH + 6) * SCALE);
  ctx.fill();

  // Text
  ctx.fillStyle = C.bubbleText;
  ctx.font = `${10 * SCALE}px "Courier New", monospace`;
  ctx.textBaseline = "top";
  for (let i = 0; i < displayLines.length; i++) {
    ctx.fillText(displayLines[i], (bx + padX) * SCALE, (by + padY + i * lineH) * SCALE);
  }

  // Scroll indicators
  if (hasMore) {
    ctx.fillStyle = "#999";
    const indicatorY = by + padY + displayLines.length * lineH;
    const scrollInfo = `▲▼ scroll (${speechScroll + 1}-${speechScroll + displayLines.length}/${lines.length})`;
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

// ── Second worker (idle) ────────────────────────────────

function drawIdleWorker(tx, ty) {
  const bob = Math.sin(animTimer * 0.03 + 2) * 0.5;
  const by = Math.round(bob);

  // Legs
  rect(tx + 3, ty + 14 + by, 3, 5, "#3b4f7a");
  rect(tx + 8, ty + 14 + by, 3, 5, "#3b4f7a");
  // Shoes
  rect(tx + 2, ty + 19, 4, 2, C.shoe);
  rect(tx + 8, ty + 19, 4, 2, C.shoe);
  // Body
  rect(tx + 2, ty + 6 + by, 10, 8, "#e07050");
  // Arms
  rect(tx, ty + 7 + by, 2, 6, "#e07050");
  rect(tx + 12, ty + 7 + by, 2, 6, "#e07050");
  // Hands
  rect(tx, ty + 13 + by, 2, 2, C.skin);
  rect(tx + 12, ty + 13 + by, 2, 2, C.skin);
  // Head
  rect(tx + 3, ty + by, 8, 6, C.skin);
  // Hair
  rect(tx + 3, ty - 1 + by, 8, 3, "#222");
  rect(tx + 2, ty + by, 2, 3, "#222");
  rect(tx + 10, ty + by, 2, 3, "#222");
  // Eyes
  pixel(tx + 5, ty + 3 + by, "#333");
  pixel(tx + 8, ty + 3 + by, "#333");
}

// ── State detection ─────────────────────────────────────

const CODE_PATTERNS = /```|edited|created|wrote to|modified|writing to|moving|renaming|deleted/i;
const QUESTION_PATTERNS = /\?\s*$|\?\n|could you|should I|would you like|do you want|what would|which (one|option)|can you (confirm|clarify|approve|tell me)|let me know|your (preference|thoughts)/i;

function detectStateFromText(text) {
  // Check the latest chunk of text for patterns
  // Questions take priority since they need user action
  const lastPart = text.slice(-200);
  if (QUESTION_PATTERNS.test(lastPart)) {
    return "asking";
  }
  if (CODE_PATTERNS.test(text)) {
    return "coding";
  }
  return "talking";
}

// ── Main draw ───────────────────────────────────────────

const WORKER_X = 8 * TILE + 4;
const WORKER_Y = 5 * TILE;
const DESK_X = 8 * TILE;
const DESK_Y = 3 * TILE + 8;
const CHAIR_X = 8 * TILE + 1;
const CHAIR_Y = 5 * TILE + 8;

// Second desk area
const DESK2_X = 2 * TILE;
const DESK2_Y = 6 * TILE;
const WORKER2_X = 2 * TILE + 4;
const WORKER2_Y = 7 * TILE + 8;

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  drawRoom();

  // Furniture
  drawPlant(15 * TILE, 2 * TILE + 4);
  drawPlant(0 * TILE + 4, 2 * TILE + 4);

  // Second desk + idle worker
  drawDesk(DESK2_X, DESK2_Y);
  drawChair(DESK2_X + 1, DESK2_Y + 20);
  drawIdleWorker(WORKER2_X, WORKER2_Y);

  // Main desk + chair + worker
  drawDesk(DESK_X, DESK_Y);
  drawChair(CHAIR_X, CHAIR_Y);
  drawCoffeeMug(DESK_X + 26, DESK_Y + 8);

  // Draw worker based on state
  if (workerState === "asking") {
    drawWorkerFacing(WORKER_X, WORKER_Y);
  } else {
    drawWorkerSitting(WORKER_X, WORKER_Y);
  }

  // Bubbles based on state
  if (workerState === "thinking") {
    drawThinkingBubble(WORKER_X, WORKER_Y);
  } else if (workerState === "coding") {
    drawCodingBubble(WORKER_X, WORKER_Y);
  } else if (workerState === "asking") {
    drawQuestionBubble(WORKER_X, WORKER_Y);
  } else if (workerState === "talking" && speechLines.length) {
    drawSpeechBubble(WORKER_X, WORKER_Y, speechLines);
  }
  // idle = no bubble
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
    thinkingTimer++; // for bob animation
  }

  if (workerState === "talking") {
    speechTimer++;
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

let currentResponse = "";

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

function setTalking(text) {
  workerState = "talking";
  speechText = text;
  speechLines = wrapText(text, 30);
  speechScroll = 0;
  speechTimer = 0;
}

function send() {
  const text = chatInput.value.trim();
  if (!text) return;

  addMessage("msg-user", `You > ${text}`);
  chatInput.value = "";
  currentResponse = "";

  ws.send(JSON.stringify({ type: "chat", text }));
  sendBtn.disabled = true;
  chatInput.disabled = true;
}

ws.addEventListener("message", (e) => {
  const msg = JSON.parse(e.data);

  switch (msg.type) {
    case "init":
      statusCwd.textContent = msg.cwd;
      statusSession.textContent = `Session: ${msg.session}`;
      addMessage("msg-system", `Connected. Working directory: ${msg.cwd}`);
      break;

    case "thinking":
      workerState = "thinking";
      thinkingTimer = 0;
      thinkingFrame = 0;
      codingTimer = 0;
      break;

    case "chunk":
      currentResponse += msg.text;
      // Update speech bubble with latest
      speechLines = wrapText(currentResponse, 30);

      // Detect what the worker is doing from the response content
      const detected = detectStateFromText(currentResponse);
      workerState = detected;
      break;

    case "done":
      // Final state: show speech bubble with full response
      setTalking(currentResponse || msg.response);
      addMessage("msg-claude", `Claude > ${currentResponse || msg.response}`);
      sendBtn.disabled = false;
      chatInput.disabled = false;
      chatInput.focus();
      break;

    case "error":
      workerState = "idle";
      addMessage("msg-error", `Error: ${msg.message}`);
      sendBtn.disabled = false;
      chatInput.disabled = false;
      chatInput.focus();
      break;

    case "cancelled":
      workerState = "idle";
      addMessage("msg-system", "(cancelled)");
      sendBtn.disabled = false;
      chatInput.disabled = false;
      chatInput.focus();
      break;

    case "cleared":
      workerState = "idle";
      speechLines = [];
      statusSession.textContent = `Session: ${msg.session}`;
      addMessage("msg-system", "Session cleared.");
      break;
  }
});

ws.addEventListener("close", () => {
  addMessage("msg-error", "Disconnected from server.");
});

// ── Input handling ──────────────────────────────────────

sendBtn.addEventListener("click", send);
restartBtn.addEventListener("click", () => {
  ws.send(JSON.stringify({ type: "chat", text: "/clear" }));
  messagesDiv.innerHTML = "";
});
chatInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") send();
  if (e.key === "Escape" && workerState !== "idle") {
    ws.send(JSON.stringify({ type: "cancel" }));
  }
});

// Clicking office dismisses speech bubble
canvas.addEventListener("click", () => {
  if (workerState === "talking" || workerState === "asking") {
    workerState = "idle";
    speechLines = [];
    speechScroll = 0;
  }
});

// Scroll speech bubble with mouse wheel
canvas.addEventListener("wheel", (e) => {
  if (workerState === "talking" && speechLines.length > 8) {
    e.preventDefault();
    const maxScroll = speechLines.length - 8;
    if (e.deltaY > 0) {
      speechScroll = Math.min(speechScroll + 2, maxScroll);
    } else {
      speechScroll = Math.max(speechScroll - 2, 0);
    }
  }
}, { passive: false });

// ── Start ───────────────────────────────────────────────

chatInput.focus();
gameLoop();
