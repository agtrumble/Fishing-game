# Simple Fishing (3D Multiplayer)

A 3D multiplayer beach fishing game inspired by *How to Fish* (all fishing, no guns!) featuring click-to-aim water casting with a vertical green-zone timing bar, Fortnite-style ripple boosted fishing spots, a vertical *Fisch*-style reeling bar minigame, sand footprints, glowing rare catch celebrations, slow reel-in while walking, a 3D Rod Shop, Selling Area, Fish Index, and live Money (`$`) + Biggest Fish (`kg`) leaderboards.

## Features

- **3D Sunny Beach & Pier**: Stylized low-poly beach, animated ocean waves, swaying palm trees, wooden fishing pier, Rod Shop stall, and Fresh Catch Market selling area.
- **How-to-Fish Style Character**: Low-poly fisherman avatar with customizable hoodie & bucket hat colors, animated walking/jumping, and visible equipped fishing rods & casting bobbers.
- **Fisch-Style Click/Hold Reel Bar**: Cast your line, wait for a bite, then click & hold (or hold `Space`) to keep the white control bar over the darting fish icon until the progress bar hits 100%.
- **Rod Shop & Fish Index**: 7 fishing rods (`Control`, `Resilience`, `Luck`, `Lure Speed`, `Max Kg`) and 20 fish species across 6 rarities (`Common` to `Mythic`).
- **Chromebook Ready**: Auto-detects ChromeOS for smooth `Fast (CB)` graphics (`⚙️ Quality` button toggles `Fast` / `High`), plus **Look Lock (`C`)** so you can orbit the camera with a Chromebook trackpad without holding right-click.
- **Zero-Dependency Multiplayer Server**: Runs natively on **Netlify Server** (`netlify/server/index.mjs` + `netlify.toml`) or locally with Node (`node server.js`).

## Deploy to Netlify (with Live Multiplayer WebSockets)

1. Push this folder to a **GitHub repository** (e.g. via https://github.com/new -> **uploading an existing file**).
2. Go to https://app.netlify.com -> **Add new site** -> **Import an existing project** -> pick your GitHub repo.
3. Netlify reads `netlify.toml` automatically:
   - Static frontend is served from `public/`
   - Multiplayer WebSocket server runs automatically via `netlify/server/index.mjs`
4. Open your `https://your-site.netlify.app` link on your **Chromebook** (and share the link with friends to fish together!).

> Note: Plain drag-and-drop deploys on Netlify only upload static files and skip `netlify/server/`—to activate the live multiplayer server on Netlify, connect the GitHub repo (or deploy using `netlify deploy` via the Netlify CLI).

## Local PC Play

1. Install Node.js (v18+) from https://nodejs.org
2. Run `node server.js` (or double-click `START_GAME.bat`) and open **http://localhost:3000**.

## Controls

- **WASD / Arrow Keys**: Walk around the beach and pier
- **Shift**: Sprint
- **Space**: Jump (or hold to reel during minigame)
- **C** (or **🎥 Look** button): Lock trackpad/mouse look (move trackpad to orbit camera, click to cast/reel!)
- **Q / E** or **Right-Click + Drag**: Orbit camera without locking
- **Left-Click / Hold** (or **🎣 Cast / Reel** button) near water: Charge & cast rod; during bite, hold/release to control the reel bar
- **F**: Interact with Rod Shop or Selling Area when standing nearby
- **I**: Open Fish Index
- **L**: Toggle Leaderboards
- **Enter**: Chat
