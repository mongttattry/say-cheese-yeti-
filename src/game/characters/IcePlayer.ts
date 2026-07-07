import Phaser from "phaser";
import Assets from "../../assets.json";

const ICE_ACCEL = 2400;
const ICE_FRICTION = 0.95;
const MAX_SPEED = 480;
const JUMP_VELOCITY = -800;
const WALL_BOUNCE = 0.5;
const DASH_SPEED = 1500;
const DASH_DURATION = 200;

export class IcePlayer extends Phaser.Physics.Arcade.Sprite {
  public account: string;
  public nameLabel: Phaser.GameObjects.Text;
  public stunned = false;
  public stunEndTime = 0;
  public stunEffect: Phaser.GameObjects.Text | null = null;
  public pepePushEndTime = 0;

  private jumpsLeft = 2;

  private playerScale = 1.4;
  private wasMoving = false;
  private facingRight = true;

  private dashActive = false;
  private dashEndTime = 0;
  private dashHitTargets: Set<string> = new Set();

  private skillCooldowns: Record<string, number> = {};
  private readonly SKILL_COOLDOWN_MS = 3000;
  private readonly SKILL_COOLDOWN_LONG_MS = 5000;
  private stunnedBySmash = false;

  private lastX = 0;
  private walkDist = 0;
  private walkFrame = 0;
  private readonly WALK_STEP = 44;
  private bodyW = 44;
  private bodyH = 76;
  private wasAirborne = false;
  private landedCooldown = 0;
  private showJumpFrameUntil = 0;
  private attackFrameUntil = 0;
  private standFrame = 0;
  private lastStandTime = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, account: string) {
    super(scene, x, y, "player_yeti_stand", 0);
    this.account = account;

    scene.add.existing(this);
    this.setOrigin(0.5, 1.0);
    this.setScale(this.playerScale);
    this.setDepth(50);

    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setBounce(0.3, 0);
    body.setMaxVelocity(MAX_SPEED, 1300);
    body.pushable = true;
    body.setImmovable(false);
    body.setSize(60, 100);
    body.setOffset((this.width - 60) / 2, this.height - 100);
    this.setCollideWorldBounds(true);

    this.setDepth(50);

    const displayName = (scene as any).formatName?.(account) || "You";
    this.nameLabel = scene.add.text(x, y, displayName, {
      fontSize: "12px",
      color: "#00ff88",
      fontFamily: "monospace",
      stroke: "#000000",
      strokeThickness: 3,
    });
    this.nameLabel.setOrigin(0.5, 0.5);
    this.nameLabel.setDepth(100);

    this.lastX = x;
  }

  private syncBody() {
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(60, 100);
    body.setOffset((this.width - 60) / 2, this.height - 100);
  }

  getFacingRight(): boolean {
    return this.facingRight;
  }

  isSkillOnCooldown(skill: string): boolean {
    return (this.skillCooldowns[skill] || 0) > Date.now();
  }

  setSkillCooldown(skill: string, ms: number) {
    this.skillCooldowns[skill] = Date.now() + ms;
  }

  getCooldownRemaining(skill: string): number {
    return Math.max(0, (this.skillCooldowns[skill] || 0) - Date.now());
  }

  handleInput(
    cursors: Phaser.Types.Input.Keyboard.CursorKeys,
    wasd: Record<string, Phaser.Input.Keyboard.Key>,
    skills: Record<string, Phaser.Input.Keyboard.Key | null>,
    delta: number
  ) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const dt = delta / 1000;
    const now = Date.now();

    if (this.stunned && now < this.stunEndTime) {
      this.updateStunVisual();
      return;
    }
    if (this.stunned) {
      this.stunned = false;
      this.stunnedBySmash = false;
      if (this.stunEffect) { this.stunEffect.destroy(); this.stunEffect = null; }
    }

    if (this.dashActive && now < this.dashEndTime) {
      return;
    }
    if (this.dashActive) {
      this.dashActive = false;
      this.dashHitTargets.clear();
    body.setMaxVelocity(MAX_SPEED, 1300);
    }

    const onGround = body.blocked.down || body.touching.down;
    if (onGround) this.jumpsLeft = 2;

    let inputX = 0;
    if (cursors.left.isDown || wasd.a.isDown) inputX -= 1;
    if (cursors.right.isDown || wasd.d.isDown) inputX += 1;

    if (inputX !== 0) {
      this.facingRight = inputX > 0;
      body.velocity.x = inputX * MAX_SPEED;
    } else if (onGround) {
      body.velocity.x *= ICE_FRICTION;
      if (Math.abs(body.velocity.x) < 5) body.velocity.x = 0;
    }
    body.setMaxVelocity(MAX_SPEED, body.maxVelocity.y);

    const jumpPressed = Phaser.Input.Keyboard.JustDown(cursors.space);

    if (jumpPressed && this.jumpsLeft > 0) {
      const isDoubleJump = this.jumpsLeft === 1;
      body.velocity.y = isDoubleJump ? JUMP_VELOCITY * 1.15 : JUMP_VELOCITY;
      (this.scene as any).playSfx?.(Assets.tiles.sfx_jumpsfx.url, 0.4);
      if (isDoubleJump) {
        body.velocity.x += (this.facingRight ? 1 : -1) * 500;
        (this.scene as any).dashEffect?.(this.x, this.y, this.facingRight);
      }
      this.setTexture("player_yeti_jump", 0);
      this.syncBody()
;
      this.showJumpFrameUntil = Date.now() + 250;
      this.jumpsLeft--;
    }

    this.trySkill1(skills);
    this.trySkill2(skills);
    this.trySkill3(skills);

    this.updateAnimation();
  }

  handleVirtualInput(
    dirX: number,
    jumpPressed: boolean,
    skill1Pressed: boolean,
    skill2Pressed: boolean,
    skill3Pressed: boolean,
    downHeld: boolean,
    delta: number
  ) {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const dt = delta / 1000;
    const now = Date.now();

    if (this.stunned && now < this.stunEndTime) {
      this.updateStunVisual();
      return;
    }
    if (this.stunned) {
      this.stunned = false;
      this.stunnedBySmash = false;
      if (this.stunEffect) { this.stunEffect.destroy(); this.stunEffect = null; }
    }

    if (this.dashActive && now < this.dashEndTime) {
      return;
    }
    if (this.dashActive) {
      this.dashActive = false;
      this.dashHitTargets.clear();
    body.setMaxVelocity(MAX_SPEED, 1300);
    }

    const onGround = body.blocked.down || body.touching.down;
    if (onGround) this.jumpsLeft = 2;

    if (dirX !== 0) {
      this.facingRight = dirX > 0;
      body.velocity.x = dirX * MAX_SPEED;
    } else if (onGround) {
      body.velocity.x *= ICE_FRICTION;
      if (Math.abs(body.velocity.x) < 5) body.velocity.x = 0;
    }
    body.setMaxVelocity(MAX_SPEED, body.maxVelocity.y);

    if (jumpPressed && this.jumpsLeft > 0) {
      const isDoubleJump = this.jumpsLeft === 1;
      body.velocity.y = isDoubleJump ? JUMP_VELOCITY * 1.15 : JUMP_VELOCITY;
      (this.scene as any).playSfx?.(Assets.tiles.sfx_jumpsfx.url, 0.4);
      if (isDoubleJump) {
        body.velocity.x += (this.facingRight ? 1 : -1) * 500;
        (this.scene as any).dashEffect?.(this.x, this.y, this.facingRight);
      }
      this.setTexture("player_yeti_jump", 0);
      this.syncBody()
;
      this.showJumpFrameUntil = Date.now() + 250;
      this.jumpsLeft--;
    }

    if (skill1Pressed) this.trySkill1Virtual();
    if (skill2Pressed) this.trySkill2Virtual();
    if (skill3Pressed) this.trySkill3Virtual();

    this.updateAnimation();
  }

  trySkill1(skills: Record<string, Phaser.Input.Keyboard.Key | null>) {
    const k = skills.skill1 || skills.shift;
    if (!k || !Phaser.Input.Keyboard.JustDown(k as Phaser.Input.Keyboard.Key)) return;
    if (this.dashActive) return;
    if (Date.now() < (this.skillCooldowns["dash"] || 0)) return;

    this.skillCooldowns["dash"] = Date.now() + this.SKILL_COOLDOWN_MS;
    (this.scene as any).onSkillUsed?.("dash");
    this.dashActive = true;
    this.dashEndTime = Date.now() + DASH_DURATION;
    this.dashHitTargets.clear();

    const body = this.body as Phaser.Physics.Arcade.Body;
    const onGround = body.blocked.down || body.touching.down;
    body.setMaxVelocity(DASH_SPEED, 800);
    body.velocity.x = (this.facingRight ? 1 : -1) * DASH_SPEED;
    body.velocity.y = onGround ? 0 : Math.min(body.velocity.y, 0);
    (this.scene as any).dashEffect?.(this.x, this.y, this.facingRight);
      (this.scene as any).playSfx?.(Assets.tiles.sfx_dash.url, 0.5);

    this.spawnAfterimage(8, 60);
  }

  trySkill2(skills: Record<string, Phaser.Input.Keyboard.Key | null>) {
    const k = skills.skill2;
    if (!k || !Phaser.Input.Keyboard.JustDown(k as Phaser.Input.Keyboard.Key)) return;
    if (Date.now() < (this.skillCooldowns["pepe"] || 0)) return;

    this.skillCooldowns["pepe"] = Date.now() + this.SKILL_COOLDOWN_LONG_MS;
    (this.scene as any).onSkillUsed?.("pepe");
    (this.scene as any).playSfx?.(Assets.tiles.sfx_skillsfx.url);

    const body = this.body as Phaser.Physics.Arcade.Body;
    (this.scene as any).spawnPepeGuards?.(
      this.x,
      this.y,
      this.account,
      body.velocity.x
    );

    (this.scene as any).knockbackAI?.(this.x, this.y, this.facingRight);

    this.playAttackAnim();
  }

  trySkill3(skills: Record<string, Phaser.Input.Keyboard.Key | null>) {
    const k = skills.skill3;
    if (!k || !Phaser.Input.Keyboard.JustDown(k as Phaser.Input.Keyboard.Key)) return;
    if (Date.now() < (this.skillCooldowns["smash"] || 0)) return;

    this.skillCooldowns["smash"] = Date.now() + this.SKILL_COOLDOWN_LONG_MS;
    (this.scene as any).onSkillUsed?.("smash");
    (this.scene as any).playSfx?.(Assets.tiles.sfx_smash.url, 1);

    (this.scene as any).smashEffect?.(this.x, this.y, this.displayHeight);
    (this.scene as any).stunNearbyPlayers?.(this.x, this.y, this.displayHeight * 1.5, this.account, 300, true);

    this.playAttackAnim();
  }

  trySkill1Virtual() {
    if (this.dashActive) return;
    if (Date.now() < (this.skillCooldowns["dash"] || 0)) return;

    this.skillCooldowns["dash"] = Date.now() + this.SKILL_COOLDOWN_MS;
    (this.scene as any).onSkillUsed?.("dash");
    this.dashActive = true;
    this.dashEndTime = Date.now() + DASH_DURATION;
    this.dashHitTargets.clear();

    const body = this.body as Phaser.Physics.Arcade.Body;
    const onGround = body.blocked.down || body.touching.down;
    body.setMaxVelocity(DASH_SPEED, 800);
    body.velocity.x = (this.facingRight ? 1 : -1) * DASH_SPEED;
    body.velocity.y = onGround ? 0 : Math.min(body.velocity.y, 0);
    (this.scene as any).dashEffect?.(this.x, this.y, this.facingRight);
      (this.scene as any).playSfx?.(Assets.tiles.sfx_dash.url, 0.5);

    this.spawnAfterimage(8, 60);
  }

  trySkill2Virtual() {
    if (Date.now() < (this.skillCooldowns["pepe"] || 0)) return;
    this.skillCooldowns["pepe"] = Date.now() + this.SKILL_COOLDOWN_LONG_MS;
    (this.scene as any).onSkillUsed?.("pepe");
    (this.scene as any).playSfx?.(Assets.tiles.sfx_skillsfx.url);
    const body = this.body as Phaser.Physics.Arcade.Body;
    (this.scene as any).spawnPepeGuards?.(
      this.x,
      this.y,
      this.account,
      body.velocity.x
    );

    (this.scene as any).knockbackAI?.(this.x, this.y, this.facingRight);

    this.playAttackAnim();
  }

  trySkill3Virtual() {
    if (Date.now() < (this.skillCooldowns["smash"] || 0)) return;
    this.skillCooldowns["smash"] = Date.now() + this.SKILL_COOLDOWN_LONG_MS;
    (this.scene as any).onSkillUsed?.("smash");
    (this.scene as any).playSfx?.(Assets.tiles.sfx_smash.url, 1);
    (this.scene as any).smashEffect?.(this.x, this.y, this.displayHeight);
    (this.scene as any).stunNearbyPlayers?.(this.x, this.y, this.displayHeight * 1.5, this.account, 300, true);

    this.playAttackAnim();
  }

  private spawnAfterimage(count: number, interval: number) {
    for (let i = 0; i < count; i++) {
      this.scene.time.delayedCall(i * interval, () => {
        if (!this.active) return;
        const ghost = this.scene.add.sprite(this.x, this.y, this.texture.key, this.frame.name as number);
        ghost.setOrigin(0.5, 1.0);
        ghost.setScale(this.playerScale);
        ghost.setFlipX(this.flipX);
        ghost.setAlpha(0.4);
        ghost.setDepth(this.depth - 1);
        this.scene.tweens.add({
          targets: ghost,
          alpha: 0,
          duration: 300,
          onComplete: () => ghost.destroy(),
        });
      });
    }
  }

  private playAttackAnim() {
    this.attackFrameUntil = Date.now() + 400;
    this.wasMoving = false;
    this.setTexture("player_yeti_attack", 0);
    this.syncBody()
;
    this.scene.time.delayedCall(150, () => {
      if (this.active && Date.now() < this.attackFrameUntil) {
        this.setTexture("player_yeti_attack", 1);
        this.syncBody()
;
      }
    });
  }

  stun(durationMs: number, isSmash: boolean) {
    if (Date.now() < this.stunEndTime + 500) return;
    this.stunned = true;
    (this.scene as any).playSfx?.(Assets.tiles.sfx_stun.url, 0.3);
    this.stunEndTime = Date.now() + durationMs;
    this.stunnedBySmash = isSmash;
    this.dashActive = false;

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.velocity.x *= 0.1;

    this.setTexture("player_yeti_stun", 0);
    this.syncBody()
;
    if (!this.stunEffect) {
      this.stunEffect = this.scene.add.text(this.x, this.y - this.displayHeight * 0.5, "✦", {
        fontSize: "24px",
        color: isSmash ? "#ffcc00" : "#ffffff",
        fontFamily: "monospace",
        stroke: "#000000",
        strokeThickness: 4,
      });
      this.stunEffect.setOrigin(0.5, 0.5);
      this.stunEffect.setDepth(110);
    }
  }

  private updateStunVisual() {
    if (this.stunEffect) {
      this.stunEffect.x = this.x + Math.sin(Date.now() * 0.01) * 4;
      this.stunEffect.y = this.y - this.displayHeight * 0.5;
    }
  }

  canDashHit(): boolean {
    return this.dashActive && Date.now() < this.dashEndTime;
  }

  markDashHit(targetId: string): boolean {
    if (this.dashHitTargets.has(targetId)) return false;
    this.dashHitTargets.add(targetId);
    return true;
  }

  private updateAnimation() {
    if (this.stunned && Date.now() < this.stunEndTime) return;
    const body = this.body as Phaser.Physics.Arcade.Body;
    const speed = Math.abs(body.velocity.x);

    if (this.flipX !== this.facingRight) {
      this.setFlipX(this.facingRight);
    }

    if (Date.now() < this.attackFrameUntil) {
      this.lastX = this.x;
      return;
    }

    if (Date.now() < this.showJumpFrameUntil) {
      this.lastX = this.x;
      return;
    }

    if (speed > 15) {
      if (!this.wasMoving) {
        this.walkFrame = 0;
        this.walkDist = 0;
        this.wasMoving = true;
        this.setTexture("player_yeti_move", 0);
      }

      this.walkDist += Math.abs(this.x - this.lastX);
      const step = this.dashActive ? this.WALK_STEP / 2 : this.WALK_STEP;
      while (this.walkDist >= step) {
        this.walkDist -= step;
        this.walkFrame = (this.walkFrame + 1) % 6;
        this.setTexture("player_yeti_move", this.walkFrame);
      }
    } else {
      if (this.wasMoving) {
        this.wasMoving = false;
        this.standFrame = 0;
      }
      const now = Date.now();
      if (now - this.lastStandTime > 160) {
        this.lastStandTime = now;
        this.standFrame = (this.standFrame + 1) % 6;
      }
      this.setTexture("player_yeti_stand", this.standFrame);
    }

    this.syncBody()
;
    this.lastX = this.x;
  }

  updateLabel() {
    this.nameLabel.x = this.x;
    this.nameLabel.y = this.y - this.displayHeight * 0.85 - 20;
  }

  getNetworkState(): { x: number; y: number; vx: number; vy: number; facing: string; stunned: boolean } {
    const body = this.body as Phaser.Physics.Arcade.Body;
    return {
      x: this.x,
      y: this.y,
      vx: body.velocity.x,
      vy: body.velocity.y,
      facing: this.facingRight ? "right" : "left",
      stunned: this.stunned,
    };
  }

  destroy(fromScene?: boolean) {
    this.nameLabel.destroy();
    if (this.stunEffect) this.stunEffect.destroy();
    super.destroy(fromScene);
  }
}

