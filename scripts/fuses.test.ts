import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { FUSES, fuseProblems, readFuses } from './fuses.mjs';

const require = createRequire(import.meta.url);
const sign = require('./sign.cjs');

const LOCKED = { runAsNode: false, enableCookieEncryption: true, enableNodeOptionsEnvironmentVariable: false, enableNodeCliInspectArguments: false, onlyLoadAppFromAsar: true, grantFileProtocolExtraPrivileges: false };

describe('fuses', () => {
  it('turn off Node entry points and file:// privileges, encrypt cookies and load only app.asar on every platform, with asar integrity where Electron checks it', () => {
    expect(sign.fusesFor('darwin')).toEqual({ ...LOCKED, enableEmbeddedAsarIntegrityValidation: true });
    expect(sign.fusesFor('win32')).toEqual({ ...LOCKED, enableEmbeddedAsarIntegrityValidation: true });
    expect(sign.fusesFor('linux')).toEqual({ ...LOCKED, enableEmbeddedAsarIntegrityValidation: false });
  });

  it('are flipped by the afterPack hook on Windows and Linux builds, which it then leaves for electron-builder to sign', async () => {
    for (const platform of ['win32', 'linux']) {
      const flipped: unknown[] = [];
      const packager = {
        generateFuseConfig: async (fuses: object) => ({ generated: fuses }),
        addElectronFuses: async (_context: unknown, config: unknown) => void flipped.push(config),
      };
      await sign.default({ electronPlatformName: platform, appOutDir: '/nowhere', packager });
      expect(flipped).toEqual([{ generated: sign.fusesFor(platform) }]);
    }
  });
});

const wire = (states: string) => Buffer.concat([Buffer.from('ELF…'), Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX'), Buffer.from([1, states.length]), Buffer.from(states), Buffer.from('…')]);

describe('the fuse wire scripts/fuses.mjs reads', () => {
  it('reads the fuse wire in FuseV1 order', () => {
    expect(readFuses(wire('01001r10'))).toEqual(Object.fromEntries(FUSES.map((name, i) => [name, '01001r10'[i]])));
  });

  it("refuses a file that isn't an Electron binary, or has two wires", () => {
    expect(() => readFuses(Buffer.from('not electron'))).toThrow(/no Electron fuse wire/);
    expect(() => readFuses(Buffer.concat([wire('0100'), wire('0100')]))).toThrow(/more than one/);
  });

  it('passes the release fuses, and asks for asar integrity only where Electron has it', () => {
    expect(fuseProblems(readFuses(wire('01001100')), true)).toEqual([]);
    expect(fuseProblems(readFuses(wire('01000100')), false)).toEqual([]);
    expect(fuseProblems(readFuses(wire('01000100')), true)).toEqual(['EnableEmbeddedAsarIntegrityValidation is off, expected on']);
  });

  it('fails a build whose cookies are stored in plaintext', () => {
    expect(fuseProblems(readFuses(wire('00001100')), true)).toEqual(['EnableCookieEncryption is off, expected on']);
    expect(fuseProblems(readFuses(wire('0r001100')), true)).toEqual(['EnableCookieEncryption is removed, expected on']);
  });

  it('fails a build whose file:// pages may read any local file', () => {
    expect(fuseProblems(readFuses(wire('01001101')), true)).toEqual(['GrantFileProtocolExtraPrivileges is on, expected off']);
    expect(fuseProblems(readFuses(wire('0100110')), true)).toEqual(['GrantFileProtocolExtraPrivileges is missing, expected off']);
  });

  it('names every fuse a default Electron build leaves open', () => {
    expect(fuseProblems(readFuses(wire('10110001')), true)).toEqual([
      'RunAsNode is on, expected off',
      'EnableCookieEncryption is off, expected on',
      'EnableNodeOptionsEnvironmentVariable is on, expected off',
      'EnableNodeCliInspectArguments is on, expected off',
      'OnlyLoadAppFromAsar is off, expected on',
      'GrantFileProtocolExtraPrivileges is on, expected off',
      'EnableEmbeddedAsarIntegrityValidation is off, expected on',
    ]);
  });
});
