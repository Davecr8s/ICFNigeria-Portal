import type { Env } from '../config/env';

export interface FileScanner {
  /** Throws when it cannot give an answer, so the file stays in quarantine and is tried again. */
  scan(bytes: Uint8Array): Promise<'clean' | 'infected'>;
}

// The standard harmless test text that every virus scanner reports. Split, so scanners ignore this file.
const testVirus = ['X5O!P%@AP[4\\PZX54(P^)7CC)7}$', 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'];

/** Finds only the test virus. It proves the steps around scanning, not that a file is safe. */
class LocalScanner implements FileScanner {
  async scan(bytes: Uint8Array) {
    return Buffer.from(bytes).includes(testVirus.join('')) ? 'infected' : 'clean';
  }
}

export const scannerReady = (env: Pick<Env, 'SCAN_MODE'>) => env.SCAN_MODE === 'local';

export function createScanner(env: Pick<Env, 'SCAN_MODE'>): FileScanner {
  if (!scannerReady(env)) throw new Error('File scanning is not configured');
  return new LocalScanner();
}
