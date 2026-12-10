"use strict";

const DEFAULTS = { apiKey: "", nickname: "", matchCount: 50, showOwnTeam: false };
const ORIGINS = { origins: ["https://open.faceit.com/*", "https://www.faceit.com/*"] };
const $ = (id) => document.getElementById(id);

function setStatus(text, kind = "") {
  $("status").textContent = text;
  $("status").className = kind;
}

async function checkPermissions() {
  $("perm").hidden = await browser.permissions.contains(ORIGINS);
}

async function load() {
  const s = await browser.storage.local.get(DEFAULTS);
  $("apiKey").value = s.apiKey;
  $("nickname").value = s.nickname;
  $("matchCount").value = s.matchCount;
  $("showOwnTeam").checked = !!s.showOwnTeam;
  await checkPermissions();
}

// lib/api.js'teki cleanKey ile aynı: yapıştırılan metinden UUID biçimli anahtarı ayıklar.
function cleanKey(raw) {
  const s = String(raw || "").trim();
  const m = s.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  return m ? m[0] : s.replace(/^Bearer\s+/i, "").replace(/\s+/g, "");
}

// "https://www.faceit.com/en/players/Nick/stats/cs2" ya da "Nick" -> "Nick"
function parseNickname(raw) {
  const s = String(raw || "").trim();
  const m = s.match(/faceit\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?players(?:-modal)?\/([^/?#\s]+)/i);
  if (!m) return s.replace(/^@/, "");
  try {
    return decodeURIComponent(m[1]);
  } catch (_) {
    return m[1];
  }
}

async function save() {
  const matchCount = Math.min(200, Math.max(10, Number($("matchCount").value) || DEFAULTS.matchCount));
  $("matchCount").value = matchCount;
  const apiKey = cleanKey($("apiKey").value);
  $("apiKey").value = apiKey;
  const nickname = parseNickname($("nickname").value);
  $("nickname").value = nickname;
  const prev = await browser.storage.local.get({ nickname: "" });
  const values = { apiKey, nickname, matchCount, showOwnTeam: $("showOwnTeam").checked };
  // Nickname değiştiyse eski oyuncu ID'si geçersiz; doğrulamada yeniden bulunur.
  if (prev.nickname.toLowerCase() !== nickname.toLowerCase()) values.playerId = "";
  await browser.storage.local.set(values);
}

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const submit = e.currentTarget.querySelector('button[type="submit"]');
  if (submit.disabled) return;
  submit.disabled = true;
  let saved = false;
  let responseTimer;
  try {
    await save();
    saved = true;
    if (!$("apiKey").value) {
      setStatus("Kaydedildi. Doğrulama için API anahtarı gerekli.", "err");
      return;
    }
    setStatus("Doğrulanıyor…");
    const timeout = new Promise((resolve) => {
      responseTimer = setTimeout(() => resolve({
        message: "Eklentinin arka planı zamanında yanıt vermedi. Tekrar dene.",
      }), 15_000);
    });
    const r = await Promise.race([browser.runtime.sendMessage({ type: "verify" }), timeout]);
    if (r?.ok) {
      $("nickname").value = r.nickname;
      setStatus(`Kaydedildi ✓ ${r.nickname} · ${r.elo ?? "?"} Elo · Seviye ${r.level ?? "?"}`, "ok");
    } else {
      setStatus(r?.message || r?.error?.message || "Eklentinin arka planından doğrulama yanıtı gelmedi.", "err");
    }
  } catch {
    const message = saved
      ? "Eklentinin arka planına ulaşılamadı. Eklentiyi yeniden yükleyip tekrar dene."
      : "Ayarlar kaydedilemedi. Tekrar dene.";
    setStatus(message, "err");
  } finally {
    clearTimeout(responseTimer);
    submit.disabled = false;
  }
});

$("grant").addEventListener("click", async () => {
  await browser.permissions.request(ORIGINS);
  await checkPermissions();
});

$("clear").addEventListener("click", async () => {
  const all = await browser.storage.local.get(null);
  await browser.storage.local.remove(Object.keys(all).filter((k) => k.startsWith("c:")));
  setStatus("Önbellek temizlendi.", "ok");
});

load();
