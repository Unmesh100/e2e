import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PageTarget } from '../../src/page.ts';
import { Recorder } from '../../src/video.ts';

/** A call the test answers when it chooses. */
interface Held {
  readonly answer: () => void;
}

/** Only layout and screenshot requests need a payload for this recording. */
function pageReply(method: string): object {
  if (method === 'Page.getLayoutMetrics') return { cssVisualViewport: { clientWidth: 100, clientHeight: 100 } };
  if (method === 'Page.captureScreenshot') return { data: 'AAAA' };
  return {};
}

/**
 * The part of a page target a recording drives: its DevTools session, which
 * answers every call at once unless the test holds that method, and whether
 * a screencast runs on it.
 */
class FakePage {
  recording = false;

  setRecording(active: boolean): void {
    this.recording = active;
  }

  readonly generation = 0;
  readonly sent: string[] = [];
  listeners = 0;
  private readonly holds = new Map<string, Held[]>();

  readonly session = {
    send: (method: string): Promise<unknown> => {
      this.sent.push(method);
      const answer = pageReply(method);
      const held = this.holds.get(method)?.shift();
      if (held === undefined) return Promise.resolve(answer);
      return new Promise((resolve) => {
        (held as { answer: () => void }).answer = () => resolve(answer);
      });
    },
    on: (): (() => void) => {
      this.listeners += 1;
      let on = true;
      return () => {
        if (on) this.listeners -= 1;
        on = false;
      };
    },
  };

  /** Holds the next call of `method` until the returned `answer` is called. */
  hold(method: string): Held {
    const held: { answer: () => void } = { answer: () => undefined };
    this.holds.set(method, [...(this.holds.get(method) ?? []), held]);
    return { answer: () => held.answer() };
  }

  isClosed(): boolean {
    return false;
  }

  asTarget(): PageTarget {
    return this as unknown as PageTarget;
  }
}

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe.skipIf(process.platform === 'win32')('Recorder', () => {
  it('starts no screencast for a window switch that the end of the recording left waiting', async () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'e2e-electron-video-'));
    directories.push(directory);
    // An encoder that takes every frame and writes nothing.
    const encoder = path.join(directory, 'ffmpeg.sh');
    writeFileSync(encoder, '#!/bin/sh\ncat > /dev/null\n', { mode: 0o755 });
    const one = new FakePage();
    const two = new FakePage();
    const startOne = one.hold('Page.startScreencast');
    const recorder = new Recorder(encoder, directory, 'video.webm', () => true);
    recorder.follow(one.asTarget());
    recorder.follow(two.asTarget());
    const stopping = recorder.stop();
    // The switch to the first window ends a second into the two the recording's end waits; the switch to the second then waits on the first's stop past them.
    const stopOne = one.hold('Page.stopScreencast');
    await wait(1000);
    startOne.answer();
    await stopping;
    stopOne.answer();
    await wait(100);
    expect(two.sent).not.toContain('Page.startScreencast');
    expect(two.recording).toBe(false);
    expect(two.listeners).toBe(0);
  });

  it('encodes the repeats of a still window as it stays still, not all at once when the recording stops', async () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'e2e-electron-video-'));
    directories.push(directory);
    // An encoder that copies every frame into its output file as it takes it.
    const encoder = path.join(directory, 'ffmpeg.sh');
    writeFileSync(encoder, '#!/bin/sh\nfor output; do :; done\ncat > "$output"\n', { mode: 0o755 });
    const output = path.join(directory, 'video.webm');
    // Every frame is the three bytes the fake screenshot decodes to.
    const frames = (): number => (statSync(output, { throwIfNoEntry: false })?.size ?? 0) / 3;
    const until = async (count: number): Promise<void> => {
      const deadline = Date.now() + 5_000;
      while (frames() < count) {
        if (Date.now() > deadline) throw new Error(`the encoder took ${String(frames())} frames, expected ${String(count)}`);
        await wait(20);
      }
    };
    // The ticker and the frame timeline move only when the test advances the clock.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
    const recorder = new Recorder(encoder, directory, 'video.webm', () => true);
    try {
      recorder.follow(new FakePage().asTarget());
      // The window as it stands once shown, then nothing: a window that does not repaint sends no screencast frame.
      await until(1);
      vi.advanceTimersByTime(1_000);
      // A second of the 25 fps timeline is encoded before stop() runs.
      await until(25);
      expect(frames()).toBe(25);
      expect(await recorder.stop()).toHaveLength(1);
    } finally {
      vi.useRealTimers();
      // A failure before stop() leaves the encoder running: end it either way.
      await recorder.abandon();
    }
  });
});
