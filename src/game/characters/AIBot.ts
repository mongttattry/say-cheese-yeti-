import Phaser from "phaser";
import Assets from "../../assets.json";

const AI_SPEED = 240;
const AI_JUMP_INTERVAL = 7000;
const AI_DIR_CHANGE = 2000;
const AI_SKILL_COOLDOWN = 4000;
const DASH_SPEED = 1500;
const DASH_DURATION = 200;

export class AIBot {
  public sprite: Phaser.GameObjects.Sprite;
  public nameLabel: Phaser.GameObjects.Text;
  public account: string;
  private scene: Phaser.Scene;
  private dirX = 1;
  private jumpTimer = Phaser.Math.Between(0, AI_JUMP_INTERVAL);
  private dirTimer = 0;
  private speed = AI_SPEED;
  private body: Phaser.Physics.Arcade.Body;
  private wasMoving = false;
  public stunned = false;
  public stunEndTime = 0;
  private stunWasSet = false;
  private targetX: number | null = null;
  private targetY: number | null = null;
  private skillTimer = 0;
  private dashActive = false;
  private dashEndTime = 0;
  public mapEditMode = false;
  public score = 0;

  setTarget(x: number, y: number) {
    this.targetX = x;
    this.targetY = y;
  }

  constructor(scene: Phaser.Scene, x: number, y: number, account: string) {
    this.scene = scene;
    this.account = account;

    this.sprite = scene.add.sprite(x, y, "player_yeti_stand", 0);
    this.sprite.setOrigin(0.5, 1.0);
    this.sprite.setScale(1.4);
    this.sprite.setDepth(50);

    scene.physics.add.existing(this.sprite);
    this.body = this.sprite.body as Phaser.Physics.Arcade.Body;
    this.body.setBounce(0.3, 0);
    this.body.setMaxVelocity(AI_SPEED, 1300);
    this.body.pushable = true;
    this.body.setImmovable(false);
    this.body.setSize(60, 100);
    this.body.setOffset((this.sprite.width - 60) / 2, this.sprite.height - 100);
    this.body.setCollideWorldBounds(true);

    this.sprite.setFlipX(this.dirX < 0);

    const displayName = (scene as any).formatName?.(account) || account.slice(0, 6);
    this.nameLabel = scene.add.text(x, y, displayName, {
      fontSize: "11px",
      color: "#ff8888",
      fontFamily: "monospace",
      stroke: "#000000",
      strokeThickness: 2,
    });
    this.nameLabel.setOrigin(0.5, 0.5);
    this.nameLabel.setDepth(100);
  }

  private syncBody() {
    this.body.setSize(60, 100);
    this.body.setOffset((this.sprite.width - 60) / 2, this.sprite.height - 100);
  }

