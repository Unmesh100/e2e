import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { InfrastructureError } from '@e2e-dev/core/engine';
import { afterAll, describe, expect, it, vi } from 'vitest';

// Every probe of the PATH's ffmpeg finds one without VP9, as on a machine with no ffmpeg.
const probes = vi.hoisted(() => ({ count: 0 }));
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return {
    ...actual,
    spawnSync: () => {
      probes.count += 1;
      return { status: 1, stdout: '', stderr: '' };
    },
  };
});

const { ensureFfmpeg } = await import('../../src/ffmpeg.ts');

const cache = mkdtempSync(path.join(tmpdir(), 'e2e-electron-ffmpeg-'));
afterAll(() => {
  vi.unstubAllGlobals();
  rmSync(cache, { recursive: true, force: true });
});

describe('ensureFfmpeg', () => {
  it('checks the PATH for ffmpeg once, and fails a download that failed with ELECTRON_INSTALL_FAILED', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    // An empty cache, so each call reaches the PATH, then the download.
    const env = { E2E_BROWSERS_PATH: cache };
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const failure: unknown = await ensureFfmpeg(env, new AbortController().signal).catch((cause: unknown) => cause);
      expect(failure).toBeInstanceOf(InfrastructureError);
      expect(failure).toMatchObject({ code: 'ELECTRON_INSTALL_FAILED', message: expect.stringContaining('HTTP 500') });
    }
    expect(probes.count).toBe(1);
  });

  it('keeps a shared download running when one caller cancels', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'e2e-electron-ffmpeg-shared-'));
    let release!: (value: Response) => void;
    let sawSignal = false;
    vi.stubGlobal('fetch', async (_url: string, init?: { signal?: AbortSignal }) => {
      sawSignal ||= init?.signal !== undefined;
      return await new Promise<Response>((resolve, reject) => {
        if (init?.signal?.aborted === true) {
          reject(new DOMException('aborted', 'AbortError'));
          return;
        }
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true });
        release = resolve;
      });
    });
    try {
      const env = { E2E_BROWSERS_PATH: dir };
      const cancelled = new AbortController();
      const first = ensureFfmpeg(env, cancelled.signal).catch((cause: unknown) => cause);
      const second = ensureFfmpeg(env, new AbortController().signal).catch((cause: unknown) => cause);
      await vi.waitFor(() => expect(release).toBeDefined());
      cancelled.abort();
      expect(await first).toMatchObject({ code: 'CANCELLED' });
      expect(sawSignal).toBe(false);
      release(new Response('', { status: 500 }));
      expect(await second).toMatchObject({ code: 'ELECTRON_INSTALL_FAILED', message: expect.stringContaining('HTTP 500') });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
