/* Chrome'da `browser` yok; MV3'te `chrome.*` API'leri de Promise döndürdüğü için aynı nesne yeterli. */
"use strict";
if (typeof globalThis.browser === "undefined" && typeof globalThis.chrome !== "undefined") {
  globalThis.browser = globalThis.chrome;
}
