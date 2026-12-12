#!/usr/bin/env node
// Prova viva dell'AppImage: apre l'artefatto su un display vero, scrive nel composer come farebbe una
// persona e legge il turno che l'app ha salvato.
//
// Perché non il DevTools Protocol: una build pacchettizzata rifiuta di partire con
// `--remote-debugging-port` (guard.ts), perché la console raggiungerebbe il bridge come un utente
// firmato. La prova allora usa quello che usa una persona: mouse e tastiera sul display, e il
// database dell'app come riscontro. Il display è un Xvnc sui 600-899, mai :0.
//
//   GEMINI_API_KEY="$(autcir-secrets get GEMINI_API_KEY)" ./scripts/prova-appimage.mjs Kepler.AppImage
//
// Esce 0 solo se nel database compare un turno assistant con del testo dopo il nostro turno. "Not
// Found", nessun provider, una schermata bianca o un timeout sono un fallimento, non un verde: uno
// script che non distingue questi casi dichiara riuscito un artefatto rotto.
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const image = process.argv[2];
if (!image || !existsSync(image)) {
  console.error('Uso: prova-appimage.mjs <AppImage> [testo del turno]');
  process.exit(2);
}
if (!process.env.GEMINI_API_KEY?.trim()) {
  console.error('Manca GEMINI_API_KEY: passala dall’ambiente, non da un file.');
  process.exit(2);
}

const prompt = process.argv[3] || 'Rispondi in una sola frase: quanto fa 17 per 3?';
const display = `:${600 + Math.floor(Math.random() * 200)}`;
const rfbPort = 5900 + Math.floor(Math.random() * 99);
const profile = mkdtempSync(join(tmpdir(), 'kepler-prova-'));
const stateFile = join(profile, 'command-center.json');
const database = join(profile, 'command-center.sqlite');
const screenshots = process.env.KEPLER_PROVA_SCATTI || profile;

const children = [];
const log = [];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function launch(command, args, extraEnv = {}) {
  const child = spawn(command, args, { env: { ...process.env, ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'] });
  const keep = (chunk) => {
    log.push(chunk.toString());
    if (log.length > 800) log.shift();
  };
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);
  children.push(child);
  return child;
}

function cleanup() {
  for (const child of children.reverse()) {
    try {
      child.kill('SIGTERM');
    } catch {
      // già uscito
    }
  }
}
process.on('exit', cleanup);
process.on('SIGINT', () => {
  cleanup();
  process.exit(130);
});

const magickBinary = existsSync('/usr/bin/magick') ? 'magick' : 'convert';
const magick = (args) => execFileSync(magickBinary, args, { maxBuffer: 64 * 1024 * 1024 });
const magickText = (args) => execFileSync(magickBinary, args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });

function shot(name) {
  try {
    const file = join(screenshots, name);
    execFileSync(magickBinary, ['import', '-display', display, '-window', 'root', file], { stdio: 'ignore' });
    return file;
  } catch {
    return undefined;
  }
}

/** Un pixel medio: una schermata bianca o nera non è una finestra. */
function looksPainted(file) {
  if (!file || !existsSync(file)) return false;
  try {
    const value = Number(magickText([file, '-format', '%[fx:mean]', 'info:']).trim());
    return Number.isFinite(value) && value > 0.01;
  } catch {
    return false;
  }
}

/** Il rettangolo della finestra: i pixel che non sono il nero dello sfondo. */
function windowBox(file) {
  const [width, height] = magickText([file, '-format', '%w %h', 'info:']).trim().split(/\s+/).map(Number);
  const pixels = magick([file, '-colorspace', 'gray', '-depth', '8', 'gray:-']);
  if (pixels.length < width * height) throw new Error('schermata più corta del previsto');
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (pixels[y * width + x] > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) throw new Error('schermata tutta nera');
  return { width: maxX - minX + 1, height: maxY - minY + 1, x: minX, y: minY };
}

function turns() {
  if (!existsSync(database)) return [];
  try {
    const out = execFileSync(
      'sqlite3',
      ['-noheader', '-separator', '\u241f', database, 'select role, content from brain_stream_turns order by created_at asc'],
      { encoding: 'utf8' },
    );
    return out
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [role, ...rest] = line.split('\u241f');
        return { role, content: rest.join('\u241f') };
      });
  } catch {
    return [];
  }
}

async function waitFor(check, timeoutMs, what) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    // Nessun catch: un controllo che risponde "l'app ha risposto con un errore" deve fermare la prova
    // subito, non essere riprovato per tre minuti.
    const value = await check();
    if (value) return value;
    await sleep(500);
  }
  const tail = log.join('').split('\n').filter(Boolean).slice(-12).join('\n');
  throw new Error(`Timeout (${what}). Ultime righe:\n${tail}`);
}

