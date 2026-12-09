// Drags the Mac sidebar through every width it can be drawn at and fails if any row's text wraps or any accessory is
// clipped (an ellipsized title is fine). Runs the real renderer on Yoji Post's stress fixtures:
//   pnpm post                                  (in another terminal)
//   electron scripts/sidebar-sweep.cjs         (Linux: xvfb-run -s "-screen 0 1600x1000x24" electron --no-sandbox ...)
// Optional: --url=<Yoji Post screen> --from=105 --to=328 (the snap point and the widest at the 236px default).
const { app, BrowserWindow } = require('electron');

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=') ?? d;
const url = arg('url', 'http://127.0.0.1:5175/index.html?screen=mac-calendar&stress');
const from = Number(arg('from', 105)), to = Number(arg('to', 328));

// Runs in the page: one width at a time, two frames apart so the sidebar's ResizeObserver has stepped its rows.
const sweep = async (from, to) => {
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const win = document.querySelector('.win'), side = document.querySelector('.side');
  side.style.transition = 'none';
  const shown = (el) => el.getClientRects().length > 0;
  const ellipsized = (el) => { for (let e = el; e && e !== side; e = e.parentElement) if (getComputedStyle(e).textOverflow === 'ellipsis' && getComputedStyle(e).overflow === 'hidden') return true; return false; };
  const label = (row) => (row.getAttribute('aria-label') || row.textContent || row.className).trim().slice(0, 40);
  const problems = [], steps = {};
  for (let w = from; w <= to; w++) {
    win.style.setProperty('--side-user', w + 'px');
    await frame();
    for (const row of side.querySelectorAll('.side-head, .ni, .ni-row, .side-me, .side-sec, .todo-h, .tdi')) {
      if (!shown(row)) continue;
      const box = row.getBoundingClientRect();
      const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      for (let t = walker.nextNode(); t; t = walker.nextNode()) {
        if (!t.textContent.trim() || !shown(t.parentElement)) continue;
        const range = document.createRange();
        range.selectNodeContents(t);
        const rects = [...range.getClientRects()].filter((r) => r.width > 0);
        if (new Set(rects.map((r) => Math.round(r.top))).size > 1) problems.push({ w, row: label(row), text: t.textContent.trim(), issue: 'wraps' });
        if (ellipsized(t.parentElement)) continue;
        for (const r of rects) if (r.left < box.left - 0.5 || r.right > box.right + 0.5) problems.push({ w, row: label(row), text: t.textContent.trim(), issue: 'clipped', over: Math.round(Math.max(box.left - r.left, r.right - box.right)) });
      }
      for (const el of row.querySelectorAll('*')) {
        if (!shown(el) || ellipsized(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.width && (r.left < box.left - 0.5 || r.right > box.right + 0.5)) problems.push({ w, row: label(row), el: el.className?.baseVal ?? el.className, issue: 'outside row' });
      }
      if (row.dataset.steps) (steps[label(row)] ??= []).push([w, Number(row.dataset.step)]);
    }
  }
  const changes = Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, v.filter(([, s], i) => i === 0 || s !== v[i - 1][1])]));
  return { problems, changes };
};

app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 1440, height: 900, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false } });
  await w.loadURL(url);
  await w.webContents.executeJavaScript('new Promise((r) => { const t = () => (document.querySelector(".side .ni") ? document.fonts.ready.then(() => setTimeout(r, 300)) : setTimeout(t, 100)); t(); })');
  const out = await w.webContents.executeJavaScript(`(${sweep})(${from}, ${to})`);
  console.log(JSON.stringify({ url, from, to, steps: out.changes, problems: out.problems.length, first: out.problems.slice(0, Number(arg("show", 25))) }, null, 1));
  app.exit(out.problems.length ? 1 : 0);
});