  update(_time: number, delta: number) {
    if (!this.sprite.active) return;

    if (this.stunned && Date.now() < this.stunEndTime) {
      if (!this.stunWasSet) {
        this.sprite.play("player_stun");
        this.syncBody();
        this.stunWasSet = true;
      }
      return;
    }
    if (this.stunned) {
      this.stunned = false;
      this.stunWasSet = false;
    }

    this.jumpTimer += delta;
    this.dirTimer += delta;

    if (this.dirTimer >= AI_DIR_CHANGE) {
      this.dirTimer = 0;
      const target = (this.scene as any).localPlayer;
      if (target && target.active) {
        this.dirX = this.sprite.x < target.x ? 1 : -1;
      } else if (this.targetX !== null) {
        this.dirX = this.sprite.x < this.targetX ? 1 : -1;
      } else {
        this.dirX = Math.random() > 0.5 ? 1 : -1;
      }
      this.sprite.setFlipX(this.dirX < 0);

      if (Math.random() > 0.5) {
        this.speed = AI_SPEED + Phaser.Math.Between(0, 120);
      } else {
        this.speed = AI_SPEED;
      }
    }

    const onGround = this.body.blocked.down || this.body.touching.down;

    const targetVx = this.dirX * this.speed;
    this.body.velocity.x += (targetVx - this.body.velocity.x) * 0.2;
    if (onGround && Math.abs(this.body.velocity.x - targetVx) < 3) {
      this.body.velocity.x = targetVx;
    }

    if (onGround && this.targetY !== null && this.targetY < this.sprite.y - 40) {
      this.body.velocity.y = -800;
      (this.scene as any).playSfx?.(Assets.tiles.sfx_jumpsfx.url, 0.25);
    } else if (this.jumpTimer >= AI_JUMP_INTERVAL && onGround && Math.random() < 0.4) {
      this.jumpTimer = 0;
      this.body.velocity.y = -800;
      (this.scene as any).playSfx?.(Assets.tiles.sfx_jumpsfx.url, 0.25);
    }

    if (this.dashActive && Date.now() < this.dashEndTime) {
      this.body.velocity.x = (this.dirX > 0 ? 1 : -1) * DASH_SPEED;
      this.body.velocity.y = 0;
    } else if (this.dashActive) {
      this.dashActive = false;
      this.body.setMaxVelocity(AI_SPEED, 1300);
    } else if (!this.mapEditMode) {
      this.skillTimer += delta;
      if (this.skillTimer >= AI_SKILL_COOLDOWN && onGround) {
        this.skillTimer = 0;
        const roll = Math.random();
        const target = (this.scene as any).localPlayer;
        const nearPlayer = target && target.active && Math.abs(this.sprite.x - target.x) < 400;

        if (roll < 0.3 && nearPlayer) {
          this.dashActive = true;
          this.dashEndTime = Date.now() + DASH_DURATION;
          this.body.setMaxVelocity(DASH_SPEED, 1300);
          this.dirX = this.sprite.x < target.x ? 1 : -1;
          this.sprite.setFlipX(this.dirX < 0);
          this.body.velocity.x = this.dirX * DASH_SPEED;
          this.body.velocity.y = 0;
          (this.scene as any).playSfx?.(Assets.tiles.sfx_dash.url, 0.4);
        } else if (roll < 0.5 && nearPlayer) {
          (this.scene as any).playSfx?.(Assets.tiles.sfx_smash.url, 0.4);
          (this.scene as any).smashEffect?.(this.sprite.x, this.sprite.y, this.sprite.displayHeight);
          (this.scene as any).stunNearbyPlayers?.(this.sprite.x, this.sprite.y, this.sprite.displayHeight * 1.5, this.account, 150, true);
          this.sprite.play("player_attack");
          this.syncBody();
          this.scene.time.delayedCall(400, () => {
            if (this.sprite.active) {
              this.sprite.setTexture("player_yeti_stand", 0);
              this.syncBody();
            }
          });
        } else {
          (this.scene as any).playSfx?.(Assets.tiles.sfx_skillsfx.url, 0.4);
          (this.scene as any).spawnPepeGuards?.(
            this.sprite.x, this.sprite.y, this.account, this.body.velocity.x
          );
          (this.scene as any).knockbackAI?.(
            this.sprite.x, this.sprite.y, this.dirX > 0
          );
          this.sprite.play("player_attack");
          this.syncBody();
          this.scene.time.delayedCall(400, () => {
            if (this.sprite.active) {
              this.sprite.setTexture("player_yeti_stand", 0);
              this.syncBody();
            }
          });
        }
      }
    }

    const spd = Math.abs(this.body.velocity.x);

    if (spd > 15) {
      if (!this.wasMoving) {
        this.sprite.play("player_move");
        this.syncBody();
        this.wasMoving = true;
      }
    } else if (spd < 3) {
      if (this.wasMoving) {
        this.sprite.play("player_stand");
        this.syncBody();
        this.wasMoving = false;
      } else if (!this.sprite.anims.isPlaying) {
        this.sprite.play("player_stand");
        this.syncBody();
      }
    }

    if (!onGround) {
      this.wasMoving = false;
      this.sprite.play("player_jump");
      this.syncBody();
    }

    this.nameLabel.x = this.sprite.x;
    this.nameLabel.y = this.sprite.y - this.sprite.displayHeight * 0.85 - 20;
  }

  destroy() {
    this.sprite.destroy();
    this.nameLabel.destroy();
  }
}
