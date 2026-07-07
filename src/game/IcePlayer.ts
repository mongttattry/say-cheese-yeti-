import Phaser from "phaser";
import { MapleSprite, queueRenderPlan } from "../__system__/maple";
import type { RenderPlanEntry } from "../__system__/maple/types";

const ICE_ACCELERATION = 600;
const ICE_DRAG = 120;
const ICE_MAX_SPEED = 280;
const WALL_BOUNCE = 0.55;

export class IcePlayer extends Phaser.GameObjects.Container {
  public playerId: string;
  public playerName: string;
  private yeti: MapleSprite | null = null;
  private pepe: MapleSprite | null = null;
  private moveKeys: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
  };

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    pepePlan: ReadonlyArray<RenderPlanEntry>,
    pepeCdn: string,
    pepeZmap: ReadonlyArray<string> | null,
    yetiPlan: ReadonlyArray<RenderPlanEntry>,
    yetiCdn: string,
    yetiZmap: ReadonlyArray<string> | null,
    playerId: string = "local",
    playerName: string = "You",
  ) {
    super(scene, x, y);
    this.playerId = playerId;
    this.playerName = playerName;

    scene.add.existing(this);

    this.yeti = new MapleSprite(scene, 0, 0, yetiPlan, {
      zmap: yetiZmap ?? undefined,
      initialAction: "stand",
      scale: 2,
    });
    this.add(this.yeti);

    this.pepe = new MapleSprite(scene, 0, -60, pepePlan, {
      zmap: pepeZmap ?? undefined,
      initialAction: "stand",
      scale: 2,
    });
    this.add(this.pepe);

    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(80, 80);
    body.setOffset(-40, -40);
    body.setDrag(ICE_DRAG, ICE_DRAG);
    body.setBounce(WALL_BOUNCE, WALL_BOUNCE);
    body.setMaxVelocity(ICE_MAX_SPEED, ICE_MAX_SPEED);
    body.setCollideWorldBounds(true);

    const kb = scene.input.keyboard;
    this.moveKeys = {
      up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      down: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
    };
  }

  handleInput(): { moved: boolean; vx: number; vy: number } {
    const body = this.body as Phaser.Physics.Arcade.Body;
    let ix = 0;
    let iy = 0;

    if (this.moveKeys.left.isDown) ix -= 1;
    if (this.moveKeys.right.isDown) ix += 1;
    if (this.moveKeys.up.isDown) iy -= 1;
    if (this.moveKeys.down.isDown) iy += 1;

    const len = Math.sqrt(ix * ix + iy * iy);
    if (len > 0.01) {
      ix = (ix / len) * ICE_ACCELERATION;
      iy = (iy / len) * ICE_ACCELERATION;
      body.setAcceleration(ix, iy);

      if (ix < -10) {
        this.yeti?.setFacing("left");
        this.pepe?.setFacing("left");
      } else if (ix > 10) {
        this.yeti?.setFacing("right");
        this.pepe?.setFacing("right");
      }

      if (this.yeti) this.yeti.setAction("move");
      if (this.pepe) this.pepe.setAction("move");

      return { moved: true, vx: body.velocity.x, vy: body.velocity.y };
    }

    body.setAcceleration(0, 0);

    if (this.yeti && this.yeti.getState() === "move") {
      this.yeti.setAction("stand");
    }
    if (this.pepe && this.pepe.getState() === "move") {
      this.pepe.setAction("stand");
    }

    return { moved: false, vx: body.velocity.x, vy: body.velocity.y };
  }

  applyRemotePosition(x: number, y: number, facing?: string): void {
    (this.body as Phaser.Physics.Arcade.Body).reset(x, y);
    if (facing) {
      const dir = facing as "left" | "right";
      this.yeti?.setFacing(dir);
      this.pepe?.setFacing(dir);
    }
  }

  tick(time: number, delta: number): void {
    this.yeti?.tick(time, delta);
    this.pepe?.tick(time, delta);
  }

  getVelocity(): { x: number; y: number } {
    const b = this.body as Phaser.Physics.Arcade.Body;
    return { x: b.velocity.x, y: b.velocity.y };
  }

  getFacing(): string {
    return this.yeti?.getFacing() ?? "right";
  }

  destroy(fromScene?: boolean): void {
    this.yeti?.destroy();
    this.pepe?.destroy();
    super.destroy(fromScene);
  }
}
