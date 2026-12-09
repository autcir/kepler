import { randomUUID } from 'node:crypto';
import { closeSync, constants, fstatSync, openSync, readSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const MAX_INPUT_BYTES = 8000;

export async function openMissionGrant(options: {
  active: () => boolean;
  start: (input: unknown) => { status: number; body: unknown };
  status: () => unknown;
  onClose: () => void;
}) {
  const id = randomUUID();
  const directory = await mkdtemp(join(tmpdir(), 'kepler-workflow-'));
  const inputPath = join(directory, 'input.json');
  const resultPath = join(directory, 'result.json');
  let lastResult: string | undefined;
  let closed = false;

  function writeResult(result: unknown) {
    const serialized = JSON.stringify(result);
    if (serialized === lastResult) return;
    const temporary = join(directory, randomUUID());
    writeFileSync(temporary, serialized, { mode: 0o600, flag: 'wx' });
    renameSync(temporary, resultPath);
    lastResult = serialized;
  }

  let started = false;
  function tick() {
    if (!options.active()) return close();
    if (started) return writeResult(options.status());

    let descriptor: number;
    try {
      descriptor = openSync(inputPath, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
      unlinkSync(inputPath);
      return writeResult({ error: 'Place a regular JSON file at the input path.' });
    }

    try {
      unlinkSync(inputPath);
      const file = fstatSync(descriptor);
      if (!file.isFile()) return writeResult({ error: 'Place a regular JSON file at the input path.' });
      const contents = Buffer.alloc(MAX_INPUT_BYTES + 1);
      const size = readSync(descriptor, contents, 0, contents.length, null);
      if (size > MAX_INPUT_BYTES) return writeResult({ error: 'Workflow input exceeds 8 KB.' });
      let input: unknown;
      try { input = JSON.parse(contents.toString('utf8', 0, size)); }
      catch { return writeResult({ error: 'Workflow input must be JSON.' }); }
      const result = options.start(input);
      started = result.status === 202 || result.status === 200;
      writeResult(result.body);
    } finally {
      closeSync(descriptor);
    }
  }

  const timer = setTimeout(close, 15 * 60_000).unref();
  const monitor = setInterval(() => {
    try { tick(); }
    catch { close(); }
  }, 350).unref();

  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    clearInterval(monitor);
    void rm(directory, { recursive: true, force: true }).catch(() => undefined);
    options.onClose();
  }

  try {
    writeResult(options.status());
    return { id, inputPath, resultPath, close };
  } catch (error) {
    close();
    throw error;
  }
}
