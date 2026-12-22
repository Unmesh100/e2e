import { describe, expect, it } from 'vitest';
import type { EngineCall, EngineStepFactory } from '@e2e-dev/core/engine';
import { createBrowser } from '../../src/browser.ts';
import type { PlaywrightSurface } from '../../src/surface.ts';

describe('context.setCookies in the Playwright fallback', () => {
  it('passes URL-form cookies as domain and path so explicit secure flags survive', async () => {
    const added: unknown[] = [];
    const step: EngineStepFactory = (options, run) => (...args) => {
      const declared = typeof options.timeout === 'function' ? options.timeout(...args) : options.timeout;
      return run({ signal: new AbortController().signal, timeoutMs: typeof declared === 'number' ? declared : 30_000, origin: 'test' }, ...args);
    };
    const surface = {
      handlers: {},
      guard: <T>(call: EngineCall, _label: string, fn: (c: EngineCall) => Promise<T>) => fn(call),
      requireContext: () => ({
        addCookies: async (cookies: unknown[]) => {
          added.push(...cookies);
        },
      }),
    } as unknown as PlaywrightSurface;
    const { members } = createBrowser(surface, step, (url) => new URL(url, 'https://app.example/').href);

    await members.setCookies([
      { name: 'secure-http', value: '1', url: 'http://example.test/path/', secure: true },
      { name: 'insecure-https', value: '1', url: 'https://example.test/api/login', secure: false },
      { name: 'inferred-https', value: '1', url: 'https://example.test/' },
    ]);

    expect(added).toEqual([
      { name: 'secure-http', value: '1', domain: 'example.test', path: '/path', secure: true },
      { name: 'insecure-https', value: '1', domain: 'example.test', path: '/api', secure: false },
      { name: 'inferred-https', value: '1', domain: 'example.test', path: '/', secure: true },
    ]);
  });
});
