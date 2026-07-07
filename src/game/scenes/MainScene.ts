import Phaser from "phaser";
import mobData from "../../../data/maple/mob_3300007.json";
import mapData from "../../../data/maple/map_211000200.json";
import Assets from "../../assets.json";
import { IcePlayer, RemotePlayer } from "../characters/IcePlayer";
import { PepeProjectile, preloadPepe, createPepeAnims } from "../characters/PepeProjectile";
import { AIBot } from "../characters/AIBot";
import { CameraZone } from "../CameraZone";
import type { PlayerState } from "../network/types";
import { MAP_DEFAULTS, PLATFORM_SIZES, OBJ_DEFAULTS } from "../mapDefaults";

const CDN = "https://resource-static.msu.io/data";

interface MainSceneCallbacks {
  onPlayerStateChange: (state: { x: number; y: number; vx: number; vy: number; facing: string; stunned: boolean }) => void;
}

declare global {
  interface Window {
    __gameInput?: {
      dirX: number;
      jumpPressed: boolean;
      skill1Pressed: boolean;
      skill2Pressed: boolean;
      skill3Pressed: boolean;
      downHeld: boolean;
    };
  }
}

export class MainScene extends Phaser.Scene {
  private localPlayer: IcePlayer | null = null;
  private remotePlayers: Map<string, RemotePlayer> = new Map();
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<string, Phaser.Input.Keyboard.Key>;
  private skillKeys!: Record<string, Phaser.Input.Keyboard.Key>;
  private myAccount = "";
  private positionThrottle = 0;
  private callbacks: MainSceneCallbacks | null = null;
  private groundRect!: Phaser.GameObjects.Rectangle;
  private platformRects: Phaser.GameObjects.Rectangle[] = [];
  private leftWallRect!: Phaser.GameObjects.Rectangle;
  private rightWallRect!: Phaser.GameObjects.Rectangle;
  private bottomWallRect!: Phaser.GameObjects.Rectangle;
  private floorPlatRect!: Phaser.GameObjects.Rectangle;
  private projectiles: PepeProjectile[] = [];
  private cameraZone: CameraZone | null = null;
  private scoreBG: Phaser.GameObjects.Image | null = null;
  private editorInfo: Phaser.GameObjects.Text | null = null;
  private scoreTexts: Map<string, Phaser.GameObjects.Text> = new Map();
  private scores: { account: string; score: number; timestamp: number }[] = [];
  private aiBots: AIBot[] = [];
  private scoreRequested = false;
  gameStarted = false;
  public gameEnded = false;
  private gameStartTime = 0;
  photoCount = 0;
  readonly MAX_PHOTOS = 10;
  private readonly GAME_TIME_MS = 180000;
  private readonly ANIM_DECOS: Record<string, string> = {
    deco_penguin: "deco_penguin_anim",
    deco_cloud_eyes: "deco_cloud_eyes_anim",
    deco_glasses_penguin: "deco_glasses_penguin_anim",
    deco_cameraman1: "deco_cameraman1_anim",
    deco_gorilla: "deco_gorilla_anim",
    deco_green_octopus: "deco_green_octopus_anim",
    deco_taurus: "deco_taurus_anim",
    deco_dance1: "deco_dance1_anim",
    deco_dance2: "deco_dance2_anim",
    deco_yeti_ghost: "deco_yeti_ghost_anim",
    deco_white_jr_yeti: "deco_white_jr_yeti_anim",
    deco_female_yeti: "deco_female_yeti_anim",
    deco_dark_jr_yeti: "deco_dark_jr_yeti_anim",
    deco_paparazzi: "deco_paparazzi_anim",
    deco_white_mini_yeti: "deco_white_mini_yeti_anim",
    deco_scratch_party_yeti: "deco_scratch_party_yeti_anim",
    deco_snow_floor: "deco_snow_floor_anim",
    deco_pinkbean_snow_party: "deco_pinkbean_snow_party_anim",
    deco_rolling_mini_snow: "deco_rolling_mini_snow_anim",
    deco_couple_snowman: "deco_couple_snowman_anim",
    deco_blue_bg: "deco_blue_bg_anim",
    deco_snow_explosion: "deco_snow_explosion_anim",
    deco_sparkle1: "deco_sparkle1_anim",
    deco_big_snow_pepe: "deco_big_snow_pepe_anim",
    deco_big_snowman: "deco_big_snowman_anim",
    deco_mon_paribre: "deco_mon_paribre_anim",
    deco_chuchu_chair: "deco_chuchu_chair_anim",
    deco_sparkle_diag1: "deco_sparkle_diag1_anim",
    deco_sparkle_diag2: "deco_sparkle_diag2_anim",
    deco_sparkle_diag3: "deco_sparkle_diag3_anim",
    deco_sparkle_v1: "deco_sparkle_v1_anim",
    deco_sparkle_v2: "deco_sparkle_v2_anim",
    deco_sparkle_v3: "deco_sparkle_v3_anim",
    deco_white_baby_yeti: "deco_white_baby_yeti_anim",
    deco_brown_yeti_scratch: "deco_brown_yeti_scratch_anim",
    deco_couple_yeti: "deco_couple_yeti_anim",
    deco_dark_yeti: "deco_dark_yeti_anim",
    deco_ski_yeti: "deco_ski_yeti_anim",
    deco_ghost_pepe: "deco_ghost_pepe_anim",
    deco_mini_white: "deco_mini_white_anim",
    deco_grandpa_baby_fur: "deco_grandpa_baby_fur_anim",
    deco_kingflower: "deco_kingflower_anim",
    deco_cooking: "deco_cooking_anim",
    deco_yeti_cake: "deco_yeti_cake_anim",
    deco_yeti_explosion: "deco_yeti_explosion_anim",
    deco_yeti_barbell: "deco_yeti_barbell_anim",
  };

  private static readonly DECO_SLOTS: { key: string; label: string; map2key: string; map2label: string; map3key: string; map3label: string }[] = [
    { key: "deco_penguin", label: "펭귄", map2key: "deco_gorilla", map2label: "고릴라", map3key: "deco_yeti_ghost", map3label: "예티유령" },
    { key: "deco_cloud_eyes", label: "꼬마눈", map2key: "deco_green_octopus", map2label: "초록문어", map3key: "deco_white_jr_yeti", map3label: "흰주니어예티" },
    { key: "deco_snowman1", label: "눈사람1", map2key: "deco_taurus", map2label: "황소자리", map3key: "deco_female_yeti", map3label: "여자예티" },
    { key: "deco_snowman2", label: "눈사람2", map2key: "deco_dance1", map2label: "춤1", map3key: "deco_dark_jr_yeti", map3label: "다크주니어예티" },
    { key: "deco_glasses_penguin", label: "안경펭귄", map2key: "deco_dance2", map2label: "춤2", map3key: "deco_paparazzi", map3label: "파파라치" },
    { key: "deco_cameraman1", label: "카메라맨1", map2key: "deco_cameraman1", map2label: "카메라맨1", map3key: "deco_white_mini_yeti", map3label: "하얀미니예티" },
    { key: "deco_stone_ruin", label: "석상유적", map2key: "deco_mon_paribre", map2label: "몬파리버", map3key: "deco_scratch_party_yeti", map3label: "긁적파티예티" },
    { key: "deco_snow_floor", label: "눈바닥효과", map2key: "deco_chuchu_chair", map2label: "츄츄의자", map3key: "deco_white_baby_yeti", map3label: "흰주예기본" },
    { key: "deco_pinkbean_snow_party", label: "핑크빈눈파티", map2key: "deco_sparkle_v3", map2label: "반짝이 세로 3", map3key: "deco_brown_yeti_scratch", map3label: "다주예긁적" },
    { key: "deco_rolling_mini_snow", label: "굴러꼬마눈", map2key: "deco_rolling_mini_snow", map2label: "굴러꼬마눈", map3key: "deco_couple_yeti", map3label: "커플예티" },
    { key: "deco_couple_snowman", label: "커플눈사람", map2key: "deco_couple_snowman", map2label: "커플눈사람", map3key: "deco_dark_yeti", map3label: "그림예티" },
    { key: "deco_blue_bg", label: "파란배경", map2key: "deco_sparkle_diag1", map2label: "반짝이 대각선 1", map3key: "deco_ski_yeti", map3label: "스키예티" },
    { key: "deco_snow_explosion", label: "눈효과폭발", map2key: "deco_sparkle_diag2", map2label: "반짝이 대각선 2", map3key: "deco_ghost_pepe", map3label: "유령페페" },
    { key: "deco_big_snow_pepe", label: "거대눈사페페", map2key: "deco_sparkle_diag3", map2label: "반짝이 대각선 3", map3key: "deco_mini_white", map3label: "리티" },
    { key: "deco_big_snowman", label: "거대눈사람", map2key: "deco_sparkle_v1", map2label: "반짝이 세로 1", map3key: "deco_grandpa_baby_fur", map3label: "할비애기털" },
    { key: "deco_snowflake1", label: "눈송이1", map2key: "deco_kingflower", map2label: "왕꽃", map3key: "deco_yeti_cake", map3label: "예티케이크" },
    { key: "deco_snowflake2", label: "눈송이2", map2key: "deco_cooking", map2label: "요리", map3key: "deco_snowflake2", map3label: "눈송이2" },
    { key: "deco_snowflake3", label: "눈송이3", map2key: "deco_snowflake3", map2label: "눈송이3", map3key: "deco_yeti_explosion", map3label: "예티폭발" },
    { key: "deco_snowflake4", label: "눈송이4", map2key: "deco_snowflake4", map2label: "눈송이4", map3key: "deco_yeti_barbell", map3label: "예티바벨" },
  ];

  getDecoList(): { key: string; label: string }[] {
    const mapId = this.currentMapId;
    return MainScene.DECO_SLOTS.map(s => {
      if (mapId === "map2") return { key: s.map2key, label: s.map2label };
      if (mapId === "map3") return { key: s.map3key, label: s.map3label };
      return { key: s.key, label: s.label };
    });
  }

  setPendingDecoByIndex(index: number) {
    const list = this.getDecoList();
    if (index >= 0 && index < list.length) {
      this.setPendingObject(list[index].key);
    }
  }
  private endingSequence = false;
  public lastShotCountdown = 0;
  private langKr = true;
  private playerNickname = "";
  private countdownText: Phaser.GameObjects.Image | null = null;
  private timerText: Phaser.GameObjects.Text | null = null;
  private shotsText: Phaser.GameObjects.Text | null = null;
  private alarmPlayed = false;
  private snapshots: HTMLCanvasElement[] = [];
  private snapshotScores: number[] = [];
  private lastZoneX = 0;
  private lastZoneY = 0;
  private pendingSkin: string | null = null;
  private pendingHat: string | null = null;
  private hatIcon: Phaser.GameObjects.Image | null = null;
  private mapEditMode = false;
  private editorPlatforms: { img: Phaser.GameObjects.Image; rect: Phaser.GameObjects.Rectangle }[] = [];
  private allPlatformImages: Phaser.GameObjects.Image[] = [];
  private pendingPlatformType: string | null = null;
  private editorObjects: (Phaser.GameObjects.Image | Phaser.GameObjects.Sprite)[] = [];
  private pendingObjectType: string | null = null;
  private currentMapId = "map1";
  private loadedMapId = "";
  private backgroundTile: Phaser.GameObjects.TileSprite | null = null;
  private sceneDecorations: (Phaser.GameObjects.Image | Phaser.GameObjects.Sprite)[] = [];
  private physicsColliders: Phaser.Physics.Arcade.Collider[] = [];

  constructor() {
    super({ key: "MainScene" });
  }

