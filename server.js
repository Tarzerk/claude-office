#!/usr/bin/env node

const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn, execSync } = require("child_process");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3456;
const PUBLIC = path.join(__dirname, "public");
const CWD = process.cwd();

let activeChild = null;
let contextSent = false;
let conversationStarted = false;
let messageQueue = [];
let processing = false;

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
      broadcast({ type: "chunk", text });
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
  broadcast({ type: "thinking", question: originalText });

  try {
    const response = await sendToClaude(fullMessage);
    broadcast({ type: "done", response });
  } catch (e) {
    broadcast({ type: "error", message: e.message });
  }

  processing = false;
  processQueue();
}

wss.on("connection", (ws) => {
  // Send initial state
  ws.send(JSON.stringify({
    type: "init",
    cwd: CWD,
    files: getDirectoryListing(),
    session: "new",
  }));

  ws.on("message", async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    if (msg.type === "chat") {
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
        contextSent = false;
        conversationStarted = false;
        messageQueue = [];
        broadcast({ type: "cleared", session: "new" });
        return;
      }

      // Prepend context on first message
      let fullMessage = message;
      if (!contextSent) {
        const listing = getDirectoryListing();
        fullMessage = `[Context: You are in: ${CWD}\nFiles: ${listing}]\n\n${message}`;
        contextSent = true;
      }

      messageQueue.push({ fullMessage, originalText: msg.text });
      processQueue();
    }

    if (msg.type === "cancel") {
      if (activeChild) {
        activeChild.kill("SIGTERM");
        activeChild = null;
        broadcast({ type: "cancelled" });
      }
    }
  });
});

// ── Start ───────────────────────────────────────────────

// Check claude is available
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
