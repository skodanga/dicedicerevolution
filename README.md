# Dice Dice Revolution (DDR) — 3D Arcade Beer Die

A mobile-first, cel-shaded 3D arcade Beer Die web game built with Three.js (`r128`) and WebSocket MQTT 1v1 multiplayer.

## Highlights
- **8-Corner Rigid-Body Die Physics & 3 Spin Grips:** `🌀 Roll` (topspin skid), `🎯 Flat` (sniper sink accuracy), and `🤏 Pinch` (backspin check/drop).
- **House Rules Built In:** 2.65m Sky Gate & `"LOW!"` calls, Off-Table Plane catch rule, 3-pt Sinks, 2-pt Cup Hits, 1-pt Bounces, 0-pt Table Wash, Tip-Drill Bobbles, and `⚽ FIFA` Foot-Kick Saves.
- **Arcade Power-Ups & Catch-Up Crates:** Drifting mid-air `?` Crates and comeback roulettes (`🔥 Fire Die`, `🍯 Sticky Trap`, `🧲 Cup Magnet`, `🍌 Chaos Peel`, `🧤 Mega Glove`, `💨 Leaf Blower`, `👻 Ghost Die`, `🧊 Ice Coat`).
- **Cel-Shaded Street Athletes & Broadcast Replays:** `MeshToonMaterial` cel-shading, 4-corner exterior perimeter pathfinding, turf-skid dust trails, athletic stand-up dive recoveries, and full-arc slow-mo Sink replays.

## Mobile GitHub Pages Workflow
Uploading any new `dice-dice-revolution-*.zip` build to the repository root automatically unpacks the modular files (`index.html`, `css/styles.css`, `js/*.js`) and deploys to GitHub Pages via `.github/workflows/deploy.yml`.
