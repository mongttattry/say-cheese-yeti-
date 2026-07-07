# Context — El Nath Ice Platformer Multiplayer

## Project Overview

2D side-view platformer multiplayer game with MapleStory assets. Players join an El Nath-themed ice arena, control a White Yeti-and-King-Pepe character, jump between floating ice platforms, and slide with realistic ice inertia physics. Multiple players sync in real-time via GameServer room.

## Tech Stack

- **Game engine**: Phaser 3 (Arcade Physics, side-view gravity)
- **Shell**: React + ReactDOM
- **Multiplayer**: `@agent8/gameserver` (WebSocket-based room system)
- **Assets**: MapleStory CDN (White Yeti and King Pepe mob 3300007, El Nath map 211000200)
- **Build / Lang**: Vite, TypeScript
- **Styling**: Tailwind CSS

## Critical Memory

- Phaser Arcade Physics with gravity `{ x: 0, y: 1000 }`. Player is a `Phaser.Physics.Arcade.Sprite` with full physics body.
- `src/game/Game.ts` contains the critical monkey-patch block — do not modify.
- Ice inertia: `ICE_ACCEL = 600`, `ICE_FRICTION = 0.95`, `MAX_SPEED = 280`. Friction only applies when grounded — player slides on ice surfaces.
- Wall bounce: `body.setBounce(0.5, 0)` — horizontal bounce only. Left, right, AND bottom walls are static physics rectangles — fully enclosed arena (Monster Park Extreme style), no fall death.
- Jump: `JUMP_VELOCITY = -550` (max height ~151px with gravity 1000), activated by Space/Alt, gated by `body.blocked.down || body.touching.down`.
- Platforms: 5 floating ice platforms at reachable heights (~120–140px gaps), varied widths (200–280px).
- Sprite direction: MapleStory sprites face LEFT by default. `setFlipX(true)` = face right. Movement: left → `flipX=false`, right → `flipX=true`.