export class RemotePlayer {
  public sprite: Phaser.GameObjects.Sprite;
  public nameLabel: Phaser.GameObjects.Text;
  public account: string;

  private targetX = 0;
  private targetY = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, account: string) {
    this.account = account;

    this.sprite = scene.add.sprite(x, y, "player_yeti_stand", 0);
    this.sprite.setOrigin(0.5, 1.0);
    this.sprite.setScale(1.4);
    this.sprite.setDepth(50);

    const displayName = (scene as any).formatName?.(account) || (account.startsWith("0x") ? "P" + account.slice(2, 6) : account.slice(0, 6));
    this.nameLabel = scene.add.text(x, y, displayName, {
      fontSize: "12px",
      color: "#ffffff",
      fontFamily: "monospace",
      stroke: "#000000",
      strokeThickness: 3,
    });
    this.nameLabel.setOrigin(0.5, 0.5);
    this.nameLabel.setDepth(100);

    this.targetX = x;
    this.targetY = y;
  }

  updateRemote(state: { x: number; y: number; vx: number; vy: number; facing: string; stunned: boolean }) {
    this.targetX = state.x;
    this.targetY = state.y;

    this.sprite.x += (this.targetX - this.sprite.x) * 0.2;
    this.sprite.y += (this.targetY - this.sprite.y) * 0.2;
    this.sprite.setFlipX(state.facing === "right");

    if (state.stunned) {
      this.sprite.setTint(0xffcc00);
    } else {
      this.sprite.clearTint();
    }

    const speed = Math.abs(state.vx || 0) + Math.abs(state.vy || 0);
    if (speed > 50) {
      if (this.sprite.anims.currentAnim?.key !== "player_move") {
        this.sprite.play("player_move");
      }
    } else {
      if (this.sprite.anims.currentAnim?.key !== "player_stand") {
        this.sprite.play("player_stand");
      }
    }

    this.nameLabel.x = this.sprite.x;
    this.nameLabel.y = this.sprite.y - this.sprite.displayHeight * 0.7 - 20;
  }

  destroy() {
    this.sprite.destroy();
    this.nameLabel.destroy();
  }
}
