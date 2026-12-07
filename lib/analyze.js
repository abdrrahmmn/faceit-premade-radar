/*
 * Premade analizi: tarayıcı API'si kullanmayan saf fonksiyonlar.
 *
 * Fikir: her maçın tek bir match_id'si var. Takımdaki her oyuncunun geçmişini
 * çekip match_id'ye göre birleştiriyoruz; aynı maçta aynı tarafta (faction)
 * görünen oyuncular o maça birlikte girmiştir.
 */
"use strict";

const PremadeAnalyze = (() => {
  function normMap(raw) {
    if (!raw) return "?";
    const s = String(raw).trim().replace(/^(de|cs|ar)_/i, "");
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : "?";
  }

  // API'den gelen ham geçmiş kaydını, ihtiyacımız olan alanlara indirger (önbellek için).
  function slimHistoryItem(item) {
    const teams = {};
    for (const [fk, team] of Object.entries((item && item.teams) || {})) {
      teams[fk] = { players: ((team && team.players) || []).map((p) => ({ player_id: p.player_id })) };
    }
    return {
      match_id: item.match_id,
      game_mode: item.game_mode,
      status: item.status,
      finished_at: item.finished_at || item.started_at || 0,
      results: { winner: item.results && item.results.winner },
      teams,
    };
  }

  // Sadece 5v5 maçlar sayılır ("1v1 Aim", wingman vb. elenir). Alan yoksa kabul edilir.
  const is5v5 = (mode) => mode == null || mode === "" || String(mode).toLowerCase() === "5v5";

  // /games/cs2/stats kaydını önbellek için küçültür.
  function slimStats(items) {
    const out = [];
    for (const item of items || []) {
      const s = (item && item.stats) || item || {};
      const id = s["Match Id"] || s["Match ID"] || s.match_id;
      if (!id) continue;
      out.push({
        id,
        map: s["Map"] || s.map || null,
        mode: s["Game Mode"] || null,
        win: String(s["Result"]) === "1",
        k: Number(s["Kills"]) || 0,
        d: Number(s["Deaths"]) || 0,
        adr: s["ADR"] != null && s["ADR"] !== "" ? Number(s["ADR"]) : null,
      });
    }
    return out;
  }

  // /games/cs2/stats kayıtlarından matchId -> map eşlemesi çıkarır.
  function mapsFromStats(items) {
    const out = {};
    for (const item of items || []) {
      const s = (item && item.stats) || item || {};
      const id = s["Match Id"] || s["Match ID"] || s.match_id;
      const map = s["Map"] || s.map;
      if (id && map) out[id] = map;
    }
    return out;
  }

  function indexMatches(teamPlayers, histories, excludeMatchId) {
    const ids = new Set(teamPlayers.map((p) => p.id));
    const matches = new Map();
    for (const p of teamPlayers) {
      for (const item of histories[p.id] || []) {
        const id = item && item.match_id;
        if (!id || id === excludeMatchId || matches.has(id)) continue;
        if (item.status && String(item.status).toUpperCase() !== "FINISHED") continue;
        if (!is5v5(item.game_mode)) continue;
        const winner = item.results && item.results.winner;
        if (!winner) continue;
        const sides = {};
        for (const [fk, team] of Object.entries(item.teams || {})) {
          const present = ((team && team.players) || [])
            .map((x) => x.player_id)
            .filter((pid) => ids.has(pid));
          if (present.length) sides[fk] = present;
        }
        matches.set(id, { id, sides, winner, at: item.finished_at || 0 });
      }
    }
    return matches;
  }

  // Map bilgisi gereken maçlar: en az iki takım üyesinin aynı tarafta olduğu maçlar.
  function togetherMatchIds(teamPlayers, histories, excludeMatchId) {
    const out = [];
    for (const m of indexMatches(teamPlayers, histories, excludeMatchId).values()) {
      if (Object.values(m.sides).some((s) => s.length >= 2)) out.push(m.id);
    }
    return out;
  }

  function newRecord() {
    return { n: 0, w: 0, l: 0, maps: {}, lastAt: 0 };
  }

  function addResult(rec, map, win, at) {
    rec.n++;
    if (win) rec.w++;
    else rec.l++;
    const m = rec.maps[map] || (rec.maps[map] = { w: 0, l: 0 });
    if (win) m.w++;
    else m.l++;
    if (at > rec.lastAt) rec.lastAt = at;
  }

  function finalize(rec) {
    const maps = Object.entries(rec.maps)
      .map(([map, { w, l }]) => ({ map, w, l, n: w + l }))
      .sort((a, b) => b.n - a.n || b.w / b.n - a.w / a.n || a.map.localeCompare(b.map));
    return { n: rec.n, w: rec.w, l: rec.l, lastAt: rec.lastAt, maps };
  }

  /**
   * @param {object} p
   * @param {{id:string,nickname:string}[]} p.teamPlayers  analiz edilen takımın kadrosu
   * @param {Record<string, object[]>} p.histories        playerId -> geçmiş maçlar
   * @param {Record<string, string>} p.mapByMatch          matchId -> map adı
   * @param {string} [p.excludeMatchId]                     şu anki maç (sayılmaz)
   */
  function analyzeTeam({ teamPlayers, histories, mapByMatch = {}, excludeMatchId }) {
    const nick = Object.fromEntries(teamPlayers.map((p) => [p.id, p.nickname]));
    const order = new Map(teamPlayers.map((p, i) => [p.id, i]));
    const sortIds = (list) => [...list].sort((a, b) => order.get(a) - order.get(b));

    const matches = indexMatches(teamPlayers, histories, excludeMatchId);
    const groups = new Map();
    const pairs = new Map();
    const summary = newRecord();
    let unknownMaps = 0;

    const pair = (a, b) => {
      const ids = sortIds([a, b]);
      const key = ids.join("|");
      let r = pairs.get(key);
      if (!r) pairs.set(key, (r = { ids, together: newRecord(), against: 0 }));
      return r;
    };

    for (const m of matches.values()) {
      const map = normMap(mapByMatch[m.id]);
      const sides = Object.entries(m.sides);
      let counted = false;

      for (const [fk, present] of sides) {
        if (present.length < 2) continue;
        const win = fk === m.winner;
        const ids = sortIds(present);
        const key = ids.join("|");
        let g = groups.get(key);
        if (!g) groups.set(key, (g = { ids, rec: newRecord() }));
        addResult(g.rec, map, win, m.at);
        addResult(summary, map, win, m.at);
        for (let i = 0; i < ids.length; i++)
          for (let j = i + 1; j < ids.length; j++) addResult(pair(ids[i], ids[j]).together, map, win, m.at);
        counted = true;
      }
      if (counted && map === "?") unknownMaps++;

      for (let i = 0; i < sides.length; i++)
        for (let j = i + 1; j < sides.length; j++)
          for (const a of sides[i][1]) for (const b of sides[j][1]) pair(a, b).against++;
    }

    const names = (ids) => ids.map((id) => nick[id] || id);

    return {
      scannedMatches: matches.size,
      unknownMaps,
      summary: finalize(summary),
      groups: [...groups.values()]
        .map((g) => ({ ids: g.ids, names: names(g.ids), ...finalize(g.rec) }))
        .sort((a, b) => b.n - a.n || b.ids.length - a.ids.length),
      pairs: [...pairs.values()]
        .filter((p) => p.together.n > 0)
        .map((p) => ({ ids: p.ids, names: names(p.ids), ...finalize(p.together) }))
        .sort((a, b) => b.n - a.n),
      against: [...pairs.values()]
        .filter((p) => p.against > 0)
        .map((p) => ({ ids: p.ids, names: names(p.ids), n: p.against }))
        .sort((a, b) => b.n - a.n),
    };
  }

  /* ---------- Oyuncu bazında map istatistikleri (solo / birlikte) ---------- */

  const bucket = () => ({ w: 0, l: 0, n: 0, k: 0, d: 0, kdN: 0, adrSum: 0, adrN: 0 });

  function addTo(b, win, s) {
    b.n++;
    if (win) b.w++;
    else b.l++;
    if (s) {
      b.k += s.k;
      b.d += s.d;
      b.kdN++;
      if (s.adr != null && !Number.isNaN(s.adr)) {
        b.adrSum += s.adr;
        b.adrN++;
      }
    }
  }

  function finBucket(b) {
    return {
      w: b.w,
      l: b.l,
      n: b.n,
      kd: b.kdN && b.d ? Math.round((100 * b.k) / b.d) / 100 : b.kdN ? b.k : null,
      adr: b.adrN ? Math.round(b.adrSum / b.adrN) : null,
    };
  }

  /**
   * Her oyuncu için map bazında solo ve birlikte sonuçlar.
   * "Birlikte" = şu anki takım arkadaşlarından en az biri aynı taraftaydı.
   *
   * Kaynaklar:
   *  1) oyuncunun kendi son N maçının istatistikleri (W-L + K/D + ADR)
   *  2) takım arkadaşlarının geçmişinde görünen ama oyuncunun kendi penceresinde olmayan
   *     birlikte maçlar (sadece W-L). Böylece grup kartındaki sayıyla tutarlı olur.
   */
  function playerStats({ teamPlayers, histories, statsByPlayer = {}, mapByMatch = {}, excludeMatchId }) {
    const matches = indexMatches(teamPlayers, histories, excludeMatchId);
    const sideOf = (m, pid) => {
      for (const [fk, present] of Object.entries(m.sides)) if (present.includes(pid)) return { fk, present };
      return null;
    };

    return teamPlayers.map((p) => {
      const maps = {};
      const solo = bucket();
      const together = bucket();
      const seen = new Set();
      const add = (map, isTogether, win, s) => {
        const key = normMap(map);
        const row = maps[key] || (maps[key] = { solo: bucket(), together: bucket() });
        addTo(isTogether ? row.together : row.solo, win, s);
        addTo(isTogether ? together : solo, win, s);
      };

      for (const s of statsByPlayer[p.id] || []) {
        if (!s.id || s.id === excludeMatchId || seen.has(s.id) || !is5v5(s.mode)) continue;
        seen.add(s.id);
        const m = matches.get(s.id);
        const side = m && sideOf(m, p.id);
        add(s.map, !!side && side.present.length >= 2, s.win, s);
      }
      for (const m of matches.values()) {
        if (seen.has(m.id)) continue;
        const side = sideOf(m, p.id);
        if (!side || side.present.length < 2) continue;
        seen.add(m.id);
        add(mapByMatch[m.id], true, side.fk === m.winner, null);
      }

      const out = {};
      for (const [map, r] of Object.entries(maps)) out[map] = { solo: finBucket(r.solo), together: finBucket(r.together) };
      const all = bucket();
      for (const b of [solo, together]) for (const k of Object.keys(all)) all[k] += b[k];
      return {
        id: p.id,
        nickname: p.nickname,
        level: p.level,
        overall: finBucket(all),
        solo: finBucket(solo),
        together: finBucket(together),
        maps: out,
      };
    });
  }

  const wlOf = (r) => (r ? { w: r.w, l: r.l, n: r.n } : { w: 0, l: 0, n: 0 });
  const sumWL = (a, b) => ({ w: a.w + b.w, l: a.l + b.l, n: a.n + b.n });

  // Oyuncunun bir mapteki sonucu: mode = "all" | "solo" | "together"
  function playerMap(player, map, mode = "all") {
    const r = player.maps[map];
    if (!r) return { w: 0, l: 0, n: 0, kd: null, adr: null };
    if (mode !== "all") return r[mode];
    const n = r.solo.n + r.together.n;
    const kdParts = [r.solo, r.together].filter((x) => x.kd != null);
    return {
      w: r.solo.w + r.together.w,
      l: r.solo.l + r.together.l,
      n,
      kd: kdParts.length
        ? Math.round((100 * kdParts.reduce((s, x) => s + x.kd * x.n, 0)) / kdParts.reduce((s, x) => s + x.n, 0)) / 100
        : null,
      adr: null,
    };
  }

  // Takımın bir mapteki toplamı (5 oyuncunun kişisel sonuçlarının toplamı).
  function teamMap(players, map, mode = "all") {
    return players.reduce((acc, p) => sumWL(acc, wlOf(playerMap(p, map, mode))), { w: 0, l: 0, n: 0 });
  }

  // Gösterilecek map havuzu: iki takımda en çok oynanan mapler (+ bu maçın mapi).
  function mapPool(allPlayers, currentMap, size = 7) {
    const count = {};
    for (const p of allPlayers)
      for (const [map, r] of Object.entries(p.maps)) if (map !== "?") count[map] = (count[map] || 0) + r.solo.n + r.together.n;
    const pool = Object.keys(count).sort((a, b) => count[b] - count[a] || a.localeCompare(b)).slice(0, size);
    if (currentMap && currentMap !== "?" && !pool.includes(currentMap)) {
      if (pool.length >= size) pool.pop();
      pool.push(currentMap);
    }
    return pool;
  }

  /**
   * Veto satırları: her map için "biz" (reference) ve "rakip" (subject) oranı.
   * diff > 0 = bizim lehimize. Örnek sayısı azsa öneri verilmez.
   */
  function vetoRows(subjectPlayers, referencePlayers, pool, { threshold = 10, minSample = 8 } = {}) {
    const pct = (r) => (r.n ? Math.round((100 * r.w) / r.n) : null);
    return pool
      .map((map) => {
        const them = teamMap(subjectPlayers, map);
        const us = referencePlayers ? teamMap(referencePlayers, map) : null;
        const enough = them.n >= minSample && (!us || us.n >= minSample);
        const diff = us && enough ? pct(us) - pct(them) : null;
        let verdict = "few";
        if (diff != null) verdict = diff >= threshold ? "pick" : diff <= -threshold ? "ban" : "even";
        else if (!us && enough) verdict = "none";
        return { map, them, us, diff, verdict };
      })
      .sort((a, b) => (b.diff ?? -1000) - (a.diff ?? -1000) || b.them.n - a.them.n);
  }

  return {
    normMap,
    slimHistoryItem,
    slimStats,
    mapsFromStats,
    togetherMatchIds,
    analyzeTeam,
    playerStats,
    playerMap,
    teamMap,
    mapPool,
    vetoRows,
  };
})();

if (typeof module !== "undefined") module.exports = PremadeAnalyze;
