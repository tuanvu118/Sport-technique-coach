// A new version is fetched in the background. Switch to it at once, but never while somebody is practising.
const busy = () => document.querySelector('.camera, .reading, .result') !== null;

export function followUpdates() {
  const workers = navigator.serviceWorker;
  if (!workers) return;
  let first = !workers.controller;
  let waiting = false;
  const apply = () => { if (waiting && !busy()) location.reload(); };
  workers.addEventListener('controllerchange', () => {
    if (first) { first = false; return; }
    waiting = true;
    apply();
  });
  // Runs after the page for the new address has been drawn.
  addEventListener('hashchange', () => setTimeout(apply));
  // An installed app is often resumed instead of loaded, so look for a new version then too.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void workers.getRegistration().then((r) => r?.update()).catch(() => undefined);
  });
}
