import Phaser from "phaser";
import Assets from "../assets.json";
import { MainScene } from "./scenes/MainScene";

const ZONE_W = 384;
const ZONE_H = 216;
const COUNTDOWN_MS = 10000;
const FLASH_MS = 100;

export interface CameraZoneCallbacks {
  onPhotoTaken: (zoneX: number, zoneY: number, zoneW: number, zoneH: number) => void;
}

export class CameraZone {
  private scene: Phaser.Scene;
  private callbacks: CameraZoneCallbacks;
  private zoneRect: Phaser.GameObjects.Rectangle | null = null;
  private zoneLabel: Phaser.GameObjects.Text | null = null;
  private frameImage: Phaser.GameObjects.Image | null = null;
  private countdownTimer: Phaser.Time.TimerEvent | null = null;
  private blinkTween: Phaser.Tweens.Tween | null = null;
  private pendingSpawn: Phaser.Time.TimerEvent | null = null;
  private lastPlatformIndex = -1;

  private zoneX = 0;
  private zoneY = 0;
  private active = false;
  private guideArrows: Phaser.GameObjects.Sprite[] = [];
  private guideUpdateEvent: (() => void) | null = null;
  public countdownHud: Phaser.GameObjects.Text | null = null;
  public countdownText: string = "-";

  constructor(scene: Phaser.Scene, callbacks: CameraZoneCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
  }

  getZoneBounds(): { x: number; y: number; w: number; h: number } | null {
    if (!this.active) return null;
    return { x: this.zoneX, y: this.zoneY, w: ZONE_W, h: ZONE_H };
  }

  scheduleNext(platformBounds: { x: number; y: number; w: number; h: number }[]) {
    if ((this.scene as any).gameEnded) return;
    this.cancelScheduled();
    const delay = Phaser.Math.Between(3000, 5000);
    this.pendingSpawn = this.scene.time.delayedCall(delay, () => this.spawn(platformBounds));
  }

  cancelScheduled() {
    if (this.pendingSpawn) {
      this.pendingSpawn.destroy();
      this.pendingSpawn = null;
    }
    if (this.countdownTimer) {
      this.countdownTimer.destroy();
      this.countdownTimer = null;
    }
    if (this.blinkTween) {
      this.blinkTween.stop();
      this.blinkTween = null;
    }
    this.zoneRect?.destroy();
    this.zoneRect = null;
    this.frameImage?.destroy();
    this.frameImage = null;
    this.zoneLabel?.destroy();
    this.zoneLabel = null;
    this.active = false;
  }