/** Un client RFB minimo: mouse e tastiera sul display, senza xdotool. */
async function openRfb(port) {
  const socket = connect(port, '127.0.0.1');
  socket.setNoDelay(true);
  let buffer = Buffer.alloc(0);
  const waiters = [];
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    for (let i = waiters.length - 1; i >= 0; i -= 1) {
      if (waiters[i].probe()) waiters.splice(i, 1)[0].resolve();
    }
  });
  const waitForBytes = (n) =>
    new Promise((resolve, reject) => {
      if (buffer.length >= n) return resolve();
      waiters.push({ probe: () => buffer.length >= n, resolve });
      socket.once('error', reject);
    });
  const take = (n) => {
    const out = buffer.subarray(0, n);
    buffer = buffer.subarray(n);
    return out;
  };

  await waitForBytes(12);
  if (!take(12).toString().startsWith('RFB 003.008')) throw new Error('il server non parla RFB 3.8');
  socket.write('RFB 003.008\n');
  await waitForBytes(1);
  const offered = [...take(take(1)[0])];
  if (!offered.includes(1)) throw new Error(`security types offerti: ${offered.join(',')}, serve None`);
  socket.write(Buffer.from([1]));
  await waitForBytes(4);
  if (take(4).readUInt32BE(0) !== 0) throw new Error('autenticazione RFB rifiutata');
  socket.write(Buffer.from([1]));
  await waitForBytes(24);
  const init = take(24);
  await waitForBytes(init.readUInt32BE(20));
  take(init.readUInt32BE(20));

  const key = async (code, down) => {
    const message = Buffer.alloc(8);
    message[0] = 4;
    message[1] = down ? 1 : 0;
    message.writeUInt32BE(code, 4);
    socket.write(message);
    await sleep(12);
  };
  const click = async (x, y) => {
    for (const mask of [1, 0]) {
      const message = Buffer.alloc(6);
      message[0] = 5;
      message[1] = mask;
      message.writeUInt16BE(x, 2);
      message.writeUInt16BE(y, 4);
      socket.write(message);
      await sleep(50);
    }
  };
  const type = async (text) => {
    for (const char of text) {
      const code = char.codePointAt(0);
      if (code > 0xff) throw new Error(`carattere non mappato: ${char}`);
      await key(code, true);
      await key(code, false);
    }
  };

  return {
    click,
    type,
    send: async () => {
      await key(0xffe3, true); // Control_L
      await key(0xff0d, true); // Return
      await key(0xff0d, false);
      await key(0xffe3, false);
    },
    close: () => socket.end(),
  };
}

const main = async () => {
  console.log(`display ${display}, profilo ${profile}`);
  launch('Xvnc', [display, '-geometry', '1600x1000', '-depth', '24', '-SecurityTypes', 'None', '-rfbport', String(rfbPort), '-localhost'], {
    WAYLAND_DISPLAY: '',
  });
  await sleep(2500);

  launch(
    image,
    ['--no-sandbox', '--disable-gpu', '--mute-audio', '--ozone-platform=x11', `--user-data-dir=${profile}`],
    { DISPLAY: display, WAYLAND_DISPLAY: '', AUTCIR_STATE_FILE: stateFile, ELECTRON_ENABLE_LOGGING: '1' },
  );

  // La finestra è viva quando l'app ha aperto il suo database e la schermata non è vuota.
  await waitFor(() => existsSync(database), 90_000, 'l’app non ha aperto il database');
  await sleep(3000);
  const before = shot('1-avvio.png');
  if (!looksPainted(before)) throw new Error('la finestra è nera o bianca: l’app non ha disegnato niente');
  console.log('finestra disegnata:', before);

  const rfb = await openRfb(rfbPort);
  // Il composer sta nel centro della colonna della conversazione, sotto il thread. Il punto si
  // calcola sul rettangolo vero della finestra, che cambia con lo schermo e con lo zoom dell'app.
  const box = windowBox(before);
  const spot = { x: box.x + Math.round(box.width * 0.4), y: box.y + Math.round(box.height * 0.52) };
  console.log(`finestra ${box.width}x${box.height}+${box.x}+${box.y}, clic in ${spot.x},${spot.y}`);
  await rfb.click(spot.x, spot.y);
  await sleep(300);
  await rfb.type(prompt);
  await sleep(400);
  const typed = shot('2-turno-scritto.png');
  if (!looksPainted(typed)) throw new Error('la finestra è sparita dopo aver scritto');
  // Se il testo non è arrivato nel composer la schermata è identica a prima: fermarsi qui, invece di
  // aspettare tre minuti una risposta che non arriverà.
  const difference = Number(
    magickText([before, typed, '-compose', 'difference', '-composite', '-colorspace', 'gray', '-format', '%[fx:mean]', 'info:']).trim(),
  );
  console.log(`differenza fra la schermata prima e dopo la scrittura: ${difference}`);
  if (Number.isFinite(difference) && difference < 0.0005) {
    throw new Error('il testo non è arrivato nel composer: clic a vuoto');
  }
  await rfb.send();
  console.log('turno inviato, aspetto la risposta nel database');

  const answer = await waitFor(() => {
    const all = turns();
    const user = all.findIndex((turn) => turn.role === 'user' && turn.content.includes(prompt.slice(0, 20)));
    if (user < 0) return null;
    const reply = all.slice(user + 1).find((turn) => turn.role === 'assistant');
    if (!reply) return null;
    const text = reply.content.trim();
    if (/^Not Found$/i.test(text) || /No live LLM provider/i.test(text)) {
      throw new Error(`l’app ha risposto con un errore invece che con un modello: ${text}`);
    }
    return text.length > 2 ? text : null;
  }, 180_000, 'nessuna risposta del modello entro 180 s');

  const after = shot('3-risposta.png');
  console.log('\n--- risposta letta nel database dell’app ---');
  console.log(answer.slice(0, 600));
  console.log('--- fine ---');
  console.log('schermata con la risposta:', after || 'non salvata');
  rfb.close();
  console.log('PROVA SUPERATA');
};

main().then(
  () => process.exit(0),
  (error) => {
    const fail = shot('9-fallimento.png');
    console.error('PROVA FALLITA:', error.message);
    if (fail) console.error('schermata al momento del guasto:', fail);
    process.exit(1);
  },
);