  preload() {
    const { render_plan } = mobData as any;
    const cdnBase = (mobData as any).cdnBase || CDN;

    for (const entry of render_plan) {
      const key = entry.texture_key as string;
      const url = cdnBase + "/" + entry.path;
      if (!this.textures.exists(key)) {
        this.load.image(key, url);
      }
    }

    const mapRenderPlan = (mapData as any).render_plan as any[];
    if (mapRenderPlan) {
      for (const entry of mapRenderPlan) {
        if (entry.state === "back" && !this.textures.exists(entry.texture_key)) {
          this.load.image(entry.texture_key, cdnBase + "/" + entry.path);
        }
      }
    }

    preloadPepe(this);

    this.load.image("bg_main", Assets.backgrounds.bg_main.url);
    this.load.image("bg_main2", Assets.backgrounds.bg_main2.url);
    this.load.image("bg_main3", Assets.backgrounds.bg_main3.url);
    this.load.image("bg_floor", Assets.backgrounds.bg_floor.url);
    this.load.image("bg_result", Assets.tiles.bg_result.url);
    this.load.image("btn_result_exit", Assets.tiles.btn_result_exit.url);
    this.load.image("btn_result_exit_en", Assets.tiles.btn_result_exit_en.url);
    this.load.image("btn_save", Assets.tiles.btn_save.url);
    this.load.image("btn_save_en", Assets.tiles.btn_save_en.url);
    this.load.image("btn_saved", Assets.tiles.btn_saved.url);
    this.load.image("btn_saved_en", Assets.tiles.btn_saved_en.url);
    this.load.image("scoreboard", Assets.tiles.scoreboard.url);
    this.load.image("scoreboard_en", Assets.tiles.scoreboard_en.url);
    this.load.image("txt_results", Assets.tiles.txt_results.url);
    this.load.image("txt_results_en", Assets.tiles.txt_results_en.url);
    this.load.image("txt_best_shot", Assets.tiles.txt_best_shot.url);
    this.load.image("txt_best_shot_en", Assets.tiles.txt_best_shot_en.url);
    this.load.image("countdown_3", Assets.tiles.countdown_3.url);
    this.load.image("countdown_2", Assets.tiles.countdown_2.url);
    this.load.image("countdown_1", Assets.tiles.countdown_1.url);
    this.load.image("ui_look_here", Assets.tiles.ui_look_here.url);
    this.load.image("ui_look_here_en", Assets.tiles.ui_look_here_en.url);
    this.load.image("ui_last_shot", Assets.tiles.ui_last_shot.url);
    this.load.image("ui_last_shot_en", Assets.tiles.ui_last_shot_en.url);
    this.load.image("ui_cameraman", Assets.tiles.ui_cameraman.url);
    this.load.image("ui_cameraman_en", Assets.tiles.ui_cameraman_en.url);
    this.load.image("frame_normal", Assets.tiles.frame_normal.url);
    this.load.image("frame_lastshot", Assets.tiles.frame_lastshot.url);
    this.load.image("hud_timer", Assets.tiles.hud_timer.url);
    this.load.image("hud_timer_en", Assets.tiles.hud_timer_en.url);
    this.load.image("hud_shots", Assets.tiles.hud_shots.url);
    this.load.image("hud_shots_en", Assets.tiles.hud_shots_en.url);
    this.load.image("icon_sprout", Assets.tiles.icon_sprout.url);
    this.load.image("icon_sunglasses", Assets.tiles.icon_sunglasses.url);
    this.load.spritesheet("effect_smash", Assets.tiles.effect_smash.url, {
      frameWidth: Assets.tiles.effect_smash.metadata.frameWidth,
      frameHeight: Assets.tiles.effect_smash.metadata.frameHeight,
    });
    this.load.spritesheet("effect_pepe", Assets.tiles.effect_pepe.url, {
      frameWidth: Assets.tiles.effect_pepe.metadata.frameWidth,
      frameHeight: Assets.tiles.effect_pepe.metadata.frameHeight,
    });
    this.load.spritesheet("effect_look_here_bg", Assets.tiles.effect_look_here_bg.url, {
      frameWidth: Assets.tiles.effect_look_here_bg.metadata.frameWidth,
      frameHeight: Assets.tiles.effect_look_here_bg.metadata.frameHeight,
    });
    this.load.spritesheet("effect_countdown_bg", Assets.tiles.effect_countdown_bg.url, {
      frameWidth: Assets.tiles.effect_countdown_bg.metadata.frameWidth,
      frameHeight: Assets.tiles.effect_countdown_bg.metadata.frameHeight,
    });
    this.load.spritesheet("effect_dash", Assets.tiles.effect_dash.url, {
      frameWidth: Assets.tiles.effect_dash.metadata.frameWidth,
      frameHeight: Assets.tiles.effect_dash.metadata.frameHeight,
    });
    this.load.spritesheet("guide_arrow", Assets.tiles.deco_guide_arrow.url, {
      frameWidth: Assets.tiles.deco_guide_arrow.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_guide_arrow.metadata.frameHeight,
    });
    this.load.spritesheet("effect_snow", Assets.tiles.effect_snow.url, {
      frameWidth: Assets.tiles.effect_snow.metadata.frameWidth,
      frameHeight: Assets.tiles.effect_snow.metadata.frameHeight,
    });
    this.load.image("effect_snow_mobile", Assets.tiles.effect_snow_mobile.url);
    this.load.image("platforms_all", Assets.tiles.platforms_all.url);
    this.load.image("tile_plat1", Assets.tiles.platform1.url);
    this.load.image("tile_plat2", Assets.tiles.platform2.url);
    this.load.image("tile_plat3", Assets.tiles.platform3.url);
    this.load.image("tile_plat5", Assets.tiles.platform5.url);
    this.load.image("tile_map2_1", Assets.tiles.platform_map2_1.url);
    this.load.image("tile_map2_2", Assets.tiles.platform_map2_2.url);
    this.load.image("tile_map2_3", Assets.tiles.platform_map2_3.url);
    this.load.image("tile_map2_4", Assets.tiles.platform_map2_4.url);
    this.load.image("tile_map3_1", Assets.tiles.tile_map3_1.url);
    this.load.image("tile_map3_2", Assets.tiles.tile_map3_2.url);
    this.load.image("tile_map3_3", Assets.tiles.tile_map3_3.url);
    this.load.image("tile_map3_4", Assets.tiles.tile_map3_4.url);
    this.load.image("tile_map3_5", Assets.tiles.tile_map3_5.url);
    this.load.image("tile_map3_6", Assets.tiles.tile_map3_6.url);
    this.load.spritesheet("deco_yeti_ghost", Assets.tiles.deco_yeti_ghost.url, {
      frameWidth: Assets.tiles.deco_yeti_ghost.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_yeti_ghost.metadata.frameHeight,
    });
    this.load.spritesheet("deco_white_jr_yeti", Assets.tiles.deco_white_jr_yeti.url, {
      frameWidth: Assets.tiles.deco_white_jr_yeti.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_white_jr_yeti.metadata.frameHeight,
    });
    this.load.spritesheet("deco_female_yeti", Assets.tiles.deco_female_yeti.url, {
      frameWidth: Assets.tiles.deco_female_yeti.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_female_yeti.metadata.frameHeight,
    });
    this.load.spritesheet("deco_dark_jr_yeti", Assets.tiles.deco_dark_jr_yeti.url, {
      frameWidth: Assets.tiles.deco_dark_jr_yeti.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_dark_jr_yeti.metadata.frameHeight,
    });
    this.load.spritesheet("deco_paparazzi", Assets.tiles.deco_paparazzi.url, {
      frameWidth: Assets.tiles.deco_paparazzi.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_paparazzi.metadata.frameHeight,
    });
    this.load.spritesheet("deco_white_mini_yeti", Assets.tiles.deco_white_mini_yeti.url, {
      frameWidth: Assets.tiles.deco_white_mini_yeti.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_white_mini_yeti.metadata.frameHeight,
    });
    this.load.spritesheet("deco_scratch_party_yeti", Assets.tiles.deco_scratch_party_yeti.url, {
      frameWidth: Assets.tiles.deco_scratch_party_yeti.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_scratch_party_yeti.metadata.frameHeight,
    });
    this.load.spritesheet("deco_snow_floor", Assets.tiles.deco_snow_floor.url, {
      frameWidth: Assets.tiles.deco_snow_floor.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_snow_floor.metadata.frameHeight,
    });
    this.load.spritesheet("deco_pinkbean_snow_party", Assets.tiles.deco_pinkbean_snow_party.url, {
      frameWidth: Assets.tiles.deco_pinkbean_snow_party.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_pinkbean_snow_party.metadata.frameHeight,
    });
    this.load.spritesheet("deco_rolling_mini_snow", Assets.tiles.deco_rolling_mini_snow.url, {
      frameWidth: Assets.tiles.deco_rolling_mini_snow.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_rolling_mini_snow.metadata.frameHeight,
    });
    this.load.spritesheet("deco_couple_snowman", Assets.tiles.deco_couple_snowman.url, {
      frameWidth: Assets.tiles.deco_couple_snowman.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_couple_snowman.metadata.frameHeight,
    });
    this.load.spritesheet("deco_blue_bg", Assets.tiles.deco_blue_bg.url, {
      frameWidth: Assets.tiles.deco_blue_bg.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_blue_bg.metadata.frameHeight,
    });
    this.load.spritesheet("deco_snow_explosion", Assets.tiles.deco_snow_explosion.url, {
      frameWidth: Assets.tiles.deco_snow_explosion.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_snow_explosion.metadata.frameHeight,
    });
    this.load.spritesheet("deco_sparkle1", Assets.tiles.deco_sparkle1.url, {
      frameWidth: Assets.tiles.deco_sparkle1.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_sparkle1.metadata.frameHeight,
    });
    this.load.spritesheet("deco_big_snow_pepe", Assets.tiles.deco_big_snow_pepe.url, {
      frameWidth: Assets.tiles.deco_big_snow_pepe.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_big_snow_pepe.metadata.frameHeight,
    });
    this.load.spritesheet("deco_big_snowman", Assets.tiles.deco_big_snowman.url, {
      frameWidth: Assets.tiles.deco_big_snowman.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_big_snowman.metadata.frameHeight,
    });
    this.load.spritesheet("deco_mon_paribre", Assets.tiles.deco_mon_paribre.url, {
      frameWidth: Assets.tiles.deco_mon_paribre.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_mon_paribre.metadata.frameHeight,
    });
    this.load.spritesheet("deco_chuchu_chair", Assets.tiles.deco_chuchu_chair.url, {
      frameWidth: Assets.tiles.deco_chuchu_chair.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_chuchu_chair.metadata.frameHeight,
    });
    this.load.spritesheet("deco_sparkle_diag1", Assets.tiles.deco_sparkle_diag1.url, {
      frameWidth: Assets.tiles.deco_sparkle_diag1.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_sparkle_diag1.metadata.frameHeight,
    });
    this.load.spritesheet("deco_sparkle_diag2", Assets.tiles.deco_sparkle_diag2.url, {
      frameWidth: Assets.tiles.deco_sparkle_diag2.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_sparkle_diag2.metadata.frameHeight,
    });
    this.load.spritesheet("deco_sparkle_diag3", Assets.tiles.deco_sparkle_diag3.url, {
      frameWidth: Assets.tiles.deco_sparkle_diag3.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_sparkle_diag3.metadata.frameHeight,
    });
    this.load.spritesheet("deco_sparkle_v1", Assets.tiles.deco_sparkle_v1.url, {
      frameWidth: Assets.tiles.deco_sparkle_v1.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_sparkle_v1.metadata.frameHeight,
    });
    this.load.spritesheet("deco_sparkle_v2", Assets.tiles.deco_sparkle_v2.url, {
      frameWidth: Assets.tiles.deco_sparkle_v2.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_sparkle_v2.metadata.frameHeight,
    });
    this.load.spritesheet("deco_sparkle_v3", Assets.tiles.deco_sparkle_v3.url, {
      frameWidth: Assets.tiles.deco_sparkle_v3.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_sparkle_v3.metadata.frameHeight,
    });
    this.load.image("deco_snowflake1", Assets.tiles.deco_snowflake1.url);
    this.load.image("deco_snowflake2", Assets.tiles.deco_snowflake2.url);
    this.load.image("deco_snowflake3", Assets.tiles.deco_snowflake3.url);
    this.load.image("deco_snowflake4", Assets.tiles.deco_snowflake4.url);
    this.load.spritesheet("deco_kingflower", Assets.tiles.deco_kingflower.url, {
      frameWidth: Assets.tiles.deco_kingflower.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_kingflower.metadata.frameHeight,
    });
    this.load.spritesheet("deco_cooking", Assets.tiles.deco_cooking.url, {
      frameWidth: Assets.tiles.deco_cooking.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_cooking.metadata.frameHeight,
    });
    this.load.spritesheet("deco_yeti_cake", Assets.tiles.deco_yeti_cake.url, {
      frameWidth: Assets.tiles.deco_yeti_cake.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_yeti_cake.metadata.frameHeight,
    });
    this.load.spritesheet("deco_yeti_explosion", Assets.tiles.deco_yeti_explosion.url, {
      frameWidth: Assets.tiles.deco_yeti_explosion.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_yeti_explosion.metadata.frameHeight,
    });
    this.load.spritesheet("deco_yeti_barbell", Assets.tiles.deco_yeti_barbell.url, {
      frameWidth: Assets.tiles.deco_yeti_barbell.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_yeti_barbell.metadata.frameHeight,
    });
    this.load.spritesheet("deco_white_baby_yeti", Assets.tiles.deco_white_baby_yeti.url, {
      frameWidth: Assets.tiles.deco_white_baby_yeti.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_white_baby_yeti.metadata.frameHeight,
    });
    this.load.spritesheet("deco_brown_yeti_scratch", Assets.tiles.deco_brown_yeti_scratch.url, {
      frameWidth: Assets.tiles.deco_brown_yeti_scratch.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_brown_yeti_scratch.metadata.frameHeight,
    });
    this.load.spritesheet("deco_couple_yeti", Assets.tiles.deco_couple_yeti.url, {
      frameWidth: Assets.tiles.deco_couple_yeti.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_couple_yeti.metadata.frameHeight,
    });
    this.load.spritesheet("deco_dark_yeti", Assets.tiles.deco_dark_yeti.url, {
      frameWidth: Assets.tiles.deco_dark_yeti.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_dark_yeti.metadata.frameHeight,
    });
    this.load.spritesheet("deco_ski_yeti", Assets.tiles.deco_ski_yeti.url, {
      frameWidth: Assets.tiles.deco_ski_yeti.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_ski_yeti.metadata.frameHeight,
    });
    this.load.spritesheet("deco_ghost_pepe", Assets.tiles.deco_ghost_pepe.url, {
      frameWidth: Assets.tiles.deco_ghost_pepe.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_ghost_pepe.metadata.frameHeight,
    });
    this.load.spritesheet("deco_mini_white", Assets.tiles.deco_mini_white.url, {
      frameWidth: Assets.tiles.deco_mini_white.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_mini_white.metadata.frameHeight,
    });
    this.load.spritesheet("deco_grandpa_baby_fur", Assets.tiles.deco_grandpa_baby_fur.url, {
      frameWidth: Assets.tiles.deco_grandpa_baby_fur.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_grandpa_baby_fur.metadata.frameHeight,
    });
    this.load.image("deco_statue", Assets.tiles.deco_statue.url);
    this.load.image("deco_snowman1", Assets.tiles.deco_snowman1.url);
    this.load.image("deco_snowman2", Assets.tiles.deco_snowman2.url);
    this.load.image("deco_monk", Assets.tiles.deco_monk.url);
    this.load.image("deco_igloo", Assets.tiles.deco_igloo.url);
    this.load.image("deco_ice_crystal", Assets.tiles.deco_ice_crystal.url);
    this.load.image("deco_stone_ruin", Assets.tiles.deco_stone_ruin.url);
    this.load.spritesheet("deco_penguin", Assets.tiles.deco_penguin.url, {
      frameWidth: Assets.tiles.deco_penguin.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_penguin.metadata.frameHeight,
    });
    this.load.spritesheet("deco_cloud_eyes", Assets.tiles.deco_cloud_eyes.url, {
      frameWidth: Assets.tiles.deco_cloud_eyes.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_cloud_eyes.metadata.frameHeight,
    });
    this.load.spritesheet("deco_glasses_penguin", Assets.tiles.deco_glasses_penguin.url, {
      frameWidth: Assets.tiles.deco_glasses_penguin.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_glasses_penguin.metadata.frameHeight,
    });
    this.load.spritesheet("deco_cameraman1", Assets.tiles.deco_cameraman1.url, {
      frameWidth: Assets.tiles.deco_cameraman1.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_cameraman1.metadata.frameHeight,
    });
    this.load.spritesheet("deco_gorilla", Assets.tiles.deco_gorilla.url, {
      frameWidth: Assets.tiles.deco_gorilla.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_gorilla.metadata.frameHeight,
    });
    this.load.spritesheet("deco_green_octopus", Assets.tiles.deco_green_octopus.url, {
      frameWidth: Assets.tiles.deco_green_octopus.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_green_octopus.metadata.frameHeight,
    });
    this.load.spritesheet("deco_taurus", Assets.tiles.deco_taurus.url, {
      frameWidth: Assets.tiles.deco_taurus.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_taurus.metadata.frameHeight,
    });
    this.load.spritesheet("deco_dance1", Assets.tiles.deco_dance1.url, {
      frameWidth: Assets.tiles.deco_dance1.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_dance1.metadata.frameHeight,
    });
    this.load.spritesheet("deco_dance2", Assets.tiles.deco_dance2.url, {
      frameWidth: Assets.tiles.deco_dance2.metadata.frameWidth,
      frameHeight: Assets.tiles.deco_dance2.metadata.frameHeight,
    });
    this.load.image("ranking_board", Assets.tiles.ranking_board.url);
    this.load.image("ranking_board_en", Assets.tiles.ranking_board_en.url);

    this.load.spritesheet("player_yeti_stand", Assets.sprites.player_yeti_stand.url, {
      frameWidth: Assets.sprites.player_yeti_stand.metadata.frameWidth,
      frameHeight: Assets.sprites.player_yeti_stand.metadata.frameHeight,
    });

    this.load.spritesheet("player_yeti_move", Assets.sprites.player_yeti_move.url, {
      frameWidth: Assets.sprites.player_yeti_move.metadata.frameWidth,
      frameHeight: Assets.sprites.player_yeti_move.metadata.frameHeight,
    });

    this.load.spritesheet("player_yeti_jump", Assets.sprites.player_yeti_jump.url, {
      frameWidth: Assets.sprites.player_yeti_jump.metadata.frameWidth,
      frameHeight: Assets.sprites.player_yeti_jump.metadata.frameHeight,
    });

    this.load.spritesheet("player_yeti_attack", Assets.sprites.player_yeti_attack.url, {
      frameWidth: Assets.sprites.player_yeti_attack.metadata.frameWidth,
      frameHeight: Assets.sprites.player_yeti_attack.metadata.frameHeight,
    });

    this.load.spritesheet("player_yeti_stun", Assets.sprites.player_yeti_stun.url, {
      frameWidth: Assets.sprites.player_yeti_stun.metadata.frameWidth,
      frameHeight: Assets.sprites.player_yeti_stun.metadata.frameHeight,
    });
  }

  private playSfx(url: string, vol?: number) {
    if (localStorage.getItem("yt_sfx") === "off") return;
    try { const a = new Audio(url); if (vol !== undefined) a.volume = vol; a.play().catch(() => {}); } catch {}
  }

  create() {
    this.physics.resume();
    this.langKr = localStorage.getItem("yt_lang") === "kr";
    this.scores = [];
    this.snapshots = [];
    this.snapshotScores = [];
    this.projectiles = [];
    this.remotePlayers.forEach(rp => rp.destroy());
    this.remotePlayers.clear();
    this.aiBots = [];
    this.gameEnded = false;
    this.gameStarted = false;
    this.endingSequence = false;
    this.photoCount = 0;
    this.hatIcon?.destroy();
    this.hatIcon = null;
    this.countdownText?.destroy();
    this.countdownText = null;
    this.timerText?.destroy();
    this.timerText = null;
    this.shotsText?.destroy();
    this.shotsText = null;
    this.lastShotCountdown = 0;

    const w = this.cameras.main.width;
    const h = this.cameras.main.height;
    const worldW = 3500;
    const worldH = 1600;
    const GROUND_TOP = 900;

    this.cameras.main.setBackgroundColor("#2a4a6a");
    this.physics.world.setBounds(0, 0, worldW, worldH);
    this.cameras.main.setBounds(0, 0, worldW, worldH);
    this.cameras.main.setZoom(1);

    (this as any)._groundTop = GROUND_TOP;
    (this as any)._worldBottom = worldH;

    if ((this as any)._pointerDownHandler) {
      this.input.off("pointerdown", (this as any)._pointerDownHandler);
    }
    const pointerDownHandler = (pointer: Phaser.Input.Pointer) => {
      if (!pointer) return;
      if (this.mapEditMode && (this.pendingPlatformType || this.pendingObjectType)) {
        (this as any)._mapEditDownPos = { x: pointer.x, y: pointer.y };
      }
      const worldX = Math.round(pointer.worldX);
      const worldY = Math.round(pointer.worldY);

      const hits: string[] = [`pos: (${worldX}, ${worldY})`];

      if (this.localPlayer) {
        const dx = worldX - this.localPlayer.x;
        const dy = worldY - (this.localPlayer.y - this.localPlayer.displayHeight);
        if (dx >= -30 && dx <= 30 && dy >= 0 && dy <= this.localPlayer.displayHeight) {
          const body = this.localPlayer.body as Phaser.Physics.Arcade.Body;
          hits.push(`Player: (${Math.round(this.localPlayer.x)}, ${Math.round(this.localPlayer.y)}) body:${Math.round(body.x)},${Math.round(body.y)} ${body.width}x${body.height}`);
        }
      }

      for (const bot of this.aiBots) {
        if (!bot.sprite.active) continue;
        const dx = worldX - bot.sprite.x;
        const dy = worldY - (bot.sprite.y - bot.sprite.displayHeight);
        if (dx >= -30 && dx <= 30 && dy >= 0 && dy <= bot.sprite.displayHeight) {
          const body = bot.sprite.body as Phaser.Physics.Arcade.Body;
          hits.push(`${bot.account}: (${Math.round(bot.sprite.x)}, ${Math.round(bot.sprite.y)}) body:${Math.round(body.x)},${Math.round(body.y)} ${body.width}x${body.height}`);
        }
      }

      for (const plat of this.platformRects) {
        const body = plat.body as Phaser.Physics.Arcade.StaticBody;
        if (worldX >= body.x && worldX <= body.x + body.width &&
            worldY >= body.y && worldY <= body.y + body.height) {
          hits.push(`Plat: (${Math.round(plat.x)}, ${Math.round(plat.y)}) ${body.width}x${body.height}`);
        }
      }

      if (this.mapEditMode) {
        if (this.editorInfo) this.editorInfo.destroy();
        this.editorInfo = this.add.text(12, this.cameras.main.height - 80, hits.join("\n"), {
          fontSize: "11px",
          color: "#00ff00",
          fontFamily: "monospace",
          backgroundColor: "rgba(0,0,0,0.7)",
          padding: { x: 6, y: 4 },
          lineSpacing: 4,
        });
        this.editorInfo.setDepth(300);
        this.editorInfo.setScrollFactor(0);
      }
    };
    this.input.on("pointerdown", pointerDownHandler);
    (this as any)._pointerDownHandler = pointerDownHandler;

    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => {
      if (!pointer) return;
      if (this.mapEditMode) {
        const start = (this as any)._mapEditDownPos;
        if (start) {
          const dx = pointer.x - start.x;
          const dy = pointer.y - start.y;
          if (Math.abs(dx) < 5 && Math.abs(dy) < 5) {
            if (this.pendingPlatformType) {
              this.placePlatform(pointer.worldX, pointer.worldY);
            } else if (this.pendingObjectType) {
              this.placeObject(pointer.worldX, pointer.worldY);
            }
          }
        }
        (this as any)._mapEditDownPos = null;
      }
    });

    const savedPlatforms = this.getSavedPlatforms();

    this.createBackground(worldW, worldH);
    this.createSnowParticles(worldW, worldH);
    this.createPlatforms(worldW, worldH, savedPlatforms);
    this.placeDecorations();
    this.createWalls(worldW, worldH);
    this.createMobAnimations();
    createPepeAnims(this);