  private spawn(platformBounds: { x: number; y: number; w: number; h: number }[]) {
    if (!platformBounds || platformBounds.length === 0) return;
    const bounds = this.pickRandomPlatform(platformBounds);
    if (!bounds) return;

    this.zoneX = Phaser.Math.Between(
      Math.ceil(bounds.x - bounds.w / 2 + ZONE_W / 2),
      Math.floor(bounds.x + bounds.w / 2 - ZONE_W / 2)
    );
    const cam = this.scene.cameras.main;
    const worldW = (this.scene as any).physics?.world?.bounds?.width || 3000;
    const worldH = (this.scene as any).physics?.world?.bounds?.height || 1080;
    this.zoneX = Phaser.Math.Clamp(this.zoneX, ZONE_W / 2, worldW - ZONE_W / 2);
    this.zoneY = Phaser.Math.Clamp(bounds.y - bounds.h / 2 - ZONE_H - 20, ZONE_H / 2, worldH - ZONE_H / 2);
    const camW = cam.width;
    const camH = cam.height;
    const minX = cam.scrollX + ZONE_W / 2 + 10;
    const maxX = cam.scrollX + camW - ZONE_W / 2 - 10;
    const minY = cam.scrollY + ZONE_H + 10;
    const maxY = cam.scrollY + camH - ZONE_H / 2 - 80;
    if (minX < maxX) this.zoneX = Phaser.Math.Clamp(this.zoneX, minX, maxX);
    if (minY < maxY) this.zoneY = Phaser.Math.Clamp(this.zoneY, minY, maxY);

    for (let safety = 0; safety < 10; safety++) {
      const zoneTop = this.zoneY - ZONE_H / 2;
      const zoneLeft = this.zoneX - ZONE_W / 2;
      const zoneRight = this.zoneX + ZONE_W / 2;
      let highestOverlapY = -Infinity;
      for (const p of platformBounds) {
        const pTop = p.y - p.h / 2;
        const pLeft = p.x - p.w / 2;
        const pRight = p.x + p.w / 2;
        if (zoneRight > pLeft && zoneLeft < pRight && this.zoneY + ZONE_H / 2 > pTop && zoneTop < p.y + p.h / 2) {
          if (pTop > highestOverlapY) highestOverlapY = pTop;
        }
      }
      if (highestOverlapY === -Infinity) break;
      this.zoneY = Phaser.Math.Clamp(highestOverlapY - ZONE_H / 2 - 10, ZONE_H / 2, worldH - ZONE_H / 2);
    }

    this.active = true;

    this.showCameraNotification();

    this.showGuideArrows();

    const scene = this.scene as any;
    const isLast = scene.photoCount === scene.MAX_PHOTOS;

    this.zoneRect = this.scene.add.rectangle(this.zoneX, this.zoneY, ZONE_W, ZONE_H);
    this.zoneRect.setStrokeStyle(2, isLast ? 0xff4444 : 0x00ffcc);
    this.zoneRect.setFillStyle(isLast ? 0xff4444 : 0x00ffcc, 0.08);
    this.zoneRect.setDepth(60);

    const frameKey = isLast ? "frame_lastshot" : "frame_normal";
    this.frameImage = this.scene.add.image(this.zoneX, this.zoneY, frameKey);
    this.frameImage.setOrigin(0.5, 0.5);
    this.frameImage.setDisplaySize(ZONE_W + 20, ZONE_H + 20);
    this.frameImage.setDepth(62);
    this.frameImage.setAlpha(0.6);

    this.scene.tweens.add({
      targets: this.frameImage,
      alpha: 0.1,
      duration: 600,
      yoyo: true,
      repeat: -1,
    });

    this.zoneLabel = this.scene.add.text(this.zoneX, this.zoneY - ZONE_H / 2 - 14, "10", {
      fontSize: "16px",
      color: isLast ? "#ff4444" : "#00ffcc",
      fontFamily: "'Noto Sans KR', sans-serif",
      stroke: "#000000",
      strokeThickness: 3,
    });
    this.zoneLabel.setOrigin(0.5, 1);
    this.zoneLabel.setDepth(65);

    this.startCountdown();
  }

  private pickRandomPlatform(
    platformBounds: { x: number; y: number; w: number; h: number }[]
  ): { x: number; y: number; w: number; h: number } {
    let idx: number;
    do {
      idx = Phaser.Math.Between(0, platformBounds.length - 1);
    } while (platformBounds.length > 1 && idx === this.lastPlatformIndex);

    this.lastPlatformIndex = idx;
    return platformBounds[idx];
  }

  private startCountdown() {
    let seconds = 10;

    if (this.zoneLabel) {
      this.zoneLabel.setText(String(seconds));
    }

    const cam = this.scene.cameras.main;
    this.countdownText = String(seconds);

    this.blinkTween = this.scene.tweens.add({
      targets: [this.zoneRect, this.zoneLabel],
      alpha: 0.2,
      duration: 300,
      yoyo: true,
      repeat: -1,
    });

    this.countdownTimer = this.scene.time.addEvent({
      delay: 1000,
      repeat: 9,
      callback: () => {
        seconds--;
        this.countdownText = String(seconds);
        if (this.zoneLabel) {
          this.zoneLabel.setText(String(seconds));
        }
      },
    });

    this.scene.time.delayedCall(COUNTDOWN_MS, () => {
      this.countdownText = "-";
      this.takePhoto();
    });
  }

