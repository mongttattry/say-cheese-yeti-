# Requirements — El Nath Ice Platformer Multiplayer

## Phase 1: Map, Movement, Physics (Current)

### Map & Assets
- El Nath snow/ice themed background with falling snow particles
- Ice ground at screen bottom
- 4 floating ice platforms at varying heights
- Left/right boundary walls with decorative edges
- Player: White Yeti and King Pepe (mob 3300007)

### Movement
- Left/Right: Arrow keys + A/D
- Jump: Space or Alt
- Gravity: 1200 (Arcade Physics)
- Air control: reduced horizontal acceleration while airborne

### Ice Inertia Physics
- Ground friction: `0.95` — player slides when no input
- Ground acceleration: `600` towards target velocity
- Max speed: `280` px/s
- Air acceleration: `40%` of ground rate

### Wall Bounce
- Left/right walls: `body.setBounce(0.5, 0)` — horizontal bounce at 50% restitution
- Vertical bounce disabled so platform landings work normally
- Velocity reversal on wall block detection as fallback

### Death & Respawn
- Fall below `canvasHeight + 600px` → respawn at arena center

### Multiplayer
- Room `ice_arena` — all players in same arena
- Position sync at 50ms throttle
- Remote players: lerp interpolation (0.2 factor)
- Online/offline tracking

## Coding Patterns

- `IcePlayer` extends `Phaser.Physics.Arcade.Sprite` — full Arcade physics body
- `RemotePlayer` is a plain wrapper with `Phaser.GameObjects.Sprite` — no physics
- Scene callbacks interface for React bridge
- All colliders registered in `create()` against ground, platforms, walls
- Death check in `update()` against Y threshold

## Known Issues
- World bounds not auto-resize on window change
- No player-player collision yet
- Remote interpolation is simple lerp (no prediction)

## Pepe Projectile Knockback (tuned for impact)
- Hit velocity: 1200 px/s (multiplied by direction ±1)
- Stun duration on hit: 1000ms
- AI Bot pepe knockback Y: -500
- Dash hit knockback: 800 px/s (players), 900 px/s (AI Bot)
- AI Bot dash Y knockback: -400
- knockbackAI force: X=800, Y=400
