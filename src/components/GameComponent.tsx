import React, { useEffect, useRef, useCallback, useState, useMemo } from "react";
import { useGameServer, useRoomAllUserStates } from "@agent8/gameserver";
import { createGame } from "../game/Game";
import { MainScene } from "../game/scenes/MainScene";
import Assets from "../assets.json";
import type { PlayerState } from "../game/network/types";

type Screen = "loading" | "menu" | "playing" | "closet" | "matching" | "album" | "onboarding" | "settings" | "board";

interface ShopItem {
  id: string;
  name: string;
  type: "hat" | "skin";
  icon: string;
  unlockWins: number;
  unlockPoints: number;
}

const SKINS: { id: string; color: string }[] = [
  { id: "default", color: "#ffffff" },
  { id: "pink", color: "#ff8888" },
  { id: "mint", color: "#88ffcc" },
  { id: "gold", color: "#ffdd44" },
];

const SHOP_ITEMS: ShopItem[] = [
  { id: "sprout", name: "새싹", type: "hat", icon: "sprout", unlockWins: 0, unlockPoints: 5 },
  { id: "sunglasses", name: "선글라스", type: "hat", icon: "sunglasses", unlockWins: 0, unlockPoints: 200 },
  { id: "pink", name: "핑크 스킨", type: "skin", icon: "🩷", unlockWins: 5, unlockPoints: 0 },
  { id: "mint", name: "민트 스킨", type: "skin", icon: "🩵", unlockWins: 15, unlockPoints: 0 },
  { id: "gold", name: "골드 스킨", type: "skin", icon: "💛", unlockWins: 50, unlockPoints: 0 },
];

const AI_NAMES = ["눈사람", "빙수왕", "펭귄킹", "예티몬", "얼음공주", "스노우맨", "폴라베어"];

function hashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

