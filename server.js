#!/usr/bin/env node

const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, execSync } = require("child_process");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3456;
const PUBLIC = path.join(__dirname, "public");
const CWD = process.cwd();

// ── Main worker state ──────────────────────────────────

let activeChild = null;
let contextSent = false;
let conversationStarted = false;
let messageQueue = [];
let processing = false;

// ── Subagent state ─────────────────────────────────────

let subagentDir = null;
let subagentChild = null;
let subagentContextSent = false;
let subagentStarted = false;
let subagentQueue = [];
let subagentProcessing = false;

// ── Static file server ──────────────────────────────────

const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

function serveStatic(req, res) {
  const url = req.url === "/" ? "/index.html" : req.url;
  const filePath = path.join(PUBLIC, url);
  const ext = path.extname(filePath);

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    res.end(data);
  });
}

const server = http.createServer(serveStatic);

// ── WebSocket ───────────────────────────────────────────

const wss = new WebSocketServer({ server });

function broadcast(data) {
  const msg = JSON.stringify(data);
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(msg);
  }
}

function getDirectoryListing() {
  try {
    const entries = fs.readdirSync(CWD, { withFileTypes: true });
    return entries.map((e) => (e.isDirectory() ? `${e.name}/` : e.name)).join(", ");
  } catch {
    return "(unable to read)";
  }
}

function readFileContents(filePath) {
  const resolved = path.resolve(CWD, filePath);
  try {
    const stat = fs.statSync(resolved);
    if (stat.size > 100_000) return `(file too large: ${stat.size} bytes)`;
    return fs.readFileSync(resolved, "utf-8");
  } catch (e) {
    return `(unable to read: ${e.message})`;
  }
}

// ── Main worker ─────────────────────────────────────────

function sendToClaude(message) {
  return new Promise((resolve, reject) => {
    const args = ["-p", message, "--dangerously-skip-permissions"];
    if (conversationStarted) {
      args.push("--continue");
    } else {
      conversationStarted = true;
    }

    const child = spawn("claude", args, {
      cwd: CWD,
      stdio: ["pipe", "pipe", "pipe"],
    });

    activeChild = child;
    let output = "";
    let errOutput = "";

    child.stdout.on("data", (chunk) => {
      const text = chunk.toString();
      output += text;
      broadcast({ type: "chunk", text, agent: "main" });
    });

    child.stderr.on("data", (chunk) => {
      errOutput += chunk.toString();
    });

    child.on("close", (code) => {
      activeChild = null;
      if (code === 0) {
        resolve(output);
      } else {
        reject(new Error(errOutput || `claude exited with code ${code}`));
      }
    });

    child.on("error", (err) => {
      activeChild = null;
      reject(err);
    });
  });
}

async function processQueue() {
  if (processing || messageQueue.length === 0) return;
  processing = true;

  const { fullMessage, originalText } = messageQueue.shift();
  broadcast({ type: "thinking", agent: "main", question: originalText });

  try {
    const response = await sendToClaude(fullMessage);
    broadcast({ type: "done", response, agent: "main" });
  } catch (e) {
    broadcast({ type: "error", message: e.message, agent: "main" });
  }

  processing = false;
  processQueue();
}

// ── Subagent ────────────────────────────────────────────

function createSubagentDir() {
  subagentDir = fs.mkdtempSync(path.join(os.tmpdir(), "claude-office-sub-"));
  subagentContextSent = false;
  subagentStarted = false;
  subagentQueue = [];
  subagentProcessing = false;
}

function cleanupSubagentDir() {
  if (subagentDir) {
    try { fs.rmSync(subagentDir, { recursive: true, force: true }); } catch {}
    subagentDir = null;
  }
}

function sendToSubagent(message) {
  return new Promise((resolve, reject) => {
    const args = ["-p", message, "--dangerously-skip-permissions"];
    if (subagentStarted) {
      args.push("--continue");
    } else {
      subagentStarted = true;
    }

    const child = spawn("claude", args, {
      cwd: subagentDir,
      stdio: ["pipe", "pipe", "pipe"],
    });

    subagentChild = child;
    let output = "";
    let errOutput = "";

    child.stdout.on("data", (chunk) => {
      const text = chunk.toString();
      output += text;
      broadcast({ type: "chunk", text, agent: "sub" });
    });

    child.stderr.on("data", (chunk) => {
      errOutput += chunk.toString();
    });

    child.on("close", (code) => {
      subagentChild = null;
      if (code === 0) {
        const taskComplete = /\[TASK COMPLETE\]/i.test(output);
        resolve({ output, taskComplete });
      } else {
        reject(new Error(errOutput || `claude exited with code ${code}`));
      }
    });

    child.on("error", (err) => {
      subagentChild = null;
      reject(err);
    });
  });
}

