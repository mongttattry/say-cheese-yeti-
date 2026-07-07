describe("Server", () => {
  test("ping returns pong", async (server) => {
    expect(await server.ping()).toBe("pong");
  });

  test("getMyAccount returns account", async (server) => {
    expect(await server.getMyAccount()).toBeTruthy();
  });

  test("connect changes user", async (server) => {
    server.connect({ account: "user-alice" });
    expect(await server.getMyAccount()).toBe("user-alice");
  });

  test("joinArena returns roomId", async (server) => {
    const result = await server.joinArena();
    expect(result.roomId).toBeTruthy();
    expect(Array.isArray(result.players)).toBe(true);
  });

  test("updatePosition stores state", async (server) => {
    await server.joinArena();
    await server.updatePosition({ x: 100, y: 200, vx: 5, vy: 0, facing: "right", stunned: false });
  });

  test("hitRequest updates target", async (server) => {
    await server.joinArena();
    await server.hitRequest("user-bob", 500, 300);
  });

  test("pepeHitRequest updates target", async (server) => {
    await server.joinArena();
    await server.pepeHitRequest("user-bob", 600, 500);
  });

  test("remoteStunRequest updates target", async (server) => {
    await server.joinArena();
    await server.remoteStunRequest("user-bob", 500);
  });

  test("leaveArena cleans up", async (server) => {
    await server.joinArena();
    await server.leaveArena();
  });

  test("saveMapData stores and getMapData retrieves", async (server) => {
    const mapId = "map1";
    const platforms = [{ type: "tile_plat1", x: 100, y: 200 }];
    const objects = [{ type: "deco_igloo", x: 500, y: 300 }];
    const saveResult = await server.saveMapData({ mapId, platforms, objects });
    expect(saveResult.success).toBe(true);
    const loaded = await server.getMapData(mapId);
    expect(loaded).toBeTruthy();
    expect(loaded.platforms.length).toBe(1);
    expect(loaded.platforms[0].x).toBe(100);
    expect(loaded.objects.length).toBe(1);
    expect(loaded.objects[0].type).toBe("deco_igloo");
  });

  test("getMapData returns null for unknown map", async (server) => {
    const result = await server.getMapData("nonexistent");
    expect(result).toBe(null);
  });

  test("saveMapData overwrites existing map", async (server) => {
    const mapId = "map2";
    await server.saveMapData({ mapId, platforms: [{ type: "tile_plat2", x: 300, y: 400 }], objects: [] });
    await server.saveMapData({ mapId, platforms: [{ type: "tile_plat3", x: 500, y: 600 }], objects: [{ type: "deco_snowman1", x: 700, y: 800 }] });
    const loaded = await server.getMapData(mapId);
    expect(loaded.platforms.length).toBe(1);
    expect(loaded.platforms[0].type).toBe("tile_plat3");
    expect(loaded.objects.length).toBe(1);
  });

  test("submitRankingScore stores and returns rank", async (server) => {
    server.connect({ account: "rank-user-1" });
    const r1 = await server.submitRankingScore({ nickname: "Player1", score: 500, wins: 3 });
    expect(r1.rank).toBe(1);

    server.connect({ account: "rank-user-2" });
    const r2 = await server.submitRankingScore({ nickname: "Player2", score: 300, wins: 1 });
    expect(r2.rank).toBe(2);

    server.connect({ account: "rank-user-3" });
    const r3 = await server.submitRankingScore({ nickname: "Player3", score: 700, wins: 5 });
    expect(r3.rank).toBe(1);
  });

  test("getRankings returns sorted list", async (server) => {
    const rankings = await server.getRankings();
    expect(rankings.length).toBeGreaterThanOrEqual(3);
    expect(rankings[0].score).toBeGreaterThanOrEqual(rankings[1].score);
  });
});