const GameComponent: React.FC = () => {
  const gameContainerRef = useRef<HTMLDivElement>(null);
  const gameInstanceRef = useRef<Phaser.Game | null>(null);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const gbgmRef = useRef<HTMLAudioElement | null>(null);
  const touchRef = useRef<any>(null);
  const matchingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const wrapper = document.getElementById("game-wrapper");
    if (!wrapper) return;
    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const scale = Math.min(w / 1920, h / 1080);
      wrapper.style.transform = `translate(-50%, -50%) scale(${scale})`;
      wrapper.style.left = "50%";
      wrapper.style.top = "50%";
      wrapper.style.marginLeft = "0px";
      wrapper.style.marginTop = "0px";
    };
    resize();
    const checkOrientation = () => {
      setIsPortrait(window.innerWidth < window.innerHeight && window.innerWidth < 900);
    };
    checkOrientation();
    window.addEventListener("resize", () => { resize(); checkOrientation(); });
    window.addEventListener("orientationchange", checkOrientation);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("orientationchange", checkOrientation);
    };
  }, []);

  const { server, connected } = useGameServer();
  if (!localStorage.getItem("_reset_done")) {
    localStorage.removeItem("yt_nickname");
    localStorage.setItem("_reset_done", "1");
  }
  const isDev = new URLSearchParams(window.location.search).get("dev") === "1";
  const [screen, setScreen] = useState<Screen>("loading");
  const [isPortrait, setIsPortrait] = useState(false);
  const [preloaded, setPreloaded] = useState(false);

  useEffect(() => {
    const preload = [
      Assets.backgrounds.bg_lobby.url, Assets.backgrounds.bg_lobby_en.url,
      Assets.tiles.bg_matching.url, Assets.tiles.bg_result.url,
      Assets.tiles.bg_title.url, Assets.tiles.bg_title_en.url,
      Assets.tiles.bg_closet.url, Assets.tiles.bg_closet_en.url,
      Assets.tiles.bg_nickname.url, Assets.tiles.bg_rotate.url,
    ];
    let count = 0;
    preload.forEach(url => {
      const img = new Image();
      img.onload = img.onerror = () => { count++; if (count >= preload.length) setPreloaded(true); };
      img.src = url;
    });
  }, []);
  const [onboardStep, setOnboardStep] = useState(0);
  const [nickname, setNickname] = useState(() => localStorage.getItem("yt_nickname") || "");
  const [nickConfirmed, setNickConfirmed] = useState(!!localStorage.getItem("yt_nickname"));
  const [gameResultShown, setGameResultShown] = useState(false);
  const [cooldowns, setCooldowns] = useState<Record<string, number>>({});
  const cdRef = useRef(cooldowns);
  cdRef.current = cooldowns;
  const [gameKey, setGameKey] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const editDragRef = useRef<{ el: HTMLElement; sx: number; sy: number; ox: number; oy: number; origLeft: string; origTop: string } | null>(null);
  const [matched, setMatched] = useState(false);
  const [matchFilled, setMatchFilled] = useState(false);
  const [enlargedPhoto, setEnlargedPhoto] = useState<{ dataUrl: string; date: number; score?: number } | null>(null);
  const [transitioning, setTransitioning] = useState(false);
  const [albumVersion, setAlbumVersion] = useState(0);
  const [albumPage, setAlbumPage] = useState(0);
  const [totalWins, setTotalWins] = useState(() => Number(localStorage.getItem("yt_wins") || 0));
  const [totalPoints, setTotalPoints] = useState(() => Number(localStorage.getItem("yt_pts") || 0));
  const [equippedHat, setEquippedHat] = useState<string | null>(() => localStorage.getItem("yt_hat") || null);
  const [equippedSkin, setEquippedSkin] = useState<string>(() => localStorage.getItem("yt_skin") || "default");
  const [bgmOn, setBgmOn] = useState(() => localStorage.getItem("yt_bgm") !== "off");
  const [sfxOn, setSfxOn] = useState(() => localStorage.getItem("yt_sfx") !== "off");
  const [langKr, setLangKr] = useState(() => localStorage.getItem("yt_lang") === "kr");
  const [editMode, setEditMode] = useState(false);
  const [mapEditMode, setMapEditMode] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [resourceInfo, setResourceInfo] = useState<{ name: string; size: string; pos: string; tracking?: boolean; trackingPos?: string; ghostSrc?: string; previewLeft?: number; previewTop?: number; previewW?: number; previewH?: number } | null>(null);
  const [ghostPos, setGhostPos] = useState<{ x: number; y: number } | null>(null);
  const [outfitEffectKey, setOutfitEffectKey] = useState(0);
  const [showRanking, setShowRanking] = useState(false);
  const [rankings, setRankings] = useState<{ account: string; nickname: string; score: number; wins: number }[]>([]);

  const roomAllUserStates = useRoomAllUserStates();
  const states = (roomAllUserStates || []) as PlayerState[];
  const statesRef = useRef(states);
  useEffect(() => { statesRef.current = states; }, [states]);

  const isUnlocked = (item: ShopItem) => totalWins >= item.unlockWins && totalPoints >= item.unlockPoints;

  const equipItem = (item: ShopItem) => {
    if (!isUnlocked(item)) return;
    if (item.type === "hat") {
      const next = equippedHat === item.id ? null : item.id;
      setEquippedHat(next);
      localStorage.setItem("yt_hat", next || "");
    } else {
      const next = equippedSkin === item.id ? "default" : item.id;
      setEquippedSkin(next);
      localStorage.setItem("yt_skin", next);
    }
    setOutfitEffectKey(k => k + 1);
    playSfxUrl(Assets.tiles.sfx_equip.url);
  };

  const skinColor = SKINS.find(s => s.id === equippedSkin)?.color || "#ffffff";

  const sendPosition = useCallback((state: { x: number; y: number; vx: number; vy: number; facing: string; stunned: boolean }) => {
    server.remoteFunction("updatePosition", [state], { throttle: 50 });
  }, [server]);

  const hitRequest = useCallback((targetAccount: string, vx: number, stunMs: number) => {
    server.remoteFunction("hitRequest", [targetAccount, vx, stunMs]);
  }, [server]);

  const pepeHitRequest = useCallback((targetAccount: string, vx: number, stunMs: number) => {
    server.remoteFunction("pepeHitRequest", [targetAccount, vx, stunMs]);
  }, [server]);

  const remoteStunRequest = useCallback((targetAccount: string, stunMs: number) => {
    server.remoteFunction("remoteStunRequest", [targetAccount, stunMs]);
  }, [server]);

  const scoreRequest = useCallback((points: number) => {
    server.remoteFunction("submitScore", [points]);
  }, [server]);

  const saveMapRequest = useCallback(async (mapId: string, platforms: { type: string; x: number; y: number }[], objects: { type: string; x: number; y: number }[]) => {
    return server.remoteFunction("saveMapData", [{ mapId, platforms, objects }]);
  }, [server]);

  const loadMapRequest = useCallback(async (mapId: string) => {
    try {
      return await server.remoteFunction("getMapData", [mapId]);
    } catch {
      return null;
    }
  }, [server]);

  useEffect(() => {
    const bgm = new Audio(Assets.tiles.bgm_lobby.url);
    bgm.loop = true;
    bgm.volume = bgmOn ? 0.4 : 0;
    bgmRef.current = bgm;
    const tryPlay = () => { if (bgmOn) { bgm.play().catch(() => {}); if ((window as any).webkitAudioContext || (window as any).AudioContext) { (new ((window as any).AudioContext || (window as any).webkitAudioContext)()).resume().catch(() => {}); } } };
    tryPlay();
    const startBgm = () => { tryPlay(); document.removeEventListener("click", startBgm); document.removeEventListener("touchstart", startBgm); };
    document.addEventListener("click", startBgm);
    document.addEventListener("touchstart", startBgm);
    window.__bgmLobby = bgm;
    const lobbySrc = Assets.tiles.bgm_lobby.url;
    const gameplaySrc = Assets.tiles.bgm_gameplay.url;
    window.__playBgm = () => {
      if (bgm.src !== gameplaySrc) { bgm.src = gameplaySrc; bgm.load(); }
      bgm.volume = bgmOn ? 0.4 : 0;
      bgm.currentTime = 0;
      if (bgmOn) bgm.play().catch(() => {});
    };
    window.__stopBgm = () => {
      bgm.pause();
    };
    window.__stopGameBgm = () => {
      bgm.pause();
      bgm.currentTime = 0;
      bgm.src = lobbySrc;
      bgm.load();
      bgm.volume = bgmOn ? 0.4 : 0;
      if (bgmOn) bgm.play().catch(() => {});
    };
    return () => { bgm.pause(); bgm.src = ""; };
  }, [bgmOn]);

  const updateBgmVolume = (on: boolean) => {
    if (bgmRef.current) bgmRef.current.volume = on ? 0.4 : 0;
  };

  useEffect(() => {
    if (!gameContainerRef.current) return;
    window.__gameInput = { dirX: 0, jumpPressed: false, skill1Pressed: false, skill2Pressed: false, skill3Pressed: false, downHeld: false };
    gameInstanceRef.current = createGame(gameContainerRef.current.id);
    gameInstanceRef.current.events.on("ready", () => {
      const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
      if (scene) {
        scene.setCallbacks({ onPlayerStateChange: sendPosition });
        (scene as any).hitRequest = hitRequest;
        (scene as any).pepeHitRequest = pepeHitRequest;
        (scene as any).remoteStunRequest = remoteStunRequest;
        (scene as any).scoreRequest = scoreRequest;
        (scene as any).saveMapRequest = saveMapRequest;
        (scene as any).loadMapRequest = loadMapRequest;
        (scene as any).onExitGame = () => {
          (window as any).__stopGameBgm?.();
          setScreen("menu");
          setGameResultShown(false);
        };
        (scene as any).onGameEnded = (results?: { wins: number; points: number }) => {
          setGameResultShown(true);
          if (results) {
            const w = (Number(localStorage.getItem("yt_wins") || 0)) + results.wins;
            const p = (Number(localStorage.getItem("yt_pts") || 0)) + results.points;
            localStorage.setItem("yt_wins", String(w));
            localStorage.setItem("yt_pts", String(p));
            setTotalWins(w);
            setTotalPoints(p);
          }
          server.remoteFunction("submitRankingScore", [{
            nickname: nickname || "You",
            score: totalPoints + (results?.points || 0),
            wins: totalWins + (results?.wins || 0),
          }]).catch(() => {});
        };
        (scene as any).onFullRestart = () => {
          setGameResultShown(false);
          const s = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
          if (s) {
            s.scene.restart();
            setTimeout(() => {
              if (connected) server.remoteFunction("joinArena").catch(() => {});
              showMatching();
            }, 200);
          }
        };
        (scene as any).onSkillUsed = (skill: string) => {
          const cdKey = skill === "dash" ? "dash" : skill === "pepe" ? "pepe" : "smash";
          const cdMs = cdKey === "dash" ? 3000 : 5000;
          setCooldowns(c => ({ ...c, [cdKey]: Date.now() + cdMs }));
          setTimeout(() => setCooldowns(c => ({ ...c, [cdKey]: 0 })), cdMs);
        };
      }
      setLoaded(true);
    });
    return () => {
      gameInstanceRef.current?.destroy(true);
      gameInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const tick = setInterval(() => setCooldowns(c => ({ ...c })), 500);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    if (!gameInstanceRef.current) return;
    const scene = gameInstanceRef.current.scene.getScene("MainScene") as MainScene;
    if (!scene) return;
    scene.handleRemotePlayers(states);
  }, [states]);

  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches || screen !== "playing" || gameResultShown) return;
    const L = Assets.tiles.pad_left.url, R = Assets.tiles.pad_right.url, J = Assets.tiles.pad_jump.url;
    const Q = Assets.tiles.pad_skill_q.url, Qd = Assets.tiles.pad_skill_q_dis.url;
    const W = Assets.tiles.pad_skill_w.url, Wd = Assets.tiles.pad_skill_w_dis.url;
    const E = Assets.tiles.pad_skill_e.url, Ed = Assets.tiles.pad_skill_e_dis.url;
    const S = 4.3;

    const el = document.createElement("div");
    el.id = "mobile-controls";
    el.style.cssText = "position:absolute;bottom:10px;left:10px;right:10px;z-index:9999;pointer-events:none;display:flex;justify-content:space-between;align-items:flex-end";

    const imgStyle = (w: number) => `width:${w*S}px;height:${w*S}px;position:relative`;
    const cdStyle = "position:absolute;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.5);border-radius:50%;color:#fff;font-size:" + (12*S) + "px;font-weight:bold;font-family:'Noto Sans KR',sans-serif;pointer-events:none";
    const cdXY = (right: number, bottom: number) => `right:${right*S}px;bottom:${bottom*S}px;width:${44*S}px;height:${44*S}px`;

    el.innerHTML = `<div style="pointer-events:auto;display:flex;gap:${4*S}px;flex-direction:column">
      <div style="display:flex;gap:${4*S}px">
        <img id="mb-left" src="${L}" style="${imgStyle(50)}">
        <img id="mb-right" src="${R}" style="${imgStyle(50)}">
      </div>
    </div>
    <div style="pointer-events:auto;position:relative;width:${90*S}px;height:${180*S}px">
      <img id="mb-jump" src="${J}" style="${imgStyle(60)};position:absolute;right:${10*S}px;bottom:${5*S}px">
      <div style="position:relative"><img id="mb-q" src="${Qd}" style="${imgStyle(44)};position:absolute;right:${74*S}px;bottom:${-172*S}px"><div id="mb-q-cd" style="${cdStyle};${cdXY(74,-172)};display:none"></div></div>
      <div style="position:relative"><img id="mb-e" src="${Ed}" style="${imgStyle(44)};position:absolute;right:${15*S}px;bottom:${-111*S}px"><div id="mb-e-cd" style="${cdStyle};${cdXY(15,-111)};display:none"></div></div>
      <div style="position:relative"><img id="mb-w" src="${Wd}" style="${imgStyle(44)};position:absolute;right:${64*S}px;bottom:${-124*S}px"><div id="mb-w-cd" style="${cdStyle};${cdXY(64,-124)};display:none"></div></div>
    </div>`;

    document.getElementById("game-wrapper")?.appendChild(el);

    const g = () => window.__gameInput;
    const on = (id: string, fn: () => void) => { const b = el.querySelector(`#${id}`); if (b) { b.addEventListener("touchstart", (e) => { e.preventDefault(); fn(); }); b.addEventListener("touchend", (e) => { e.preventDefault(); }); } };
    on("mb-left", () => { const gi = g(); if (gi) gi.dirX = -1; });
    on("mb-right", () => { const gi = g(); if (gi) gi.dirX = 1; });
    const zero = () => { const gi = g(); if (gi) gi.dirX = 0; };
    const fadeBtn = (id: string, on: boolean) => { const b = el.querySelector(`#${id}`) as HTMLElement; if (b) b.style.opacity = on ? "1" : "0.5"; };
    const fadeSkill = (id: string, on: boolean) => { const b = el.querySelector(`#${id}`) as HTMLElement; if (b) b.style.opacity = on ? "1" : "0.9"; };
    fadeBtn("mb-left", false);
    fadeBtn("mb-right", false);
    fadeBtn("mb-jump", false);
    fadeSkill("mb-q", false);
    fadeSkill("mb-w", false);
    fadeSkill("mb-e", false);
    el.querySelector("#mb-left")?.addEventListener("touchstart", () => fadeBtn("mb-left", true));
    el.querySelector("#mb-left")?.addEventListener("touchend", () => { zero(); fadeBtn("mb-left", false); });
    el.querySelector("#mb-left")?.addEventListener("touchcancel", () => { zero(); fadeBtn("mb-left", false); });
    el.querySelector("#mb-right")?.addEventListener("touchstart", () => fadeBtn("mb-right", true));
    el.querySelector("#mb-right")?.addEventListener("touchend", () => { zero(); fadeBtn("mb-right", false); });
    el.querySelector("#mb-right")?.addEventListener("touchcancel", () => { zero(); fadeBtn("mb-right", false); });
    el.querySelector("#mb-jump")?.addEventListener("touchstart", () => fadeBtn("mb-jump", true));
    el.querySelector("#mb-jump")?.addEventListener("touchend", () => fadeBtn("mb-jump", false));
    el.querySelector("#mb-q")?.addEventListener("touchstart", () => fadeSkill("mb-q", true));
    el.querySelector("#mb-q")?.addEventListener("touchend", () => fadeSkill("mb-q", false));
    el.querySelector("#mb-w")?.addEventListener("touchstart", () => fadeSkill("mb-w", true));
    el.querySelector("#mb-w")?.addEventListener("touchend", () => fadeSkill("mb-w", false));
    el.querySelector("#mb-e")?.addEventListener("touchstart", () => fadeSkill("mb-e", true));
    el.querySelector("#mb-e")?.addEventListener("touchend", () => fadeSkill("mb-e", false));
    on("mb-q", () => { const gi = g(); if (gi) gi.skill1Pressed = true; });
    on("mb-w", () => { const gi = g(); if (gi) gi.skill3Pressed = true; });
    on("mb-e", () => { const gi = g(); if (gi) gi.skill2Pressed = true; });
    on("mb-jump", () => { const gi = g(); if (gi) gi.jumpPressed = true; });

    const cdEls = { dash: "mb-q-cd", smash: "mb-w-cd", pepe: "mb-e-cd" };
    const cdImgs = { dash: "mb-q", smash: "mb-w", pepe: "mb-e" };
    const cdSrcs: Record<string, [string,string]> = { dash: [Q, Qd], smash: [W, Wd], pepe: [E, Ed] };

    const tick = setInterval(() => {
      const c = cdRef.current;
      const now = Date.now();
      for (const [k, elId] of Object.entries(cdEls)) {
        const cdEnd = c[k] || 0;
        const onCd = now < cdEnd;
        const imgEl = el.querySelector(`#${cdImgs[k]}`) as HTMLImageElement;
        const cdEl = el.querySelector(`#${elId}`) as HTMLElement;
        if (imgEl) imgEl.src = onCd ? cdSrcs[k][1] : cdSrcs[k][0];
        if (cdEl) {
          if (onCd) {
            cdEl.style.display = "flex";
            cdEl.textContent = String(Math.ceil((cdEnd - now) / 1000));
          } else {
            cdEl.style.display = "none";
          }
        }
      }
    }, 200);

    return () => { clearInterval(tick); el.remove(); };
  }, [screen, gameResultShown]);

  const startPlaying = () => {
    setTransitioning(true);
    setScreen("playing");
    setGameResultShown(false);
    const onlineCount = statesRef.current.filter((s: any) => s.online && s.account && s.account.length >= 20).length;
    const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
    if (scene && scene.scene.isActive()) {
      scene.setMyAccount(server.account || "");
      (scene as any).setSkin?.(equippedSkin);
      (scene as any).setHat?.(equippedHat);
      (scene as any).setLang?.(langKr);
      (scene as any).setNickname?.(nickname);
      scene.time.delayedCall(50, () => {
        if (scene.scene.isActive()) {
          scene.startGameRoom(onlineCount);
        }
      });
    }
    setTimeout(() => setTransitioning(false), 300);
  };

  const showMatching = () => {
    setScreen("matching");
    setGameResultShown(false);
    setMatched(false);
    setMatchFilled(false);
    const matchBgm = new Audio(Assets.tiles.sfx_matching.url);
    matchBgm.loop = true;
    matchBgm.volume = sfxOn ? 0.5 : 0;
    matchBgm.play().catch(() => {});
    let startTs = Date.now();
    let lastCount = 0;
    if (matchingTimerRef.current) clearInterval(matchingTimerRef.current);
    matchingTimerRef.current = setInterval(() => {
      const realOnline = statesRef.current.filter((s: any) => s.online && s.account && s.account.length >= 20).length;
      const elapsed = Date.now() - startTs;
      if (realOnline >= 2 || elapsed >= 10000) {
        clearInterval(matchingTimerRef.current!);
        matchingTimerRef.current = null;
        matchBgm.pause();
        matchBgm.currentTime = 0;
        setMatched(true);
        setMatchFilled(true);
        playSfxUrl(Assets.tiles.sfx_complete.url);
        setTimeout(() => startPlaying(), 800);
      }
    }, 500);
  };

  const handleStart = () => {
    playSfxUrl(Assets.tiles.sfx_play.url);
    playSfxUrl(Assets.tiles.sfx_camera.url);
    setGameResultShown(false);
    if (connected) {
      server.remoteFunction("joinRoom", ["arena_quick"]).then(() => {
        return server.remoteFunction("joinArena", [nickname || "You"]);
      }).catch(() => {});
    }
    showMatching();
  };

  const triggerSkill = (key: string) => {
    if (!window.__gameInput) return;
    const now = Date.now();
    const cdKey = key === "Q" ? "dash" : key === "E" ? "pepe" : "smash";
    if (cooldowns[cdKey] && now < cooldowns[cdKey]) return;
    if (key === "Q") window.__gameInput.skill1Pressed = true;
    else if (key === "E") window.__gameInput.skill2Pressed = true;
    else window.__gameInput.skill3Pressed = true;
    const cdMs = cdKey === "dash" ? 3000 : 5000;
    setCooldowns(c => ({ ...c, [cdKey]: now + cdMs }));
    setTimeout(() => setCooldowns(c => ({ ...c, [cdKey]: 0 })), cdMs);
  };

  const playClick = () => {
    playSfxUrl(Assets.tiles.sfx_click.url);
  };
  const playSfxUrl = (url: string, vol?: number) => {
    if (!sfxOn) return;
    try { const a = new Audio(url); if (vol) a.volume = vol; a.play().catch(() => {}); } catch {}
  };

  const getMatchingSlots = () => {
    const slots: { name: string; crowns: number; isReal: boolean }[] = [];
    slots.push({ name: nickname || "You", crowns: totalWins, isReal: true });
    if (matchFilled) {
      while (slots.length < 4) {
        const seed = slots.length * 31 + 7;
        slots.push({ name: AI_NAMES[seed % AI_NAMES.length], crowns: (seed * 17) % 21, isReal: true });
      }
    }
    while (slots.length < 4) {
      slots.push({ name: "", crowns: 0, isReal: false });
    }
    return slots;
  };

  const yetiStandUrl = Assets.sprites.player_yeti_stand.url;
  const fw = Assets.sprites.player_yeti_stand.metadata.frameWidth;
  const fh = Assets.sprites.player_yeti_stand.metadata.frameHeight;
  const yetiSheetW = fw * 3;
  const yetiSheetH = fh * 2;

  const renderOnboarding = () => {
    const prologue = [
      { title: "첫번째", subtitle: "예티야!여길봐!", text: "예티와 페페 앞에 카메라맨이 나타났다!\n스포트라이트 차지를 위한 난장판에 온 걸 환영해!", subtitleEn: "Say Cheese, Yeti!", textEn: "A Cameraman has appeared before Yeti and Pepe!\nWelcome to the chaotic battle for the spotlight!", image: Assets.tiles.tutorial_1.url },
      { title: "두번째", subtitle: "명당을 찾아라!", text: "정해진 구역에 카메라 앵글이 나타나면 얼른 달려가서 자리를 잡아봐!\n이동: 방향키 | 점프: 스페이스 (두 번 누르면 더블점프)", subtitleEn: "Claim the Best Spot!", textEn: "When the camera zone appears, dash over and secure your place!\nMove: Arrow Keys | Jump: Space (Press twice to Double Jump)", image: Assets.tiles.tutorial_2.url },
      { title: "세번째", subtitle: "찰칵! 점수 획득", text: "사진 구역의 정중앙에 가까이 있을수록 더 높은 점수를 얻을 수 있어!", subtitleEn: "Click! Score Points!", textEn: "The closer you are to the center of the photo zone, the more points you earn!", image: langKr ? Assets.tiles.tutorial_3.url : Assets.tiles.tutorial_3_en.url },
      { title: "네번째", subtitle: "방해 공작", text: "대시(Q)로 밀치고, 페페를 날리고(W), 스매시(E)로 기절시켜봐!", subtitleEn: "Sabotage Your Rivals!", textEn: "Push with Dash (Q), Throw Pepe (W), and Stun with Smash (E)!", image: langKr ? Assets.tiles.tutorial_4.url : Assets.tiles.tutorial_4_en.url },
      { title: "다섯번째", subtitle: "우승을 향해!", text: "맨 마지막 사진은 점수가 2배!\n점수를 획득하세요! 스포트라이트는 당신의 것!", subtitleEn: "Go for the Win!", textEn: "The final photo gives double points!\nRack up those points! The spotlight is yours!", image: Assets.tiles.tutorial_5.url },
    ];

    if (onboardStep >= prologue.length && nickConfirmed) {
      setScreen("menu");
      return null;
    }

    if (onboardStep < prologue.length) {
      const p = prologue[onboardStep];
      const total = prologue.length;
      const isFirst = onboardStep === 0;
      const isLast = onboardStep >= total - 1;
      return (
        <div style={{ position: "absolute", inset: 0, zIndex: 20, backgroundImage: `url(${Assets.tiles.bg_tutorial.url})`, backgroundSize: "100% 100%" }}>
          <img
            src={langKr ? Assets.tiles.txt_tutorial.url : Assets.tiles.txt_tutorial_en.url}
            style={{ position: "absolute", left: "1012px", top: "184px", transform: "translate(-50%, -50%)", width: langKr ? "200px" : "240px", zIndex: 3 }}
            alt=""
          />
          <img
            src={Assets.tiles.btn_close.url}
            onClick={() => { playSfxUrl(Assets.tiles.sfx_click.url); setOnboardStep(total); }}
            style={{ position: "absolute", left: `1581px`, top: `59px`, width: `77px`, maxWidth: "55px", height: "auto", cursor: "pointer", zIndex: 3 }}
            alt=""
          />
          <img
            src={Assets.tiles.btn_arrow_blue.url}
            onClick={() => { if (!isFirst) { playSfxUrl(Assets.tiles.sfx_page.url); setOnboardStep(s => s - 1); } }}
            style={{ position: "absolute", left: `321px`, top: `518px`, transform: "translate(-50%, -50%)", width: `123px`, maxWidth: window.matchMedia("(pointer: coarse)").matches ? "160px" : "80px", height: "auto", cursor: isFirst ? "default" : "pointer", opacity: isFirst ? 0.3 : 1, zIndex: 2 }}
            alt=""
          />
          <img
            src={Assets.tiles.btn_arrow_blue.url}
            onClick={() => { if (!isLast) { playSfxUrl(Assets.tiles.sfx_page.url); setOnboardStep(s => s + 1); } }}
            style={{ position: "absolute", left: `1594px`, top: `518px`, transform: "translate(-50%, -50%) scaleX(-1)", width: `123px`, maxWidth: window.matchMedia("(pointer: coarse)").matches ? "160px" : "80px", height: "auto", cursor: isLast ? "default" : "pointer", opacity: isLast ? 0.3 : 1, zIndex: 2 }}
            alt=""
          />
          <img
            src={p.image}
            style={{ position: "absolute", left: "50%", top: "calc(50% - 50px)", transform: "translate(-50%, -50%) scale(0.5)", maxWidth: "70%", maxHeight: "60%", zIndex: 1, objectFit: "contain" }}
            alt=""
          />
          <div style={{ position: "absolute", left: "50%", top: "75%", transform: "translate(-50%, -50%)", fontFamily: "'Noto Sans KR', sans-serif", color: "#fff", textAlign: "center", width: "80%", zIndex: 2 }}>
            <div style={{ fontSize: "22px", fontWeight: "bold", marginBottom: "8px" }}>{langKr ? p.subtitle : (p as any).subtitleEn}</div>
            <div style={{ fontSize: "14px", color: "#eee", whiteSpace: "pre-line", lineHeight: "1.8" }}>{langKr ? p.text : (p as any).textEn}</div>
          </div>
        </div>
      );
    }

    return (
      <div style={{ position: "absolute", inset: 0, zIndex: 20, backgroundImage: `url(${Assets.tiles.bg_nickname.url})`, backgroundSize: "100% 100%", backgroundRepeat: "no-repeat", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <img
          src={langKr ? Assets.tiles.txt_enter_nickname.url : Assets.tiles.txt_enter_nickname_en.url}
          style={{ position: "absolute", left: `${(925/1920)*100}%`, top: `${(410/1080)*100}%`, transform: "translate(-50%, -50%)", width: langKr ? "300px" : "400px", zIndex: 2 }}
          alt=""
        />
        <input
          value={nickname}
          onChange={(e) => setNickname(filterNickname(e.target.value))}
          onKeyDown={(e) => e.stopPropagation()}
          placeholder={langKr ? "닉네임" : "Nickname"}
          maxLength={6}
          style={{
            position: "absolute",
            left: `${(915/1920)*100}%`, top: `${(522/1080)*100}%`, transform: "translate(-50%, -50%)",
              padding: "12px 20px", fontSize: "22px", fontFamily: "'Noto Sans KR', sans-serif", textAlign: "center",
            border: "2px solid #0248e1", borderRadius: "12px",
            background: "rgba(255,255,255,0.9)", color: "#222", outline: "none",
            width: `270px`, maxWidth: "270px",
          }}
        />
        <img
          src={langKr ? Assets.tiles.txt_max_chars_kr.url : Assets.tiles.txt_max_chars.url}
          style={{ position: "absolute", left: `${(915/1920)*100}%`, top: `${(590/1080)*100}%`, transform: "translate(-50%, -50%)", width: langKr ? "289px" : "292px", zIndex: 2 }}
          alt=""
        />
        <img
          src={langKr ? Assets.tiles.btn_confirm.url : Assets.tiles.btn_ok.url}
          onClick={handleNicknameConfirm}
          style={{
            position: "absolute",
            left: `${(919/1920)*100}%`, top: `${(668/1080)*100}%`,
            transform: "translate(-50%, -50%)",
            width: `460px`, maxWidth: "300px", height: "auto",
            cursor: "pointer", opacity: nickname.trim() ? 1 : 0.4, zIndex: 30,
          }}
          alt="확인"
        />
      </div>
    );
  };

  const handleNicknameConfirm = () => {
    if (!nickname.trim()) return;
    localStorage.setItem("yt_nickname", nickname.trim());
    setNickConfirmed(true);
    setScreen("menu");
  };

  const filterNickname = (v: string) => {
    return v.replace(/[^a-zA-Z0-9ㄱ-ㅎ가-힣]/g, "").slice(0, 6);
  };

  const renderMenu = () => (
    <>
      <div style={{ position: "absolute", inset: 0, zIndex: 5, backgroundImage: `url(${langKr ? Assets.backgrounds.bg_lobby.url : Assets.backgrounds.bg_lobby_en.url})`, backgroundSize: "100% 100%", backgroundPosition: "center" }} />
      <style>{`@keyframes lobbySnow{0%{transform:translateY(-10vh) translateX(0)}100%{transform:translateY(110vh) translateX(50px)}}`}</style>
      {[...Array(50)].map((_, i) => (
        <div key={`snow-${i}`} style={{
          position: "absolute", zIndex: 6, pointerEvents: "none",
          width: `${3 + Math.random() * 4}px`, height: `${3 + Math.random() * 4}px`,
          background: "white", borderRadius: "50%", opacity: 0.3 + Math.random() * 0.4,
          left: `${Math.random() * 100}%`,
          top: "-5%",
          animation: `lobbySnow ${4 + Math.random() * 4}s linear ${Math.random() * 4}s infinite`,
        }} />
      ))}
      <div style={{ position: "absolute", top: "40%", left: "50%", transform: "translate(-50%, -50%)", zIndex: 6, width: "280px", height: "280px", borderRadius: "50%", background: "radial-gradient(circle, rgba(126,200,227,0.15) 0%, transparent 70%)" }} />
      <div style={{ position: "absolute", bottom: "calc(18% - 0.46vh)", left: "calc(50% - 0.26vw)", transform: "translateX(-50%)", zIndex: 10, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div className="yeti-idle" style={{
          width: `${fw}px`, height: `${fh}px`, position: "relative",
          backgroundImage: `url(${yetiStandUrl})`,
          backgroundSize: `${fw * 3}px ${fh * 2}px`,
          backgroundPosition: "0 0",
          backgroundRepeat: "no-repeat",
          transform: "scale(3)",
          transformOrigin: "bottom center",
          filter: equippedSkin !== "default" ? `drop-shadow(0 0 15px ${skinColor}) ${equippedSkin === "pink" ? "sepia(1) hue-rotate(300deg) saturate(2)" : equippedSkin === "mint" ? "sepia(1) hue-rotate(90deg) saturate(2)" : "sepia(1) saturate(3)"}` : "none",
          marginBottom: `${fh}px`,
        }}>
          {equippedHat === "sprout" && <img src={Assets.tiles.icon_sprout.url} style={{ position: "absolute", top: -16, left: "50%", transform: "translateX(-50%)", width: "30px", height: "auto" }} alt="" />}
          {equippedHat === "sunglasses" && <img src={Assets.tiles.icon_sunglasses.url} style={{ position: "absolute", top: -16, left: "50%", transform: "translateX(-50%)", width: "30px", height: "auto" }} alt="" />}
        </div>
      </div>
      <div style={{ position: "absolute", top: `964px`, left: `929px`, transform: "translate(-50%, -50%)", zIndex: 10 }}>
        <div style={{ color: "#1a2a40", fontSize: "35px", fontFamily: "'Noto Sans KR', sans-serif", fontWeight: "bold", textShadow: "0 0 4px #4488cc" }}>
          {nickname || "You"}
        </div>
      </div>
      <div style={{ position: "absolute", top: `169px`, left: `1620px`, transform: "translate(-50%, -50%)", zIndex: 11, color: "#8B6914", fontSize: "30px", fontFamily: "'Noto Sans KR', sans-serif", fontWeight: "bold", textShadow: "0 0 2px #000" }}>
        {totalWins}
      </div>
      <div style={{ position: "absolute", top: `250px`, left: `1620px`, transform: "translate(-50%, -50%)", zIndex: 11, color: "#8B6914", fontSize: "30px", fontFamily: "'Noto Sans KR', sans-serif", fontWeight: "bold", textShadow: "0 0 2px #000" }}>
        {totalPoints}
      </div>
      <img
        src={langKr ? Assets.tiles.btn_tutorial.url : Assets.tiles.btn_tutorial_en.url}
        onClick={() => { setOnboardStep(0); setScreen("onboarding"); playSfxUrl(Assets.tiles.sfx_enter.url, 0.3); }}
        style={{ position: "absolute", left: `79px`, top: `42px`, width: `122px`, zIndex: 10, cursor: "pointer" }}
        className="lobby-btn"
        alt="튜토리얼"
      />
      <div
        onClick={() => {
          const maps = localStorage.getItem("yt_maps") || "{}";
          const objs = localStorage.getItem("yt_map_objects") || "{}";
          const d = JSON.stringify({ maps: JSON.parse(maps), objects: JSON.parse(objs) });
          const ta = document.createElement("textarea");
          ta.value = d;
          ta.style.position = "fixed"; ta.style.left = "-9999px";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          document.body.removeChild(ta);
          setSaveToast("복사됨!");
          setTimeout(() => setSaveToast(null), 2000);
        }}
        style={{
          position: "absolute", left: `210px`, top: `42px`, cursor: "pointer",
          padding: "4px 8px", background: "rgba(255,165,0,0.3)", color: "#fa0", borderRadius: "6px",
          border: "1px solid #fa0", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "12px", zIndex: 10,
          display: "none",
        }}
      >복사</div>
      <div id="lobby-drawer" style={{ position: "absolute", left: "0px", top: "827px", zIndex: 10, display: "flex", gap: "20px", padding: "0 106px" }}>
        <img
          src={langKr ? Assets.tiles.btn_closet.url : Assets.tiles.btn_closet_en.url}
          onClick={() => { setScreen("closet"); playSfxUrl(Assets.tiles.sfx_enter.url, 0.3); }}
          style={{ width: `152px`, minWidth: "60px", cursor: "pointer" }}
          className="lobby-btn"
          alt="옷장"
        />
        <img
          src={langKr ? Assets.tiles.btn_album.url : Assets.tiles.btn_album_en.url}
          onClick={() => { setScreen("album"); playSfxUrl(Assets.tiles.sfx_enter.url, 0.3); }}
          style={{ width: `152px`, minWidth: "60px", cursor: "pointer" }}
          className="lobby-btn"
          alt="사진첩"
        />
        <img
          src={langKr ? Assets.tiles.btn_settings.url : Assets.tiles.btn_settings_en.url}
          onClick={() => { setScreen("settings"); playSfxUrl(Assets.tiles.sfx_enter.url, 0.3); }}
          style={{ width: `152px`, minWidth: "60px", cursor: "pointer" }}
          className="lobby-btn"
          alt="설정"
        />
      </div>
      <div style={{ position: "absolute", top: "calc(6% + 8.06vh)", right: "6%", zIndex: 10, color: "#aaa", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "13px", textAlign: "right", lineHeight: "1.8" }}>
        <div style={{ color: "#0248e1" }}>내 기록</div>
        <div>👑 {totalWins}</div>
        <div>📸 {totalPoints}</div>
      </div>
      <img
        src={Assets.tiles.btn_play.url}
        onClick={handleStart}
        style={{ position: "absolute", left: `1475px`, top: `848px`, width: `396px`, minWidth: "140px", zIndex: 10, cursor: "pointer" }}
        className="lobby-btn"
        alt="PLAY"
      />
      <img
        src={langKr ? Assets.tiles.panel_stats.url : Assets.tiles.panel_stats_en.url}
        style={{ position: "absolute", left: `1637px`, top: `176px`, width: `350px`, transform: "translate(-50%, -50%)", zIndex: 10, pointerEvents: "none" }}
        alt="내 기록"
      />
    </>
  );

  const renderCloset = () => {
    const itemYPositions: Record<string, number> = { pink: 330, mint: 447, gold: 566, sprout: 773, sunglasses: 890 };
    const closetBg = langKr ? Assets.tiles.bg_closet.url : Assets.tiles.bg_closet_en.url;
    return (
    <div style={{ position: "absolute", inset: 0, zIndex: 15, backgroundImage: `url(${closetBg})`, backgroundSize: "100% 100%", fontFamily: "'Noto Sans KR', sans-serif" }}>
      <img
        src={Assets.tiles.btn_close.url}
        onClick={() => { playSfxUrl(Assets.tiles.sfx_click.url); setScreen("menu"); }}
        style={{ position: "absolute", left: `1800px`, top: `77px`, width: `77px`, maxWidth: "50px", height: "auto", cursor: "pointer", zIndex: 2 }}
        alt="닫기"
      />
      <img
        src={langKr ? Assets.tiles.btn_undo.url : Assets.tiles.btn_undo_en.url}
        onClick={() => { setEquippedHat(null); setEquippedSkin("default"); playSfxUrl(Assets.tiles.sfx_jumpsfx.url, 0.3); }}
        style={{ position: "absolute", left: `1297px`, top: `816px`, width: `339px`, maxWidth: "300px", height: "auto", cursor: "pointer", zIndex: 2 }}
        className="reset-btn"
        alt="되돌리기"
      />
      {SHOP_ITEMS.map(item => {
        const unlocked = isUnlocked(item);
        if (!unlocked) return null;
        const hasCrownCond = item.unlockWins > 0;
        const equipped = item.type === "hat" ? equippedHat : equippedSkin;
        const isEquipped = equipped === item.id;
        const btnAsset = hasCrownCond
          ? (langKr ? Assets.tiles.btn_equip_crown_active.url : Assets.tiles.btn_equip_crown_en.url)
          : (langKr ? Assets.tiles.btn_equip_photo_active.url : Assets.tiles.btn_equip_photo_en.url);
        const yPos = itemYPositions[item.id];
        return (
          <img
            key={item.id}
            src={btnAsset}
            onClick={() => equipItem(item)}
            style={{
              position: "absolute", left: `957px`, top: `${yPos}px`, transform: "translate(-50%, -50%)",
              width: `172px`, height: "auto",
              cursor: "pointer", opacity: isEquipped ? 0.5 : 1, zIndex: 2,
              filter: isEquipped ? "grayscale(0.5) brightness(0.6)" : "none",
            }}
            alt={item.name}
          />
        );
      })}
      {outfitEffectKey > 0 && (
        <div key={`outfit-${outfitEffectKey}`} style={{
          position: "absolute", right: `360px`, top: `442px`,
          width: `${fw * 3}px`, height: `${fh * 3}px`, zIndex: 10, pointerEvents: "none",
        }}>
          <div style={{
            position: "absolute", left: "50%", top: "25%",
            transform: "translate(-50%, -50%) scale(2.5)",
            width: `${fw * 3}px`, aspectRatio: "176 / 152",
            backgroundImage: `url(${Assets.tiles.effect_outfit_change.url})`,
            backgroundSize: "300% 300%",
            animation: "outfitChangeAnim 0.5s steps(1) forwards",
          }} />
        </div>
      )}
      <div style={{ position: "absolute", right: `460px`, top: `632px` }}>
        <div className="yeti-idle" style={{ width: `${fw}px`, height: `${fh}px`, position: "relative", zIndex: 1, backgroundImage: `url(${yetiStandUrl})`, backgroundSize: `${fw * 3}px ${fh * 2}px`, backgroundPosition: "0 0", filter: equippedSkin !== "default" ? `drop-shadow(0 0 8px ${skinColor}) ${equippedSkin === "pink" ? "sepia(1) hue-rotate(300deg) saturate(2)" : equippedSkin === "mint" ? "sepia(1) hue-rotate(90deg) saturate(2)" : "sepia(1) saturate(3)"}` : "none", transform: "scale(3)", transformOrigin: "bottom center" }}>
          {equippedHat === "sprout" && <img src={Assets.tiles.icon_sprout.url} style={{ position: "absolute", top: -18, left: "50%", transform: "translateX(-50%)", width: "26px", height: "auto" }} alt="" />}
          {equippedHat === "sunglasses" && <img src={Assets.tiles.icon_sunglasses.url} style={{ position: "absolute", top: -18, left: "50%", transform: "translateX(-50%)", width: "26px", height: "auto" }} alt="" />}
        </div>
      </div>
    </div>
  );
  };

  const renderMatching = () => (
    <div style={{ position: "absolute", inset: 0, zIndex: 15, backgroundImage: `url(${Assets.tiles.bg_matching.url})`, backgroundSize: "100% 100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", fontFamily: "'Noto Sans KR', sans-serif", color: "#fff", opacity: transitioning ? 0 : 1, transition: "opacity 0.5s ease-out" }}>
      {matched && (
        <div style={{ position: "absolute", inset: 0, zIndex: 0, pointerEvents: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {[0, 1, 2].map(i => (
            <div key={i} style={{
              position: "absolute", borderRadius: "50%",               border: "5px solid rgba(126,200,227,0.6)",
              animation: `matchRing 1.5s ease-out ${i * 0.3}s both`,
              width: "100px", height: "100px",
            }} />
          ))}
        </div>
      )}
      <style>{`@keyframes matchRing { 0% { width:50px; height:50px; opacity:1; } 100% { width:1000px; height:1000px; opacity:0; } }@keyframes matchBounce{0%,100%{transform:translateY(0)}15%{transform:translateY(-25px)}30%{transform:translateY(0)}45%{transform:translateY(-15px)}60%{transform:translateY(0)}}@keyframes cardWave{0%,100%{transform:translateY(0)}50%{transform:translateY(-12px)}}`}</style>
      <div style={{ position: "relative", marginBottom: "24px", marginTop: "-75px", animation: matched ? "matchBounce 0.6s ease-in-out" : "none" }}>
        <img src={Assets.tiles.icon_camera.url} style={{ width: window.matchMedia("(pointer: coarse)").matches ? "100px" : "130px", height: "auto", position: "absolute", top: "calc(50% - 50px)", left: "50%", transform: "translate(-50%, -50%)", zIndex: 2 }} alt="" />
        <img src={matched ? (langKr ? Assets.tiles.txt_matched.url : Assets.tiles.txt_matched_en.url) : (langKr ? Assets.tiles.txt_matching.url : Assets.tiles.txt_matching_en.url)} style={{ width: matched ? (langKr ? "296px" : "455px") : window.matchMedia("(pointer: coarse)").matches ? "350px" : "450px", height: "auto", position: "relative", zIndex: 3 }} alt="" />
      </div>
      <div style={{ display: "flex", gap: "16px", marginBottom: "16px", alignItems: "flex-end", animation: matched ? "matchBounce 0.6s ease-in-out 0.15s both" : "none" }}>
        {getMatchingSlots().map((slot, i) => {
          const isYou = slot.name === "You" || slot.name === (nickname || "You");
          const isMatched = slot.isReal;
          const imgSrc = isYou ? Assets.tiles.profile_you.url
            : isMatched ? Assets.tiles.profile_matched.url
            : Assets.tiles.profile_waiting.url;
          const cardW = isYou ? (window.matchMedia("(pointer: coarse)").matches ? "350px" : "300px") : (window.matchMedia("(pointer: coarse)").matches ? "250px" : "220px");
          return (
            <div key={i} style={{
              width: cardW, position: "relative", overflow: "visible",
              display: "flex", flexDirection: "column", alignItems: "center",
              animation: !matched ? `cardWave 1.2s ease-in-out ${i * 0.3}s infinite` : "none",
            }}>
              <img src={imgSrc} style={{ width: "100%", height: "auto", borderRadius: "8px" }} alt="" />
              {slot.isReal && (
                <>
                  <div style={{
                    position: "absolute", top: window.matchMedia("(pointer: coarse)").matches ? (isYou ? "135px" : "79px") : (isYou ? "109px" : "51px"), left: "50%", transform: "translateX(-50%)",
                    width: window.matchMedia("(pointer: coarse)").matches ? (isYou ? "156px" : "141px") : (isYou ? "133px" : "122px"), height: window.matchMedia("(pointer: coarse)").matches ? (isYou ? "215px" : "190px") : (isYou ? "183px" : "165px"),
                    backgroundImage: `url(${yetiStandUrl})`,
                    backgroundSize: "300% 200%",
                    backgroundPosition: "0 0",
                    filter: isYou && equippedSkin !== "default" ? `drop-shadow(0 0 4px #000) ${equippedSkin === "pink" ? "sepia(1) hue-rotate(300deg) saturate(2)" : equippedSkin === "mint" ? "sepia(1) hue-rotate(90deg) saturate(2)" : "sepia(1) saturate(3)"}` : "none",
                  }} />
                  {isYou && equippedHat === "sprout" && (
                    <img src={Assets.tiles.icon_sprout.url} style={{ position: "absolute", top: window.matchMedia("(pointer: coarse)").matches ? (isYou ? "125px" : "75px") : (isYou ? "96px" : "46px"), left: "50%", transform: "translateX(-50%)", width: "22px", height: "auto", zIndex: 3 }} alt="" />
                  )}
                  {isYou && equippedHat === "sunglasses" && (
                    <img src={Assets.tiles.icon_sunglasses.url} style={{ position: "absolute", top: window.matchMedia("(pointer: coarse)").matches ? (isYou ? "140px" : "85px") : (isYou ? "115px" : "56px"), left: "50%", transform: "translateX(-50%)", width: "28px", height: "auto", zIndex: 3 }} alt="" />
                  )}
                </>
              )}
              {slot.isReal && (
                <>
                  <div style={{ position: "absolute", top: window.matchMedia("(pointer: coarse)").matches ? (isYou ? "calc(58% + 73px)" : "calc(58% + 48px)") : (isYou ? "calc(58% + 62px)" : "calc(58% + 43px)"), left: "50%", transform: "translateX(-50%)", fontSize: window.matchMedia("(pointer: coarse)").matches ? "21px" : "18px", color: "#fff", fontFamily: "'Noto Sans KR', sans-serif", textShadow: "0 0 4px #000", textAlign: "center", width: "100%" }}>{slot.name}</div>
                  <div style={{ position: "absolute", top: window.matchMedia("(pointer: coarse)").matches ? (isYou ? "calc(68% + 82px)" : "calc(68% + 55px)") : (isYou ? "calc(68% + 73px)" : "calc(68% + 59px)"), left: window.matchMedia("(pointer: coarse)").matches ? "calc(50% + 15px)" : "calc(50% + 13px)", transform: "translateX(-50%)", fontSize: window.matchMedia("(pointer: coarse)").matches ? "20px" : "17px", color: "#ffd700", fontFamily: "'Noto Sans KR', sans-serif", textShadow: "0 0 4px #000", textAlign: "center", width: "100%" }}>{slot.crowns}</div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  const getAlbum = useMemo((): { dataUrl: string; date: number; score?: number }[] => {
    try {
      const raw = JSON.parse(localStorage.getItem("yt_album") || "[]") as { dataUrl: string; date: number; score?: number }[];
      return [...raw].reverse();
    } catch { return []; }
  }, [albumVersion]);

  useEffect(() => { if (screen === "album") { setAlbumVersion(v => v + 1); setAlbumPage(0); } }, [screen]);

  const deletePhoto = (item: { dataUrl: string; date: number }) => {
    const saved = JSON.parse(localStorage.getItem("yt_album") || "[]");
    const idx = saved.findIndex((s: any) => s.dataUrl === item.dataUrl);
    if (idx >= 0) {
      saved.splice(idx, 1);
      localStorage.setItem("yt_album", JSON.stringify(saved));
      setAlbumVersion(Date.now());
    }
    setEnlargedPhoto(null);
  };

  const renderAlbum = () => {
    const photos = getAlbum;
    const perPage = 8;
    const totalPages = Math.max(1, Math.ceil(photos.length / perPage));
    const page = Math.min(albumPage, totalPages - 1);
    const pagePhotos = photos.slice(page * perPage, (page + 1) * perPage);
    const isFirst = page === 0;
    const isLast = page >= totalPages - 1;
    const gridPositions = [
      { x: 375, y: 391 }, { x: 702, y: 383 }, { x: 375, y: 698 }, { x: 702, y: 698 },
      { x: 1205, y: 391 }, { x: 1532, y: 383 }, { x: 1205, y: 698 }, { x: 1532, y: 698 },
    ];
    return (
      <div style={{ position: "absolute", inset: 0, zIndex: 15, backgroundImage: `url(${langKr ? Assets.tiles.album_bg.url : Assets.tiles.album_bg_en.url})`, backgroundSize: "100% 100%" }}>
        <img
          src={langKr ? Assets.tiles.btn_exit.url : Assets.tiles.btn_exit_en.url}
          onClick={() => { playSfxUrl(Assets.tiles.sfx_click.url); setScreen("menu"); setEnlargedPhoto(null); }}
          style={{ position: "absolute", left: `${(200/1920)*100}%`, top: `${(45/1080)*100}%`, width: `300px`, maxWidth: window.matchMedia("(pointer: coarse)").matches ? "252px" : "168px", height: "auto", cursor: "pointer", zIndex: 2 }}
          className="reset-btn"
          alt=""
        />
        <div style={{ position: "absolute", left: `1608px`, top: `126px`, fontFamily: "'Noto Sans KR', sans-serif", fontSize: "37px", fontWeight: "bold", color: "#7ec8e3", zIndex: 2, transform: "translate(-50%, -50%)" }}>
          {photos.length}
        </div>
        {gridPositions.map((pos, i) => {
          const item = pagePhotos[i];
          return (
            <div key={i} style={{ position: "absolute", left: `${pos.x}px`, top: `${pos.y}px`, transform: "translate(-50%, -50%)", zIndex: 1 }}>
              {item ? (
                <>
                  <img src={item.dataUrl} onClick={() => { playSfxUrl(Assets.tiles.sfx_tap.url); setEnlargedPhoto(item); }}
                    style={{ width: `210px`, maxWidth: "210px", height: `210px`, maxHeight: "210px", borderRadius: "4px", border: (item as any).score >= 3 ? "3px solid #ffd700" : "2px solid rgba(255,255,255,0.15)", objectFit: "cover", cursor: "pointer" }} alt="" />
                  <div style={{ textAlign: "center", fontSize: "9px", color: "#aaa", fontFamily: "'Noto Sans KR', sans-serif", marginTop: "2px" }}>
                    {new Date(item.date).toLocaleDateString()}
    </div>
                </>
              ) : (
                <div style={{ width: `210px`, maxWidth: "210px", height: `210px`, maxHeight: "210px", background: "rgba(255,255,255,0.05)", borderRadius: "4px" }} />
              )}
            </div>
          );
        })}
        {totalPages > 1 && (
          <>
            <img src={Assets.tiles.btn_arrow.url}
              onClick={() => { playSfxUrl(Assets.tiles.sfx_page.url); setAlbumPage(Math.max(0, page - 1)); }}
              style={{ position: "absolute", left: `${(40/1920)*100}%`, top: "50%", transform: "translateY(-50%)", width: `148px`, maxWidth: window.matchMedia("(pointer: coarse)").matches ? "216px" : "108px", height: "auto", cursor: isFirst ? "default" : "pointer", opacity: isFirst ? 0.3 : 1, zIndex: 10 }}
              alt="" />
            <img src={Assets.tiles.btn_arrow.url}
              onClick={() => { playSfxUrl(Assets.tiles.sfx_page.url); setAlbumPage(Math.min(totalPages - 1, page + 1)); }}
              style={{ position: "absolute", right: `${(40/1920)*100}%`, top: "50%", transform: "translateY(-50%) scaleX(-1)", width: `148px`, maxWidth: window.matchMedia("(pointer: coarse)").matches ? "216px" : "108px", height: "auto", cursor: isLast ? "default" : "pointer", opacity: isLast ? 0.3 : 1, zIndex: 10 }}
              alt="" />
          </>
        )}
        <img src={Assets.tiles.info_page.url}
          style={{ position: "absolute", left: `956px`, top: `997px`, transform: "translate(-50%, -50%)", width: `319px`, maxWidth: "180px", height: "auto", zIndex: 2 }}
          alt="" />
        <div style={{ position: "absolute", left: `956px`, top: `997px`, transform: "translate(-50%, -50%)", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "26px", fontWeight: "bold", color: "#fff", zIndex: 2 }}>
          {page + 1} / {totalPages}
        </div>
        {enlargedPhoto && (
          <div style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(0,0,0,0.9)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            <div style={{ position: "relative", display: "inline-block" }}>
              <img src={enlargedPhoto.dataUrl} style={{ maxWidth: "90vw", maxHeight: "82vh", borderRadius: "8px" }} alt="" />
              <img src={Assets.tiles.btn_close.url} onClick={(e) => { e.stopPropagation(); playSfxUrl(Assets.tiles.sfx_click.url); setEnlargedPhoto(null); }} style={{
                position: "absolute", top: "-20px", right: "-20px",
                width: "40px", height: "40px", cursor: "pointer", zIndex: 101,
              }} alt="" />
            </div>
            <div style={{ color: "#aaa", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "11px", marginTop: "6px" }}>
              {new Date(enlargedPhoto.date).toLocaleDateString()}
            </div>
            <img src={langKr ? Assets.tiles.btn_delete_photo.url : Assets.tiles.btn_delete_photo_en.url} onClick={(e) => { e.stopPropagation(); playSfxUrl(Assets.tiles.sfx_jumpsfx.url); deletePhoto(enlargedPhoto); }} style={{
              marginTop: "12px", width: `266px`, maxWidth: "160px", height: "auto", cursor: "pointer",
            }} alt="" />
          </div>
      )}
    </div>
  );
};

  const renderSettings = () => {
    const switchTrack: React.CSSProperties = {
      width: "96px", height: "52px", borderRadius: "26px",
      cursor: "pointer", transition: "background 0.2s",
      position: "relative", display: "inline-block",
    };
    const switchThumb: React.CSSProperties = {
      width: "40px", height: "40px", borderRadius: "50%",
      background: "#fff", position: "absolute", top: "6px",
      transition: "left 0.2s", boxShadow: "0 2px 6px rgba(0,0,0,0.3)",
    };
    return (
      <div style={{ position: "absolute", inset: 0, zIndex: 20, backgroundImage: `url(${langKr ? Assets.backgrounds.bg_lobby.url : Assets.backgrounds.bg_lobby_en.url})`, backgroundSize: "100% 100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.6)" }} />
        <img src={langKr ? Assets.tiles.dialog_settings.url : Assets.tiles.dialog_settings_en.url} style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: window.matchMedia("(pointer: coarse)").matches ? "624px" : "520px", height: window.matchMedia("(pointer: coarse)").matches ? "530px" : "442px" }} alt="" />
        <img
          src={Assets.tiles.btn_close.url}
        onClick={() => { playSfxUrl(Assets.tiles.sfx_click.url); setScreen("menu"); }}
          style={{ position: "absolute", left: "1167px", top: "370px", transform: "translate(-50%, -50%)", width: "40px", height: "40px", cursor: "pointer", zIndex: 21 }}
          alt=""
        />
        <div style={{ ...switchTrack, position: "absolute", left: "1069px", top: "427px", transform: "translate(-50%, -50%)", background: bgmOn ? "#0248e1" : "#555", zIndex: 21 }}
          onClick={() => { const next = !bgmOn; setBgmOn(next); updateBgmVolume(next); localStorage.setItem("yt_bgm", next ? "on" : "off"); try { new Audio(Assets.tiles.sfx_equip.url).play().catch(() => {}); } catch {} }}>
          <div style={{ ...switchThumb, left: bgmOn ? "50px" : "6px" }} />
        </div>
        <div style={{ ...switchTrack, position: "absolute", left: "1069px", top: "540px", transform: "translate(-50%, -50%)", background: sfxOn ? "#0248e1" : "#555", zIndex: 21 }}
          onClick={() => { const next = !sfxOn; setSfxOn(next); localStorage.setItem("yt_sfx", next ? "on" : "off"); try { new Audio(Assets.tiles.sfx_equip.url).play().catch(() => {}); } catch {} }}>
          <div style={{ ...switchThumb, left: sfxOn ? "50px" : "6px" }} />
        </div>
        <img
          src={langKr ? Assets.tiles.btn_lang_kr.url : Assets.tiles.btn_lang_en.url}
          onClick={() => { const next = !langKr; setLangKr(next); localStorage.setItem("yt_lang", next ? "kr" : "en"); try { new Audio(Assets.tiles.sfx_equip.url).play().catch(() => {}); } catch {} }}
          style={{ position: "absolute", left: "1064px", top: "664px", transform: "translate(-50%, -50%)", width: "200px", cursor: "pointer", zIndex: 21 }}
          alt=""
        />
      </div>
    );
  };

  const renderBoard = () => (
    <div style={{ position: "absolute", inset: 0, zIndex: 20, backgroundImage: `url(${langKr ? Assets.backgrounds.bg_lobby.url : Assets.backgrounds.bg_lobby_en.url})`, backgroundSize: "100% 100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.6)" }} />
      <div style={{ position: "relative", zIndex: 21, background: "rgba(26,42,64,0.95)", borderRadius: "16px", padding: "24px 32px", maxWidth: "500px", width: "90%", maxHeight: "80vh", fontFamily: "'Noto Sans KR', sans-serif", color: "#fff" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <span style={{ fontSize: "24px", color: "#7ec8e3", fontWeight: "bold" }}>{langKr ? "게시판" : "Board"}</span>
          <span onClick={() => { playSfxUrl(Assets.tiles.sfx_click.url); setScreen("menu"); }} style={{ cursor: "pointer", fontSize: "24px", color: "#888" }}>✕</span>
        </div>
        <div style={{ color: "#aaa", textAlign: "center", padding: "20px", fontSize: "14px" }}>
          {langKr ? "게시판이 곧 오픈됩니다!" : "Board coming soon!"}
        </div>
      </div>
    </div>
  );

  const renderSkillButtons = () => (
    <div style={{ position: "absolute", bottom: "6%", right: "8%", zIndex: 10, display: "flex", gap: "8px" }}>
      {(["Q", "W", "E"] as const).map(key => {
        const cdKeys: Record<string, string> = { Q: "dash", E: "pepe", W: "smash" };
        const assetKeys: Record<string, { active: string; inactive: string }> = {
          Q: { active: Assets.tiles.skill_q_active.url, inactive: Assets.tiles.skill_q_inactive.url },
          E: { active: Assets.tiles.skill_e_active.url, inactive: Assets.tiles.skill_e_inactive.url },
          W: { active: Assets.tiles.skill_w_active.url, inactive: Assets.tiles.skill_w_inactive.url },
        };
        const cd = cooldowns[cdKeys[key]] || 0;
        const onCd = Date.now() < cd;
        const cdSec = onCd ? Math.ceil((cd - Date.now()) / 1000) : 0;
        return (
          <div key={key} style={{ position: "relative", width: "94px", height: "125px" }}>
          <img
            src={onCd ? assetKeys[key].inactive : assetKeys[key].active}
            onClick={() => {
              if (onCd) return;
              const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
              if (!(scene as any)?.gameStarted) return;
              playSfxUrl(Assets.tiles.sfx_tap.url);
              triggerSkill(key);
            }}
            style={{ width: "100%", height: "100%", cursor: onCd ? "default" : "pointer", opacity: onCd ? 0.5 : 1, borderRadius: "8px" }}
            alt={key}
          />
          {onCd && (
            <div style={{
              position: "absolute", inset: 0,
              display: "flex", alignItems: "flex-end", justifyContent: "flex-end",
              paddingRight: "40px", paddingBottom: "30px",
              background: "rgba(0,0,0,0.5)", borderRadius: "8px", pointerEvents: "none",
              color: "#fff", fontSize: "22px", fontWeight: "bold", fontFamily: "'Noto Sans KR', sans-serif",
            }}>{cdSec}</div>
          )}
          </div>
        );
      })}
    </div>
  );

  const handleTouchStart = (e: React.TouchEvent) => {
    if (screen !== "playing" || gameResultShown) return;
    const t = e.touches[0];
    if (t) {
      (touchRef.current as any) = { startX: t.clientX, startY: t.clientY, _time: Date.now() };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (screen !== "playing" || gameResultShown || !touchRef.current || !window.__gameInput) return;
    const ref = touchRef.current as any;
    const t = e.touches[0];
    if (!t || !ref.startX) return;
    const dx = t.clientX - ref.startX;
    if (Math.abs(dx) > 10) {
      window.__gameInput.dirX = dx > 0 ? 1 : -1;
    }
  };

  const handleTouchEnd = () => {
    const ref = touchRef.current as any;
    if (ref && screen === "playing" && !gameResultShown && window.__gameInput) {
      const elapsed = Date.now() - (ref._lastTap || 0);
      if (elapsed < 300 && elapsed > 0) window.__gameInput.jumpPressed = true;
      ref._lastTap = Date.now();
    }
    if (window.__gameInput) window.__gameInput.dirX = 0;
  };

  const renderLoading = () => (
    <div style={{ position: "absolute", inset: 0, zIndex: 30, backgroundImage: `url(${langKr ? Assets.tiles.bg_title.url : Assets.tiles.bg_title_en.url})`, backgroundSize: "100% 100%" }}
      onClick={() => { if (!loaded || !preloaded) return; playSfxUrl(Assets.tiles.sfx_click.url); if (bgmRef.current && bgmOn) bgmRef.current.play().catch(() => {}); setScreen(localStorage.getItem("yt_nickname") ? "menu" : "onboarding"); }}>
      <div style={{ position: "absolute", left: "50%", top: `980px`, transform: "translateX(-50%)", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "27px", color: "#ffffff", animation: (loaded && preloaded) ? "pulse 1.5s ease-in-out infinite" : "none" }}>
        {(loaded && preloaded) ? (langKr ? "화면을 터치하세요" : "Press to start") : (langKr ? "데이터 로딩중..." : "Loading...")}
      </div>
    </div>
  );

  return (
    <div style={{ width: "100vw", height: "100vh", position: "relative", overflow: "hidden", background: "#000" }}
      onContextMenu={(e) => e.preventDefault()}>
      <div id="game-wrapper" style={{ position: "absolute", width: "1920px", height: "1080px", left: "50%", top: "50%", transform: "translate(-50%, -50%) scale(1)", transformOrigin: "center center", overflow: "hidden" }}
      onMouseMove={(e) => {
        if (!editDragRef.current) return;
        const wrapper = document.getElementById("game-wrapper")!;
        const wrect = wrapper.getBoundingClientRect();
        const sx = 1920 / wrect.width;
        const sy = 1080 / wrect.height;
        const x = Math.round((e.clientX - wrect.left) * sx);
        const y = Math.round((e.clientY - wrect.top) * sy);
        setResourceInfo(prev => prev ? { ...prev, trackingPos: `${x}, ${y}` } : null);
        setGhostPos({ x: e.clientX, y: e.clientY });
      }}
      onClick={(e) => {
        if (editDragRef.current) {
          const wrapper = document.getElementById("game-wrapper")!;
          const wrect = wrapper.getBoundingClientRect();
          const sx = 1920 / wrect.width;
          const sy = 1080 / wrect.height;
          const x = Math.round((e.clientX - wrect.left) * sx);
          const y = Math.round((e.clientY - wrect.top) * sy);
          setResourceInfo(prev => prev ? { ...prev, pos: `${x}, ${y}`, tracking: false, trackingPos: undefined } : null);
          editDragRef.current = null;
          return;
        }
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}>
      <div id="phaser-game" ref={gameContainerRef} style={{ width: "100%", height: "100%", opacity: (screen === "playing" && !isPortrait) || screen === "matching" ? 1 : 0, transition: "opacity 0.15s" }} />
      <style>{`#phaser-game canvas { display: block; margin: 0 auto; }img{-webkit-user-drag:none;user-select:none}.lobby-btn{transition:transform .15s ease-out}.lobby-btn:hover{transform:scale(1.025)}.reset-btn{transition:transform .15s ease-out}.reset-btn:hover{transform:scale(1.025)}@keyframes pulse{0%,100%{opacity:0}50%{opacity:0.5}}`}</style>
      {screen === "loading" && renderLoading()}
      {saveToast && (
        <div style={{
          position: "absolute", bottom: "100px", left: "50%", transform: "translateX(-50%)",
          zIndex: 999, background: "rgba(0,200,0,0.9)", color: "#fff",
          padding: "14px 32px", borderRadius: "12px", fontSize: "20px",
          fontFamily: "'Noto Sans KR', sans-serif", fontWeight: "bold",
          pointerEvents: "none",
        }}>
          {saveToast}
        </div>
      )}
      {screen === "onboarding" && renderOnboarding()}
      {screen === "menu" && renderMenu()}
      {screen === "closet" && renderCloset()}
      {screen === "matching" && renderMatching()}
      {screen === "album" && renderAlbum()}
      {screen === "settings" && renderSettings()}
      {screen === "board" && renderBoard()}
      {showRanking && (
        <div style={{ position: "absolute", inset: 0, zIndex: 20, background: "rgba(0,0,0,0.85)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", fontFamily: "'Noto Sans KR', sans-serif" }}>
          <div style={{ background: "#1a2a40", borderRadius: "16px", padding: "24px 32px", maxWidth: "500px", width: "90%", maxHeight: "80vh", overflow: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <span style={{ fontSize: "24px", color: "#ffd700", fontWeight: "bold" }}>🏆 {langKr ? "랭킹 TOP 100" : "RANKING TOP 100"}</span>
              <span onClick={() => setShowRanking(false)} style={{ cursor: "pointer", fontSize: "24px", color: "#888" }}>✕</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              {rankings.length === 0 && <div style={{ color: "#888", textAlign: "center", padding: "20px" }}>{langKr ? "아직 랭킹이 없습니다" : "No rankings yet"}</div>}
              {rankings.map((r, i) => (
                <div key={r.account} style={{
                  display: "flex", alignItems: "center", gap: "12px", padding: "8px 12px",
                  background: i < 3 ? "rgba(255,215,0,0.1)" : "transparent",
                  borderRadius: "8px", color: r.account === server.account ? "#00ff88" : "#fff",
                  border: r.account === server.account ? "1px solid #00ff88" : "1px solid transparent",
                }}>
                  <span style={{ width: "28px", textAlign: "center", fontWeight: "bold", color: i === 0 ? "#ffd700" : i === 1 ? "#c0c0c0" : i === 2 ? "#cd7f32" : "#888" }}>
                    {i + 1}
                  </span>
                  <span style={{ flex: 1, fontSize: "14px" }}>{r.nickname}</span>
                  <span style={{ fontSize: "13px", color: "#aaa" }}>{r.score}pt</span>
    </div>
              ))}
      </div>
    </div>
        </div>
      )}
      {screen === "playing" && !gameResultShown && !window.matchMedia("(pointer: coarse)").matches && renderSkillButtons()}
      {screen === "playing" && mapEditMode && (
        <div style={{ position: "absolute", bottom: "20px", left: "50%", transform: "translateX(-50%)", zIndex: 800, display: "flex", gap: "8px", padding: "10px 20px", background: "rgba(0,0,0,0.8)", borderRadius: "12px", border: "2px solid #ff6600", flexWrap: "wrap", justifyContent: "center" }}>
          <div style={{ display: "flex", gap: "4px", marginRight: "12px" }}>
            {["map1", "map2", "map3"].map(m => (
              <button key={m}
                onClick={() => {
                  const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
                  (scene as any).switchMap?.(m);
                }}
                style={{
                  padding: "4px 8px", background: "#2244aa", color: "#fff", border: "1px solid #4488cc",
                  borderRadius: "4px", cursor: "pointer", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "10px",
                }}>{m}</button>
            ))}
          </div>
          <button onClick={() => {
            const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
            (scene as any).toggleMapOverview?.();
          }}
            style={{ padding: "4px 8px", background: "#44aa88", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "10px", marginRight: "8px" }}>
            전체보기
          </button>
          {["tile_plat1", "tile_plat2", "tile_plat3", "tile_plat5", "tile_map2_1", "tile_map2_2", "tile_map2_3", "tile_map2_4", "tile_map3_1", "tile_map3_2", "tile_map3_3", "tile_map3_4", "tile_map3_5", "tile_map3_6"].map(type => (
            <button key={type}
              onClick={() => {
                const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
                (scene as any).setPendingPlatform?.(type);
              }}
              style={{
                padding: "6px 10px", background: "#ff6600", color: "#fff", border: "1px solid #ff9944",
                borderRadius: "6px", cursor: "pointer", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "11px",
              }}>{type.replace("tile_plat", "P").replace("tile_map2_", "M2-")}</button>
          ))}
          <div style={{ width: "100%", height: "1px", background: "rgba(255,255,255,0.1)", margin: "2px 0" }} />
          {(() => {
            const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
            const decoList: { key: string; label: string }[] = (scene as any).getDecoList?.() || [];
            return decoList.map((obj, i) => (
              <button key={obj.key}
                onClick={() => {
                  const s = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
                  (s as any).setPendingDecoByIndex?.(i);
                }}
                style={{
                  padding: "6px 10px", background: "#4488cc", color: "#fff", border: "1px solid #66aadd",
                  borderRadius: "6px", cursor: "pointer", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "11px",
                }}>{obj.label}</button>
            ));
          })()}
          <button onClick={() => {
            const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
            (scene as any).removeLastPlatform?.();
            (scene as any).removeLastObject?.();
          }}
            style={{ padding: "6px 10px", background: "#cc3333", color: "#fff", border: "none", borderRadius: "6px", cursor: "pointer", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "11px" }}>
            되돌리기
          </button>
          <button onClick={() => {
            const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
            (scene as any).clearAllPlatforms?.();
          }}
            style={{ padding: "6px 10px", background: "#993300", color: "#fff", border: "none", borderRadius: "6px", cursor: "pointer", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "11px" }}>
            전체삭제
          </button>
          <button onClick={() => {
            const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
            (scene as any).deleteSelectedPlatform?.();
            (scene as any).deleteSelectedObject?.();
          }}
            style={{ padding: "6px 10px", background: "#ff0000", color: "#fff", border: "none", borderRadius: "6px", cursor: "pointer", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "11px" }}>
            선택삭제
          </button>
          <button onClick={() => {
            const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
            (scene as any).flipSelected?.();
          }}
            style={{ padding: "6px 10px", background: "#6666cc", color: "#fff", border: "none", borderRadius: "6px", cursor: "pointer", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "11px" }}>
            좌우반전
          </button>
          <button onClick={() => {
            const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
            (scene as any).rotateSelected90?.();
          }}
            style={{ padding: "6px 10px", background: "#cc66cc", color: "#fff", border: "none", borderRadius: "6px", cursor: "pointer", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "11px" }}>
            90회전
          </button>
          <button onClick={async () => {
            const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
            if (scene) {
              setSaveToast("저장 중...");
              try {
                await (scene as any).saveMapEditor?.();
                setSaveToast("서버 저장 완료");
              } catch {
                setSaveToast("로컬에만 저장됨");
              }
              setTimeout(() => setSaveToast(null), 2000);
            }
            setMapEditMode(false);
            setScreen("menu");
          }}
            style={{ padding: "6px 10px", background: "#33cc33", color: "#1a2a40", border: "none", borderRadius: "6px", cursor: "pointer", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "11px", fontWeight: "bold" }}>
            저장
          </button>
        </div>
      )}
      {editMode && (
        <div
          onClick={(e) => {
            const wrapperEl = document.getElementById("game-wrapper")!;
            const wrect = wrapperEl.getBoundingClientRect();
            const sx = 1920 / wrect.width;
            const sy = 1080 / wrect.height;
            const x = e.clientX;
            const y = e.clientY;
            const els = document.elementsFromPoint(x, y);
            const target = els.find(el => el.tagName === "IMG" || el.id === "lobby-drawer");
            if (!target) return;
            if (editDragRef.current) {
              const gx = Math.round((e.clientX - wrect.left) * sx);
              const gy = Math.round((e.clientY - wrect.top) * sy);
              setResourceInfo(prev => prev ? { ...prev, pos: `${gx}, ${gy}`, tracking: false, trackingPos: undefined } : null);
              editDragRef.current = null;
              return;
            }
            const src = target.tagName === "IMG" ? (target as HTMLImageElement).src : "";
            const name = src ? (src.split("/").pop()?.split("?")[0] || src) : "lobby-drawer";
            const ow = (target as HTMLElement).offsetWidth;
            const oh = (target as HTMLElement).offsetHeight;
            const size = `${ow}x${oh}`;
            const rect = target.getBoundingClientRect();
            const rw = rect.width;
            const rh = rect.height;
            const cx = Math.round((rect.left + rw / 2 - wrect.left) * sx);
            const cy = Math.round((rect.top + rh / 2 - wrect.top) * sy);
            const previewLeft = Math.round((rect.left - wrect.left) * sx);
            const previewTop = Math.round((rect.top - wrect.top) * sy);
            const previewW = Math.round(rw * sx);
            const previewH = Math.round(rh * sy);
            const pos = `${cx}, ${cy}`;
            setGhostPos({ x: cx, y: cy });
            setResourceInfo({ name, size, pos, tracking: false, ghostSrc: src || undefined, previewLeft, previewTop, previewW, previewH });
          }}
          onMouseMove={(e) => {
            if (!editDragRef.current) return;
            const wrapperEl = document.getElementById("game-wrapper")!;
            const wrect = wrapperEl.getBoundingClientRect();
            const sx = 1920 / wrect.width;
            const sy = 1080 / wrect.height;
            const x = Math.round((e.clientX - wrect.left) * sx);
            const y = Math.round((e.clientY - wrect.top) * sy);
            setResourceInfo(prev => prev ? { ...prev, trackingPos: `${x}, ${y}` } : null);
            setGhostPos({ x: e.clientX, y: e.clientY });
          }}
          style={{
            position: "absolute", inset: 0, zIndex: 900,
            background: "rgba(0,255,0,0.03)",
            border: "2px solid rgba(0,255,0,0.2)",
            cursor: "crosshair",
          }}
        />
      )}
      {resourceInfo && (
        <div
          onClick={() => { setResourceInfo(null); editDragRef.current = null; }}
          onMouseMove={(e) => {
            const wrapperEl = document.getElementById("game-wrapper")!;
            const wrect = wrapperEl.getBoundingClientRect();
            const sx = 1920 / wrect.width;
            const sy = 1080 / wrect.height;
            const gx = Math.round((e.clientX - wrect.left) * sx);
            const gy = Math.round((e.clientY - wrect.top) * sy);
            setGhostPos({ x: gx, y: gy });
            setResourceInfo(prev => prev ? { ...prev, pos: `${gx}, ${gy}` } : null);
          }}
          style={{ position: "absolute", inset: 0, zIndex: 1000, background: "transparent", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div onClick={e => e.stopPropagation()} style={{ background: "#1a2a40", border: "2px solid #0248e1", borderRadius: "12px", padding: "16px 24px", fontFamily: "monospace", fontSize: "13px", color: "#0f0", lineHeight: "1.8", maxWidth: "500px" }}>
            <div><b>{resourceInfo.name}</b></div>
            <div>Size: {resourceInfo.size}</div>
            <div>Pos: {resourceInfo.pos}</div>
            <button onClick={(e) => { e.stopPropagation(); setResourceInfo(null); editDragRef.current = null; }}
              style={{ marginTop: "4px", padding: "4px 12px", background: "rgba(255,255,255,0.1)", color: "#999", border: "1px solid #555", borderRadius: "4px", cursor: "pointer", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "11px" }}>
              닫기
            </button>
          </div>
        </div>
      )}
      {resourceInfo?.ghostSrc && ghostPos && (
        <img src={resourceInfo.ghostSrc}
          style={{
            position: "absolute", left: ghostPos.x, top: ghostPos.y,
            transform: "translate(-50%, -50%)",
            width: resourceInfo.previewW, height: resourceInfo.previewH,
            opacity: 1, pointerEvents: "none", zIndex: 1100,
          }}
          alt=""
        />
      )}
      {isDev && (<>
      <div
        onClick={() => { setEditMode(m => !m); setResourceInfo(null); editDragRef.current = null; }}
        style={{
          position: "absolute", left: "8px", top: "calc(50% - 50px)", transform: "translateY(-50%)",
          zIndex: 999, cursor: "pointer",
          padding: "8px 12px", background: editMode ? "rgba(0,200,0,0.5)" : "rgba(255,255,255,0.15)", borderRadius: "8px",
          border: `2px solid ${editMode ? "#0f0" : "rgba(255,255,255,0.3)"}`, fontFamily: "'Noto Sans KR', sans-serif",
          fontSize: "12px", color: editMode ? "#0f0" : "#fff", fontWeight: "bold",
        }}
      >{editMode ? "편집 ON" : "편집 OFF"}</div>
      <div
        onClick={() => { const next = !langKr; setLangKr(next); localStorage.setItem("yt_lang", next ? "kr" : "en"); }}
        style={{
          position: "absolute", left: "8px", top: "50%", transform: "translateY(-50%)",
          zIndex: 999, cursor: "pointer",
          padding: "6px 10px", background: "rgba(0,0,0,0.6)", borderRadius: "8px",
          border: "1px solid rgba(255,255,255,0.3)", fontFamily: "'Noto Sans KR', sans-serif",
          fontSize: "12px", color: "#fff", fontWeight: "bold",
        }}
      >{langKr ? "한글" : "EN"}</div>
      <div
        onClick={() => {
          const next = !mapEditMode;
          if (next) {
            setMapEditMode(true);
            setScreen("playing");
            setGameResultShown(false);
            const enterEdit = () => {
              const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
              if (scene) {
                scene.setMyAccount(server.account || "");
                (scene as any).setSkin?.(equippedSkin);
                (scene as any).setHat?.(equippedHat);
                (scene as any).setLang?.(langKr);
                (scene as any).setNickname?.(nickname);
                (scene as any).resetForMapEditor?.();
              }
            };
            if (gameInstanceRef.current?.isBooted) {
              enterEdit();
            } else {
              const retry = setInterval(() => {
                if (gameInstanceRef.current?.isBooted) {
                  clearInterval(retry);
                  enterEdit();
                }
    }, 100);
              setTimeout(() => clearInterval(retry), 5000);
            }
          } else {
            setMapEditMode(false);
            setScreen("menu");
            const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene;
            (scene as any).stopMapEditor?.();
          }
        }}
        style={{
          position: "absolute", left: "8px", top: "calc(50% - 100px)", transform: "translateY(-50%)",
          zIndex: 999, cursor: "pointer",
          padding: "8px 12px", background: mapEditMode ? "rgba(255,100,0,0.5)" : "rgba(255,255,255,0.15)", borderRadius: "8px",
          border: `2px solid ${mapEditMode ? "#ff6600" : "rgba(255,255,255,0.3)"}`, fontFamily: "'Noto Sans KR', sans-serif",
          fontSize: "12px", color: mapEditMode ? "#ff6600" : "#fff", fontWeight: "bold", display: "none",
        }}
      >{mapEditMode ? "맵편집 ON" : "맵편집 OFF"}</div>
      <div style={{ position: "absolute", left: "8px", top: "calc(50% + 40px)", zIndex: 999, display: "flex", flexDirection: "column", gap: "2px" }}>
        {[
          { label: "타이틀", screen: "loading" as Screen },
          { label: "닉네임", action: () => { setOnboardStep(5); setNickConfirmed(false); setScreen("onboarding"); } },
          { label: "인게임", action: () => { setScreen("menu"); setTimeout(handleStart, 300); } },
          { label: "결과", screen: "menu" as Screen, extra: () => { setGameResultShown(true); } },
          { label: "재화15/10", action: () => { localStorage.setItem("yt_wins", "15"); localStorage.setItem("yt_pts", "10"); setTotalWins(15); setTotalPoints(10); } },
        ].map(b => (
          <button key={b.label}
            onClick={() => { if ("screen" in b) setScreen(b.screen); if ("action" in b && b.action) b.action(); if ("extra" in b && b.extra) b.extra(); }}
            style={{ padding: "3px 8px", fontFamily: "'Noto Sans KR', sans-serif", fontSize: "10px", background: "rgba(0,0,0,0.6)", color: "#ccc", border: "1px solid rgba(255,255,255,0.2)", borderRadius: "4px", cursor: "pointer" }}
          >{b.label}</button>
        ))}
      </div>
      </>)}
      <div
        onClick={() => {
          const next = !mapEditMode;
          if (next) { setMapEditMode(true); setScreen("playing"); setGameResultShown(false);
            const enterEdit = () => { const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene; if (scene) { scene.setMyAccount(server.account || ""); (scene as any).setSkin?.(equippedSkin); (scene as any).setHat?.(equippedHat); (scene as any).setLang?.(langKr); (scene as any).setNickname?.(nickname); (scene as any).resetForMapEditor?.(); } };
            if (gameInstanceRef.current?.isBooted) enterEdit(); else { const retry = setInterval(() => { if (gameInstanceRef.current?.isBooted) { clearInterval(retry); enterEdit(); } }, 200); setTimeout(() => clearInterval(retry), 5000); }
          } else { setMapEditMode(false); setScreen("menu"); const scene = gameInstanceRef.current?.scene.getScene("MainScene") as MainScene; (scene as any).stopMapEditor?.(); }
        }}
        style={{ position: "absolute", left: "8px", top: "calc(50% - 100px)", transform: "translateY(-50%)", zIndex: 999, cursor: "pointer", padding: "8px 12px", background: mapEditMode ? "rgba(255,100,0,0.5)" : "rgba(255,255,255,0.15)", borderRadius: "8px", border: `2px solid ${mapEditMode ? "#ff6600" : "rgba(255,255,255,0.3)"}`, fontFamily: "'Noto Sans KR', sans-serif", fontSize: "12px", color: mapEditMode ? "#ff6600" : "#fff", fontWeight: "bold", display: "none" }}
      >{mapEditMode ? "맵편집 ON" : "맵편집 OFF"}</div>
      {transitioning && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 100, background: "#fff",
          pointerEvents: "none",
          animation: "cameraFlash 0.5s ease-out forwards",
        }} />
      )}
      <style>{`.yeti-idle{animation:yi 1s step-end infinite}@keyframes yi{0%,16.6%{background-position:0 0}16.7%,33.2%{background-position:-${fw}px 0}33.3%,49.9%{background-position:-${fw*2}px 0}50%,66.5%{background-position:0 -${fh}px}66.6%,83.2%{background-position:-${fw}px -${fh}px}83.3%,100%{background-position:-${fw*2}px -${fh}px}}@keyframes cameraFlash{0%{opacity:1}40%{opacity:0.8}100%{opacity:0}}@keyframes closetSparkleAnim{0%{background-position:0 0}5.88%{background-position:-108px 0}11.76%{background-position:-216px 0}17.65%{background-position:-324px 0}23.53%{background-position:-432px 0}29.41%{background-position:0 -100px}35.29%{background-position:-108px -100px}41.18%{background-position:-216px -100px}47.06%{background-position:-324px -100px}52.94%{background-position:-432px -100px}58.82%{background-position:0 -200px}64.71%{background-position:-108px -200px}70.59%{background-position:-216px -200px}76.47%{background-position:-324px -200px}82.35%{background-position:-432px -200px}88.24%{background-position:0 -300px}94.12%{background-position:-108px -300px}100%{background-position:-216px -300px}}@keyframes outfitChangeAnim{0%{background-position:0 0;opacity:.8}14.28%{background-position:50% 0}28.57%{background-position:100% 0}42.86%{background-position:0 50%}57.14%{background-position:50% 50%}71.43%{background-position:100% 50%}85.71%{background-position:0 100%}100%{background-position:50% 100%;opacity:0}}body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}`}</style>
      </div>
      {isPortrait && (
        <div style={{
          position: "absolute", inset: 0, zIndex: 99999,
          backgroundImage: `url(${Assets.tiles.bg_rotate.url})`,
          backgroundSize: "cover", backgroundPosition: "center bottom",
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          color: "#fff", fontFamily: "'Noto Sans KR', sans-serif", gap: "12px",
        }}>
          <div
            onClick={async () => {
              try {
                if (document.fullscreenElement) {
                  const so = (screen as any).orientation;
                  so?.unlock?.();
                  await document.exitFullscreen().catch(() => {});
                } else {
                  const el = document.documentElement as any;
                  await (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch(() => {});
                  setTimeout(async () => {
                    try { await (screen.orientation as any)?.lock?.("landscape")?.catch(() => {}); } catch {}
                  }, 500);
                }
              } catch {}
            }}
            style={{
              position: "absolute", right: "16px", top: "16px", cursor: "pointer",
              width: "40px", height: "40px", borderRadius: "8px",
              background: "rgba(0,0,0,0.7)", border: "2px solid rgba(255,255,255,0.5)", color: "#fff",
              textShadow: "0 0 6px rgba(0,0,0,0.8)",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: "22px", zIndex: 1,
            }}>⛶</div>
          <style>{`@keyframes rotateIcon{0%{transform:rotate(0deg)}30%{transform:rotate(90deg)}70%{transform:rotate(90deg)}100%{transform:rotate(0deg)}}`}</style>
          <img src={Assets.tiles.icon_rotate.url} style={{ width: "32px", height: "auto", animation: "rotateIcon 2s ease-in-out infinite" }} alt="" />
          <div style={{ fontSize: "22px", textAlign: "center", lineHeight: "1.3", fontWeight: "bold", textShadow: "0 2px 4px rgba(0,0,0,0.5)" }}>
            {langKr ? "가로 모드로" : "Please rotate"}
            <br />
            {langKr ? "플레이해주세요" : "your device"}
          </div>
          <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.8)", textShadow: "0 1px 2px rgba(0,0,0,0.5)" }}>
            {langKr ? "기기를 가로로 돌려주세요" : "Rotate your phone to landscape mode"}
          </div>
        </div>
      )}
    </div>
  );
}

const smallBtn: React.CSSProperties = {
  padding: "6px 14px", fontSize: "12px", fontFamily: "'Noto Sans KR', sans-serif",
  background: "rgba(255,255,255,0.08)", color: "#666",
  border: "1px solid #444", borderRadius: "6px", cursor: "pointer",
};

const playBtn: React.CSSProperties = {
  position: "absolute", bottom: "8%", right: "8%", zIndex: 10,
  width: "80px", height: "80px", borderRadius: "50%",
  background: "rgba(126,200,227,0.25)", color: "#0248e1",
  border: "2px solid #0248e1", fontSize: "16px", fontFamily: "'Noto Sans KR', sans-serif",
  fontWeight: "bold", cursor: "pointer",
  boxShadow: "0 0 16px rgba(126,200,227,0.3)",
};

export default GameComponent;
