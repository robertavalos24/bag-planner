// Shared by the front page and the planner: the Install app button and the offline worker.

// Chrome, Edge and Android hand over their install prompt; Safari installs from its own menu, so the button explains where.
export function setupInstall(buttons, say) {
  const list = [].concat(buttons).filter(Boolean), show = (on) => { for (const b of list) b.hidden = !on; };
  const ua = navigator.userAgent;
  const iOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPads report a Mac
  const macSafari = !iOS && /Macintosh/.test(ua) && /Version\/(1[7-9]|[2-9]\d)\./.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(ua);
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const howTo = iOS ? 'To install: tap the Share button, then “Add to Home Screen”.' : macSafari ? 'To install: open the File menu, then choose “Add to Dock”.' : '';
  let prompt = null;
  if (howTo && !installed()) show(true);
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; show(true); });
  addEventListener('appinstalled', () => { prompt = null; show(false); say('Installed. Stitch Draft now opens from your apps, even without a connection.', 5000); });
  const click = () => {
    if (prompt) { const p = prompt; prompt = null; show(false); try { p.prompt().catch(() => {}); } catch (e) { /* the browser refused */ } return; }
    say(howTo || 'Use your browser’s menu to install this page as an app.', 7000);
  };
  for (const b of list) b.onclick = click;
}

export function keepOffline() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
    // the font list was loaded before the offline worker took over: hand it over, so the logos look the same offline
    navigator.serviceWorker.ready.then((reg) => {
      const lists = [...document.querySelectorAll('link[rel=stylesheet]')].map((l) => l.href).filter((u) => u.startsWith('https://fonts.googleapis.com/'));
      if (lists.length) reg.active?.postMessage({ keep: lists });
    }).catch(() => {});
  });
}
