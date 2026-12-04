// Swift <-> JS köprüsü. Swift tarafı: window.webkit.messageHandlers.pt
window.PT = window.PT || {};
PT.bridge = {
  post(type, payload = {}) {
    const h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.pt;
    if (h) h.postMessage({ type, ...payload });
    else console.log("[bridge]", type, payload);
  },
};
window.addEventListener("error", (e) => PT.bridge.post("error", { message: String(e.message), source: `${e.filename}:${e.lineno}` }));
window.addEventListener("unhandledrejection", (e) => PT.bridge.post("error", { message: String(e.reason && e.reason.stack || e.reason) }));
