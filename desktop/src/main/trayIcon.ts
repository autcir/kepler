// The menu bar pie from the mockup (a ring plus a wedge for time elapsed), drawn in the
// session's color. Rasterized here so it needs no renderer.
import { BrowserWindow, nativeImage, type NativeImage } from 'electron';
import { readFileSync } from 'node:fs';
import { cssToRgb } from '../shared/color';

/** PAD is empty pixels under the pie: macOS centers the image in the bar, and this lifts the ring 0.5pt onto the title's cap-height middle. */
const PT = 13, SCALE = 2, SAMPLES = 4, PAD = 2;

export function pieIcon(color: string, fraction: number): NativeImage {
  const [r, g, b] = cssToRgb(color);
  const f = Math.max(0, Math.min(0.999, fraction));
  const px = PT * SCALE, rows = px + PAD, buf = Buffer.alloc(px * rows * 4), k = 14 / PT;
  for (let y = 0; y < px; y++)
    for (let x = 0; x < px; x++) {
      let hits = 0;
      for (let sy = 0; sy < SAMPLES; sy++)
        for (let sx = 0; sx < SAMPLES; sx++) {
          const vx = ((x + (sx + 0.5) / SAMPLES) / SCALE) * k - 7, vy = ((y + (sy + 0.5) / SAMPLES) / SCALE) * k - 7;
          const d = Math.hypot(vx, vy);
          let on = Math.abs(d - 5.6) <= 0.7;
          if (!on && f > 0.001 && d <= 3.6) {
            let a = Math.atan2(vx, -vy);
            if (a < 0) a += 2 * Math.PI;
            on = a <= f * 2 * Math.PI;
          }
          if (on) hits++;
        }
      const a = hits / (SAMPLES * SAMPLES), i = (y * px + x) * 4;
      // Premultiplied BGRA, the layout createFromBitmap expects.
      buf[i] = Math.round(b * a);
      buf[i + 1] = Math.round(g * a);
      buf[i + 2] = Math.round(r * a);
      buf[i + 3] = Math.round(255 * a);
    }
  return nativeImage.createFromBitmap(buf, { width: px, height: rows, scaleFactor: SCALE });
}

/**
 * The quiet empty state: the glyph at full strength and the text at reduced opacity, drawn
 * into one template image so macOS tints it like any menu bar icon.
 * Tray titles can't take an opacity, so the text is rendered offscreen.
 */
/** The menu bar glyph in one solid colour, for trays that don't tint template images (Windows, Linux). */
export function tintedGlyph(path: string, color: string): NativeImage {
  const src = nativeImage.createFromPath(path), [r, g, b] = cssToRgb(color);
  const { width, height } = src.getSize(1), scale = src.getScaleFactors().at(-1) ?? 1;
  const buf = Buffer.from(src.toBitmap({ scaleFactor: scale }));
  for (let i = 0; i < buf.length; i += 4) {
    const a = buf[i + 3] / 255;
    buf[i] = Math.round(b * a);
    buf[i + 1] = Math.round(g * a);
    buf[i + 2] = Math.round(r * a);
  }
  return nativeImage.createFromBitmap(buf, { width: Math.round(width * scale), height: Math.round(height * scale), scaleFactor: scale });
}

/** Renders a little offscreen page to an image at 2x, measuring the element #t. */
async function renderHtml(html: string, height: number): Promise<NativeImage> {
  const w = new BrowserWindow({ show: false, width: 1200, height: height * 2, transparent: true, frame: false, webPreferences: { offscreen: true, devTools: false } });
  try {
    await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    w.webContents.setZoomFactor(2);
    await new Promise((r) => setTimeout(r, 120));
    const width = Math.ceil(await w.webContents.executeJavaScript('document.getElementById("t").getBoundingClientRect().width'));
    const shot = await w.webContents.capturePage({ x: 0, y: 0, width: width * 2, height: height * 2 });
    return nativeImage.createFromBuffer(shot.toPNG(), { scaleFactor: shot.getSize().width / width });
  } finally {
    w.destroy();
  }
}

/** The Windows taskbar badge: a red disc with the count, 16px like the overlay icons Windows draws. */
export function badgeImage(text: string): Promise<NativeImage> {
  const size = text.length > 1 ? 9 : 10;
  return renderHtml(`<html><body style="margin:0;background:transparent"><div id="t" style="width:16px;height:16px;border-radius:50%;background:#e5484d;color:#fff;
    font:700 ${size}px 'Segoe UI',system-ui,sans-serif;display:grid;place-items:center;letter-spacing:-.04em">${text.replace(/[<&]/g, '')}</div></body></html>`, 16);
}

export async function quietImage(glyphPath: string, text: string, opacity = 0.5): Promise<NativeImage> {
  const glyph = readFileSync(glyphPath).toString('base64');
  const html = `<html><body style="margin:0;background:transparent">
    <div id="t" style="display:inline-flex;align-items:center;gap:6px;height:22px;padding:0 1px;
      font:13px -apple-system,BlinkMacSystemFont,sans-serif;color:#000;white-space:nowrap;-webkit-font-smoothing:antialiased">
      <img src="data:image/png;base64,${glyph}" width="18" height="18"><span style="opacity:${opacity}">${text.replace(/[<&]/g, '')}</span></div></body></html>`;
  const image = await renderHtml(html, 22);
  image.setTemplateImage(true);
  return image;
}