async function processSubagentQueue() {
  if (subagentProcessing || subagentQueue.length === 0) return;
  subagentProcessing = true;

  const { fullMessage, originalText } = subagentQueue.shift();
  broadcast({ type: "thinking", agent: "sub", question: originalText });

  try {
    const { output, taskComplete } = await sendToSubagent(fullMessage);
    broadcast({ type: "done", response: output, agent: "sub", taskComplete });
    if (taskComplete) {
      // Small delay then trigger leave
      setTimeout(() => {
        broadcast({ type: "sub-state", state: "leaving" });
        setTimeout(() => {
          cleanupSubagentDir();
          broadcast({ type: "sub-state", state: "left" });
        }, 2000);
      }, 1500);
    }
  } catch (e) {
    broadcast({ type: "error", message: e.message, agent: "sub" });
  }

  subagentProcessing = false;
  processSubagentQueue();
}

// ── Connection handling ─────────────────────────────────

wss.on("connection", (ws) => {
  ws.send(JSON.stringify({
    type: "init",
    cwd: CWD,
    files: getDirectoryListing(),
    session: "new",
    subActive: !!subagentDir,
  }));

  ws.on("message", async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    // Summon subagent
    if (msg.type === "summon-sub") {
      if (!subagentDir) {
        createSubagentDir();
      }
      broadcast({ type: "sub-state", state: "arriving" });
      setTimeout(() => {
        broadcast({ type: "sub-state", state: "arrived" });
      }, 2000);
      return;
    }

    // Dismiss subagent
    if (msg.type === "dismiss-sub") {
      if (subagentChild) {
        subagentChild.kill("SIGTERM");
        subagentChild = null;
      }
      subagentQueue = [];
      subagentProcessing = false;
      broadcast({ type: "sub-state", state: "leaving" });
      setTimeout(() => {
        cleanupSubagentDir();
        broadcast({ type: "sub-state", state: "left" });
      }, 2000);
      return;
    }

    // Chat messages
    if (msg.type === "chat") {
      const agent = msg.agent || "main";
      let message = msg.text.trim();
      if (!message) return;

      // Handle /read command
      if (message.startsWith("/read ")) {
        const filePath = message.slice(6).trim();
        const contents = readFileContents(filePath);
        const resolved = path.resolve(CWD, filePath);
        message = `Here are the contents of "${resolved}":\n\`\`\`\n${contents}\n\`\`\`\nAcknowledge you've read this file.`;
      }

      // Handle /clear
      if (message === "/clear") {
        if (agent === "main") {
          contextSent = false;
          conversationStarted = false;
          messageQueue = [];
          broadcast({ type: "cleared", session: "new", agent: "main" });
        } else {
          if (subagentDir) cleanupSubagentDir();
          createSubagentDir();
          broadcast({ type: "cleared", session: "new", agent: "sub" });
        }
        return;
      }

      if (agent === "sub" && subagentDir) {
        // Route to subagent
        let fullMessage = message;
        if (!subagentContextSent) {
          const listing = getDirectoryListing();
          fullMessage = `[Context: You are a helper assistant in an office. The project directory is: ${CWD}\nFiles: ${listing}\nComplete the task you are given. When you are fully done with the task, include [TASK COMPLETE] at the very end of your final response.]\n\n${message}`;
          subagentContextSent = true;
        }
        subagentQueue.push({ fullMessage, originalText: msg.text });
        processSubagentQueue();
      } else {
        // Route to main worker
        let fullMessage = message;
        if (!contextSent) {
          const listing = getDirectoryListing();
          fullMessage = `[Context: You are in: ${CWD}\nFiles: ${listing}]\n\n${message}`;
          contextSent = true;
        }
        messageQueue.push({ fullMessage, originalText: msg.text });
        processQueue();
      }
    }

    if (msg.type === "cancel") {
      const agent = msg.agent || "main";
      if (agent === "main" && activeChild) {
        activeChild.kill("SIGTERM");
        activeChild = null;
        broadcast({ type: "cancelled", agent: "main" });
      } else if (agent === "sub" && subagentChild) {
        subagentChild.kill("SIGTERM");
        subagentChild = null;
        broadcast({ type: "cancelled", agent: "sub" });
      }
    }
  });
});

// ── Start ───────────────────────────────────────────────

try {
  execSync("which claude 2>/dev/null");
} catch {
  console.error("Error: 'claude' command not found. Install Claude Code first.");
  process.exit(1);
}

server.listen(PORT, () => {
  console.log(`\x1b[33m\x1b[1mClaude Office\x1b[0m`);
  console.log(`\x1b[2mWorking directory: ${CWD}\x1b[0m`);
  console.log(`\x1b[2mOpen in browser:\x1b[0m http://localhost:${PORT}`);
  console.log(`\x1b[2mPress Ctrl+C to stop.\x1b[0m`);
});
