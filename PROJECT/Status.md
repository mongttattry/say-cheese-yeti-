# Status — El Nath Ice Platformer Multiplayer

## Current State

### Mobile UI Polish (in progress)
- DOM-based mobile controls (L/R/jump/Q/W/E) with touch handlers
- Button transparency: movement/jump 50% default, skills (Q/W/E) 70% default, all 100% on press
- Q/W/E buttons repositioned near jump button, CD overlay centered on each
- HUD (shots bg, timer bg, shots text, timer text) shifted right for mobile
- Ranking board text repositioned for mobile (Y=115)
- Matching screen: card yeti scaled 1.5x on mobile, name/crown text repositioned separately for PC vs mobile
- Canvas hidden during `menu` screen to prevent lobby flash
- `touchRef` declared (was missing, caused crash on mobile touch)

### Recent Fixes
- `isMob` undefined error fixed — replaced with inline `window.matchMedia(...)` in matching render
- Canvas opacity hidden during onboarding/loading/menu/portrait
- Skill button CD overlay positioned at same coordinates as button image for proper centering

### Key Values (Mobile)
- W button: right=64*S, bottom=-124*S
- Skill CD: 20% transparency → 70% transparency
- HUD: sxOff=25, txOff=45, shotsX offset=75, timerX mobile offset=143
- Timer PC: offset=67
- Ranking Y: 115
- Matching name (mobile): isYou calc(58%+73px), !isYou calc(58%+48px)
- Matching crown (mobile): isYou calc(68%+82px), !isYou calc(68%+55px), left calc(50%+15px)
- Matching yeti top (mobile): isYou 135px, !isYou 79px
- Hat sprout (mobile): isYou 125px, !isYou 75px
- Hat sunglasses (mobile): isYou 140px, !isYou 85px
- Matching yeti size (mobile): isYou 156x215, !isYou 141x190
- Matching name font: mobile 21px, PC 14px
- Matching crown font: mobile 20px, PC 13px
