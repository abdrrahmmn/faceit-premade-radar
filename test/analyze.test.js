"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("../lib/analyze.js");

// Yardımcı: geçmiş kaydı üret. f1/f2 = o taraftaki oyuncu id'leri.
const item = (id, f1, f2, winner, at = 1000, status = "finished") => ({
  match_id: id,
  status,
  finished_at: at,
  results: { winner },
  teams: {
    faction1: { players: f1.map((p) => ({ player_id: p, nickname: p })) },
    faction2: { players: f2.map((p) => ({ player_id: p, nickname: p })) },
  },
});

const team = ["a", "b", "c", "d", "e"].map((id) => ({ id, nickname: id.toUpperCase() }));

test("birlikte oynanan maçları grup, map ve ikili bazında sayar", () => {
  const m1 = item("m1", ["a", "b", "c", "x", "y"], ["z1", "z2", "z3", "z4", "z5"], "faction1", 100);
  const m2 = item("m2", ["z1", "z2", "z3", "z4", "z5"], ["a", "b", "c", "x", "y"], "faction1", 200); // abc kaybetti
  const m3 = item("m3", ["a", "b", "q", "w", "r"], ["z1", "z2", "z3", "z4", "z5"], "faction1", 300);
  const m4 = item("m4", ["d", "q", "w", "r", "t"], ["e", "z2", "z3", "z4", "z5"], "faction2", 400); // d vs e
  const solo = item("m5", ["a", "q", "w", "r", "t"], ["z1", "z2", "z3", "z4", "z5"], "faction1");
  const current = item("now", ["a", "b", "c", "d", "e"], ["z1", "z2", "z3", "z4", "z5"], "faction1");

  const histories = {
    a: [m1, m2, m3, solo, current],
    b: [m1, m2, m3, current],
    c: [m1, m2],
    d: [m4],
    e: [m4],
  };
  const mapByMatch = { m1: "de_mirage", m2: "de_mirage", m3: "de_inferno" };

  const r = A.analyzeTeam({ teamPlayers: team, histories, mapByMatch, excludeMatchId: "now" });

  assert.equal(r.scannedMatches, 5); // now hariç
  assert.deepEqual(
    r.groups.map((g) => [g.names.join("+"), g.n, g.w, g.l]),
    [
      ["A+B+C", 2, 1, 1],
      ["A+B", 1, 1, 0],
    ]
  );
  assert.deepEqual(r.groups[0].maps, [{ map: "Mirage", w: 1, l: 1, n: 2 }]);
  assert.equal(r.groups[0].lastAt, 200);

  const ab = r.pairs.find((p) => p.names.join("+") === "A+B");
  assert.deepEqual([ab.n, ab.w, ab.l], [3, 2, 1]);
  assert.deepEqual(ab.maps.map((m) => m.map), ["Mirage", "Inferno"]);

  assert.deepEqual([r.summary.n, r.summary.w, r.summary.l], [3, 2, 1]);
  assert.deepEqual(r.against, [{ ids: ["d", "e"], names: ["D", "E"], n: 1 }]);
  assert.equal(r.unknownMaps, 0);
});

test("bitmemiş/iptal maçları ve kazananı olmayanları atlar, map yoksa ? yazar", () => {
  const ok = item("m1", ["a", "b"], ["x"], "faction1");
  const cancelled = item("m2", ["a", "b"], ["x"], "faction1", 1, "CANCELLED");
  const noWinner = item("m3", ["a", "b"], ["x"], undefined);
  const r = A.analyzeTeam({ teamPlayers: team, histories: { a: [ok, cancelled, noWinner] } });
  assert.equal(r.groups.length, 1);
  assert.equal(r.groups[0].maps[0].map, "?");
  assert.equal(r.unknownMaps, 1);
});

test("togetherMatchIds sadece en az iki üyenin aynı tarafta olduğu maçları döndürür", () => {
  const histories = {
    a: [item("m1", ["a", "b"], ["x"], "faction1"), item("m2", ["a"], ["b"], "faction1"), item("m3", ["a"], ["x"], "faction1")],
  };
  assert.deepEqual(A.togetherMatchIds(team, histories), ["m1"]);
});

test("mapsFromStats ve normMap", () => {
  const maps = A.mapsFromStats([
    { stats: { "Match Id": "1-aaa", Map: "de_ancient" } },
    { stats: { "Match ID": "1-bbb", Map: "de_dust2" } },
    { stats: { Map: "de_nuke" } },
  ]);
  assert.deepEqual(maps, { "1-aaa": "de_ancient", "1-bbb": "de_dust2" });
  assert.equal(A.normMap("de_dust2"), "Dust2");
  assert.equal(A.normMap("Mirage"), "Mirage");
  assert.equal(A.normMap(undefined), "?");
});

