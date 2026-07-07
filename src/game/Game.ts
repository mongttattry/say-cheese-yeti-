import Phaser from "phaser";
import { MainScene } from "./scenes/MainScene";

export const createGame = (parent: string) => {
  const originalSpriteSetDisplaySize = Phaser.GameObjects.Sprite.prototype.setDisplaySize;
  const originalImageSetDisplaySize = Phaser.GameObjects.Image.prototype.setDisplaySize;
  const originalSpriteSetScale = Phaser.GameObjects.Sprite.prototype.setScale;
  const originalImageSetScale = Phaser.GameObjects.Image.prototype.setScale;
  const originalTweenAdd = Phaser.Tweens.TweenManager.prototype.add;

    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      width: 1920,
      height: 1080,
      parent: parent,
      preserveDrawingBuffer: true,
      pixelArt: true,
      render: {
        antialias: false,
        pixelArt: true,
        roundPixels: true,
        failIfMajorPerformanceCaveat: false,
      },
    physics: {
      default: "arcade",
      arcade: {
        gravity: { x: 0, y: 1500 },
        debug: false,
      },
    },
    scene: [MainScene],
    scale: {
      mode: Phaser.Scale.NONE,
      autoCenter: Phaser.Scale.NO_CENTER,
      autoRound: true,
    },
  };

  const game = new Phaser.Game(config);

  game.events.once("ready", () => {
    Phaser.GameObjects.Sprite.prototype.setDisplaySize = function (width: number, height?: number) {
      (this as any).baseDisplayWidth = width;
      (this as any).baseDisplayHeight = height !== undefined ? height : width;
      return originalSpriteSetDisplaySize.call(this, width, height);
    };

    Phaser.GameObjects.Image.prototype.setDisplaySize = function (width: number, height?: number) {
      (this as any).baseDisplayWidth = width;
      (this as any).baseDisplayHeight = height !== undefined ? height : width;
      return originalImageSetDisplaySize.call(this, width, height);
    };

    Phaser.GameObjects.Sprite.prototype.setScale = function (x: number, y?: number) {
      if ((this as any).baseDisplayWidth && (this as any).baseDisplayHeight) {
        const baseWidth = (this as any).baseDisplayWidth;
        const baseHeight = (this as any).baseDisplayHeight;
        const textureWidth = this.width;
        const textureHeight = this.height;
        const targetWidth = baseWidth * x;
        const targetHeight = baseHeight * (y !== undefined ? y : x);
        const actualScaleX = targetWidth / textureWidth;
        const actualScaleY = targetHeight / textureHeight;
        return originalSpriteSetScale.call(this, actualScaleX, actualScaleY);
      } else {
        return originalSpriteSetScale.call(this, x, y);
      }
    };

    Phaser.GameObjects.Image.prototype.setScale = function (x: number, y?: number) {
      if ((this as any).baseDisplayWidth && (this as any).baseDisplayHeight) {
        const baseWidth = (this as any).baseDisplayWidth;
        const baseHeight = (this as any).baseDisplayHeight;
        const textureWidth = this.width;
        const textureHeight = this.height;
        const targetWidth = baseWidth * x;
        const targetHeight = baseHeight * (y !== undefined ? y : x);
        const actualScaleX = targetWidth / textureWidth;
        const actualScaleY = targetHeight / textureHeight;
        return originalImageSetScale.call(this, actualScaleX, actualScaleY);
      } else {
        return originalImageSetScale.call(this, x, y);
      }
    };

    Phaser.Tweens.TweenManager.prototype.add = function (config: any) {
      const newConfig = { ...config };
      if (config.scaleX !== undefined || config.scaleY !== undefined || config.scale !== undefined) {
        const targets = Array.isArray(config.targets) ? config.targets : [config.targets];
        targets.forEach((target: any) => {
          if (target instanceof Phaser.GameObjects.Sprite || target instanceof Phaser.GameObjects.Image) {
            if (config.scale !== undefined) {
              const baseWidth = (target as any).baseDisplayWidth || target.displayWidth;
              const baseHeight = (target as any).baseDisplayHeight || target.displayHeight;
              newConfig.displayWidth = baseWidth * config.scale;
              newConfig.displayHeight = baseHeight * config.scale;
              delete newConfig.scale;
            } else {
              if (config.scaleX !== undefined) {
                const baseWidth = (target as any).baseDisplayWidth || target.displayWidth;
                newConfig.displayWidth = baseWidth * config.scaleX;
                delete newConfig.scaleX;
              }
              if (config.scaleY !== undefined) {
                const baseHeight = (target as any).baseDisplayHeight || target.displayHeight;
                newConfig.displayHeight = baseHeight * config.scaleY;
                delete newConfig.scaleY;
              }
            }
          }
        });
      }
      return originalTweenAdd.call(this, newConfig);
    };
  });

  return game;
};
