/* FACEIT Data API v4 istemcisi (https://open.faceit.com/data/v4). */
"use strict";

const FaceitApi = (() => {
  const BASE = "https://open.faceit.com/data/v4";
  // /players/{id}/history, "from" verilmezse sadece son 1 ayı döndürüyor.
  const HISTORY_FROM = 1262304000; // 2010-01-01

  class ApiError extends Error {
    constructor(status, message, body) {
      super(message);
      this.status = status;
      this.body = body || null;
      // Geçersiz anahtar 401 değil 400 + {"error":"invalid_token"} olarak dönüyor.
      this.invalidToken = !!body && body.error === "invalid_token";
    }
  }

  // Yapıştırılan metinden (ör. "Bearer xxx", boşluklu) UUID biçimli anahtarı ayıklar.
  function cleanKey(raw) {
    const s = String(raw || "").trim();
    const m = s.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    return m ? m[0] : s.replace(/^Bearer\s+/i, "").replace(/\s+/g, "");
  }

  async function sleep(ms, signal) {
    signal?.throwIfAborted();
    let timer;
    let onAbort;
    try {
      await new Promise((resolve, reject) => {
        timer = setTimeout(resolve, ms);
        onAbort = () => reject(signal.reason);
        signal?.addEventListener("abort", onAbort, { once: true });
      });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }

  function makeLimiter(max) {
    let active = 0;
    const queue = [];
    const next = () => {
      if (active >= max || !queue.length) return;
      active++;
      const { fn, resolve, reject } = queue.shift();
      fn().then(resolve, reject).finally(() => {
        active--;
        next();
      });
    };
    return (fn) =>
      new Promise((resolve, reject) => {
        queue.push({ fn, resolve, reject });
        next();
      });
  }

  function create(rawKey, { concurrency = 4, signal } = {}) {
    const apiKey = cleanKey(rawKey);
    const limit = makeLimiter(concurrency);

    function get(path, params = {}) {
      const url = new URL(BASE + path);
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
      }
      return limit(async () => {
        for (let attempt = 0; ; attempt++) {
          const res = await fetch(url, {
            headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
            signal,
          });
          if (res.ok) return res.json();
          if ((res.status === 429 || res.status >= 500) && attempt < 3) {
            const retryAfter = Number(res.headers.get("Retry-After"));
            await sleep(retryAfter > 0 ? retryAfter * 1000 : 800 * 2 ** attempt, signal);
            continue;
          }
          const body = await res.json().catch(() => null);
          signal?.throwIfAborted();
          const detail =
            (body && body.errors && body.errors[0] && body.errors[0].message) ||
            (body && (body.error_description || body.error)) ||
            "";
          throw new ApiError(res.status, `FACEIT API ${res.status}: ${path}${detail ? ` (${detail})` : ""}`, body);
        }
      });
    }

    // limit en fazla 100; daha fazlası için sayfalar.
    async function paged(fetchPage, count) {
      const out = [];
      let offset = 0;
      while (out.length < count) {
        const size = Math.min(100, count - out.length);
        const page = await fetchPage(offset, size);
        const items = (page && page.items) || [];
        out.push(...items);
        if (items.length < size) break;
        offset += items.length;
      }
      return out;
    }

    return {
      playerByNickname: (nickname) => get("/players", { nickname }),
      player: (playerId) => get(`/players/${encodeURIComponent(playerId)}`),
      lifetimeStats: (playerId) => get(`/players/${encodeURIComponent(playerId)}/stats/cs2`),
      match: (matchId) => get(`/matches/${encodeURIComponent(matchId)}`),
      history: (playerId, count) =>
        paged(
          (offset, limit) =>
            get(`/players/${encodeURIComponent(playerId)}/history`, {
              game: "cs2",
              from: HISTORY_FROM,
              offset,
              limit,
            }),
          count
        ),
      matchStats: (playerId, count) =>
        paged(
          (offset, limit) =>
            get(`/players/${encodeURIComponent(playerId)}/games/cs2/stats`, { offset, limit }),
          count
        ),
    };
  }

  return { create, cleanKey, ApiError };
})();

if (typeof module !== "undefined") module.exports = FaceitApi;
