import Phaser from "phaser";
import pepeData from "../../../data/maple/mob_6130102.json";

const CDN = "https://resource-static.msu.io/data";

const HIT_COOLDOWN = 250;

export class PepeProjectile extends Phaser.Physics.Arcade.Sprite {
  public ownerId: string;
  private dirX: number;
  private speed = 500;
  private lifetime = 0;
  private maxLifetime = 3000;
  private fadeStart = 2000;
  private hitTimers: Map<string, number> = new Map();

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    ownerId: string,
    dirX: number
  ) {
    super(scene, x, y, "pepe_stand_0_mob");
    this.ownerId = ownerId;
    this.dirX = dirX;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setScale(1.2);
    this.setFlipX(dirX > 0);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(this.width, this.height);
    body.setOffset(0, 0);
    body.setAllowGravity(false);
    body.setVelocityX(dirX * this.speed);
    body.setBounce(0, 0);
    body.setImmovable(true);

    this.setDepth(55);

    this.play("pepe_move");
  }

  canHit(targetId: string): boolean {
    const now = Date.now();
    const lastHit = this.hitTimers.get(targetId) || 0;
    if (now - lastHit < HIT_COOLDOWN) return false;
    this.hitTimers.set(targetId, now);
    return true;
  }

  preUpdate(time: number, delta: number) {
    super.preUpdate(time, delta);
    (this.body as Phaser.Physics.Arcade.Body).setVelocityX(this.dirX * this.speed);
    this.lifetime += delta;
    if (this.lifetime >= this.fadeStart) {
      const remaining = this.maxLifetime - this.lifetime;
      if (remaining <= 0) {
        this.destroy();
        return;
      }
      const fadeDuration = this.maxLifetime - this.fadeStart;
      this.setAlpha(Math.max(0, remaining / fadeDuration));
    }
  }

  getHitVelocity(): number {
    return this.dirX * 1600;
  }
}

export function preloadPepe(scene: Phaser.Scene) {
  const renderPlan = (pepeData as any).render_plan as any[];
  const cdnBase = (pepeData as any).cdnBase || CDN;

  for (const entry of renderPlan) {
    const key = entry.texture_key as string;
    if (key.includes("stand") || key.includes("move")) {
      const shortKey = key.replace("maple_mob", "pepe");
      if (!scene.textures.exists(shortKey)) {
        scene.load.image(shortKey, cdnBase + "/" + entry.path);
      }
    }
  }
}

export function createPepeAnims(scene: Phaser.Scene) {
  const renderPlan = (pepeData as any).render_plan as any[];

  const standFrames = renderPlan.filter((e: any) => e.state === "stand");
  const moveFrames = renderPlan.filter((e: any) => e.state === "move");

  const standTotal = standFrames.reduce((s: number, f: any) => s + (f.delay || 150), 0);
  const moveTotal = moveFrames.reduce((s: number, f: any) => s + (f.delay || 100), 0);

  if (!scene.anims.exists("pepe_stand")) {
    scene.anims.create({
      key: "pepe_stand",
      frames: standFrames.map((f: any) => ({
        key: f.texture_key.replace("maple_mob", "pepe"),
      })),
      duration: standTotal,
      repeat: -1,
    });
  }

  if (!scene.anims.exists("pepe_move")) {
    scene.anims.create({
      key: "pepe_move",
      frames: moveFrames.map((f: any) => ({
        key: f.texture_key.replace("maple_mob", "pepe"),
      })),
      duration: moveTotal,
      repeat: -1,
    });
  }
}
