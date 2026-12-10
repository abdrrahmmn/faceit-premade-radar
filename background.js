/* Arka plan: API çağrıları, önbellek ve analiz burada yapılır. */
"use strict";

// Chrome (service worker) yardımcı dosyaları burada yükler; Firefox manifest'teki "scripts" listesiyle yükler.
if (typeof importScripts === "function") importScripts("lib/compat.js", "lib/api.js", "lib/analyze.js");

const DEFAULTS = { apiKey: "", nickname: "", playerId: "", matchCount: 50, showOwnTeam: false };
const HISTORY_TTL_MS = 15 * 60 * 1000;
const PROFILE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_MAP_LOOKUPS = 40;

async function getSettings() {
  const s = await browser.storage.local.get(DEFAULTS);
  const matchCount = Math.min(200, Math.max(10, Number(s.matchCount) || DEFAULTS.matchCount));
  return { ...s, apiKey: String(s.apiKey || "").trim(), matchCount };
}

/* ---------- Önbellek (storage.local) ---------- */

const inflight = new Map();

async function cached(key, ttlMs, loader, force = false) {
  if (!force) {
    const hit = (await browser.storage.local.get(key))[key];
    if (hit && (ttlMs == null || Date.now() - hit.t < ttlMs)) return hit.v;
  }
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    const v = await loader();
    await browser.storage.local.set({ [key]: { t: Date.now(), v } });
    return v;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

async function pruneCache() {
  const all = await browser.storage.local.get(null);
  const stale = Object.keys(all).filter(
    (k) => /^c:(p|p2|prof):/.test(k) && Date.now() - (all[k] && all[k].t) > 2 * PROFILE_TTL_MS
  );
  const maps = Object.keys(all).filter((k) => k.startsWith("c:map:"));
  if (maps.length > 5000) {
    maps.sort((a, b) => all[a].t - all[b].t);
    stale.push(...maps.slice(0, maps.length - 4000));
  }
  if (stale.length) await browser.storage.local.remove(stale);
}

/* ---------- Veri toplama ---------- */

// Oyuncunun son N maçı (taraflar, kazanan) + maç başına istatistik (map, sonuç, K/D, ADR).
function loadPlayer(api, playerId, count, force) {
  return cached(
    `c:p2:${playerId}:${count}`,
    HISTORY_TTL_MS,
    async () => {
      const [history, stats] = await Promise.allSettled([
        api.history(playerId, count),
        api.matchStats(playerId, count),
      ]);
      if (history.status === "rejected") throw history.reason;
      return {
        history: history.value.map(PremadeAnalyze.slimHistoryItem),
        stats: stats.status === "fulfilled" ? PremadeAnalyze.slimStats(stats.value) : [],
      };
    },
    force
  );
}

// Profil (Elo, hesap tarihi, arkadaşlar) + tüm zamanların map bazında rol istatistikleri. Günde bir yenilenir.
function loadProfile(api, playerId, force) {
  return cached(
    `c:prof:${playerId}`,
    PROFILE_TTL_MS,
    async () => {
      const [profile, lifetime] = await Promise.allSettled([api.player(playerId), api.lifetimeStats(playerId)]);
      if (profile.status === "rejected") throw profile.reason;
      return PremadeAnalyze.slimProfile(profile.value, lifetime.status === "fulfilled" ? lifetime.value : null);
    },
    force
  );
}

// İstatistik uç noktasında olmayan maçların mapini maç detayından bulur (kalıcı önbellek).
function loadMatchMap(api, matchId) {
  return cached(`c:map:${matchId}`, null, async () => {
    const m = await api.match(matchId);
    const pick = m && m.voting && m.voting.map && m.voting.map.pick;
    return (Array.isArray(pick) ? pick[0] : pick) || null;
  });
}

function errorInfo(e) {
  const status = e && e.status;
  if ((e && e.invalidToken) || status === 401 || status === 403) {
    return {
      code: "AUTH",
      message: "FACEIT API anahtarı tanınmadı. App Studio → uygulaman → API Keys'teki anahtarı (xxxxxxxx-xxxx-… biçiminde) tekrar kopyala.",
    };
  }
  if (status === 404) return { code: "NOT_FOUND", message: "Maç FACEIT API'de bulunamadı." };
  if (status === 429) return { code: "RATE", message: "FACEIT istek limitine takıldık, biraz sonra tekrar dene." };
  if (e instanceof TypeError) return { code: "NETWORK", message: "Ağ hatası ya da eklentinin open.faceit.com izni yok." };
  return { code: "UNKNOWN", message: String((e && e.message) || e) };
}

async function analyzeRoom(matchId, force) {
  const settings = await getSettings();
  if (!settings.apiKey) return { error: { code: "NO_KEY", message: "Ayarlara FACEIT API anahtarını gir." } };
  const api = FaceitApi.create(settings.apiKey);

  let match;
  try {
    match = await api.match(matchId);
  } catch (e) {
    return { error: errorInfo(e) };
  }

  const factions = Object.entries(match.teams || {}).map(([fk, t]) => ({
    faction: fk,
    name: (t && t.name) || fk,
    players: ((t && t.roster) || []).map((p) => ({
      id: p.player_id,
      nickname: p.nickname,
      level: p.game_skill_level,
    })),
  }));

  // Önce kalıcı oyuncu ID'si (nickname değişse de tutar), yoksa nickname ile eşleştir.
  const me = String(settings.nickname || "").toLowerCase();
  const isMe = (p) => (settings.playerId && p.id === settings.playerId) || (me && (p.nickname || "").toLowerCase() === me);
  const mine = factions.find((f) => f.players.some(isMe)) || null;

  const pick = match.voting && match.voting.map && match.voting.map.pick;
  const rawMap = (Array.isArray(pick) ? pick[0] : pick) || null;
  const currentMap = rawMap ? PremadeAnalyze.normMap(rawMap) : null;

  // Veto karşılaştırması için iki takım da her zaman taranır.
  const teams = await Promise.all(
    factions.map(async (team) => {
      const histories = {};
      const statsByPlayer = {};
      const mapByMatch = {};
      const warnings = [];
      const [loaded, profs] = await Promise.all([
        Promise.allSettled(team.players.map((p) => loadPlayer(api, p.id, settings.matchCount, force))),
        Promise.allSettled(team.players.map((p) => loadProfile(api, p.id))),
      ]);
      // Profil alınamazsa sadece rol/arkadaş bilgisi eksik kalır; analiz devam eder.
      const profiles = {};
      profs.forEach((r, i) => {
        if (r.status === "fulfilled" && r.value) profiles[team.players[i].id] = r.value;
      });
      loaded.forEach((r, i) => {
        const p = team.players[i];
        if (r.status === "fulfilled") {
          histories[p.id] = r.value.history;
          statsByPlayer[p.id] = r.value.stats;
          for (const s of r.value.stats) if (s.map) mapByMatch[s.id] = s.map;
        } else {
          warnings.push(`${p.nickname}: geçmiş alınamadı (${errorInfo(r.reason).message})`);
        }
      });

      const missing = PremadeAnalyze.togetherMatchIds(team.players, histories, matchId)
        .filter((id) => !mapByMatch[id])
        .slice(0, MAX_MAP_LOOKUPS);
      const maps = await Promise.allSettled(missing.map((id) => loadMatchMap(api, id)));
      maps.forEach((r, i) => {
        if (r.status === "fulfilled" && r.value) mapByMatch[missing[i]] = r.value;
      });

      const input = { teamPlayers: team.players, histories, mapByMatch, excludeMatchId: matchId };
      return {
        role: !mine ? "neutral" : team === mine ? "own" : "opponent",
        faction: team.faction,
        name: team.name,
        players: team.players,
        warnings,
        // Arkadaş listeleri panele gönderilmez; sadece takım içindeki eşleşmeler gider.
        profiles: Object.fromEntries(Object.entries(profiles).map(([id, { friends, ...rest }]) => [id, rest])),
        friendPairs: PremadeAnalyze.friendPairs(team.players, profiles),
        stats: PremadeAnalyze.playerStats({ ...input, statsByPlayer }),
        ...PremadeAnalyze.analyzeTeam(input),
      };
    })
  );

  // Rakip önce. Maçta değilsen ilk takım "biz" (referans), ikinci takım "rakip" sayılır.
  const subject = teams.find((t) => t.role === "opponent") || teams[1] || teams[0];
  const reference = teams.find((t) => t.role === "own") || teams.find((t) => t !== subject) || null;
  const pool = PremadeAnalyze.mapPool(teams.flatMap((t) => t.stats), currentMap);
  const veto = PremadeAnalyze.vetoRows(subject.stats, reference ? reference.stats : null, pool);

  pruneCache().catch(() => {});
  return {
    matchId,
    status: match.status,
    currentMap,
    matchCount: settings.matchCount,
    inMatch: !!mine,
    showOwnTeam: !!settings.showOwnTeam,
    subjectFaction: subject.faction,
    referenceFaction: reference ? reference.faction : null,
    pool,
    veto,
    teams: [subject, ...teams.filter((t) => t !== subject)],
  };
}

// Ayarlar kaydedilince: anahtarı sınar, oyuncuyu bulur, kalıcı ID'sini ve doğru yazımını saklar.
async function verify() {
  const settings = await getSettings();
  if (!settings.apiKey) return { ok: false, message: "Önce API anahtarını gir." };
  if (!settings.nickname) return { ok: false, message: "Profil linkini ya da nickname'ini gir." };
  const signal = AbortSignal.timeout(10_000);
  try {
    const p = await FaceitApi.create(settings.apiKey, { signal }).playerByNickname(settings.nickname);
    await browser.storage.local.set({ playerId: p.player_id, nickname: p.nickname });
    const cs2 = (p.games && p.games.cs2) || {};
    return { ok: true, nickname: p.nickname, elo: cs2.faceit_elo, level: cs2.skill_level };
  } catch (e) {
    if (signal.aborted) return { ok: false, message: "FACEIT doğrulama isteği zaman aşımına uğradı. Tekrar dene." };
    if (e && e.status === 404) return { ok: false, message: `"${settings.nickname}" adlı oyuncu bulunamadı. Büyük/küçük harf önemli; en garantisi profil linkini yapıştırmak.` };
    return { ok: false, message: errorInfo(e).message };
  }
}

function handleMessage(msg) {
  if (!msg || typeof msg !== "object") return null;
  if (msg.type === "analyze" && typeof msg.matchId === "string") return analyzeRoom(msg.matchId, !!msg.force);
  if (msg.type === "verify") return verify();
  if (msg.type === "openOptions") return browser.runtime.openOptionsPage().then(() => null);
  return null;
}

// Chrome, dinleyiciden dönen Promise'i cevap olarak kabul etmiyor; sendResponse + `return true` iki tarayıcıda da çalışır.
browser.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  const pending = handleMessage(msg);
  if (!pending) return false;
  pending.then(sendResponse, (e) => sendResponse({ error: errorInfo(e) }));
  return true;
});

browser.action.onClicked.addListener(() => browser.runtime.openOptionsPage());
