if (!window.matchMedia) {
  window.matchMedia = media => ({
    media,
    matches: false,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  })
}
// Node's Web Storage globals can shadow the jsdom origin's storage.
for (const key of ['localStorage', 'sessionStorage']) {
  if (globalThis.jsdom && globalThis[key] !== globalThis.jsdom.window[key]) {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: globalThis.jsdom.window[key] })
  }
}

