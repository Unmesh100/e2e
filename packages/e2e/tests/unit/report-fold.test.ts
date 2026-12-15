import { describe, expect, it } from 'vitest';
import type { ReportSystemLoad } from '../../src/report/build.ts';
import { foldLastRun } from '../../src/report/fold.ts';
import { reportAttempt, reportDocument, reportError, reportResult } from '../helpers/report.ts';

const quiet: ReportSystemLoad = { workers: 2, cpus: 4, samples: 3, saturatedPercent: 0, peakCpuPercent: 30, peakEventLoopDelayMs: 5 };

function warned(warning: string): ReportSystemLoad {
  return { ...quiet, saturatedPercent: 80, peakCpuPercent: 100, warning };
}

function pass(id: string, systemLoad?: ReportSystemLoad) {
  return reportDocument({ id, ...(systemLoad === undefined ? {} : { systemLoad }) });
}

describe('foldLastRun system load', () => {
  it("keeps the first pass's warning when the rerun ran quiet", () => {
    const first = warned('first pass ran hot');
    expect(foldLastRun(pass('rerun', quiet), pass('first', first)).run.systemLoad).toEqual(first);
  });

  it("takes the rerun's warning over an earlier one", () => {
    const rerun = warned('rerun ran hot');
    expect(foldLastRun(pass('rerun', rerun), pass('first', warned('first pass ran hot'))).run.systemLoad).toEqual(rerun);
  });

  it("keeps the rerun's quiet load, or the first pass's when the rerun has none", () => {
    expect(foldLastRun(pass('rerun', quiet), pass('first', { ...quiet, samples: 9 })).run.systemLoad).toEqual(quiet);
    expect(foldLastRun(pass('rerun'), pass('first', quiet)).run.systemLoad).toEqual(quiet);
    expect(foldLastRun(pass('rerun'), pass('first')).run).not.toHaveProperty('systemLoad');
  });
});

describe('foldLastRun status', () => {
  const blockable = () =>
    reportResult({
      id: 'b',
      testId: 'b',
      status: 'failed',
      attempts: [reportAttempt({ status: 'failed', error: reportError({ code: 'STEP_BUDGET_EXHAUSTED', message: 'no model calls left' }) })],
    });

  it('fails a blocked rerun when a carried test from the previous run failed', () => {
    const carried = reportResult({
      id: 'a',
      testId: 'a',
      status: 'failed',
      attempts: [reportAttempt({ status: 'failed', error: reportError() })],
    });
    const previous = reportDocument({ id: 'run-1', status: 'failed', exitCode: 1, results: [carried] });
    const rerun = reportDocument({
      id: 'run-2',
      status: 'blocked',
      exitCode: 1,
      results: [
        reportResult({
          id: 'a',
          testId: 'a',
          selected: false,
          status: 'skipped',
          skip: { cause: 'filtered', reason: 'not selected' },
          attempts: [],
        }),
        blockable(),
      ],
      carried: { results: [carried], serialGroups: [], errors: [] },
    });
    expect(foldLastRun(rerun, previous).run.status).toBe('failed');
  });

  it('keeps a blocked rerun blocked when only a test it ran itself exhausted its step budget', () => {
    const previous = reportDocument({ id: 'run-1', status: 'blocked', exitCode: 1, results: [blockable()] });
    const rerun = reportDocument({ id: 'run-2', status: 'blocked', exitCode: 1, results: [blockable()] });
    expect(foldLastRun(rerun, previous).run.status).toBe('blocked');
  });
});
