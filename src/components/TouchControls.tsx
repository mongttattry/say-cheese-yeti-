import React, { useState, useRef } from "react";

interface Props {
  enabled: boolean;
  onDir: (dx: number, dy: number) => void;
  onJump: () => void;
  onSkill: (key: "Q" | "W" | "E") => void;
}

const glassBg = "rgba(126, 200, 227, 0.25)";
const glassBorder = "1px solid rgba(255,255,255,0.3)";
const REST_OPACITY = 0.8;
const ACTIVE_OPACITY = 0.95;

const TouchControls: React.FC<Props> = ({ enabled, onDir, onJump, onSkill }) => {
  const [active, setActive] = useState(false);
  const holdRef = useRef<Record<string, boolean>>({});
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (!enabled) return null;

  const resetHide = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setActive(false), 3000);
  };

  const opacity = active ? ACTIVE_OPACITY : REST_OPACITY;
  const scale = active ? 1 : 0.92;

  const btnBase: React.CSSProperties = {
    background: glassBg,
    border: glassBorder,
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "rgba(255,255,255,0.9)",
    fontFamily: "'Noto Sans KR', sans-serif",
    fontWeight: "bold",
    userSelect: "none",
    WebkitTapHighlightColor: "transparent",
    backdropFilter: "blur(8px)",
    WebkitBackdropFilter: "blur(8px)",
    boxShadow: "0 4px 16px rgba(0,0,0,0.4)",
  };

  const dirBtn = (arrow: string, dx: number, dy: number, style: React.CSSProperties) => (
    <div style={{ ...btnBase, ...style }}
      onTouchStart={e => { e.stopPropagation(); e.preventDefault(); setActive(true); resetHide(); onDir(dx, dy); }}
      onTouchEnd={e => { e.stopPropagation(); e.preventDefault(); onDir(0, 0); }}
      onTouchCancel={e => { e.stopPropagation(); onDir(0, 0); }}
    >{arrow}</div>
  );

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, pointerEvents: "none", opacity, transition: "opacity 0.3s" }}>
      {/* D-Pad Left */}
      <div style={{ position: "absolute", left: "max(16px, 6%)", bottom: "max(80px, 14%)", transform: `scale(${scale})`, transition: "transform 0.2s", transformOrigin: "bottom left", pointerEvents: "auto" }}>
        <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.55)", marginBottom: 4, fontFamily: "'Noto Sans KR', sans-serif", textAlign: "center" }}>MOVE</div>
        <div style={{ position: "relative", width: 120, height: 120 }}>
          {dirBtn("▲", 0, -1, { position: "absolute", top: 0, left: 36, width: 48, height: 48 })}
          {dirBtn("▼", 0, 1, { position: "absolute", bottom: 0, left: 36, width: 48, height: 48 })}
          {dirBtn("◀", -1, 0, { position: "absolute", left: 0, top: 36, width: 48, height: 48 })}
          {dirBtn("▶", 1, 0, { position: "absolute", right: 0, top: 36, width: 48, height: 48 })}
        </div>
      </div>

      {/* Action Buttons Right */}
      <div style={{ position: "absolute", right: "max(16px, 6%)", bottom: "max(80px, 14%)", transform: `scale(${scale})`, transition: "transform 0.2s", transformOrigin: "bottom right", pointerEvents: "auto" }}>
        <div style={{ fontSize: "10px", color: "rgba(255,255,255,0.55)", marginBottom: 4, fontFamily: "'Noto Sans KR', sans-serif", textAlign: "center" }}>Q/W/E SKILLS</div>
        <div style={{ position: "relative", width: 130, height: 150 }}>
          <div style={{ ...btnBase, position: "absolute", right: 0, bottom: 8, width: 68, height: 68, fontSize: 13 }}
            onTouchStart={e => { e.stopPropagation(); e.preventDefault(); setActive(true); resetHide(); onJump(); }}>
            <div style={{ textAlign: "center", lineHeight: 1.1 }}><div style={{ fontSize: 8 }}>␣</div><div>JUMP</div></div>
          </div>
          <div style={{ ...btnBase, position: "absolute", right: 60, bottom: 78, width: 42, height: 42, fontSize: 15 }}
            onTouchStart={e => { e.stopPropagation(); e.preventDefault(); setActive(true); resetHide(); onSkill("Q"); }}>Q</div>
          <div style={{ ...btnBase, position: "absolute", right: 20, bottom: 94, width: 42, height: 42, fontSize: 15 }}
            onTouchStart={e => { e.stopPropagation(); e.preventDefault(); setActive(true); resetHide(); onSkill("W"); }}>W</div>
          <div style={{ ...btnBase, position: "absolute", right: -12, bottom: 66, width: 42, height: 42, fontSize: 15 }}
            onTouchStart={e => { e.stopPropagation(); e.preventDefault(); setActive(true); resetHide(); onSkill("E"); }}>E</div>
        </div>
      </div>
    </div>
  );
};

export default TouchControls;