  private takePhoto() {
    if ((this.scene as any).gameEnded || (this.scene as any).endingSequence) {
      this.cleanup();
      return;
    }
    if (this.blinkTween) {
      this.blinkTween.stop();
      this.blinkTween = null;
    }
    if (this.countdownTimer) {
      this.countdownTimer.destroy();
      this.countdownTimer = null;
    }

    const isLast = (this.scene as any).photoCount === (this.scene as any).MAX_PHOTOS - 1;

    const zoneX = this.zoneX;
    const zoneY = this.zoneY;
    const cam = this.scene.cameras.main;
    const savedScrollX = cam.scrollX;
    const savedScrollY = cam.scrollY;
    const player = (this.scene as any).localPlayer;

    const flashEl = document.createElement("div");
    flashEl.style.cssText = "position:absolute;inset:0;background:#fff;z-index:9999;pointer-events:none";
    this.scene.game.canvas.parentElement?.appendChild(flashEl);

    cam.stopFollow();
    cam.setScroll(
      Math.max(0, zoneX - cam.width / 2),
      Math.max(0, zoneY - cam.height / 2)
    );

    this.frameImage?.setVisible(false);
    this.zoneRect?.setVisible(false);
    this.zoneLabel?.setVisible(false);

    this.scene.game.events.once('postrender', () => {
      requestAnimationFrame(() => {
        const mainScene = this.scene as any;
        const savedHud: any[] = [];
        const hudKeys = ["timerText", "shotsText", "scoreBG", "countdownText"];
        for (const k of hudKeys) {
          const el = mainScene[k];
          if (el?.visible) { savedHud.push(el); el.setVisible(false); }
        }
        flashEl.remove();

        const zScreenX = Math.round(zoneX - cam.scrollX);
        const zScreenY = Math.round(zoneY - cam.scrollY);
        const capX = Math.max(0, Math.round(zScreenX - ZONE_W / 2));
        const capY = Math.max(0, Math.round(zScreenY - ZONE_H / 2));

        const gameCanvas = this.scene.game.canvas as HTMLCanvasElement;

        const offCanvas = document.createElement("canvas");
        offCanvas.width = ZONE_W;
        offCanvas.height = ZONE_H;
        const ctx = offCanvas.getContext("2d")!;
        try { ctx.drawImage(gameCanvas, capX, capY, ZONE_W, ZONE_H, 0, 0, ZONE_W, ZONE_H); } catch {}
        (this.scene as any).addSnapshot?.(offCanvas);

        cam.setScroll(savedScrollX, savedScrollY);
        if (player?.active) {
          cam.startFollow(player, true, 0.1, 0.1);
        }

        this.frameImage?.setVisible(true);
        this.zoneRect?.setVisible(true);
        this.zoneLabel?.setVisible(true);
        this.callbacks.onPhotoTaken(this.zoneX, this.zoneY, ZONE_W, ZONE_H);
        for (const el of savedHud) el.setVisible(true);

        if (!(this.scene as any).endingSequence) {
          this.buildPolaroid(offCanvas);
        }
      });
    });

    try { if (localStorage.getItem("yt_sfx") !== "off") { new Audio(Assets.tiles.sfx_camera.url).play().catch(() => {}); } } catch {}
  }

  private buildPolaroid(sourceCanvas: HTMLCanvasElement) {
    const cam = this.scene.cameras.main;
    const imgW = ZONE_W * 0.5;
    const imgH = ZONE_H * 0.5;

    const polaroidKey = "polaroid_" + Date.now();
    try {
      this.scene.textures.addImage(polaroidKey, sourceCanvas);
    } catch {
      return;
    }

    const polaroid = this.scene.add.container(0, 0);
    polaroid.setDepth(190);
    polaroid.setScrollFactor(0);

    const framePad = 10;
    const totalW = imgW + framePad * 2;
    const totalH = imgH + framePad * 2;

    const bg = this.scene.add.rectangle(0, 0, totalW, totalH, 0xffffff, 0.85);
    bg.setStrokeStyle(2, 0xdddddd);
    polaroid.add(bg);

    const img = this.scene.add.image(0, 0, polaroidKey);
    img.setDisplaySize(imgW, imgH);
    polaroid.add(img);

    const screenX = (this.zoneX - cam.scrollX);
    const screenY = (this.zoneY - cam.scrollY);
    const scale = 1.8;
    const angleRad = 8 * Math.PI / 180;
    const visW = (totalW * Math.cos(angleRad) + totalH * Math.sin(angleRad)) * scale;
    const visH = (totalW * Math.sin(angleRad) + totalH * Math.cos(angleRad)) * scale;
    const destX = Phaser.Math.Clamp(screenX, visW / 2, cam.width - visW / 2);
    const destY = Phaser.Math.Clamp(screenY - ZONE_H / 2 - 40, visH / 2, cam.height - visH / 2);

    polaroid.setPosition(destX + 30, destY + 40);
    polaroid.setScale(0.3);
    polaroid.setAlpha(0);
    polaroid.setAngle(25);

    this.scene.tweens.add({
      targets: polaroid,
      x: destX,
      y: destY,
      scaleX: 1.8, scaleY: 1.8,
      alpha: 1,
      angle: -8,
      duration: 400,
      ease: "Back.easeOut",
      onComplete: () => {
        this.scene.time.delayedCall(2000, () => {
          this.scene.tweens.add({
            targets: polaroid,
            alpha: 0,
            duration: 400,
            onComplete: () => polaroid.destroy(),
          });
        });
      },
    });
  }

