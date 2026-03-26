# claude-office

A pixel-art office UI for chatting with Claude. No API key needed — uses your existing Claude Code subscription.

```bash
claude-office
# Opens http://localhost:3456
```

## Features

- **Pixel art office** — watch a worker sit at a desk and process your requests
- **Speech bubbles** — Claude's responses appear as speech bubbles above the worker
- **Thinking animation** — worker shows thinking dots while Claude processes
- **Real-time streaming** — responses stream in via WebSocket
- **Directory-aware** — automatically sends your current working directory as context
- **File reading** — send file contents to Claude with `/read`

## Prerequisites

- [Node.js](https://nodejs.org/) >= 18
- [Claude Code](https://claude.ai/code) installed and authenticated

## Install

```bash
git clone https://github.com/Tarzerk/claude-office.git
cd claude-office
npm install

# Install globally
npm install -g .
```

Or just symlink:

```bash
ln -s "$(pwd)/server.js" ~/.local/bin/claude-office
```

## Usage

Run `claude-office` (or `npm start`) and open `http://localhost:3456` in your browser.

Set a custom port with the `PORT` environment variable:

```bash
PORT=8080 claude-office
```

## How it works

Runs a local web server with WebSocket for real-time streaming. The pixel-art office is rendered with HTML5 Canvas. Under the hood it wraps the `claude` CLI (Claude Code), spawning `claude -p` with session persistence.

## License

MIT