    if (!this.anims.exists("player_stand")) {
      this.anims.create({
        key: "player_stand",
        frames: this.anims.generateFrameNumbers("player_yeti_stand", { start: 0, end: 5 }),
        frameRate: 6,
        repeat: -1,
      });
    }
    if (!this.anims.exists("player_move")) {
      this.anims.create({
        key: "player_move",
        frames: this.anims.generateFrameNumbers("player_yeti_move", { start: 0, end: 5 }),
        frameRate: 1,
        repeat: -1,
      });
    }
    if (!this.anims.exists("player_jump")) {
      this.anims.create({
        key: "player_jump",
        frames: this.anims.generateFrameNumbers("player_yeti_jump", { start: 0, end: 1 }),
        frameRate: 4,
        repeat: -1,
      });
    }
    if (!this.anims.exists("player_attack")) {
      this.anims.create({
        key: "player_attack",
        frames: this.anims.generateFrameNumbers("player_yeti_attack", { start: 0, end: 1 }),
        frameRate: 4,
        repeat: 0,
      });
    }
    if (!this.anims.exists("player_stun")) {
      this.anims.create({
        key: "player_stun",
        frames: this.anims.generateFrameNumbers("player_yeti_stun", { start: 0, end: 7 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("effect_smash")) {
      this.anims.create({
        key: "effect_smash_anim",
        frames: this.anims.generateFrameNumbers("effect_smash", { start: 0, end: 8 }),
        frameRate: 12,
        repeat: 0,
      });
    }

    if (this.textures.exists("effect_pepe")) {
      this.anims.create({
        key: "effect_pepe_anim",
        frames: this.anims.generateFrameNumbers("effect_pepe", { start: 0, end: 11 }),
        frameRate: 12,
        repeat: 0,
      });
    }

    if (this.textures.exists("effect_look_here_bg")) {
      this.anims.create({
        key: "effect_look_here_bg_anim",
        frames: this.anims.generateFrameNumbers("effect_look_here_bg", { start: 0, end: 7 }),
        frameRate: 8,
        repeat: -1,
      });
    }

    if (this.textures.exists("effect_countdown_bg")) {
      this.anims.create({
        key: "effect_countdown_bg_anim",
        frames: this.anims.generateFrameNumbers("effect_countdown_bg", { start: 0, end: 7 }),
        frameRate: 8,
        repeat: -1,
      });
    }

    if (this.textures.exists("effect_dash")) {
      this.anims.create({
        key: "effect_dash_anim",
        frames: this.anims.generateFrameNumbers("effect_dash", { start: 0, end: 8 }),
        frameRate: 10,
        repeat: 0,
      });
    }

    if (this.textures.exists("guide_arrow")) {
      this.anims.create({
        key: "guide_arrow_anim",
        frames: this.anims.generateFrameNumbers("guide_arrow", { start: 0, end: 5 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("effect_snow")) {
      this.anims.create({
        key: "effect_snow_anim",
        frames: this.anims.generateFrameNumbers("effect_snow", { start: 0, end: 9 }),
        frameRate: 8,
        repeat: 0,
      });
    }

    if (this.textures.exists("deco_penguin")) {
      this.anims.create({
        key: "deco_penguin_anim",
        frames: this.anims.generateFrameNumbers("deco_penguin", { start: 0, end: 18 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_cloud_eyes")) {
      this.anims.create({
        key: "deco_cloud_eyes_anim",
        frames: this.anims.generateFrameNumbers("deco_cloud_eyes", { start: 0, end: 23 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_glasses_penguin")) {
      this.anims.create({
        key: "deco_glasses_penguin_anim",
        frames: this.anims.generateFrameNumbers("deco_glasses_penguin", { start: 0, end: 3 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_cameraman1")) {
      this.anims.create({
        key: "deco_cameraman1_anim",
        frames: this.anims.generateFrameNumbers("deco_cameraman1", { start: 0, end: 4 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_gorilla")) {
      this.anims.create({
        key: "deco_gorilla_anim",
        frames: this.anims.generateFrameNumbers("deco_gorilla", { start: 0, end: 7 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_green_octopus")) {
      this.anims.create({
        key: "deco_green_octopus_anim",
        frames: this.anims.generateFrameNumbers("deco_green_octopus", { start: 0, end: 3 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_taurus")) {
      this.anims.create({
        key: "deco_taurus_anim",
        frames: this.anims.generateFrameNumbers("deco_taurus", { start: 0, end: 6 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_dance1")) {
      this.anims.create({
        key: "deco_dance1_anim",
        frames: this.anims.generateFrameNumbers("deco_dance1", { start: 0, end: 9 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_dance2")) {
      this.anims.create({
        key: "deco_dance2_anim",
        frames: this.anims.generateFrameNumbers("deco_dance2", { start: 0, end: 11 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_yeti_ghost")) {
      this.anims.create({
        key: "deco_yeti_ghost_anim",
        frames: this.anims.generateFrameNumbers("deco_yeti_ghost", { start: 0, end: 15 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_white_jr_yeti")) {
      this.anims.create({
        key: "deco_white_jr_yeti_anim",
        frames: this.anims.generateFrameNumbers("deco_white_jr_yeti", { start: 0, end: 10 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_female_yeti")) {
      this.anims.create({
        key: "deco_female_yeti_anim",
        frames: this.anims.generateFrameNumbers("deco_female_yeti", { start: 0, end: 3 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_paparazzi")) {
      this.anims.create({
        key: "deco_paparazzi_anim",
        frames: this.anims.generateFrameNumbers("deco_paparazzi", { start: 0, end: 11 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_white_mini_yeti")) {
      this.anims.create({
        key: "deco_white_mini_yeti_anim",
        frames: this.anims.generateFrameNumbers("deco_white_mini_yeti", { start: 0, end: 9 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_scratch_party_yeti")) {
      this.anims.create({
        key: "deco_scratch_party_yeti_anim",
        frames: this.anims.generateFrameNumbers("deco_scratch_party_yeti", { start: 0, end: 10 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_snow_floor")) {
      this.anims.create({
        key: "deco_snow_floor_anim",
        frames: this.anims.generateFrameNumbers("deco_snow_floor", { start: 0, end: 15 }),
        frameRate: 8,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_pinkbean_snow_party")) {
      this.anims.create({
        key: "deco_pinkbean_snow_party_anim",
        frames: this.anims.generateFrameNumbers("deco_pinkbean_snow_party", { start: 0, end: 11 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_rolling_mini_snow")) {
      this.anims.create({
        key: "deco_rolling_mini_snow_anim",
        frames: this.anims.generateFrameNumbers("deco_rolling_mini_snow", { start: 0, end: 18 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_couple_snowman")) {
      this.anims.create({
        key: "deco_couple_snowman_anim",
        frames: this.anims.generateFrameNumbers("deco_couple_snowman", { start: 0, end: 7 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_blue_bg")) {
      this.anims.create({
        key: "deco_blue_bg_anim",
        frames: this.anims.generateFrameNumbers("deco_blue_bg", { start: 0, end: 11 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_snow_explosion")) {
      this.anims.create({
        key: "deco_snow_explosion_anim",
        frames: this.anims.generateFrameNumbers("deco_snow_explosion", { start: 0, end: 19 }),
        frameRate: 8,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_sparkle1")) {
      this.anims.create({
        key: "deco_sparkle1_anim",
        frames: this.anims.generateFrameNumbers("deco_sparkle1", { start: 0, end: 9 }),
        frameRate: 8,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_big_snow_pepe")) {
      this.anims.create({
        key: "deco_big_snow_pepe_anim",
        frames: this.anims.generateFrameNumbers("deco_big_snow_pepe", { start: 0, end: 14 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_big_snowman")) {
      this.anims.create({
        key: "deco_big_snowman_anim",
        frames: this.anims.generateFrameNumbers("deco_big_snowman", { start: 0, end: 4 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_mon_paribre")) {
      this.anims.create({
        key: "deco_mon_paribre_anim",
        frames: this.anims.generateFrameNumbers("deco_mon_paribre", { start: 0, end: 5 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_chuchu_chair")) {
      this.anims.create({
        key: "deco_chuchu_chair_anim",
        frames: this.anims.generateFrameNumbers("deco_chuchu_chair", { start: 0, end: 6 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_sparkle_diag1")) {
      this.anims.create({
        key: "deco_sparkle_diag1_anim",
        frames: this.anims.generateFrameNumbers("deco_sparkle_diag1", { start: 0, end: 11 }),
        frameRate: 8,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_sparkle_diag2")) {
      this.anims.create({
        key: "deco_sparkle_diag2_anim",
        frames: this.anims.generateFrameNumbers("deco_sparkle_diag2", { start: 0, end: 11 }),
        frameRate: 8,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_sparkle_diag3")) {
      this.anims.create({
        key: "deco_sparkle_diag3_anim",
        frames: this.anims.generateFrameNumbers("deco_sparkle_diag3", { start: 0, end: 11 }),
        frameRate: 8,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_sparkle_v1")) {
      this.anims.create({
        key: "deco_sparkle_v1_anim",
        frames: this.anims.generateFrameNumbers("deco_sparkle_v1", { start: 0, end: 11 }),
        frameRate: 8,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_sparkle_v2")) {
      this.anims.create({
        key: "deco_sparkle_v2_anim",
        frames: this.anims.generateFrameNumbers("deco_sparkle_v2", { start: 0, end: 11 }),
        frameRate: 8,
        repeat: -1,
      });
    }

    if (this.textures.exists("deco_sparkle_v3")) {
      this.anims.create({
        key: "deco_sparkle_v3_anim",
        frames: this.anims.generateFrameNumbers("deco_sparkle_v3", { start: 0, end: 11 }),
        frameRate: 8,
        repeat: -1,
      });
    }

    this.createAnimIfExists("deco_white_baby_yeti", "deco_white_baby_yeti_anim", 0, 2, 4);
    this.createAnimIfExists("deco_brown_yeti_scratch", "deco_brown_yeti_scratch_anim", 0, 10, 6);
    this.createAnimIfExists("deco_couple_yeti", "deco_couple_yeti_anim", 0, 7, 6);
    this.createAnimIfExists("deco_dark_yeti", "deco_dark_yeti_anim", 0, 3, 6);
    this.createAnimIfExists("deco_ski_yeti", "deco_ski_yeti_anim", 0, 7, 6);
    this.createAnimIfExists("deco_ghost_pepe", "deco_ghost_pepe_anim", 0, 11, 6);
    this.createAnimIfExists("deco_mini_white", "deco_mini_white_anim", 0, 7, 6);
    this.createAnimIfExists("deco_grandpa_baby_fur", "deco_grandpa_baby_fur_anim", 0, 5, 6);
    this.createAnimIfExists("deco_kingflower", "deco_kingflower_anim", 0, 9, 6);
    this.createAnimIfExists("deco_cooking", "deco_cooking_anim", 0, 11, 6);
    this.createAnimIfExists("deco_yeti_cake", "deco_yeti_cake_anim", 0, 13, 6);
    this.createAnimIfExists("deco_yeti_explosion", "deco_yeti_explosion_anim", 0, 15, 6);
    this.createAnimIfExists("deco_yeti_barbell", "deco_yeti_barbell_anim", 0, 3, 6);

    if (this.textures.exists("deco_dark_jr_yeti")) {
      this.anims.create({
        key: "deco_dark_jr_yeti_anim",
        frames: this.anims.generateFrameNumbers("deco_dark_jr_yeti", { start: 0, end: 2 }),
        frameRate: 6,
        repeat: -1,
      });
    }

    this.loadSavedObjects();

    const spawnY = GROUND_TOP - 10;

    this.localPlayer = new IcePlayer(this, 600, spawnY, this.myAccount);

    if (this.pendingSkin) {
      this.setSkin(this.pendingSkin);
    }

    this.cameras.main.startFollow(this.localPlayer, true, 0.1, 0.1);
    this.cameras.main.setDeadzone(60, 40);

    for (const platRect of this.platformRects) {
      this.physicsColliders.push(this.physics.add.collider(this.localPlayer, platRect));
    }
    this.physicsColliders.push(this.physics.add.collider(this.localPlayer, this.leftWallRect));
    this.physicsColliders.push(this.physics.add.collider(this.localPlayer, this.rightWallRect));
    this.physicsColliders.push(this.physics.add.collider(this.localPlayer, this.bottomWallRect));
    this.physicsColliders.push(this.physics.add.collider(this.localPlayer, this.floorPlatRect));

    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = {
      w: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      a: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      s: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      d: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
    };
    this.skillKeys = {
      shift: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
      skill1: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
      skill2: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E),
      skill3: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      jump: null as any,
      tilde: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.BACKTICK),
    };

    (this as any).spawnPepeGuards = this.spawnPepeGuards.bind(this);
    (this as any).stunNearbyPlayers = this.stunNearbyPlayers.bind(this);
    (this as any).smashEffect = this.smashEffect.bind(this);
    (this as any).dashEffect = this.dashEffect.bind(this);
    (this as any).knockbackAI = this.knockbackAI.bind(this);
    (this as any).addSnapshot = this.addSnapshot.bind(this);

    this.createScoreboard(w, h);
    this.renderScoreboard();
    this.cameraZone = new CameraZone(this, {
      onPhotoTaken: (zx, zy, zw, zh) => this.handlePhoto(zx, zy, zw, zh),
    });

    this.syncMapDataFromServer();
  }

  private createAnimIfExists(texKey: string, animKey: string, start: number, end: number, frameRate: number) {
    if (this.textures.exists(texKey)) {
      this.anims.create({
        key: animKey,
        frames: this.anims.generateFrameNumbers(texKey, { start, end }),
        frameRate,
        repeat: -1,
      });
    }
  }

  private async syncMapDataFromServer() {
    const loadFn = (this as any).loadMapRequest as ((mapId: string) => Promise<{ platforms: { type: string; x: number; y: number }[]; objects: { type: string; x: number; y: number }[] } | null>) | undefined;
    if (!loadFn) {
      this.time.delayedCall(2000, () => this.syncMapDataFromServer());
      return;
    }

    const savedMaps: Record<string, any[]> = {};
    for (const k of Object.keys(MAP_DEFAULTS)) {
      savedMaps[k] = [...(MAP_DEFAULTS[k] || [])];
    }
    const savedObjs: Record<string, any[]> = {};
    for (const k of Object.keys(OBJ_DEFAULTS)) {
      savedObjs[k] = [...(OBJ_DEFAULTS[k] || [])];
    }
    const knownMaps = new Set([...Object.keys(savedMaps), ...Object.keys(savedObjs)]);

    let synced = false;
    let firstSyncedMap = "";
    for (const mapId of knownMaps) {
      try {
        const serverData = await loadFn(mapId);
        if (serverData && serverData.platforms && serverData.platforms.length > 0) {
          savedMaps[mapId] = serverData.platforms;
          savedObjs[mapId] = serverData.objects || [];
          synced = true;
          if (!firstSyncedMap) firstSyncedMap = mapId;
        }
      } catch {}
    }

    if (synced) {
      localStorage.setItem("yt_maps", JSON.stringify(savedMaps));
      localStorage.setItem("yt_map_objects", JSON.stringify(savedObjs));
      if (!this.loadedMapId) {
        this.loadedMapId = firstSyncedMap;
        this.updateBackground(firstSyncedMap);
      }
    } else {
      localStorage.setItem("yt_maps", JSON.stringify(savedMaps));
      localStorage.setItem("yt_map_objects", JSON.stringify(savedObjs));
      this.time.delayedCall(30000, () => this.syncMapDataFromServer());
    }
  }

  private rebuildMapFromData(mapId: string) {
    if (!mapId) return;
    if (this.gameStarted && !this.gameEnded) return;
    const maps = this.getAllMaps();
    const mapData = maps[mapId];
    if (!mapData || mapData.length === 0) return;

    for (const c of this.physicsColliders) {
      c.destroy();
    }
    this.physicsColliders = [];

    for (const rect of this.platformRects) {
      rect.destroy();
    }
    this.platformRects = [];

    for (const img of this.allPlatformImages) {
      img.destroy();
    }
    this.allPlatformImages = [];

    for (const img of this.sceneDecorations) {
      img.destroy();
    }
    this.sceneDecorations = [];

    for (const p of mapData) {
      const size = PLATFORM_SIZES[p.type] || { w: 200, h: 67 };
      const img = this.add.image(p.x, p.y, p.type);
      img.setDepth(2);
      if (p.angle) img.setAngle(p.angle);
      if (p.flipX) img.setFlipX(true);
      this.allPlatformImages.push(img);
      const bodyH = size.h + 20;
      const bodyCenterY = p.y + (bodyH - size.h) / 2;
      const rect = this.add.rectangle(p.x, bodyCenterY, size.w, bodyH, 0x000000, 0);
      rect.setDepth(0);
      this.physics.add.existing(rect, true);
      (rect.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();
      this.platformRects.push(rect);
    }

    this.physicsColliders.push(this.physics.add.collider(this.localPlayer, this.leftWallRect));
    this.physicsColliders.push(this.physics.add.collider(this.localPlayer, this.rightWallRect));
    this.physicsColliders.push(this.physics.add.collider(this.localPlayer, this.bottomWallRect));
    this.physicsColliders.push(this.physics.add.collider(this.localPlayer, this.floorPlatRect));

    if (this.localPlayer) {
      for (const platRect of this.platformRects) {
        this.physicsColliders.push(this.physics.add.collider(this.localPlayer, platRect));
      }
    }

    for (const bot of this.aiBots) {
      if (!bot.sprite.active) continue;
      this.physicsColliders.push(this.physics.add.collider(bot.sprite, this.leftWallRect));
      this.physicsColliders.push(this.physics.add.collider(bot.sprite, this.rightWallRect));
      this.physicsColliders.push(this.physics.add.collider(bot.sprite, this.bottomWallRect));
      this.physicsColliders.push(this.physics.add.collider(bot.sprite, this.floorPlatRect));
      for (const platRect of this.platformRects) {
        this.physicsColliders.push(this.physics.add.collider(bot.sprite, platRect));
      }
      if (this.localPlayer) {
        this.physicsColliders.push(this.physics.add.collider(this.localPlayer, bot.sprite));
      }
    }

    for (let i = 0; i < this.aiBots.length; i++) {
      for (let j = i + 1; j < this.aiBots.length; j++) {
        if (this.aiBots[i].sprite.active && this.aiBots[j].sprite.active) {
          this.physicsColliders.push(this.physics.add.collider(this.aiBots[i].sprite, this.aiBots[j].sprite));
        }
      }
    }

    this.loadSavedObjects();
  }

  startGameRoom(humanCount: number = 0) {
    if (!this.scene.isActive() || !this.localPlayer?.body) return;
    if (this.gameEnded) {
      (this as any).onFullRestart?.();
      return;
    }
    if (!this.gameStarted) {
      const spawnY = ((this as any)._groundTop as number) - 10;

      if (!this.cameraZone) {
        this.cameraZone = new CameraZone(this, {
          onPhotoTaken: (zx, zy, zw, zh) => this.handlePhoto(zx, zy, zw, zh),
        });
      }

      const aiCount = Math.max(0, 4 - humanCount);
      if (this.aiBots.length === 0 && aiCount > 0) {
        const allNames = ["눈사람", "빙수왕", "펭귄킹"];
        const allSpawns = [{ x: 1200, y: spawnY }, { x: 1800, y: spawnY }, { x: 2400, y: spawnY }];
        for (let i = 0; i < Math.min(aiCount, allNames.length); i++) {
          const bot = new AIBot(this, allSpawns[i].x, allSpawns[i].y, allNames[i]);
          this.aiBots.push(bot);
          for (const platRect of this.platformRects) {
            this.physicsColliders.push(this.physics.add.collider(bot.sprite, platRect));
          }
          this.physicsColliders.push(this.physics.add.collider(bot.sprite, this.leftWallRect));
          this.physicsColliders.push(this.physics.add.collider(bot.sprite, this.rightWallRect));
          this.physicsColliders.push(this.physics.add.collider(bot.sprite, this.bottomWallRect));
          this.physicsColliders.push(this.physics.add.collider(bot.sprite, this.floorPlatRect));
          this.physicsColliders.push(this.physics.add.collider(this.localPlayer, bot.sprite));
        }
        for (let i = 0; i < this.aiBots.length; i++) {
          for (let j = i + 1; j < this.aiBots.length; j++) {
            this.physicsColliders.push(this.physics.add.collider(this.aiBots[i].sprite, this.aiBots[j].sprite));
          }
        }
      }

      if (this.localPlayer) {
        this.localPlayer.x = 600;
        this.localPlayer.y = spawnY;
        (this.localPlayer.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
      }

      const camW = this.cameras.main.width;
      if (!this.scoreBG && this.textures.exists("ranking_board")) {
        this.scoreBG = this.add.image(camW - 16, 10, this.tex("ranking_board"));
        this.scoreBG.setOrigin(1, 0);
        this.scoreBG.setDepth(150);
        this.scoreBG.setScrollFactor(0);
        this.scoreBG.setDisplaySize(window.matchMedia("(pointer: coarse)").matches ? 360 : 200, window.matchMedia("(pointer: coarse)").matches ? 288 : 160);
      }

      this.renderScoreboard();
      this.startCountdown();
    }
  }

  startMapEditor() {
    this.mapEditMode = true;
    this.cameras.main.setZoom(1);
    if (this.localPlayer) {
      this.cameras.main.startFollow(this.localPlayer, true, 0.1, 0.1);
    }
  }

  toggleMapOverview() {
    if (this.cameras.main.zoom < 0.9) {
      this.cameras.main.setZoom(1);
      if (this.localPlayer) {
        this.cameras.main.startFollow(this.localPlayer, true, 0.1, 0.1);
      }
    } else {
      const worldW = (this as any).physics?.world?.bounds?.width || 3500;
      const worldH = (this as any).physics?.world?.bounds?.height || 1600;
      const fitZoom = Math.min(1920 / worldW, 1080 / worldH);
      this.cameras.main.setZoom(fitZoom);
      this.cameras.main.stopFollow();
      this.cameras.main.centerOn(worldW / 2, worldH / 2);
    }
  }

  resetForMapEditor() {
    if (!this.cameras?.main) {
      setTimeout(() => this.resetForMapEditor(), 200);
      return;
    }
    if (!this.localPlayer) {
      this.time.delayedCall(200, () => this.resetForMapEditor());
      return;
    }
    this.physics.pause();
    this.gameEnded = false;
    this.gameStarted = false;
    this.endingSequence = false;
    this.photoCount = 0;
    this.scores = [];
    this.snapshots = [];
    this.snapshotScores = [];
    this.cameraZone?.cancelScheduled();
    this.cameraZone?.destroy();
    this.cameraZone = null;
    this.timerText?.destroy();
    this.timerText = null;
    this.shotsText?.destroy();
    this.shotsText = null;
    this.countdownText?.destroy();
    this.countdownText = null;
    this.scoreBG?.destroy();
    this.scoreBG = null;
    this.clearAllPlatforms();
    for (const img of this.sceneDecorations) {
      img.destroy();
    }
    this.sceneDecorations = [];
    localStorage.removeItem("yt_map_platforms");
    const children = this.children.list;
    for (let i = children.length - 1; i >= 0; i--) {
      const c = children[i];
      if (c.depth >= 300 && c !== this.localPlayer) {
        c.destroy();
      }
    }
    if (this.localPlayer) {
      this.localPlayer.x = this.physics.world.bounds.width / 2;
      this.localPlayer.y = 400;
      (this.localPlayer.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
      this.localPlayer.setDepth(100);
    }
    // Load from localStorage (synced from server by syncMapDataFromServer)
    const maps = this.getAllMaps();
    let mapData = maps[this.currentMapId];
    if (!mapData || mapData.length === 0) {
      mapData = [
        { type: "tile_plat5", x: 1500, y: 780 },
        { type: "tile_plat1", x: 900, y: 720 },
        { type: "tile_plat1", x: 2100, y: 720 },
        { type: "tile_plat2", x: 600, y: 640 },
        { type: "tile_plat2", x: 2400, y: 640 },
        { type: "tile_plat3", x: 1500, y: 560 },
        { type: "tile_plat1", x: 1050, y: 480 },
        { type: "tile_plat1", x: 1950, y: 480 },
      ];
      maps[this.currentMapId] = mapData;
      localStorage.setItem("yt_maps", JSON.stringify(maps));
    }
    const defaults: Record<string, { w: number; h: number }> = {
      tile_plat1: { w: 100, h: 56 },
      tile_plat2: { w: 298, h: 67 },
      tile_plat3: { w: 200, h: 67 },
      tile_plat5: { w: 886, h: 67 },
      tile_map2_1: { w: 64, h: 45 },
      tile_map2_2: { w: 164, h: 55 },
      tile_map2_3: { w: 264, h: 55 },
      tile_map2_4: { w: 463, h: 55 },
      tile_map3_1: { w: 436, h: 260 },
      tile_map3_2: { w: 164, h: 112 },
      tile_map3_3: { w: 152, h: 100 },
      tile_map3_4: { w: 184, h: 76 },
      tile_map3_5: { w: 280, h: 348 },
      tile_map3_6: { w: 434, h: 258 },
    };
    for (const p of mapData) {
      const size = defaults[p.type] || { w: 200, h: 67 };
      const img = this.add.image(p.x, p.y, p.type);
      img.setDepth(60);
      if (p.angle) img.setAngle(p.angle);
      if (p.flipX) img.setFlipX(true);
      img.setInteractive({ draggable: true, useHandCursor: true });
      this.input.setDraggable(img);
      const bodyH = size.h + 20;
      const bodyCenterY = p.y + (bodyH - size.h) / 2;
      const rect = this.add.rectangle(p.x, bodyCenterY, size.w, bodyH, 0x00ff00, 0.3);
      rect.setDepth(59);
      this.physics.add.existing(rect, true);
      (rect.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();
      this.allPlatformImages.push(img);
      this.editorPlatforms.push({ img, rect });
      this.platformRects.push(rect);
      img.on("drag", (_pointer: any, dragX: number, dragY: number) => {
        img.x = dragX;
        img.y = dragY;
        rect.x = dragX;
        rect.y = dragY + (bodyH - size.h) / 2;
        (rect.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();
      });
      const entry = { img, rect };
      img.on("pointerdown", () => {
        if ((this as any)._selectedPlatform) {
          (this as any)._selectedPlatform.rect.setStrokeStyle(0);
        }
        (this as any)._selectedPlatform = entry;
        rect.setStrokeStyle(2, 0xff0000, 1);
      });
    }
    // Re-setup colliders for platforms
    for (const platRect of this.platformRects) {
      this.physicsColliders.push(this.physics.add.collider(this.localPlayer, platRect));
    }

    // Destroy any existing AI bots and remove their bodies from physics
    for (const bot of this.aiBots) {
      if (bot.sprite?.body) {
        (bot.sprite.body as Phaser.Physics.Arcade.Body).enable = false;
      }
      bot.destroy();
    }
    this.aiBots = [];

    // Load saved objects for this map
    this.editorObjects = [];
    const objMaps = this.getAllObjMaps();
    const objData = objMaps[this.currentMapId] || [];
    for (const o of objData) {
      this.createEditorObject(o.type, o.x, o.y, o.angle, o.flipX);
    }

    this.physics.resume();
    this.updateBackground(this.currentMapId);
    this.placeDecorations();
    this.startMapEditor();
  }

  stopMapEditor() {
    this.mapEditMode = false;
    this.cameras.main.setZoom(1);
    this.pendingPlatformType = null;
    this.pendingObjectType = null;
    if (this.localPlayer) {
      this.cameras.main.startFollow(this.localPlayer, true, 0.1, 0.1);
      this.localPlayer.nameLabel.setColor("#00ff88");
    }
    this.clearEditorHighlights();
    this.placeDecorations();
    this.loadSavedObjects();
  }

  setPendingPlatform(type: string | null) {
    this.pendingPlatformType = type;
    this.pendingObjectType = null;
  }

  setPendingObject(type: string | null) {
    this.pendingObjectType = type;
    this.pendingPlatformType = null;
  }

  private saveMapSilent() {
    const maps = this.getAllMaps();
    maps[this.currentMapId] = this.editorPlatforms.map(e => ({
      type: (e.img as any).texture.key,
      x: Math.round(e.img.x),
      y: Math.round(e.img.y),
      angle: Math.round(e.img.angle) % 360,
      flipX: e.img.flipX,
    }));
    localStorage.setItem("yt_maps", JSON.stringify(maps));
    localStorage.setItem("yt_last_map", this.currentMapId);
  }

  placePlatform(x: number, y: number) {
    if (!this.pendingPlatformType) return null;
    const sizes: Record<string, { w: number; h: number }> = {
      tile_plat1: { w: 100, h: 56 },
      tile_plat2: { w: 298, h: 67 },
      tile_plat3: { w: 200, h: 67 },
      tile_plat5: { w: 886, h: 67 },
      tile_map2_1: { w: 64, h: 45 },
      tile_map2_2: { w: 164, h: 55 },
      tile_map2_3: { w: 264, h: 55 },
      tile_map2_4: { w: 463, h: 55 },
      tile_map3_1: { w: 436, h: 260 },
      tile_map3_2: { w: 164, h: 112 },
      tile_map3_3: { w: 152, h: 100 },
      tile_map3_4: { w: 184, h: 76 },
      tile_map3_5: { w: 280, h: 348 },
      tile_map3_6: { w: 434, h: 258 },
    };
    const size = sizes[this.pendingPlatformType] || { w: 200, h: 67 };
    const img = this.add.image(x, y, this.pendingPlatformType);
    img.setDepth(60);
    img.setInteractive({ draggable: true, useHandCursor: true });
    this.input.setDraggable(img);

    const bodyH = size.h + 20;
    const bodyCenterY = y + (bodyH - size.h) / 2;
    const rect = this.add.rectangle(x, bodyCenterY, size.w, bodyH, 0x00ff00, 0.3);
    rect.setDepth(59);
    this.physics.add.existing(rect, true);
    (rect.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();

    const entry = { img, rect };
    this.allPlatformImages.push(img);
    this.editorPlatforms.push(entry);
    this.platformRects.push(rect);

    if (this.localPlayer) {
      this.physicsColliders.push(this.physics.add.collider(this.localPlayer, rect));
    }
    for (const bot of this.aiBots) {
      this.physicsColliders.push(this.physics.add.collider(bot.sprite, rect));
    }

    img.on("drag", (_pointer: any, dragX: number, dragY: number) => {
      img.x = dragX;
      img.y = dragY;
      rect.x = dragX;
      rect.y = dragY + (bodyH - size.h) / 2;
      (rect.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();
    });

    img.on("pointerdown", () => {
      if ((this as any)._selectedPlatform) {
        (this as any)._selectedPlatform.rect.setStrokeStyle(0);
      }
      (this as any)._selectedPlatform = entry;
      rect.setStrokeStyle(2, 0xff0000, 1);
    });

    this.pendingPlatformType = null;
    this.saveMapSilent();
    return entry;
  }

  placeObject(x: number, y: number) {
    if (!this.pendingObjectType) return null;

    const texKey = this.pendingObjectType;
    if (!this.textures.exists(texKey)) {
      this.pendingObjectType = null;
      return null;
    }

    let obj: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
    const animKey = this.ANIM_DECOS[texKey];
    if (animKey) {
      const sprite = this.add.sprite(x, y, texKey, 0);
      sprite.setOrigin(0.5, 0.5);
      sprite.play(animKey);
      obj = sprite;
    } else {
      obj = this.add.image(x, y, texKey);
    }

    obj.setDepth(60);
    if (animKey) obj.setOrigin(0.5, 0.5);
    obj.setInteractive({ draggable: true, useHandCursor: true });
    this.input.setDraggable(obj);
    obj.on("drag", (_p: any, dragX: number, dragY: number) => {
      obj.x = dragX;
      obj.y = dragY;
    });
    (obj as any)._objType = texKey;
    this.editorObjects.push(obj);

    const objMaps = this.getAllObjMaps();
    objMaps[this.currentMapId] = this.editorObjects.map(o => ({
      type: (o as any).texture.key,
      x: Math.round(o.x),
      y: Math.round(o.y),
      angle: Math.round(o.angle) % 360,
      flipX: o.flipX,
    }));
    localStorage.setItem("yt_map_objects", JSON.stringify(objMaps));
    this.saveMapSilent();

    obj.on("pointerdown", () => {
      if ((this as any)._selectedObject) {
        (this as any)._selectedObject.setTint?.(0xffffff);
      }
      (this as any)._selectedObject = obj as any;
      (obj as any).setTint?.(0xff6666);
    });

    this.pendingObjectType = null;
    return obj;
  }

  removeLastPlatform() {
    const entry = this.editorPlatforms.pop();
    if (!entry) return;
    const idx = this.platformRects.indexOf(entry.rect);
    if (idx >= 0) this.platformRects.splice(idx, 1);
    const iidx = this.allPlatformImages.indexOf(entry.img);
    if (iidx >= 0) this.allPlatformImages.splice(iidx, 1);
    entry.img.destroy();
    entry.rect.destroy();
  }

  removeLastObject() {
    const obj = this.editorObjects.pop();
    if (!obj) return;
    obj.destroy();
  }

  switchMap(mapId: string) {
    this.saveCurrentMapSilent();
    this.currentMapId = mapId;
    this.updateBackground(mapId);
    this.clearAllPlatforms();

    for (const img of this.sceneDecorations) {
      img.destroy();
    }
    this.sceneDecorations = [];
    this.loadedMapId = mapId;

    const maps = this.getAllMaps();
    const mapData = maps[this.currentMapId] || [];
    const defaults: Record<string, { w: number; h: number }> = {
      tile_plat1: { w: 100, h: 56 },
      tile_plat2: { w: 298, h: 67 },
      tile_plat3: { w: 200, h: 67 },
      tile_plat5: { w: 886, h: 67 },
      tile_map2_1: { w: 64, h: 45 },
      tile_map2_2: { w: 164, h: 55 },
      tile_map2_3: { w: 264, h: 55 },
      tile_map2_4: { w: 463, h: 55 },
      tile_map3_1: { w: 436, h: 260 },
      tile_map3_2: { w: 164, h: 112 },
      tile_map3_3: { w: 152, h: 100 },
      tile_map3_4: { w: 184, h: 76 },
      tile_map3_5: { w: 280, h: 348 },
      tile_map3_6: { w: 434, h: 258 },
    };
    for (const p of mapData) {
      const size = defaults[p.type] || { w: 200, h: 67 };
      const img = this.add.image(p.x, p.y, p.type);
      img.setDepth(60);
      if (p.angle) img.setAngle(p.angle);
      if (p.flipX) img.setFlipX(true);
      img.setInteractive({ draggable: true, useHandCursor: true });
      this.input.setDraggable(img);
      const bodyH = size.h + 20;
      const bodyCenterY = p.y + (bodyH - size.h) / 2;
      const rect = this.add.rectangle(p.x, bodyCenterY, size.w, bodyH, 0x00ff00, 0.3);
      rect.setDepth(59);
      this.physics.add.existing(rect, true);
      (rect.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();
      this.allPlatformImages.push(img);
      const entry = { img, rect };
      this.editorPlatforms.push(entry);
      this.platformRects.push(rect);
      img.on("drag", (_pointer: any, dragX: number, dragY: number) => {
        img.x = dragX;
        img.y = dragY;
        rect.x = dragX;
        rect.y = dragY + (bodyH - size.h) / 2;
        (rect.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();
      });
      img.on("pointerdown", () => {
        if ((this as any)._selectedPlatform) {
          (this as any)._selectedPlatform.rect.setStrokeStyle(0);
        }
        (this as any)._selectedPlatform = entry;
        rect.setStrokeStyle(2, 0xff0000, 1);
      });
    }
    if (this.localPlayer) {
      for (const platRect of this.platformRects) {
        this.physicsColliders.push(this.physics.add.collider(this.localPlayer, platRect));
      }
    }
    for (const bot of this.aiBots) {
      for (const platRect of this.platformRects) {
        this.physicsColliders.push(this.physics.add.collider(bot.sprite, platRect));
      }
    }
    const objMaps = this.getAllObjMaps();
    const objData = objMaps[this.currentMapId] || [];
    for (const o of objData) {
      this.createEditorObject(o.type, o.x, o.y, o.angle, o.flipX);
    }
  }

  private createEditorObject(type: string, x: number, y: number, angle?: number, flipX?: boolean) {
    if (!this.textures.exists(type)) return;

    let obj: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
    const animKey = this.ANIM_DECOS[type];
    if (animKey) {
      const sprite = this.add.sprite(x, y, type, 0);
      sprite.setOrigin(0.5, 0.5);
      sprite.setFrame(0);
      sprite.play(animKey);
      obj = sprite;
    } else {
      obj = this.add.image(x, y, type);
    }

    obj.setDepth(60);
    if (angle) obj.setAngle(angle);
    if (flipX) obj.setFlipX(true);
    if (animKey) obj.setOrigin(0.5, 0.5);
    obj.setInteractive({ draggable: true, useHandCursor: true });
    this.input.setDraggable(obj);
    obj.on("drag", (_p: any, dragX: number, dragY: number) => {
      obj.x = dragX;
      obj.y = dragY;
    });
    (obj as any)._objType = type;
    this.editorObjects.push(obj);
    obj.on("pointerdown", () => {
      if ((this as any)._selectedObject) {
        (this as any)._selectedObject.setTint?.(0xffffff);
      }
      (this as any)._selectedObject = obj as any;
      (obj as any).setTint?.(0xff6666);
    });
  }

  private saveCurrentMapSilent() {
    const data = this.editorPlatforms.map(e => ({
      type: (e.img as any).texture.key,
      x: Math.round(e.img.x),
      y: Math.round(e.img.y),
      angle: Math.round(e.img.angle) % 360,
      flipX: e.img.flipX,
    }));
    const maps = this.getAllMaps();
    maps[this.currentMapId] = data;
    localStorage.setItem("yt_maps", JSON.stringify(maps));
    localStorage.setItem("yt_last_map", this.currentMapId);

    const objData = this.editorObjects.map(o => ({
      type: (o as any).texture.key,
      x: Math.round(o.x),
      y: Math.round(o.y),
      angle: Math.round(o.angle) % 360,
      flipX: o.flipX,
    }));
    const objMaps = this.getAllObjMaps();
    objMaps[this.currentMapId] = objData;
    localStorage.setItem("yt_map_objects", JSON.stringify(objMaps));

    const saveFn = (this as any).saveMapRequest as ((mapId: string, platforms: { type: string; x: number; y: number }[], objects: { type: string; x: number; y: number }[]) => Promise<void>) | undefined;
    if (saveFn) {
      saveFn(this.currentMapId, data, objData).catch(() => {});
    }
  }

  async saveMapEditor() {
    const data = this.editorPlatforms.map(e => ({
      type: (e.img as any).texture.key,
      x: Math.round(e.img.x),
      y: Math.round(e.img.y),
      angle: Math.round(e.img.angle) % 360,
      flipX: e.img.flipX,
    }));
    const maps = this.getAllMaps();
    maps[this.currentMapId] = data;
    localStorage.setItem("yt_maps", JSON.stringify(maps));
    localStorage.setItem("yt_last_map", this.currentMapId);

    const objData = this.editorObjects.map(o => ({
      type: (o as any).texture.key,
      x: Math.round(o.x),
      y: Math.round(o.y),
      angle: Math.round(o.angle) % 360,
      flipX: o.flipX,
    }));
    const objMaps = this.getAllObjMaps();
    objMaps[this.currentMapId] = objData;
    localStorage.setItem("yt_map_objects", JSON.stringify(objMaps));

    const saveFn = (this as any).saveMapRequest as ((mapId: string, platforms: { type: string; x: number; y: number }[], objects: { type: string; x: number; y: number }[]) => Promise<void>) | undefined;
    if (saveFn) {
      try {
        await saveFn(this.currentMapId, data, objData);
        this.showSaveFeedback("서버 저장 완료");
      } catch {
        this.showSaveFeedback("서버 저장 실패 - 로컬에만 저장됨");
      }
    }

    this.stopMapEditor();
    this.clearEditorHighlights();
  }

  private showSaveFeedback(msg: string) {
    const existing = this.children.list.find(c => c.getData("_saveToast")) as Phaser.GameObjects.Text | undefined;
    if (existing) existing.destroy();
    const toast = this.add.text(this.cameras.main.width / 2, this.cameras.main.height - 60, msg, {
      fontSize: "18px",
      color: "#ffffff",
      fontFamily: "'Noto Sans KR', sans-serif",
      backgroundColor: "rgba(0,0,0,0.8)",
      padding: { x: 16, y: 8 },
    });
    toast.setOrigin(0.5, 0.5);
    toast.setDepth(500);
    toast.setScrollFactor(0);
    toast.setData("_saveToast", true);
    this.time.delayedCall(2500, () => { if (toast.active) toast.destroy(); });
  }

  clearAllPlatforms() {
    for (const img of this.allPlatformImages) {
      img.destroy();
    }
    for (const e of this.editorPlatforms) {
      e.rect.destroy();
    }
    for (const obj of this.editorObjects) {
      obj.destroy();
    }
    this.allPlatformImages = [];
    this.editorPlatforms = [];
    this.platformRects = [];
    this.editorObjects = [];
    (this as any)._selectedPlatform = null;
    (this as any)._selectedObject = null;

    for (const c of this.physicsColliders) {
      c.destroy();
    }
    this.physicsColliders = [];
    this.rebuildEssentialColliders();
  }

  private rebuildEssentialColliders() {
    if (!this.localPlayer) return;
    this.physicsColliders.push(this.physics.add.collider(this.localPlayer, this.leftWallRect));
    this.physicsColliders.push(this.physics.add.collider(this.localPlayer, this.rightWallRect));
    this.physicsColliders.push(this.physics.add.collider(this.localPlayer, this.bottomWallRect));
    this.physicsColliders.push(this.physics.add.collider(this.localPlayer, this.floorPlatRect));

    for (const bot of this.aiBots) {
      if (!bot.sprite.active) continue;
      this.physicsColliders.push(this.physics.add.collider(bot.sprite, this.leftWallRect));
      this.physicsColliders.push(this.physics.add.collider(bot.sprite, this.rightWallRect));
      this.physicsColliders.push(this.physics.add.collider(bot.sprite, this.bottomWallRect));
      this.physicsColliders.push(this.physics.add.collider(bot.sprite, this.floorPlatRect));
      if (this.localPlayer) {
        this.physicsColliders.push(this.physics.add.collider(this.localPlayer, bot.sprite));
      }
    }

    for (let i = 0; i < this.aiBots.length; i++) {
      for (let j = i + 1; j < this.aiBots.length; j++) {
        if (this.aiBots[i].sprite.active && this.aiBots[j].sprite.active) {
          this.physicsColliders.push(this.physics.add.collider(this.aiBots[i].sprite, this.aiBots[j].sprite));
        }
      }
    }
  }

  deleteSelectedPlatform() {
    const sel = (this as any)._selectedPlatform;
    if (!sel) return;
    const idx = this.editorPlatforms.indexOf(sel);
    if (idx >= 0) {
      this.editorPlatforms.splice(idx, 1);
      const ridx = this.platformRects.indexOf(sel.rect);
      if (ridx >= 0) this.platformRects.splice(ridx, 1);
      sel.img.destroy();
      sel.rect.destroy();
    }
    (this as any)._selectedPlatform = null;
  }

  deleteSelectedObject() {
    const sel = (this as any)._selectedObject;
    if (!sel) return;
    const idx = this.editorObjects.indexOf(sel);
    if (idx >= 0) this.editorObjects.splice(idx, 1);
    sel.destroy();
    (this as any)._selectedObject = null;
  }

  flipSelected() {
    const plat = (this as any)._selectedPlatform;
    if (plat) {
      plat.img.setFlipX(!plat.img.flipX);
    }
    const obj = (this as any)._selectedObject;
    if (obj) {
      obj.setFlipX(!obj.flipX);
    }
  }

  rotateSelected90() {
    const plat = (this as any)._selectedPlatform;
    if (plat) {
      plat.img.setAngle(plat.img.angle + 90);
    }
    const obj = (this as any)._selectedObject;
    if (obj) {
      obj.setAngle(obj.angle + 90);
    }
  }

  private getAllMaps(): Record<string, { type: string; x: number; y: number }[]> {
    try { return JSON.parse(localStorage.getItem("yt_maps") || "{}"); } catch { return {}; }
  }

  private getAllObjMaps(): Record<string, { type: string; x: number; y: number }[]> {
    try { return JSON.parse(localStorage.getItem("yt_map_objects") || "{}"); } catch { return {}; }
  }

  getSavedPlatforms(): { type: string; x: number; y: number; w: number; h: number }[] {
    const maps: Record<string, any[]> = {};
    for (const k of Object.keys(MAP_DEFAULTS)) {
      maps[k] = [...(MAP_DEFAULTS[k] || [])];
    }
    const mapIds = Object.keys(maps).filter(k => k.startsWith("map") && maps[k].length > 0);
    const lastMap = localStorage.getItem("yt_last_map");
    const history: string[] = JSON.parse(localStorage.getItem("yt_map_history") || "[]");
    const exclude = new Set(history);
    const available = mapIds.filter(k => !exclude.has(k));
    const candidates = available.length > 0 ? available : mapIds;
    const preferLast = lastMap && !exclude.has(lastMap) && mapIds.includes(lastMap);
    const mapId = preferLast ? lastMap : candidates[Math.floor(Math.random() * candidates.length)];
    history.push(mapId);
    if (history.length > 2) history.shift();
    localStorage.setItem("yt_map_history", JSON.stringify(history));
    this.loadedMapId = mapId;
    this.currentMapId = mapId;
    const selected = mapId ? maps[mapId] : [];
    return selected.map((p: any) => ({ ...p, ...(PLATFORM_SIZES[p.type] || { w: 200, h: 67 }) }));
  }

  private clearEditorHighlights() {
    for (const e of this.editorPlatforms) {
      e.rect.setFillStyle(0x000000, 0);
    }
  }

  updateAIWithZone() {
    const bounds = this.cameraZone?.getZoneBounds();
    for (const bot of this.aiBots) {
      if (bounds) {
        bot.setTarget(bounds.x, bounds.y);
      } else {
        bot.setTarget(null as any, null as any);
      }
    }
  }

  spawnPepeGuards(x: number, y: number, ownerId: string, ownerVx: number) {
    if (this.textures.exists("effect_pepe")) {
      const fx = this.add.sprite(x, y - 50, "effect_pepe");
      fx.setOrigin(0.5, 1);
      fx.setDepth(55);
      fx.play("effect_pepe_anim");
      fx.setDisplaySize(308, 348);
      fx.on("animationcomplete", () => fx.destroy());
    }

    const left = new PepeProjectile(this, x - 50, y - 30, ownerId, -1);
    const right = new PepeProjectile(this, x + 50, y - 30, ownerId, 1);
    this.projectiles.push(left, right);

    this.physics.add.overlap(left, this.leftWallRect, () => left.destroy());
    this.physics.add.overlap(right, this.rightWallRect, () => right.destroy());

    const addPusher = (pepe: PepeProjectile) => {
      if (this.localPlayer && this.localPlayer.account !== pepe.ownerId) {
        this.physics.add.collider(pepe, this.localPlayer, (_p, _pl) => {
          const p = _p as PepeProjectile;
          const pl = _pl as IcePlayer;
          const body = pl.body as Phaser.Physics.Arcade.Body;
          pl.pepePushEndTime = Date.now() + 100;
          body.velocity.x += p.getHitVelocity() * 0.25;
          body.velocity.y = -250;
        });
      }
      for (const bot of this.aiBots) {
        if (!bot.sprite.active) continue;
        this.physics.add.collider(pepe, bot.sprite, (_p, _ai) => {
          const p = _p as PepeProjectile;
          const body = (_ai as Phaser.GameObjects.Sprite).body as Phaser.Physics.Arcade.Body;
          body.velocity.x += p.getHitVelocity() * 0.25;
          body.velocity.y = -250;
        });
      }
    };

    addPusher(left);
    addPusher(right);
  }

  stunNearbyPlayers(x: number, y: number, radius: number, attackerId: string, durationMs: number, isSmash: boolean) {
    if (this.localPlayer && this.localPlayer.account !== attackerId) {
      const dx = this.localPlayer.x - x;
      const dy = this.localPlayer.y - y;
      if (Math.sqrt(dx * dx + dy * dy) <= radius) {
        this.localPlayer.stun(durationMs, isSmash);
      }
    }
    for (const [, rp] of this.remotePlayers) {
      if (rp.account === attackerId) continue;
      const dx = rp.sprite.x - x;
      const dy = rp.sprite.y - y;
      if (Math.sqrt(dx * dx + dy * dy) <= radius) {
        (this as any).remoteStunRequest?.(rp.account, durationMs);
      }
    }

    for (const bot of this.aiBots) {
      if (!bot.sprite.active) continue;
      const dx = bot.sprite.x - x;
      const dy = bot.sprite.y - y;
      if (Math.sqrt(dx * dx + dy * dy) <= radius) {
        const body = bot.sprite.body as Phaser.Physics.Arcade.Body;
        body.velocity.x = 0;
        bot.stunned = true;
        bot.stunEndTime = Date.now() + 700;
      }
    }
  }

  smashEffect(x: number, y: number, size: number) {
    if (this.textures.exists("effect_smash")) {
      const fx = this.add.sprite(x, y, "effect_smash");
      fx.setOrigin(0.5, 1);
      fx.setDepth(55);
      fx.setScale(size / 100);
      fx.play("effect_smash_anim");
      fx.on("animationcomplete", () => fx.destroy());
    }

    const ring = this.add.circle(x, y, 10, 0xff6666, 0.5);
    ring.setDepth(45);
    this.tweens.add({
      targets: ring,
      scaleX: size / 10,
      scaleY: size / 10,
      alpha: 0,
      duration: 400,
      onComplete: () => ring.destroy(),
    });

    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const px = x + Math.cos(angle) * 20;
      const py = y + Math.sin(angle) * 10;
      const spark = this.add.circle(px, py, Phaser.Math.Between(2, 4), 0xffaa00);
      spark.setDepth(45);
      this.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * size * 0.7,
        y: y + Math.sin(angle) * size * 0.3,
        alpha: 0,
        duration: 350,
        onComplete: () => spark.destroy(),
      });
    }
  }

  dashEffect(x: number, y: number, facingRight: boolean) {
    if (this.textures.exists("effect_dash")) {
      const fx = this.add.sprite(x, y, "effect_dash");
      fx.setOrigin(0.5, 0.5);
      fx.setFlipX(!facingRight);
      fx.setDepth(35);
      fx.play("effect_dash_anim");
      fx.on("animationcomplete", () => fx.destroy());
    }
  }

  knockbackAI(attackerX: number, attackerY: number, facingRight: boolean) {
    for (const bot of this.aiBots) {
      if (!bot.sprite.active) continue;
      const dx = bot.sprite.x - attackerX;
      const dy = bot.sprite.y - attackerY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 150) continue;

      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      const body = bot.sprite.body as Phaser.Physics.Arcade.Body;
      body.velocity.x += nx * 1200;
      body.velocity.y += ny * 600 - 400;
    }
  }

  addSnapshot(canvas: HTMLCanvasElement) {
    this.snapshots.push(canvas);
  }

  private getPlatformBounds(): { x: number; y: number; w: number; h: number }[] {
    return this.platformRects.map(rect => {
      const body = rect.body as Phaser.Physics.Arcade.StaticBody;
      return { x: rect.x, y: rect.y, w: body.width, h: body.height };
    });
  }

  private createScoreboard(w: number, _h: number) {
    if (this.textures.exists("ranking_board")) {
      this.scoreBG = this.add.image(w - 16, 10, this.tex("ranking_board"));
      this.scoreBG.setOrigin(1, 0);
      this.scoreBG.setDepth(150);
      this.scoreBG.setScrollFactor(0);
      this.scoreBG.setDisplaySize(window.matchMedia("(pointer: coarse)").matches ? 360 : 200, window.matchMedia("(pointer: coarse)").matches ? 288 : 160);
    }
  }

  private handlePhoto(zx: number, zy: number, zw: number, zh: number) {
    if (this.gameEnded) return;
    this.photoCount++;
    const zoneLeft = zx - zw / 2;
    const zoneTop = zy - zh / 2;

    const overlapRatio = (rx: number, ry: number, rw: number, rh: number) => {
      const ox = Math.max(0, Math.min(rx + rw, zoneLeft + zw) - Math.max(rx, zoneLeft));
      const oy = Math.max(0, Math.min(ry + rh, zoneTop + zh) - Math.max(ry, zoneTop));
      const overlapArea = ox * oy;
      const bodyArea = rw * rh;
      return bodyArea > 0 ? overlapArea / bodyArea : 0;
    };

    const getSpriteBody = (sprite: { x: number; y: number; displayWidth: number; displayHeight: number }) => {
      return {
        x: sprite.x - sprite.displayWidth / 2,
        y: sprite.y - sprite.displayHeight,
        w: sprite.displayWidth,
        h: sprite.displayHeight,
      };
    };

    const players: { account: string; x: number; y: number; dist: number; ratio: number }[] = [];

    const addPlayer = (account: string, sprite: { x: number; y: number; displayWidth: number; displayHeight: number }) => {
      const body = getSpriteBody(sprite);
      const ratio = overlapRatio(body.x, body.y, body.w, body.h);
      const dx = sprite.x - zx;
      const dy = sprite.y - zy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      players.push({ account, x: sprite.x, y: sprite.y, dist, ratio });
    };

    if (this.localPlayer) {
      addPlayer(this.myAccount, this.localPlayer);
    }
    for (const [account, rp] of this.remotePlayers) {
      addPlayer(account, rp.sprite);
    }
    for (const bot of this.aiBots) {
      if (bot.sprite.active) {
        addPlayer(bot.account, bot.sprite);
      }
    }

    let perfectAccount: string | null = null;
    let closestDist = Infinity;
    for (const p of players) {
      if (p.ratio > 0 && p.dist < closestDist) {
        closestDist = p.dist;
        perfectAccount = p.account;
      }
    }

    let maxPhotoPts = 0;
    for (const p of players) {
      let pts = 0;
      if (p.ratio >= 0.8 && p.account === perfectAccount) {
        pts = 3;
      } else if (p.ratio >= 0.5) {
        pts = 2;
      } else if (p.ratio > 0) {
        pts = 1;
      }
      if (pts > maxPhotoPts) maxPhotoPts = pts;
      if (pts > 0) {
        this.submitScore(p.account, pts);
      }
    }
    this.snapshotScores.push(maxPhotoPts);

    if (this.photoCount >= this.MAX_PHOTOS) {
      this.snapshots.pop();
      this.snapshotScores.pop();
      this.triggerLastCutSequence();
    } else {
      this.cameraZone?.scheduleNext(this.getPlatformBounds());
    }
  }

  private submitScore(account: string, points: number) {
    if (this.myAccount === account && (this as any).scoreRequest) {
      (this as any).scoreRequest(points);
    }

    const existing = this.scores.find(s => s.account === account);
    if (existing) {
      existing.score += points;
    } else {
      this.scores.push({ account, score: points, timestamp: Date.now() });
    }
    this.scores.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.timestamp - b.timestamp;
    });
    this.renderScoreboard();
  }

  private rebuildScoreboard(states: PlayerState[]) {
    const localScores = this.scores.filter(s =>
      s.account === this.myAccount || this.aiBots.some(b => b.account === s.account)
    );

    this.scores = [];
    for (const s of states) {
      if (s.account === this.myAccount) continue;
      if (!s.online) continue;
      this.scores.push({
        account: s.account,
        score: s.score || 0,
        timestamp: s.firstScoredAt || Date.now(),
      });
    }

    for (const bot of this.aiBots) {
      if (!this.scores.find(s => s.account === bot.account)) {
        this.scores.push({ account: bot.account, score: bot.score || 0, timestamp: Date.now() });
      }
    }

    for (const ls of localScores) {
      if (!this.scores.find(s => s.account === ls.account)) {
        this.scores.push(ls);
      }
    }
    this.scores.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.timestamp - b.timestamp;
    });
    this.renderScoreboard();
  }

  private renderScoreboard() {
    if (!this.scoreBG) return;

    for (const [, t] of this.scoreTexts) t.destroy();
    this.scoreTexts.clear();

    const camW = this.cameras.main.width;
    const x = camW - (window.matchMedia("(pointer: coarse)").matches ? 350 : 190);
    let y = window.matchMedia("(pointer: coarse)").matches ? 115 : 75;

    const count = Math.min(this.scores.length, 4);

    if (count === 0) {
      const noScore = this.add.text(camW - 100, y + 30, "No scores", {
        fontSize: window.matchMedia("(pointer: coarse)").matches ? "24px" : "12px",
        color: "#888888",
        fontFamily: "'Noto Sans KR', sans-serif",
      });
      noScore.setOrigin(0.5, 0);
      noScore.setDepth(155);
      noScore.setScrollFactor(0);
      this.scoreTexts.set("empty", noScore);
      return;
    }

    for (let i = 0; i < count; i++) {
      const s = this.scores[i];
      const label = this.formatName(s.account);
      const text = this.add.text(x, y, `${i + 1}. ${label}  ${s.score}${this.langKr ? "점" : "pt"}`, {
        fontSize: window.matchMedia("(pointer: coarse)").matches ? "28px" : "13px",
        color: s.account === this.myAccount ? "#00ff88" : "#ffffff",
        fontFamily: "'Noto Sans KR', sans-serif",
        stroke: "#000",
        strokeThickness: 2,
      });
      text.setOrigin(0, 0);
      text.setDepth(155);
      text.setScrollFactor(0);
      this.scoreTexts.set(s.account, text);
      y += window.matchMedia("(pointer: coarse)").matches ? 44 : 22;
    }
  }

  private createBackground(w: number, h: number) {
    const bgMap: Record<string, string> = { map2: "bg_main2", map3: "bg_main3" };
    const bgKey = bgMap[this.loadedMapId] || "bg_main";
    if (this.textures.exists(bgKey)) {
      this.backgroundTile = this.add.image(w / 2, h / 2, bgKey);
      this.backgroundTile.setOrigin(0.5, 0.5);
      this.backgroundTile.setDisplaySize(w, h);
      this.backgroundTile.setDepth(-20);
      this.backgroundTile.setScrollFactor(1);
    }
  }
  private updateBackground(mapId: string) {
    if (!this.backgroundTile) return;
    const bgMap: Record<string, string> = { map2: "bg_main2", map3: "bg_main3" };
    const bgKey = bgMap[mapId] || "bg_main";
    if (this.textures.exists(bgKey)) {
      this.backgroundTile.setTexture(bgKey);
    }
  }

  private createSnowParticles(w: number, h: number) {
    for (let i = 0; i < 40; i++) {
      const snow = this.add.circle(
        Phaser.Math.Between(0, w), Phaser.Math.Between(0, h),
        Phaser.Math.Between(1, 3), 0xffffff, Phaser.Math.FloatBetween(0.1, 0.4)
      );
      snow.setDepth(-5);
      this.tweens.add({
        targets: snow,
        y: snow.y + Phaser.Math.Between(100, 300),
        x: snow.x + Phaser.Math.Between(-30, 30),
        alpha: 0,
        duration: Phaser.Math.Between(3000, 7000),
        repeat: -1,
        delay: Phaser.Math.Between(0, 5000),
        onRepeat: () => {
          snow.x = Phaser.Math.Between(0, w);
          snow.y = Phaser.Math.Between(-50, 0);
          snow.alpha = Phaser.Math.FloatBetween(0.1, 0.4);
        },
      });
    }
  }

  private createDebugGrid(w: number, h: number) {
    const g = this.add.graphics();
    g.setDepth(200);
    g.lineStyle(1, 0x000000, 0.1);
    for (let x = 0; x <= w; x += 10) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.strokePath();
    }
    for (let y = 0; y <= h; y += 10) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.strokePath();
    }
    g.lineStyle(2, 0x000000, 0.2);
    for (let x = 0; x <= w; x += 100) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.strokePath();
    }
    for (let y = 0; y <= h; y += 100) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.strokePath();
    }
  }

  private createGround(w: number, h: number, groundTop: number) {
    const groundH = 300;
    const groundY = groundTop + groundH / 2;
    this.groundRect = this.add.rectangle(w / 2, groundY, w, groundH, 0x000000, 0);
    this.groundRect.setDepth(0);
    this.physics.add.existing(this.groundRect, true);

    for (let x = 0; x < w; x += 1920) {
      const tile = this.add.image(x + 960, groundTop, "bg_floor");
      tile.setOrigin(0.5, 0);
      tile.setDepth(1);
    }
  }

  private createPlatforms(w: number, h: number, preloaded?: { type: string; x: number; y: number; w: number; h: number }[]) {
    const saved = preloaded ?? this.getSavedPlatforms();
    let placements = saved;

    if (placements.length === 0) {
      placements = MAP_DEFAULTS["map1"].map((p: any) => ({ ...p, ...(PLATFORM_SIZES[p.type] || { w: 200, h: 67 }) }));
    }

    const isMobile = window.matchMedia("(pointer: coarse)").matches;
    for (const p of placements) {
      const py = isMobile ? p.y - 15 : p.y;
      const img = this.add.image(p.x, py, p.type);
      img.setDepth(2);
      this.allPlatformImages.push(img);
      const bodyH = p.h + 20;
      const bodyCenterY = py + (bodyH - p.h) / 2;
      const rect = this.add.rectangle(p.x, bodyCenterY, p.w, bodyH, 0x000000, 0);
      rect.setDepth(0);
      this.physics.add.existing(rect, true);
      (rect.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();
      this.platformRects.push(rect);
    }
  }

  private placeDecorations() {
    for (const img of this.sceneDecorations) {
      img.destroy();
    }
    this.sceneDecorations = [];

    const mapDecos: Record<string, { x: number; y: number; key: string }[]> = {
      map1: [],
      map2: [],
      map3: [],
    };
    const decos = mapDecos[this.loadedMapId] || [];
    for (const d of decos) {
      if (this.textures.exists(d.key)) {
        const animKey = this.ANIM_DECOS[d.key];
        if (animKey) {
          const sprite = this.add.sprite(d.x, d.y, d.key, 0);
          sprite.setOrigin(0.5, 0.5);
          sprite.setFrame(0);
          sprite.play(animKey);
          sprite.setDepth(1);
          this.sceneDecorations.push(sprite);
        } else {
          const img = this.add.image(d.x, d.y, d.key);
          img.setDepth(1);
          this.sceneDecorations.push(img);
        }
      }
    }
  }

  private loadSavedObjects() {
    if (!this.loadedMapId) return;
    let objData = this.getAllObjMaps()[this.loadedMapId] || [];
    if (objData.length === 0) {
      objData = OBJ_DEFAULTS[this.loadedMapId] || [];
    }
    const isMobile = window.matchMedia("(pointer: coarse)").matches;
    for (const o of objData) {
      if (!this.textures.exists(o.type)) continue;
      if (o.type === "deco_yeti_explosion" && isMobile) continue;
      const oy = isMobile ? o.y - 15 : o.y;
      const animKey = this.ANIM_DECOS[o.type];
      if (animKey && this.anims.exists(animKey)) {
        const sprite = this.add.sprite(o.x, oy, o.type, 0);
        sprite.setOrigin(0.5, 0.5);
        sprite.setDepth(2);
        sprite.play(animKey);
        const ds = { deco_cooking: [456,288], deco_kingflower: [428,456], deco_big_snow_pepe: [376,264], deco_blue_bg: [284,160], effect_pepe: [308,348], deco_chuchu_chair: [348,328] } as any;
        if (ds[o.type]) sprite.setDisplaySize(ds[o.type][0], ds[o.type][1]);
        if (o.angle) sprite.setAngle(o.angle);
        if (o.flipX) sprite.setFlipX(true);
        this.sceneDecorations.push(sprite);
      } else if (animKey) {
        const img = this.add.sprite(o.x, oy, o.type, 0);
        img.setOrigin(0.5, 0.5);
        img.setDepth(2);
        img.setCrop(0, 0, img.width, img.height);
        const ds = { deco_cooking: [456,288], deco_kingflower: [428,456], deco_big_snow_pepe: [376,264], deco_blue_bg: [284,160], effect_pepe: [308,348], deco_chuchu_chair: [348,328] } as any;
        if (ds[o.type]) img.setDisplaySize(ds[o.type][0], ds[o.type][1]);
        if (o.angle) img.setAngle(o.angle);
        if (o.flipX) img.setFlipX(true);
        this.sceneDecorations.push(img);
      } else {
        const img = this.add.image(o.x, oy, o.type);
        img.setDepth(2);
        if (o.angle) img.setAngle(o.angle);
        if (o.flipX) img.setFlipX(true);
        this.sceneDecorations.push(img);
      }
    }
  }

  private createWalls(w: number, h: number) {
    const wallW = 12;
    this.leftWallRect = this.add.rectangle(-wallW / 2, h / 2, wallW, h * 3, 0x000000, 0);
    this.leftWallRect.setDepth(0);
    this.physics.add.existing(this.leftWallRect, true);

    this.rightWallRect = this.add.rectangle(w + wallW / 2, h / 2, wallW, h * 3, 0x000000, 0);
    this.rightWallRect.setDepth(0);
    this.physics.add.existing(this.rightWallRect, true);

    this.bottomWallRect = this.add.rectangle(w / 2, h + wallW / 2 + 30, w, wallW, 0x000000, 0);
    this.bottomWallRect.setDepth(0);
    this.physics.add.existing(this.bottomWallRect, true);

    this.add.rectangle(0, h / 2, 3, h, 0xffffff, 0.2).setDepth(2);
    this.add.rectangle(w, h / 2, 3, h, 0xffffff, 0.2).setDepth(2);
    this.add.rectangle(w / 2, h, w, 3, 0xc8e8f8, 0.4).setDepth(2);

    const floorPlat = this.add.rectangle(w / 2, h - 10, w, 20, 0x000000, 0);
    floorPlat.setDepth(0);
    this.physics.add.existing(floorPlat, true);
    this.floorPlatRect = floorPlat;
  }

  private createMobAnimations() {
    const standFrames = (mobData as any).render_plan.filter((e: any) => e.state === "stand");
    const moveFrames = (mobData as any).render_plan.filter((e: any) => e.state === "move");
    const standTotal = standFrames.reduce((s: number, f: any) => s + (f.delay || 120), 0);

    if (!this.anims.exists("maple_mob_stand")) {
      this.anims.create({
        key: "maple_mob_stand",
        frames: standFrames.map((f: any) => ({ key: f.texture_key })),
        duration: standTotal,
        repeat: -1,
      });
    }
    if (!this.anims.exists("maple_mob_move")) {
      this.anims.create({
        key: "maple_mob_move",
        frames: moveFrames.map((f: any) => ({ key: f.texture_key })),
        frameRate: 5,
        repeat: -1,
      });
    }
  }

  setCallbacks(cbs: MainSceneCallbacks) { this.callbacks = cbs; }
  setMyAccount(account: string) { this.myAccount = account; }

  setSkin(skin: string) {
    this.pendingSkin = skin;
    if (!this.localPlayer) return;
    if (skin === "pink") this.localPlayer.setTint(0xff8888);
    else if (skin === "mint") this.localPlayer.setTint(0x88ffcc);
    else if (skin === "gold") this.localPlayer.setTint(0xffdd44);
    else this.localPlayer.clearTint();
  }

  setHat(hat: string | null) {
    this.pendingHat = hat;
  }

  setLang(langKr: boolean) {
    this.langKr = langKr;
  }

  setNickname(nickname: string) {
    this.playerNickname = nickname;
  }

  formatName(account: string): string {
    if (account === this.myAccount) return this.playerNickname || "You";
    return account.startsWith("0x") ? "P" + account.slice(2, 6) : account;
  }

  tex(key: string): string {
    return this.langKr ? key : `${key}_en`;
  }

  handleRemotePlayers(states: PlayerState[]) {
    const seen = new Set<string>();
    for (const state of states) {
      if (!state.account || state.account.length < 20) continue;
      if (state.account === this.myAccount) {
        if (state.stunned && this.localPlayer && !this.localPlayer.stunned) {
          const body = this.localPlayer.body as Phaser.Physics.Arcade.Body;
          if (state.vx && Math.abs(state.vx) > 50) {
            body.velocity.x += state.vx * 0.8;
          }
          this.localPlayer.stun(500, false);
          this.localPlayer.pepePushEndTime = Date.now() + 500;
        }
        continue;
      }
      seen.add(state.account);
      if (!state.online) {
        const rp = this.remotePlayers.get(state.account);
        if (rp) {
          rp.destroy();
          this.remotePlayers.delete(state.account);
          const existingAI = this.aiBots.find(b => b.account === state.account);
          if (!existingAI && this.aiBots.length < 3) {
            const bot = new AIBot(this, rp.sprite.x, rp.sprite.y, state.account);
            bot.score = 0;
            this.aiBots.push(bot);
          }
        }
        continue;
      }
      let remote = this.remotePlayers.get(state.account);
      if (!remote) {
        remote = new RemotePlayer(this, state.x || 400, state.y || 300, state.account);
        this.remotePlayers.set(state.account, remote);
      }
      remote.updateRemote({
        x: state.x || 0, y: state.y || 0,
        vx: state.vx || 0, vy: state.vy || 0,
        facing: state.facing || "right",
        stunned: state.stunned || false,
      });
    }
    for (const [acc, rp] of this.remotePlayers) {
      if (!seen.has(acc)) { rp.destroy(); this.remotePlayers.delete(acc); }
    }

    this.rebuildScoreboard(states);
  }

  private createTimerText() {
    const w = this.cameras.main.width;
    const isMob = window.matchMedia("(pointer: coarse)").matches;
    const s = isMob ? 1.0 : 0.67;
    const fs = isMob ? "33px" : "22px";
    const sxOff = isMob ? 25 : 0;
    const txOff = isMob ? 45 : 0;
    const shotsBg = this.add.image(120 + sxOff, 54, this.tex("hud_shots"));
    shotsBg.setOrigin(0.5, 0);
    shotsBg.setScale(s);
    shotsBg.setDepth(158);
    shotsBg.setScrollFactor(0);

    const timerBg = this.add.image(120 + 182 * s + 70 + txOff, 54, this.tex("hud_timer"));
    timerBg.setOrigin(0.5, 0);
    timerBg.setScale(s);
    timerBg.setDepth(158);
    timerBg.setScrollFactor(0);

    const shotsX = 120 + (isMob ? 75 : 30);
    this.shotsText = this.add.text(shotsX, isMob ? 90 : 80, `${this.MAX_PHOTOS}`, {
      fontSize: fs,
      color: "#ffffff",
      fontFamily: "'Noto Sans KR', sans-serif",
    });
    this.shotsText.setOrigin(0.5, 0);
    this.shotsText.setDepth(161);
    this.shotsText.setScrollFactor(0);

    this.timerText = this.add.text(120 + 182 * s + 20 + (isMob ? 143 : 67), isMob ? 90 : 80, "-", {
      fontSize: fs,
      color: "#ffffff",
      fontFamily: "'Noto Sans KR', sans-serif",
    });
    this.timerText.setOrigin(0.5, 0);
    this.timerText.setDepth(161);
    this.timerText.setScrollFactor(0);
  }

  private checkGameEnd() {
    // Game ends only via last cut sequence after 10 photos
    if (!this.gameStarted || this.gameEnded || this.endingSequence) return;
    const elapsed = this.time.now - this.gameStartTime;
    if (elapsed >= this.GAME_TIME_MS && !this.endingSequence) {
      this.triggerLastCutSequence();
    }
  }

  private triggerLastCutSequence() {
    if (this.endingSequence) return;
    this.endingSequence = true;

    const bounds = this.getPlatformBounds();
    if (bounds.length === 0) return;
    const plat = bounds[Phaser.Math.Between(0, bounds.length - 1)];
    const LAST_ZW = 576;
    const LAST_ZH = 324;
    let zx = Phaser.Math.Between(
      Math.ceil(plat.x - plat.w / 2 + LAST_ZW / 2),
      Math.floor(plat.x + plat.w / 2 - LAST_ZW / 2)
    );
    let zy = plat.y - plat.h / 2 - LAST_ZH / 2;

    for (let safety = 0; safety < 10; safety++) {
      const zLeft = zx - LAST_ZW / 2;
      const zRight = zx + LAST_ZW / 2;
      const zTop = zy - LAST_ZH / 2;
      let highestOverlapY = -Infinity;
      for (const p of bounds) {
        if (p.x === plat.x && p.y === plat.y) continue;
        const pTop = p.y - p.h / 2;
        const pLeft = p.x - p.w / 2;
        const pRight = p.x + p.w / 2;
        if (zRight > pLeft && zLeft < pRight && zy + LAST_ZH / 2 > pTop && zTop < p.y + p.h / 2) {
          if (pTop > highestOverlapY) highestOverlapY = pTop;
        }
      }
      if (highestOverlapY === -Infinity) break;
      zy = highestOverlapY - LAST_ZH / 2 - 10;
    }
    zy = Math.max(zy, LAST_ZH / 2);

    this.lastZoneX = zx;
    this.lastZoneY = zy;

    const cz = this.cameraZone as any;
    if (cz) {
      cz.zoneX = zx;
      cz.zoneY = zy;
    }
    this.cameraZone?.showGuideArrows?.();
    this.cameraZone?.cancelScheduled();

    const zoneLabel = this.add.image(zx, zy - LAST_ZH / 2 - 14, this.tex("ui_last_shot"));
    zoneLabel.setOrigin(0.5, 1);
    zoneLabel.setDepth(65);
    zoneLabel.setDisplaySize(330, 131);

    const lastShotCdText = this.add.text(zx, zy + LAST_ZH / 2 + 30, "10", {
      fontSize: "40px",
      color: "#ff4444",
      fontFamily: "'Noto Sans KR', sans-serif",
      stroke: "#000",
      strokeThickness: 4,
    });
    lastShotCdText.setOrigin(0.5, 0.5);
    lastShotCdText.setDepth(65);

    const frameLast = this.add.image(zx, zy, "frame_lastshot");
    frameLast.setOrigin(0.5, 0.5);
    frameLast.setDisplaySize(LAST_ZW + 20, LAST_ZH + 20);
    frameLast.setDepth(62);
    frameLast.setAlpha(0.6);
    this.tweens.add({
      targets: frameLast,
      alpha: 0.1,
      duration: 500,
      yoyo: true,
      repeat: -1,
    });

    let countdown = 10;
    this.lastShotCountdown = 10;
    let captured = false;
    const countdownEvent = this.time.addEvent({
      delay: 1000, repeat: 9,
      callback: () => {
        countdown--;
        this.lastShotCountdown = countdown;
        lastShotCdText.setText(String(countdown));
        if (countdown <= 0 && !captured) {
          captured = true;
          this.lastShotCountdown = 0;
          zoneLabel.destroy();
          lastShotCdText.destroy();
          frameLast.destroy();
          if (blinkTween) blinkTween.stop();

          const flash = this.add.rectangle(width / 2, height / 2, width, height, 0xffffff, 0.8);
          flash.setDepth(250);
          flash.setScrollFactor(0);
          this.tweens.add({
            targets: flash,
            alpha: 0,
            duration: 300,
            onComplete: () => flash.destroy(),
          });

          if (this.photoCount < this.MAX_PHOTOS) this.photoCount++;
          this.time.delayedCall(200, () => {
            frameLast.setVisible(false);
            zoneLabel.setVisible(false);
            this.time.delayedCall(50, () => {
              this.captureFinalSnapshot();
              this.playSfx(Assets.tiles.sfx_camera.url);
              this.playSfx(Assets.tiles.sfx_lastshot.url, 1.5);
              frameLast.setVisible(true);
              this.scoreLastPhoto();
              this.time.delayedCall(800, () => this.showResult());
            });
          });
        }
      },
    });

    const blinkTween = this.tweens.add({
      targets: [zoneLabel],
      alpha: 0.2, duration: 300, yoyo: true, repeat: -1,
    });

    const { width, height } = this.cameras.main;

    const bigText = this.add.image(width / 2, height / 2, this.tex("ui_last_shot"));
    bigText.setOrigin(0.5, 0.5);
    bigText.setDepth(260);
    bigText.setScrollFactor(0);
    bigText.setDisplaySize(600, 239);
    bigText.setScale(0.5);
    bigText.setAlpha(0);

    this.tweens.add({
      targets: bigText,
      alpha: 1,
      scaleX: 1.5,
      scaleY: 1.5,
      duration: 600,
      ease: "Back.easeOut",
      onComplete: () => {
        this.tweens.add({
          targets: bigText,
          alpha: 0,
          scaleX: 2,
          scaleY: 2,
          duration: 800,
          delay: 600,
          onComplete: () => bigText.destroy(),
        });
      },
    });

  }

  private getFinalResults(): { wins: number; points: number } {
    const sorted = [...this.scores].sort((a, b) => b.score - a.score);
    const myScore = this.scores.find(s => s.account === this.myAccount);
    let wins = 0;
    if (sorted.length > 0 && sorted[0].account === this.myAccount) wins = 1;
    return { wins, points: myScore?.score || 0 };
  }

  private captureFinalSnapshot() {
    const ZW = 576;
    const ZH = 324;
    const cam = this.cameras.main;
    const savedScrollX = cam.scrollX;
    const savedScrollY = cam.scrollY;
    const player = this.localPlayer;

    const flashEl = document.createElement("div");
    flashEl.style.cssText = "position:absolute;inset:0;background:#fff;z-index:9999;pointer-events:none";
    this.game.canvas.parentElement?.appendChild(flashEl);

    cam.stopFollow();
    cam.setScroll(
      Math.max(0, this.lastZoneX - cam.width / 2),
      Math.max(0, this.lastZoneY - cam.height / 2)
    );

    this.game.events.once('postrender', () => {
      requestAnimationFrame(() => {
        flashEl.remove();

        const zScreenX = Math.round(this.lastZoneX - cam.scrollX);
        const zScreenY = Math.round(this.lastZoneY - cam.scrollY);
        const capX = Math.max(0, Math.round(zScreenX - ZW / 2));
        const capY = Math.max(0, Math.round(zScreenY - ZH / 2));

        const gameCanvas = this.game.canvas as HTMLCanvasElement;

        const offCanvas = document.createElement("canvas");
        offCanvas.width = ZW;
        offCanvas.height = ZH;
        const ctx = offCanvas.getContext("2d")!;
        try { ctx.drawImage(gameCanvas, capX, capY, ZW, ZH, 0, 0, ZW, ZH); } catch {}

        cam.setScroll(savedScrollX, savedScrollY);
        if (player?.active) {
          cam.startFollow(player, true, 0.1, 0.1);
        }

        this.snapshots.push(offCanvas);
        this.snapshotScores.push(0);
        this.showPolaroidPreview();
      });
    });
  }

  private showPolaroidPreview() {
    const cam = this.cameras.main;
    const lastIdx = this.snapshots.length - 1;
    if (lastIdx < 0) return;
    const canvas = this.snapshots[lastIdx];

    const key = "polaroid_" + Date.now();
    try { this.textures.addImage(key, canvas); } catch { return; }

    const framePad = 10;
    const w = 320 * 0.6;
    const h = 180 * 0.6;
    const polaroid = this.add.container(0, 0);
    polaroid.setDepth(190);
    polaroid.setScrollFactor(0);

    const bg = this.add.rectangle(0, 0, w + framePad * 2, h + framePad * 2 + 20, 0xffffff, 0.85);
    bg.setStrokeStyle(2, 0xff4444);
    polaroid.add(bg);

    const img = this.add.image(0, -10, key);
    img.setDisplaySize(w, h);
    polaroid.add(img);

    const bgW = w + framePad * 2;
    const bgH = h + framePad * 2 + 20;
    const scale = 1.8;
    const angleRad = 5 * Math.PI / 180;
    const visW = (bgW * Math.cos(angleRad) + bgH * Math.sin(angleRad)) * scale;
    const visH = (bgW * Math.sin(angleRad) + bgH * Math.cos(angleRad)) * scale;
    const screenX = this.lastZoneX - cam.scrollX;
    const screenY = this.lastZoneY - cam.scrollY;
    const destX = Phaser.Math.Clamp(screenX, visW / 2, cam.width - visW / 2);
    const destY = Phaser.Math.Clamp(screenY - 324 / 2 - 40, visH / 2, cam.height - visH / 2);

    polaroid.setPosition(destX + 40, destY + 20);
    polaroid.setScale(0.3);
    polaroid.setAlpha(0);
    polaroid.setAngle(15);

    this.tweens.add({
      targets: polaroid,
      x: destX, y: destY,
      scaleX: 1.8, scaleY: 1.8,
      alpha: 1, angle: -5,
      duration: 400,
      ease: "Back.easeOut",
    });
  }

  private scoreLastPhoto() {
    const players: { account: string; x: number; y: number; dist: number; ratio: number }[] = [];

    const addPlayer = (account: string, sprite: { x: number; y: number; displayWidth: number; displayHeight: number }) => {
      const dx = sprite.x - this.lastZoneX;
      const dy = sprite.y - this.lastZoneY;
      players.push({ account, x: sprite.x, y: sprite.y, dist: Math.sqrt(dx * dx + dy * dy), ratio: 1 });
    };

    if (this.localPlayer) addPlayer(this.myAccount, this.localPlayer);
    for (const [account, rp] of this.remotePlayers) addPlayer(account, rp.sprite);
    for (const bot of this.aiBots) {
      if (bot.sprite.active) addPlayer(bot.account, bot.sprite);
    }

    let maxPhotoPts = 0;
    for (const p of players) {
      const pts = 2;
      if (pts > maxPhotoPts) maxPhotoPts = pts;
      this.submitScore(p.account, pts);
    }
    this.snapshotScores.push(maxPhotoPts);
  }

  private showResult() {
    if (this.gameEnded) return;
    this.gameEnded = true;

    while (this.snapshots.length < this.MAX_PHOTOS) {
      const c = document.createElement("canvas");
      c.width = 384;
      c.height = 216;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#2a4a6a";
      ctx.fillRect(0, 0, 384, 216);
      this.snapshots.push(c);
      this.snapshotScores.push(0);
    }

    this.playSfx(Assets.tiles.sfx_fanfare.url, 0.3);

    this.input.topOnly = false;

    this.physics.pause();
    const results = this.getFinalResults();
    (this as any).onGameEnded?.(results);
    if (this.localPlayer) {
      (this.localPlayer.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
      (this.localPlayer.body as Phaser.Physics.Arcade.Body).setAcceleration(0, 0);
    }

    this.time.delayedCall(600, () => {
      const vw = this.cameras.main.width;
      const vh = this.cameras.main.height;
      const w = 1920;
      const h = 1080;
      const sx = vw / w;
      const sy = vh / h;

      const resultBg = this.add.image(vw / 2, vh / 2, "bg_result");
      resultBg.setDisplaySize(vw, vh);
      resultBg.setDepth(300);
      resultBg.setScrollFactor(0);

      const resultsTitle = this.add.image((this.langKr ? 1383 : 1388) * sx, 170 * sy, this.tex("txt_results"));
      resultsTitle.setOrigin(0.5, 0.5);
      resultsTitle.setDepth(320);
      resultsTitle.setScrollFactor(0);
      resultsTitle.setDisplaySize(this.langKr ? 240 * sx : 240 * sx, this.langKr ? 76 * sy : 66 * sy);

      const bestShotText = this.add.image(vw / 2 - (this.langKr ? 125 : 140) * sx, 750 * sy, this.tex("txt_best_shot"));
      bestShotText.setOrigin(0.5, 0.5);
      bestShotText.setDepth(320);
      bestShotText.setScrollFactor(0);
      bestShotText.setDisplaySize(this.langKr ? 200 * sx : 260 * sx, this.langKr ? 17 * sy : 19 * sy);

      const exitBtn = this.add.image(1388 * sx, 992 * sy, this.tex("btn_result_exit"));
      exitBtn.setDisplaySize(220 * sx, 115 * sy);
      exitBtn.setDepth(320);
      exitBtn.setScrollFactor(0);
      exitBtn.setInteractive({ useHandCursor: true });
      exitBtn.on("pointerdown", () => {
        this.playSfx(Assets.tiles.sfx_click.url);
        (this as any).onExitGame?.();
      });
      exitBtn.on("pointerover", () => this.tweens.add({ targets: exitBtn, scaleX: 1.1, scaleY: 1.1, duration: 150 }));
      exitBtn.on("pointerout", () => this.tweens.add({ targets: exitBtn, scaleX: 1, scaleY: 1, duration: 150 }));

      const sorted = [...this.scores].sort((a, b) => b.score - a.score);
      const rankY = [304, 425, 552, 673];
      for (let r = 0; r < Math.min(sorted.length, 4); r++) {
        const s = sorted[r];
        const yPos = rankY[r] * sy;
        const yetiX = 1255 * sx;

        const yeti = this.add.sprite(yetiX, yPos, "player_yeti_stand", 0);
        yeti.setOrigin(0.5, 0.5);
        yeti.setScale(0.65 * sx);
        yeti.setDepth(500);
        yeti.setScrollFactor(0);

        if (s.account === this.myAccount && this.pendingSkin) {
          if (this.pendingSkin === "pink") yeti.setTint(0xff8888);
          else if (this.pendingSkin === "mint") yeti.setTint(0x88ffcc);
          else if (this.pendingSkin === "gold") yeti.setTint(0xffdd44);
        }

        if (s.account === this.myAccount && this.pendingHat) {
          const hatKey = this.pendingHat === "sprout" ? "icon_sprout" : "icon_sunglasses";
          const hatImg = this.add.image(yetiX + 5 * sx, yPos - 36 * sy, hatKey);
          hatImg.setOrigin(0.5, 0.5);
          hatImg.setDepth(311);
          hatImg.setScrollFactor(0);
          hatImg.setDisplaySize(24 * sx, 20 * sy);
        }

        const label = this.formatName(s.account);
        const nameText = this.add.text(1383 * sx, yPos, `${label}  ${s.score}${this.langKr ? "점" : "pt"}`, {
          fontSize: `${Math.round(25 * sx)}px`, color: "#ffffff", fontFamily: "'Noto Sans KR', sans-serif",
          stroke: "#000000", strokeThickness: 2,
        });
        nameText.setOrigin(0.5, 0.5);
        nameText.setDepth(500);
        nameText.setScrollFactor(0);
      }

      const myScore = sorted.find(s => s.account === this.myAccount)?.score || 0;
      const results = this.getFinalResults();
      const crownText = this.add.text(1272 * sx, 875 * sy, results.wins > 0 ? `${results.wins}` : "-", {
        fontSize: `${Math.round(24 * sx)}px`, color: "#1a2a40", fontFamily: "'Noto Sans KR', sans-serif",
      });
      crownText.setOrigin(0.5, 0.5);
             crownText.setDepth(500);
      crownText.setScrollFactor(0);

      const photoText2 = this.add.text(1492 * sx, 875 * sy, myScore > 0 ? `${myScore}` : "-", {
        fontSize: `${Math.round(24 * sx)}px`, color: "#1a2a40", fontFamily: "'Noto Sans KR', sans-serif",
      });
      photoText2.setOrigin(0.5, 0.5);
       photoText2.setDepth(500);
      photoText2.setScrollFactor(0);

      const thumbPositions = [
        { x: 295, y: 829 }, { x: 434, y: 829 }, { x: 582, y: 829 }, { x: 741, y: 829 }, { x: 897, y: 829 },
        { x: 295, y: 950 }, { x: 434, y: 950 }, { x: 582, y: 950 }, { x: 741, y: 950 }, { x: 897, y: 950 },
      ];
      const snapW = 120;
      const snapH = 67;

      let previewImg: Phaser.GameObjects.Image | null = null;
      let selectedSnapIdx = -1;
      const outlineRefs: Phaser.GameObjects.Rectangle[] = [];
      const snapRefs: Phaser.GameObjects.Image[] = [];
      let saveBtnRef: Phaser.GameObjects.Image | null = null;
      const previewX = 567 * sx;
      const previewY = 367 * sy;
      const previewW = 640 * sx;
      const previewH = 360 * sy;

      for (let i = 0; i < this.MAX_PHOTOS; i++) {
        const pos = thumbPositions[i];
        if (!pos) continue;
        const gx = pos.x * sx;
        const gy = pos.y * sy;

        if (i < this.snapshots.length) {
          const key = "snap_" + i;
          if (this.textures.exists(key)) this.textures.remove(key);
          try { this.textures.addImage(key, this.snapshots[i]); } catch { continue; }
          const isPerfect = this.snapshotScores[i] >= 3;
          const outline = this.add.rectangle(gx, gy, snapW * sx + 6, snapH * sy + 6, isPerfect ? 0xffd700 : 0xffffff, 1);
          if (isPerfect) outline.setStrokeStyle(2, 0xffd700, 1);
          outline.setOrigin(0.5, 0.5);
          outline.setDepth(309);
          outline.setScrollFactor(0);
          const snap = this.add.image(gx, gy, key);
          snap.setDisplaySize(snapW * sx, snapH * sy);
          snap.setOrigin(0.5, 0.5);
          snap.setScrollFactor(0);
          snap.setDepth(310);
          snap.setInteractive({ useHandCursor: true });
          outlineRefs[i] = outline;
          snapRefs[i] = snap;
          const snapIdx = i;
          const outlineRef = outline;
          snap.on("pointerdown", () => {
            this.playSfx(Assets.tiles.sfx_tap.url);
            selectedSnapIdx = snapIdx;
            if (saveBtnRef) saveBtnRef.setTexture(checkAlreadySaved(snapIdx) ? this.tex("btn_saved") : this.tex("btn_save"));
            if (previewImg) { previewImg.destroy(); previewImg = null; }
            const pKey = "snap_prev";
            if (this.textures.exists(pKey)) this.textures.remove(pKey);
            try { this.textures.addImage(pKey, this.snapshots[snapIdx]); } catch { return; }
            previewImg = this.add.image(previewX, previewY, pKey);
            previewImg.setOrigin(0.5, 0.5);
            previewImg.setDisplaySize(previewW, previewH);
            previewImg.setScrollFactor(0);
            previewImg.setDepth(315);
            previewImg.setInteractive({ useHandCursor: true });
            previewImg.on("pointerdown", () => {
              this.playSfx(Assets.tiles.sfx_click.url);
              const saved = JSON.parse(localStorage.getItem("yt_album") || "[]");
              const dataUrl = this.snapshots[snapIdx].toDataURL("image/jpeg", 0.5);
              const existing = saved.findIndex((s: any) => s.dataUrl === dataUrl);
              if (existing >= 0) {
                saved.splice(existing, 1);
                outlineRef.setFillStyle(0xffffff, 1);
              } else {
            saved.push({ dataUrl, date: Date.now(), score: this.snapshotScores[snapIdx] || 0 });
                if (saved.length > 50) saved.shift();
                outlineRef.setFillStyle(0x00ff00, 1);
              }
              localStorage.setItem("yt_album", JSON.stringify(saved));
            });
          });
        } else {
          const blank = this.add.rectangle(gx, gy, snapW * sx, snapH * sy, 0x334455, 0.5);
          blank.setOrigin(0.5, 0.5);
          blank.setDepth(310);
          blank.setScrollFactor(0);
        }
      }

      if (this.snapshots.length > 0) {
        selectedSnapIdx = 0;
        const pKey = "snap_prev";
        if (this.textures.exists(pKey)) this.textures.remove(pKey);
        try { this.textures.addImage(pKey, this.snapshots[0]); } catch {}
        previewImg = this.add.image(previewX, previewY, pKey);
        previewImg.setOrigin(0.5, 0.5);
        previewImg.setDisplaySize(previewW, previewH);
        previewImg.setScrollFactor(0);
        previewImg.setDepth(315);
      }

      const saveBtn = this.add.image(573 * sx, 610 * sy, this.tex("btn_save"));
      saveBtnRef = saveBtn;
      saveBtn.setOrigin(0.5, 0.5);
      if (window.matchMedia("(pointer: coarse)").matches) saveBtn.setDisplaySize(317, 73);
      saveBtn.setDepth(320);
      saveBtn.setScrollFactor(0);
      saveBtn.setInteractive({ useHandCursor: true });
      const checkAlreadySaved = (idx: number) => {
        if (idx < 0 || idx >= this.snapshots.length) return false;
        const saved = JSON.parse(localStorage.getItem("yt_album") || "[]");
        const dataUrl = this.snapshots[idx].toDataURL("image/jpeg", 0.5);
        return saved.some((s: any) => s.dataUrl === dataUrl);
      };
      if (checkAlreadySaved(0)) saveBtn.setTexture(this.tex("btn_saved"));
      let saveDebounce = 0;
      saveBtn.on("pointerdown", () => {
        if (Date.now() - saveDebounce < 800) return;
        saveDebounce = Date.now();
        if (checkAlreadySaved(selectedSnapIdx)) return;
        this.playSfx(Assets.tiles.sfx_camera.url);
        if (previewImg && selectedSnapIdx >= 0 && selectedSnapIdx < this.snapshots.length) {
          const saved = JSON.parse(localStorage.getItem("yt_album") || "[]");
          const dataUrl = this.snapshots[selectedSnapIdx].toDataURL("image/jpeg", 0.5);
          const existing = saved.findIndex((s: any) => s.dataUrl === dataUrl);
          if (existing < 0) {
            saved.push({ dataUrl, date: Date.now() });
            if (saved.length > 50) saved.shift();
            localStorage.setItem("yt_album", JSON.stringify(saved));
            saveBtn.setTexture(this.tex("btn_saved"));
          }
        }
      });
    });
  }

  private startCountdown() {
    this.beginCountdownSteps();
  }

  private beginCountdownSteps() {
    (window as any).__stopBgm?.();
    this.scores = [];
    this.snapshotScores = [];
    this.snapshots = [];

    for (const bot of this.aiBots) {
      bot.score = 0;
    }
    if (!this.scores.find(s => s.account === this.myAccount)) {
      this.scores.push({ account: this.myAccount, score: 0, timestamp: Date.now() });
    }
    for (const bot of this.aiBots) {
      if (!this.scores.find(s => s.account === bot.account)) {
        this.scores.push({ account: bot.account, score: 0, timestamp: Date.now() });
      }
    }
    this.renderScoreboard();

    for (const bot of this.aiBots) {
      bot.nameLabel.setVisible(false);
    }
    for (const [, rp] of this.remotePlayers) {
      rp.nameLabel.setVisible(false);
    }

    this.playSfx(Assets.tiles.sfx_camera.url);
    this.playSfx(Assets.tiles.sfx_impact.url);
    this.tweens.killTweensOf(this.countdownText);
    this.countdownText?.destroy();
    this.countdownText = null;

    const { width, height } = this.cameras.main;
    const texKeys = ["countdown_3", "countdown_2", "countdown_1", this.tex("ui_look_here")];

    this.countdownText = this.add.image(width / 2, height / 2, texKeys[0]);
    this.countdownText.setOrigin(0.5, 0.5);
    this.countdownText.setScale(0.13);
    this.countdownText.setDepth(250);
    this.countdownText.setScrollFactor(0);
    this.countdownText.setAlpha(0);
    this.countdownText.setVisible(false);

    let countdownBgFx: Phaser.GameObjects.Sprite | null = null;
    let lookHereBgFx: Phaser.GameObjects.Sprite | null = null;
    if (this.textures.exists("effect_countdown_bg")) {
      countdownBgFx = this.add.sprite(width / 2, height / 2, "effect_countdown_bg");
      countdownBgFx.setOrigin(0.5, 0.5);
      countdownBgFx.setDepth(245);
      countdownBgFx.setScrollFactor(0);
      countdownBgFx.setAlpha(0);
      countdownBgFx.setDisplaySize(this.loadedMapId === "map2" ? 200 : this.loadedMapId === "map3" ? 300 : 400, this.loadedMapId === "map2" ? 200 : this.loadedMapId === "map3" ? 300 : 400);
    }
    if (this.textures.exists("effect_look_here_bg")) {
      lookHereBgFx = this.add.sprite(width / 2, height / 2, "effect_look_here_bg");
      lookHereBgFx.setOrigin(0.5, 0.5);
      lookHereBgFx.setDepth(245);
      lookHereBgFx.setScrollFactor(0);
      lookHereBgFx.setAlpha(0);
      lookHereBgFx.setAngle(90);
      lookHereBgFx.setDisplaySize(400, 370);
    }

    let stepLocked = false;
    const showStep = (index: number) => {
      if (stepLocked || index >= texKeys.length || !this.countdownText || !this.countdownText.active) return;
      stepLocked = true;
      const isLookHere = index === texKeys.length - 1;
      this.countdownText.setVisible(true);
      this.countdownText.setTexture(texKeys[index]);
      this.playSfx(Assets.tiles.sfx_race_count.url);
      if (isLookHere) { this.playSfx(Assets.tiles.sfx_camera.url); this.playSfx(Assets.tiles.sfx_lookhere.url); }
      this.countdownText.setAlpha(0);
      this.countdownText.setScale(1);
      if (isLookHere) {
        countdownBgFx?.setAlpha(0);
        if (lookHereBgFx) {
          lookHereBgFx.setVisible(false);
        }
      } else {
        lookHereBgFx?.setAlpha(0);
        if (countdownBgFx) {
          countdownBgFx.setAlpha(1);
          countdownBgFx.setScale(0.3);
          countdownBgFx.setVisible(true);
          countdownBgFx.play("effect_countdown_bg_anim");
          this.tweens.add({
            targets: countdownBgFx,
            scale: 1.5,
            alpha: 0,
            duration: 1000,
            ease: "Sine.easeOut",
            onComplete: () => countdownBgFx.setVisible(false),
          });
        }
      }
      this.tweens.add({
        targets: this.countdownText,
        alpha: 1,
        scale: 1,
        duration: 300,
        ease: "Sine.easeOut",
        onComplete: () => {
          if (index < texKeys.length - 1) {
            if (!this.countdownText?.active) return;
            const fadeTargets: any[] = [this.countdownText];
            if (isLookHere && lookHereBgFx) fadeTargets.push(lookHereBgFx);
            if (!isLookHere && countdownBgFx) fadeTargets.push(countdownBgFx);
            this.tweens.add({
              targets: fadeTargets,
              alpha: 0,
              scale: 0.5,
              duration: 300,
              delay: 400,
              onComplete: () => { stepLocked = false; showStep(index + 1); },
            });
          } else {
            if (!this.countdownText?.active) return;
            const fadeTargets: any[] = [this.countdownText];
            if (lookHereBgFx) fadeTargets.push(lookHereBgFx);
            if (countdownBgFx) fadeTargets.push(countdownBgFx);
            this.tweens.add({
              targets: fadeTargets,
              alpha: 0,
              scale: 0.3,
              duration: 400,
              delay: 500,
              onComplete: () => {
                countdownBgFx?.destroy();
                lookHereBgFx?.destroy();
                this.countdownText?.destroy();
                this.countdownText = null;
                this.gameStarted = true;
                this.gameStartTime = this.time.now;
                for (const bot of this.aiBots) {
                  bot.nameLabel.setVisible(true);
                }
                for (const [, rp] of this.remotePlayers) {
                  rp.nameLabel.setVisible(true);
                }
                this.alarmPlayed = false;
                if (this.textures.exists("effect_snow") && this.loadedMapId !== "map2") {
                  const SEW_DURATION = 5000;
                  const playSnow = () => {
                    const vw = this.cameras.main.width;
                    const vh = this.cameras.main.height;
                    if (window.matchMedia("(pointer: coarse)").matches) {
                      for (let i = 0; i < 30; i++) {
                        const s = this.add.circle(Phaser.Math.Between(0, vw), Phaser.Math.Between(-vh, 0), Phaser.Math.Between(1, 3), 0xffffff, Phaser.Math.FloatBetween(0.1, 0.4));
                        s.setScrollFactor(0);
                        s.setDepth(199);
                        this.tweens.add({
                          targets: s, y: vh + 20, x: s.x + Phaser.Math.Between(-30, 30),
                          duration: Phaser.Math.Between(4000, 7000), repeat: -1,
                          onRepeat: () => { s.x = Phaser.Math.Between(0, vw); s.y = Phaser.Math.Between(-50, 0); },
                        });
                      }
                    } else {
                      const snow = this.add.sprite(vw / 2, vh / 2, "effect_snow");
                      snow.setOrigin(0.5, 0.5);
                      snow.setDisplaySize(vw, vh);
                      snow.setDepth(200);
                      snow.setScrollFactor(0);
                      snow.play({ key: "effect_snow_anim", repeat: -1 });
                      snow.alpha = 1;
                      this.tweens.add({
                        targets: snow,
                        alpha: 0,
                        duration: 4000,
                        ease: "Linear",
                        onComplete: () => {
                          this.tweens.add({
                            targets: snow,
                            alpha: 1,
                            duration: 1000,
                            ease: "Linear",
                            onComplete: () => {
                              this.tweens.add({
                                targets: snow,
                                alpha: 0,
                                duration: 200,
                                onComplete: () => snow.destroy(),
                              });
                            },
                          });
                        },
                      });
                    }
                  };
                  playSnow();
                  this.time.addEvent({ delay: SEW_DURATION, repeat: -1, callback: playSnow });
                }
                (window as any).__playBgm?.();
                this.createTimerText();
                for (const bot of this.aiBots) {
                  this.scores.push({ account: bot.account, score: 0, timestamp: Date.now() });
                }
                this.scores.push({ account: this.myAccount, score: 0, timestamp: Date.now() });
                this.renderScoreboard();
       this.cameraZone?.scheduleNext(this.getPlatformBounds());
        },
      });
          }
        },
      });
    };

    this.time.delayedCall(300, () => showStep(0));
  }

  update(_time: number, delta: number) {
    if (!this.localPlayer || !this.localPlayer.body) return;

    if (this.mapEditMode) {
      const cam = this.cameras.main;
      const pointer = this.input.activePointer;
      const edgeSize = 40;
      const scrollSpeed = 8;
      if (pointer.x < edgeSize) {
        cam.scrollX -= scrollSpeed / cam.zoom;
      } else if (pointer.x > cam.width - edgeSize) {
        cam.scrollX += scrollSpeed / cam.zoom;
      }
      cam.scrollX = Phaser.Math.Clamp(cam.scrollX, 0, this.physics.world.bounds.width - cam.width / cam.zoom);

      const vi = window.__gameInput;
      if (vi && (vi.dirX !== 0 || vi.jumpPressed || vi.skill1Pressed || vi.skill2Pressed || vi.skill3Pressed || vi.downHeld)) {
        this.localPlayer.handleVirtualInput(vi.dirX, vi.jumpPressed, false, false, false, vi.downHeld, delta);
        vi.jumpPressed = false;
        vi.skill1Pressed = false;
        vi.skill2Pressed = false;
        vi.skill3Pressed = false;
      } else {
        this.localPlayer.handleInput(this.cursors, this.wasd, { q: undefined as any, w: undefined as any, e: undefined as any }, delta);
      }
      this.localPlayer.updateLabel();
      return;
    }

    if (!this.gameStarted || this.gameEnded) {
      this.localPlayer.updateLabel();
      return;
    }

    for (const bot of this.aiBots) {
      if (!bot.sprite.active) continue;
      const dx = this.localPlayer.x - bot.sprite.x;
      const dy = this.localPlayer.y - bot.sprite.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const minDist = 70;
      if (dist < minDist && dist > 0) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = minDist - dist;
        this.localPlayer.x += nx * overlap * 0.5;
        bot.sprite.x -= nx * overlap * 0.5;
        (this.localPlayer.body as Phaser.Physics.Arcade.Body).velocity.x += nx * overlap * 3;
        (this.localPlayer.body as Phaser.Physics.Arcade.Body).velocity.y -= overlap * 2;
        (bot.sprite.body as Phaser.Physics.Arcade.Body).velocity.x -= nx * overlap * 3;
        (bot.sprite.body as Phaser.Physics.Arcade.Body).velocity.y -= overlap * 2;
      }
    }

    for (let i = 0; i < this.aiBots.length; i++) {
      for (let j = i + 1; j < this.aiBots.length; j++) {
        const a = this.aiBots[i].sprite;
        const b = this.aiBots[j].sprite;
        if (!a.active || !b.active) continue;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const minDist = 70;
        if (dist < minDist && dist > 0) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;
          a.x += nx * overlap * 0.5;
          b.x -= nx * overlap * 0.5;
          (a.body as Phaser.Physics.Arcade.Body).velocity.x += nx * overlap * 3;
          (a.body as Phaser.Physics.Arcade.Body).velocity.y -= overlap * 2;
          (b.body as Phaser.Physics.Arcade.Body).velocity.x -= nx * overlap * 3;
          (b.body as Phaser.Physics.Arcade.Body).velocity.y -= overlap * 2;
        }
      }
    }

    if (this.pendingHat && this.localPlayer) {
      if (!this.hatIcon) {
        const hatKey = this.pendingHat === "sprout" ? "icon_sprout" : "icon_sunglasses";
        this.hatIcon = this.add.image(0, 0, hatKey);
        this.hatIcon.setOrigin(0.5, 1);
        this.hatIcon.setDepth(55);
        this.hatIcon.setDisplaySize(30, 25);
      }
      if (this.hatIcon) {
        this.hatIcon.x = this.localPlayer.x;
        this.hatIcon.y = this.localPlayer.y - 50 - this.localPlayer.displayHeight * 0.5;
      }
    } else if (this.hatIcon) {
      this.hatIcon.destroy();
      this.hatIcon = null;
    }

    const vi = window.__gameInput;

    if (vi && (vi.dirX !== 0 || vi.jumpPressed || vi.skill1Pressed || vi.skill2Pressed || vi.skill3Pressed || vi.downHeld)) {
      this.localPlayer.handleVirtualInput(
        vi.dirX, vi.jumpPressed, vi.skill1Pressed, vi.skill2Pressed, vi.skill3Pressed, vi.downHeld, delta
      );
      vi.jumpPressed = false;
      vi.skill1Pressed = false;
      vi.skill2Pressed = false;
      vi.skill3Pressed = false;
    } else {
      this.localPlayer.handleInput(this.cursors, this.wasd, this.skillKeys, delta);
    }

    this.localPlayer.updateLabel();

    if (this.localPlayer.canDashHit()) {
      for (const [, rp] of this.remotePlayers) {
        const dx = rp.sprite.x - this.localPlayer.x;
        const dy = rp.sprite.y - this.localPlayer.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 80 && this.localPlayer.markDashHit(rp.account)) {
          (this as any).hitRequest?.(rp.account, this.localPlayer.getFacingRight() ? 1400 : -1400, 500);
        }
      }
      for (const bot of this.aiBots) {
        if (!bot.sprite.active || !this.localPlayer.markDashHit(bot.account)) continue;
        const dx = bot.sprite.x - this.localPlayer.x;
        const dy = bot.sprite.y - this.localPlayer.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 80) {
          const body = bot.sprite.body as Phaser.Physics.Arcade.Body;
          body.velocity.x = this.localPlayer.getFacingRight() ? 1400 : -1400;
          body.velocity.y = -100;
        }
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p.active) {
        this.projectiles.splice(i, 1);
        continue;
      }
      const pv = p.getHitVelocity();
      for (const [, rp] of this.remotePlayers) {
        if (rp.account === p.ownerId) continue;
        const dx = rp.sprite.x - p.x;
        const dy = rp.sprite.y - p.y;
        if (Math.sqrt(dx * dx + dy * dy) < 80 && p.canHit(rp.account)) {
          (this as any).pepeHitRequest?.(rp.account, pv, 300);
        }
      }
    }

    for (const bot of this.aiBots) {
      bot.update(_time, delta);
    }
    this.updateAIWithZone();

    const currentVx = (this.localPlayer.body as Phaser.Physics.Arcade.Body).velocity.x;
    const currentVy = (this.localPlayer.body as Phaser.Physics.Arcade.Body).velocity.y;

    this.positionThrottle += delta;
    if (this.positionThrottle >= 50 && this.callbacks) {
      this.positionThrottle = 0;
      this.callbacks.onPlayerStateChange(this.localPlayer.getNetworkState());
    }

    if (this.timerText && this.gameStarted) {
      const cam = (this as any).cameraZone as any;
      const cd = this.lastShotCountdown > 0 ? String(this.lastShotCountdown) : cam?.countdownText;
      this.timerText.setText(cd || "-");
      this.shotsText?.setText(`${Math.max(0, this.MAX_PHOTOS - this.photoCount)}`);
    }

    this.checkGameEnd();
  }
}