  private showGuideArrows() {
    if (!(this.scene as any).textures?.exists("guide_arrow")) return;

    for (const a of this.guideArrows) a.destroy();
    this.guideArrows = [];

    const cam = this.scene.cameras.main;
    const arrow = this.scene.add.sprite(0, 0, "guide_arrow");
    arrow.setOrigin(0.5, 0.5);
    arrow.setDepth(255);
    arrow.setScrollFactor(0);
    arrow.setDisplaySize(40, 113);
    arrow.play("guide_arrow_anim");
    arrow.setVisible(false);
    this.guideArrows.push(arrow);

    const zoneX = this.zoneX;
    const zoneY = this.zoneY;

    const updateFn = () => {
      const player = (this.scene as any).localPlayer;
      if (!player?.active) return;

      const px = player.x;
      const py = player.y - player.displayHeight - 20;
      const zx = zoneX;
      const zy = zoneY;

      const left = cam.scrollX;
      const right = cam.scrollX + cam.width;
      const top = cam.scrollY;
      const bottom = cam.scrollY + cam.height;
      const visible = zx > left && zx < right && zy > top && zy < bottom;

      arrow.setVisible(!visible);
      if (visible) return;

      const dx = zx - px;
      const dy = zy - py;
      const angle = Math.atan2(dy, dx) * (180 / Math.PI);
      arrow.setPosition(player.x - cam.scrollX, py - cam.scrollY);
      arrow.setAngle(angle - 90);
    };

    this.guideUpdateEvent = updateFn;
    this.scene.events.on("update", updateFn);
    updateFn();
  }

  private cleanup() {
    this.active = false;
    this.zoneRect?.destroy();
    this.zoneRect = null;
    this.frameImage?.destroy();
    this.frameImage = null;
    this.zoneLabel?.destroy();
    this.zoneLabel = null;
    for (const a of this.guideArrows) a.destroy();
    this.guideArrows = [];
    if (this.guideUpdateEvent) {
      this.scene.events.off("update", this.guideUpdateEvent);
      this.guideUpdateEvent = null;
    }
  }

  private showCameraNotification() {
    const cam = this.scene.cameras.main;
    const capsuleW = 140;
    const capsuleH = 28;

    const capsule = this.scene.add.container(cam.width / 2, -capsuleH);
    capsule.setDepth(250);
    capsule.setScrollFactor(0);

    const bg = this.scene.add.rectangle(0, 0, capsuleW, capsuleH, 0x000000, 0.55);
    bg.setStrokeStyle(1, 0x00ffcc, 0.6);
    capsule.add(bg);

    const label = this.scene.add.image(0, 0, (this.scene as MainScene).tex("ui_cameraman"));
    label.setOrigin(0.5, 0.5);
    label.setDisplaySize(495, 197);
    capsule.add(label);

    try { if (localStorage.getItem("yt_sfx") !== "off") { new Audio(Assets.tiles.sfx_cameraman.url).play().catch(() => {}); } } catch {}

    this.scene.tweens.add({
      targets: capsule,
      y: capsuleH + 140,
      duration: 300,
      ease: "Back.easeOut",
      onComplete: () => {
        this.scene.tweens.add({
          targets: capsule,
          alpha: 0,
          y: -capsuleH,
          duration: 400,
          delay: 1500,
          onComplete: () => capsule.destroy(),
        });
      },
    });
  }

  destroy() {
    this.cleanup();
    this.blinkTween?.stop();
    this.countdownTimer?.destroy();
  }
}
