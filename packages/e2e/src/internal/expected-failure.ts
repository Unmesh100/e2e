/**
 * Expecting a test to fail: `test.fail(...)` and the `fail` option. The
 * verdict it leads to is `settleExpectedFailure` in `run/expected-failure.ts`.
 */

import { leftRunning } from '@e2e-dev/core/lib/run/operation-scope';
import { markAbandonedRejection } from '@e2e-dev/core/lib/internal/abandoned';
import { currentAttempt } from '../expect/attempt.ts';
import { readRunningCondition } from './condition.ts';
import { CollectionError, TestError, type SerializedError } from '@e2e-dev/core/lib/internal/errors';

/** The reason recorded for a mark that gave none. */
const DEFAULT_REASON = 'expected to fail';

/** What the report keeps for an attempt marked expected to fail. */
export interface ExpectedFailureInfo {
  readonly reason: string;
  /** The failure the mark covered; absent when the attempt passed, or failed with an error the mark does not cover. */
  readonly error?: SerializedError;
}

/** A blank or missing reason becomes the default one. */
function expectedFailureReason(reason: string | undefined): string {
  return reason === undefined || reason.trim() === '' ? DEFAULT_REASON : reason;
}

/** The reason a `fail` option gives, or undefined when it marks nothing. */
export function expectedFailureOption(fail: boolean | string | undefined): string | undefined {
  if (fail === undefined || fail === false) return undefined;
  return expectedFailureReason(fail === true ? undefined : fail);
}

/**
 * Marks the running test expected to fail when `condition` is truthy. Unlike a
 * skip it does not throw: the body runs on. Outside a body there is no
 * running test, so the call is a collection error pointing at the collection
 * forms. A setup test, a serial group member, and a test whose verdict is
 * already reached (its afterEach hooks and fixture teardowns) publish no way
 * to mark, and the call is a test error there.
 */
export function markRunningTestExpectedToFail(condition: unknown, reason: string | undefined): void {
  // Code a test left running after it ended would mark whatever test runs now. Work nobody awaits rejects with the
  // refusal, which is not charged to that test either.
  if (leftRunning()) {
    const error = new TestError('INVALID_ARGUMENT', 'test.fail() cannot mark a test from code left running after it ended: await the work the test starts');
    markAbandonedRejection(error);
    throw error;
  }
  const attempt = currentAttempt();
  if (attempt === undefined) {
    throw new CollectionError(
      'test.fail(condition, reason) marks the running test and must be called inside a test body; to mark at collection, use test.fail(title, fn) or describe.fail(title, fn), or pass { fail: true } or a reason string as the test or describe option',
    );
  }
  if (!readRunningCondition('test.fail()', condition)) return;
  if (attempt.expectFailure === undefined) {
    throw new TestError('INVALID_ARGUMENT', `test.fail() cannot mark ${unmarkable(attempt)}`);
  }
  attempt.expectFailure(expectedFailureReason(reason));
}

/** Why a mark or skip made from an afterEach hook or a fixture teardown comes too late; `test.skip()`'s refusal shares it. */
export const LATE_VERDICT = 'a test from an afterEach hook or a fixture teardown: its verdict is already reached';

/** Why the running attempt cannot be marked. */
function unmarkable(attempt: { readonly testKind: 'test' | 'setup' }): string {
  if (attempt.testKind === 'setup') return 'a setup test: the sessions it declares are owed to their consumers';
  return 'a serial group member: the group passes or fails as one unit';
}

/** The error for a mark made once the verdict is reached, from an afterEach hook or a fixture teardown. */
export function lateExpectedFailureError(): TestError {
  return new TestError('INVALID_ARGUMENT', `test.fail() cannot mark ${LATE_VERDICT}`);
}
