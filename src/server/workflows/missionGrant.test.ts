import { existsSync, readFileSync, renameSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { openMissionGrant } from './missionGrant';

it('restricts a mission grant to one input and removes access when the mission closes', async () => {
  let active = true;
  const inputs: unknown[] = [];
  const grant = await openMissionGrant({
    active: () => active,
    start: (value) => {
      inputs.push(value);
      return { status: 202, body: { status: 'running' } };
    },
    status: () => inputs.length ? { status: 'succeeded', output: inputs[0] } : { status: 'awaiting_input' },
    onClose: () => undefined,
  });
  const result = () => JSON.parse(readFileSync(grant.resultPath, 'utf8'));
  const submit = (value: string) => {
    const temporary = join(dirname(grant.inputPath), 'pending.json');
    writeFileSync(temporary, value, { mode: 0o600 });
    renameSync(temporary, grant.inputPath);
  };
  try {
    expect(statSync(dirname(grant.resultPath)).mode & 0o777).toBe(0o700);
    expect(statSync(grant.resultPath).mode & 0o777).toBe(0o600);
    symlinkSync(grant.resultPath, grant.inputPath);
    await expect.poll(result).toHaveProperty('error', 'Place a regular JSON file at the input path.');
    submit(' '.repeat(8001));
    await expect.poll(result).toHaveProperty('error', 'Workflow input exceeds 8 KB.');
    submit('false');
    await expect.poll(result).toEqual({ status: 'succeeded', output: false });
    submit('true');
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(inputs).toEqual([false]);
    active = false;
    await expect.poll(() => existsSync(dirname(grant.inputPath))).toBe(false);
  } finally { grant.close(); }
});
