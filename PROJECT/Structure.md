# Structure — El Nath Ice Platformer Multiplayer

## `src/main.tsx`, `src/App.tsx`

Entry point. `App` wraps `GameComponent` inside `GameServerProvider`.

## `src/components/GameComponent.tsx`

React-Phaser bridge. Uses `useGameServer` and `useRoomAllUserStates`. Joins `ice_arena` room on connect, feeds remote states into `MainScene.handleRemotePlayers()`, throttles position at 50ms.

## `src/game/Game.ts`

Phaser config with Arcade Physics `gravity: { x: 0, y: 1200 }`. Critical scale/tween patch block.

## `src/game/scenes/MainScene.ts`

Side-view arena scene:
- **Background**: El Nath snow texture + falling snow particles
- **Ground**: Ice floor at screen bottom (static body)
- **Platforms**: 4 floating ice platforms at different heights (static bodies)
- **Walls**: Left/right boundary walls (static bodies, bounce enabled)
- **Player**: `IcePlayer` (Arcade.Sprite) with colliders against ground, platforms, walls
- **Death**: Falls below screen + 600px → respawn at center
- **Network**: 50ms throttled position sync, remote player lerp interpolation

## `src/game/characters/IcePlayer.ts`

Two classes:

### `IcePlayer extends Phaser.Physics.Arcade.Sprite`
Local player with full physics:
- Horizontal input via Arrow/WASD → velocity acceleration
- Ice friction (`0.95`) on ground → sliding deceleration
- Jump via Space/Alt (`-550 velocity`), ground-gated
- Wall bounce via `body.setBounce(0.5, 0)` + collider
- Name label overhead
- Animation: `stand` (idle), `move` (walking), static frame (airborne)

### `RemotePlayer`
Non-physics sprite for remote players:
- Position lerp (0.2 factor) from server state
- Same animation switching as local
- Name label overhead

## `src/game/network/types.ts`

`PlayerState` interface: x, y, vx, vy, facing, online, account, updated.

## `data/maple/`

| File | Type | ID | Name |
|------|------|-----|------|
| `data/maple/mob_3300007.json` | mob | 3300007 | White Yeti and King Pepe |
| `data/maple/mob_7130102.json` | mob | 7130102 | Yeti and Pepe (legacy) |
| `data/maple/mob_6130102.json` | mob | 6130102 | Separated Pepe (projectile) |
| `data/maple/map_211000200.json` | map | 211000200 | El Nath - Snowy Hill |

## `server/src/server.ts`

Room-based multiplayer: `joinArena`, `leaveArena`, `updatePosition` (stores x/y/vx/vy/facing in room user state).

## `server/test/server.test.ts`

6 tests: ping, getMyAccount, connect, joinArena, updatePosition, leaveArena.