test("slimHistoryItem gereksiz alanları atar", () => {
  const s = A.slimHistoryItem({
    match_id: "m1",
    game_mode: "5v5",
    status: "finished",
    finished_at: 5,
    faceit_url: "x",
    results: { winner: "faction2", score: {} },
    teams: { faction1: { nickname: "t", players: [{ player_id: "a", nickname: "A", skill_level: 10 }] } },
  });
  assert.deepEqual(s, {
    match_id: "m1",
    game_mode: "5v5",
    status: "finished",
    finished_at: 5,
    results: { winner: "faction2" },
    teams: { faction1: { players: [{ player_id: "a" }] } },
  });
});

/* ---------- Oyuncu bazında solo / birlikte ---------- */

const st = (id, map, win, k = 20, d = 10, adr = 90, mode = "5v5") => ({ id, map, mode, win, k, d, adr });

test("5v5 olmayan maçlar (1v1 Aim vb.) gruplara ve oyuncu istatistiklerine girmez", () => {
  const aim = { ...item("aim1", ["a", "b"], ["x"], "faction1"), game_mode: "1v1 Aim" };
  const r = A.analyzeTeam({ teamPlayers: team, histories: { a: [aim] } });
  assert.equal(r.scannedMatches, 0);
  const ps = A.playerStats({ teamPlayers: team, histories: {}, statsByPlayer: { a: [st("aim2", "aim_cargo", true, 5, 5, 50, "1v1")] } });
  assert.equal(ps[0].overall.n, 0);
});

test("playerStats solo ve birlikte maçları ayırır, takım arkadaşının penceresindeki maçları da sayar", () => {
  const m1 = item("m1", ["a", "b", "x1", "x2", "x3"], ["z1", "z2", "z3", "z4", "z5"], "faction1"); // a+b kazandı
  const m2 = item("m2", ["a", "x1", "x2", "x3", "x4"], ["z1", "z2", "z3", "z4", "z5"], "faction2"); // a solo kaybetti
  const m3 = item("m3", ["a", "b", "x1", "x2", "x3"], ["z1", "z2", "z3", "z4", "z5"], "faction2"); // a+b kaybetti; a'nın penceresinde yok
  const histories = { a: [m1, m2], b: [m1, m3] };
  const statsByPlayer = { a: [st("m1", "de_mirage", true, 20, 10, 100), st("m2", "de_mirage", false, 10, 20, 60)] };
  const ps = A.playerStats({ teamPlayers: team, histories, statsByPlayer, mapByMatch: { m3: "de_nuke" } });
  const a = ps.find((p) => p.id === "a");
  assert.deepEqual([a.solo.w, a.solo.l, a.together.w, a.together.l], [0, 1, 1, 1]);
  assert.deepEqual(a.maps.Mirage.together, { w: 1, l: 0, n: 1, kd: 2, adr: 100 });
  assert.deepEqual(a.maps.Mirage.solo, { w: 0, l: 1, n: 1, kd: 0.5, adr: 60 });
  // m3 sadece b'nin geçmişinden geldi: W-L sayılır, K/D bilinmez
  assert.deepEqual(a.maps.Nuke.together, { w: 0, l: 1, n: 1, kd: null, adr: null });
  assert.deepEqual(A.playerMap(a, "Mirage", "all"), { w: 1, l: 1, n: 2, kd: 1.25, adr: null });
});

test("mapPool en çok oynanan mapleri seçer ve bu maçın mapini her zaman ekler", () => {
  const p = (maps) => ({ maps: Object.fromEntries(Object.entries(maps).map(([m, n]) => [m, { solo: { w: n, l: 0, n }, together: { w: 0, l: 0, n: 0 } }])) });
  const pool = A.mapPool([p({ Dust2: 9, Mirage: 5, Nuke: 3 }), p({ Mirage: 2, Inferno: 1, "?": 50 })], "Anubis", 3);
  assert.deepEqual(pool, ["Dust2", "Mirage", "Anubis"]);
});

