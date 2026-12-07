#!/usr/bin/env node
/*
 * Firefox ve Chrome paketlerini üretir (bağımlılık yok):
 *   node scripts/build.mjs          -> dist/firefox/, dist/chrome/ ve dist/*.zip
 *
 * Kaynaktaki manifest.json Firefox içindir (repo kökü doğrudan Firefox'a yüklenebilsin diye).
 * Chrome manifest'i ondan türetilir: service worker arka planı, PNG ikonlar, Firefox'a özel alanlar yok.
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const FILES = ["background.js", "content.js", "lib", "options", "icons", "LICENSE"];

const base = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
const pngIcons = { 16: "icons/icon-16.png", 32: "icons/icon-32.png", 48: "icons/icon-48.png", 128: "icons/icon-128.png" };

const manifests = {
  firefox: base,
  chrome: (() => {
    const m = structuredClone(base);
    delete m.browser_specific_settings;
    m.background = { service_worker: "background.js" };
    m.icons = pngIcons;
    m.action = { ...m.action, default_icon: { 16: pngIcons[16], 32: pngIcons[32] } };
    m.minimum_chrome_version = "120";
    return m;
  })(),
};

rmSync(dist, { recursive: true, force: true });
for (const [target, manifest] of Object.entries(manifests)) {
  const out = join(dist, target);
  mkdirSync(out, { recursive: true });
  for (const f of FILES) cpSync(join(root, f), join(out, f), { recursive: true });
  writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  const zip = join(dist, `premade-radar-${target}-${manifest.version}.zip`);
  if (existsSync(zip)) rmSync(zip);
  execFileSync("zip", ["-qr", "-X", zip, "."], { cwd: out });
  console.log(`${target}: ${zip}`);
}
