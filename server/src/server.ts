export class Server {
  private readonly GAME_ROOM_PREFIX = "arena_";

  async ping(): Promise<string> {
    return "pong";
  }

  async getMyAccount(): Promise<string> {
    return $sender.account;
  }

  private generateCode(): string {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  async createRoom(): Promise<{ code: string; roomId: string }> {
    let code = this.generateCode();
    const existing = await $global.getGlobalState();
    const codes = (existing as any).roomCodes || {};

    while (codes[code]) {
      code = this.generateCode();
    }

    const roomId = this.GAME_ROOM_PREFIX + code;
    await $global.joinRoom(roomId);
    await $room.updateMyState({ color: "default", ready: false });

    codes[code] = roomId;
    await $global.updateGlobalState({ roomCodes: codes });

    return { code, roomId };
  }

  async joinRoomByCode(code: string): Promise<{ roomId: string }> {
    const upper = code.toUpperCase();
    const existing = await $global.getGlobalState();
    const codes = (existing as any).roomCodes || {};
    const roomId = codes[upper];
    if (!roomId) throw new Error("Room not found");

    const userCount = await $global.countRoomUsers(roomId);
    if (userCount >= 6) throw new Error("Room is full");

    await $global.joinRoom(roomId);
    await $room.updateMyState({ color: "default", ready: false });

    return { roomId };
  }

  async setColor(color: string): Promise<void> {
    await $room.updateMyState({ color });
  }

  async setReady(): Promise<void> {
    await $room.updateMyState({ ready: true });
  }

  async startGame(): Promise<{ success: boolean }> {
    await $room.updateRoomState({ status: "playing" });
    return { success: true };
  }

  async getLobbyState(): Promise<{ code: string; players: any[]; status: string }> {
    const roomState = await $room.getRoomState();
    const roomId = (roomState as any).roomId || "";
    const code = roomId.replace(this.GAME_ROOM_PREFIX, "");

    const allStates = await $room.getAllUserStates();
    const players = allStates.map((s: any) => ({
      account: s.account,
      color: s.color || "default",
      ready: s.ready || false,
    }));

    return {
      code,
      players,
      status: (roomState as any).status || "lobby",
    };
  }

  async joinRoom(roomId: string): Promise<string> {
    return await $global.joinRoom(roomId);
  }

  async joinArena(nickname?: string): Promise<void> {
    await $room.updateMyState({ online: true, nickname: nickname || "", x: 0, y: 0, vx: 0, vy: 0, facing: "right", stunned: false, score: 0 });
  }

  async leaveArena(): Promise<void> {
    await $room.updateMyState({ online: false });
    await $global.leaveRoom();
  }

  async updatePosition(data: {
    x: number; y: number; vx: number; vy: number;
    facing: string; stunned: boolean;
  }): Promise<void> {
    await $room.updateMyState({
      x: data.x, y: data.y,
      vx: data.vx, vy: data.vy,
      facing: data.facing,
      stunned: data.stunned,
      online: true,
    });
  }

  async hitRequest(targetAccount: string, knockbackVx: number, stunMs: number): Promise<void> {
    const targetState = await $room.getUserState(targetAccount);
    const newVx = (targetState.vx || 0) + knockbackVx;
    await $room.updateUserState(targetAccount, {
      vx: newVx,
      stunned: true,
      stunUntil: Date.now() + stunMs,
    });
  }

  async pepeHitRequest(targetAccount: string, knockbackVx: number, stunMs: number): Promise<void> {
    const targetState = await $room.getUserState(targetAccount);
    const newVx = (targetState.vx || 0) + knockbackVx;
    await $room.updateUserState(targetAccount, {
      vx: newVx,
      stunned: true,
      stunUntil: Date.now() + stunMs,
    });
  }

  async remoteStunRequest(targetAccount: string, stunMs: number): Promise<void> {
    await $room.updateUserState(targetAccount, {
      stunned: true,
      stunUntil: Date.now() + stunMs,
    });
  }

  async submitScore(points: number): Promise<{ score: number; firstScoredAt: number }> {
    const myState = await $room.getMyState();
    const newScore = (myState.score || 0) + points;
    const firstScoredAt = myState.firstScoredAt || Date.now();
    await $room.updateMyState({ score: newScore, firstScoredAt });
    return { score: newScore, firstScoredAt };
  }

  async saveMapData(data: {
    mapId: string;
    platforms: { type: string; x: number; y: number }[];
    objects: { type: string; x: number; y: number }[];
  }): Promise<{ success: boolean }> {
    const state = await $global.getGlobalState();
    const mapEditor = (state as any).mapEditor || {};
    mapEditor[data.mapId] = {
      platforms: data.platforms,
      objects: data.objects,
      updatedAt: Date.now(),
    };
    await $global.updateGlobalState({ mapEditor });
    return { success: true };
  }

  async getMapData(mapId: string): Promise<{
    platforms: { type: string; x: number; y: number }[];
    objects: { type: string; x: number; y: number }[];
  } | null> {
    const state = await $global.getGlobalState();
    const mapEditor = (state as any).mapEditor || {};
    const entry = mapEditor[mapId];
    if (!entry) return null;
    return {
      platforms: entry.platforms || [],
      objects: entry.objects || [],
    };
  }

  async submitRankingScore(data: {
    nickname: string;
    score: number;
    wins: number;
  }): Promise<{ rank: number }> {
    const existing = await $global.getCollectionItem("rankings", $sender.account);
    const bestScore = existing ? Math.max((existing as any).score || 0, data.score) : data.score;
    const bestWins = existing ? Math.max((existing as any).wins || 0, data.wins) : data.wins;

    if (existing) {
      await $global.updateCollectionItem("rankings", {
        __id: $sender.account,
        account: $sender.account,
        nickname: data.nickname || (existing as any).nickname,
        score: bestScore,
        wins: bestWins,
        updatedAt: Date.now(),
      });
    } else {
      await $global.addCollectionItem("rankings", {
        __id: $sender.account,
        account: $sender.account,
        nickname: data.nickname,
        score: bestScore,
        wins: bestWins,
        updatedAt: Date.now(),
      });
    }

    const allItems = await $global.getCollectionItems("rankings", {
      orderBy: [{ field: "score", direction: "desc" }],
      limit: 100,
    });
    const myRank = allItems.findIndex((item: any) => item.account === $sender.account) + 1;
    return { rank: myRank };
  }

  async getRankings(): Promise<{ account: string; nickname: string; score: number; wins: number }[]> {
    const items = await $global.getCollectionItems("rankings", {
      orderBy: [{ field: "score", direction: "desc" }],
      limit: 100,
    });
    return items.map((item: any) => ({
      account: item.account,
      nickname: item.nickname || "???",
      score: item.score || 0,
      wins: item.wins || 0,
    }));
  }
}
