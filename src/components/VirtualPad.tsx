import React, { useCallback, useRef } from "react";

interface VirtualPadProps {
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onMoveStop: () => void;
  onJump: () => void;
  onSkill1: () => void;
  onSkill2: () => void;
  onSkill3: () => void;
  onDownStart: () => void;
  onDownEnd: () => void;
}

const btnBase: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  userSelect: "none",
  touchAction: "none",
  transition: "transform 0.1s, opacity 0.1s, background 0.15s",
  cursor: "pointer",
  boxShadow: "0 2px 8px rgba(0,0,0,0.4)",
};

const VirtualPad: React.FC<VirtualPadProps> = ({
  onMoveLeft, onMoveRight, onMoveStop,
  onJump, onSkill1, onSkill2, onSkill3,
  onDownStart, onDownEnd,
}) => {
  const leftHeld = useRef(false);
  const rightHeld = useRef(false);

  if (!window.__gameInput) {
    window.__gameInput = { dirX: 0, jumpPressed: false, skill1Pressed: false, skill2Pressed: false, skill3Pressed: false, downHeld: false };
  }

  const handleLeftD = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    e.preventDefault(); leftHeld.current = true; onMoveLeft();
  }, [onMoveLeft]);
  const handleRightD = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    e.preventDefault(); rightHeld.current = true; onMoveRight();
  }, [onMoveRight]);
  const handleLeftU = useCallback(() => {
    leftHeld.current = false; if (!rightHeld.current) onMoveStop();
  }, [onMoveStop]);
  const handleRightU = useCallback(() => {
    rightHeld.current = false; if (!leftHeld.current) onMoveStop();
  }, [onMoveStop]);

  const circleBtn = (icon: string, onPress: () => void, bg: string, bd: string, clr: string, size: number) => (
    <button
      style={{
        ...btnBase,
        width: size, height: size, borderRadius: "50%",
        background: bg,
        border: `2px solid ${bd}`,
        color: clr,
        fontSize: size * 0.45,
        backdropFilter: "blur(10px)",
        WebkitBackdropFilter: "blur(10px)",
      }}
      onTouchStart={(e) => { e.preventDefault(); onPress(); }}
      onMouseDown={(e) => { e.preventDefault(); onPress(); }}
    >
      {icon}
    </button>
  );

  const arrowBtn = (
    icon: string,
    onDown: (e: React.TouchEvent | React.MouseEvent) => void,
    onUp: () => void
  ) => (
    <button
      style={{
        ...btnBase,
        width: 50, height: 50, borderRadius: "50%",
        background: "rgba(255,255,255,0.18)",
        border: "2px solid rgba(255,255,255,0.35)",
        color: "rgba(255,255,255,0.85)",
        fontSize: 22,
        backdropFilter: "blur(10px)",
        WebkitBackdropFilter: "blur(10px)",
      }}
      onTouchStart={onDown} onTouchEnd={onUp}
      onMouseDown={onDown} onMouseUp={onUp}
    >
      {icon}
    </button>
  );

  return (
    <>
      <div style={{
        position: "fixed", bottom: 20, left: 12, zIndex: 1000,
        display: "flex", flexDirection: "column", gap: 10,
      }}>
        <div style={{ display: "flex", gap: 8 }}>
          {arrowBtn("◀", handleLeftD, handleLeftU)}
          {arrowBtn("▶", handleRightD, handleRightU)}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {circleBtn("⚡", onSkill1, "rgba(100,180,255,0.3)", "rgba(150,210,255,0.5)", "#fff", 48)}
          {circleBtn("🐧", onSkill2, "rgba(255,180,80,0.3)", "rgba(255,210,130,0.5)", "#fff", 48)}
          {circleBtn("💥", onSkill3, "rgba(255,100,100,0.3)", "rgba(255,150,150,0.5)", "#fff", 48)}
        </div>
      </div>

      <div style={{
        position: "fixed", bottom: 20, right: 12, zIndex: 1000,
        display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-end",
      }}>
        {circleBtn("▲", onJump, "rgba(130,200,255,0.3)", "rgba(180,230,255,0.5)", "#fff", 56)}
        <button
          style={{
            ...btnBase,
            width: 44, height: 44, borderRadius: "50%",
            background: "rgba(200,200,255,0.18)",
            border: "2px solid rgba(180,180,255,0.4)",
            color: "rgba(220,230,255,0.8)",
            fontSize: 16,
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
          }}
          onTouchStart={(e) => { e.preventDefault(); onDownStart(); }}
          onTouchEnd={(e) => { e.preventDefault(); onDownEnd(); }}
          onMouseDown={(e) => { e.preventDefault(); onDownStart(); }}
          onMouseUp={(e) => { e.preventDefault(); onDownEnd(); }}
        >▼</button>
      </div>

      <style>{`
        button:active { transform: scale(0.88); opacity: 0.75; }
      `}</style>
    </>
  );
};

export default VirtualPad;