test("vetoRows farka göre SEÇ / BAN / DENK, az örnekte öneri vermez ve lehe göre sıralar", () => {
  const p = (maps) => ({ maps: Object.fromEntries(Object.entries(maps).map(([m, [w, l]]) => [m, { solo: { w, l, n: w + l }, together: { w: 0, l: 0, n: 0 } }])) });
  const them = [p({ Mirage: [2, 8], Nuke: [8, 2], Dust2: [5, 5], Cache: [1, 1] })];
  const us = [p({ Mirage: [7, 3], Nuke: [3, 7], Dust2: [5, 5], Cache: [9, 1] })];
  const rows = A.vetoRows(them, us, ["Mirage", "Nuke", "Dust2", "Cache"]);
  assert.deepEqual(rows.map((r) => [r.map, r.verdict, r.diff]), [
    ["Mirage", "pick", 50],
    ["Dust2", "even", 0],
    ["Nuke", "ban", -50],
    ["Cache", "few", null],
  ]);
});

test("slimProfile: map segmentleri, Elo, hesap tarihi", () => {
  const prof = A.slimProfile(
    { activated_at: "2026-04-29T15:51:44.023Z", friends_ids: ["x"], games: { cs2: { faceit_elo: 1577, skill_level: 8 } } },
    {
      lifetime: { Matches: "580", "Sniper Kill Rate": "0.1", "Average K/D Ratio": "1.12" },
      segments: [
        { label: "Anubis", mode: "5v5", type: "Map", stats: { Matches: "124", "Sniper Kill Rate": "0.32", "Entry Rate": "0.31", "Flashes per Round": "0.69" } },
        { label: "Aim_map", mode: "1v1", type: "Map", stats: { Matches: "5" } },
      ],
    }
  );
  assert.equal(prof.elo, 1577);
  assert.equal(prof.level, 8);
  assert.deepEqual(prof.friends, ["x"]);
  assert.deepEqual(Object.keys(prof.maps), ["Anubis"]);
  assert.equal(prof.maps.Anubis.n, 124);
  assert.equal(prof.life.kd, 1.12);
  assert.equal(A.slimProfile(null, null).life, null);
});

test("roleTags: AWP önde, en fazla 2 etiket, az maçta genel istatistik, yoksa Rifler", () => {
  const prof = {
    life: { n: 500, sniper: 0.02, entry: 0.18, flash: 0.3, util: 3, c1: 0.4, c1n: 100 },
    maps: {
      Anubis: { n: 124, sniper: 0.32, entry: 0.31, flash: 0.69, util: 3.9, c1: 0.48, c1n: 58 },
      Train: { n: 5, sniper: 0.5, entry: 0.5, flash: 1, util: 9, c1: 1, c1n: 50 },
    },
  };
  const anubis = A.roleTags(prof, "Anubis");
  assert.equal(anubis.scope, "Anubis");
  assert.deepEqual(anubis.tags.map((t) => t.key), ["awp", "entry"]);
  assert.equal(anubis.tags[0].value, "%32");
  const train = A.roleTags(prof, "Train");
  assert.equal(train.scope, "genel");
  assert.deepEqual(train.tags.map((t) => t.key), ["rifler"]);
  assert.deepEqual(A.roleTags(null, "Anubis").tags, []);
  const clutch = A.roleTags({ life: { n: 50, c1: 0.6, c1n: 29 }, maps: {} });
  assert.deepEqual(clutch.tags.map((t) => t.key), ["rifler"], "30 denemeden az clutch sayılmaz");
});

test("accountFlag: yeni hesap ve smurf şüphesi", () => {
  const now = Date.parse("2026-12-08T00:00:00Z");
  const old = Date.parse("2020-01-01T00:00:00Z");
  const fresh = Date.parse("2026-11-01T00:00:00Z");
  assert.equal(A.accountFlag({ activatedAt: old, life: { n: 900, kd: 1.5 } }, now), null);
  assert.equal(A.accountFlag({ activatedAt: fresh, life: { n: 40, kd: 1.0 } }, now).key, "new");
  const s = A.accountFlag({ activatedAt: old, life: { n: 60, kd: 1.45 } }, now);
  assert.equal(s.key, "smurf");
  assert.deepEqual(s.reasons, ["toplam 60 maç", "K/D 1.45"]);
  assert.equal(A.accountFlag(null), null);
});

test("friendPairs: tek taraflı listelense de takım içi arkadaşlık bulunur", () => {
  const players = [
    { id: "a", nickname: "A" },
    { id: "b", nickname: "B" },
    { id: "c", nickname: "C" },
  ];
  const pairs = A.friendPairs(players, { a: { friends: ["c", "zz"] }, b: { friends: [] } });
  assert.deepEqual(pairs, [{ ids: ["a", "c"], names: ["A", "C"] }]);
});
