# Simple Fishing (3D Multiplayer)

A 3D multiplayer coastal fishing game inspired by *How to Fish* (all fishing, no guns!) featuring sculpted beach & rocky headland terrain, a custom GLSL ocean shader (with a Chromebook Fast mode), click-to-aim water casting with a smooth gradient timing bar, Fortnite-style ripple boosted fishing spots, a vertical *Fisch*-style reeling bar minigame, sand footprints, glowing rare catch celebrations, slow reel-in while walking, a 3D Rod Shop, Outfit Shop, Selling Area, Fish Index, Quick Chat with 3D speech bubbles, Settings menu, name-synced saves, and live Money (`$`) + Biggest Fish (`kg`) leaderboards.

## Features

- **Realistic Coastal Beach & Pier**: Sculpted rolling dunes, rocky headlands, driftwood, coastal lighthouse, campfire, swaying palm trees, wooden fishing pier, Rod Shop stall, and Fresh Catch Market selling area.
- **PEAK Ocean Shader + Chromebook Fast Mode**: Multi-wave GLSL ocean with depth gradients, sky Fresnel reflections, sun specular glints, and animated shoreline foam (automatically switches to Fast mode on ChromeOS or inside **⚙️ Settings**).
- **Water Click Aiming & Gradient Cast Bar**: Click the ocean water to aim, then click on the green center of the smooth gradient cast bar for pinpoint accuracy.
- **Boosted Ripple Spots**: Look for Fortnite-style expanding water ripples with circling fish fins for **2.1x Luck** and faster bites.
- **Outfit Shop & Rod Shop**: Buy and equip beach outfits and 7 progressive fishing rods.
- **Quick Chat & 3D Bubbles**: Express yourself using Quick Chat buttons with floating 3D speech bubbles above players.
- **Account Name Sync**: Your money, rods, outfits, bucket, and Fish Index sync by your fisherman name across game updates.

## Deploy to Netlify (with Live Multiplayer WebSockets)

1. Push/upload the contents of this folder to a **GitHub repository**.
2. Go to https://app.netlify.com -> **Add new site** -> **Import an existing project** -> choose your GitHub repo -> **Deploy site**.
3. Open your `https://your-site.netlify.app` link on your **Chromebook** or desktop browser!

## Local PC Play

1. Install Node.js (v18+) from https://nodejs.org
2. Run `node server.js` (or double-click `START_GAME.bat`) and open **http://localhost:3000**.
