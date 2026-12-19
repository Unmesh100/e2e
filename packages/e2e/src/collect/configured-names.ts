/** The agents a test pins and the targets it is scoped to, checked against the config before any process starts. */

import { CollectionError } from '@e2e-dev/core/lib/internal/errors';
import { didYouMean } from '@e2e-dev/core/lib/internal/suggest';
import type { ResolvedConfig } from '../config/project.ts';
import type { CollectedTest } from './collect.ts';
import { groupChain } from './registry.ts';

/** What a test's nearest layer that sets each says: the test, then its groups from the innermost out. */
export interface ConfiguredNames {
  readonly pin: readonly string[] | undefined;
  readonly targets: readonly string[] | undefined;
}

/**
 * The agents `test` pins and the targets it is scoped to. A name the config
 * does not define is a collection error: a pin names configured agents, or
 * the test never runs. Targets are checked against every target the config
 * declares, not the ones `--target` kept: a test scoped to a target this run
 * left out is valid, and unselected.
 */
export function configuredNames(test: CollectedTest, config: ResolvedConfig): ConfiguredNames {
  let pin: readonly string[] | undefined;
  let targets: readonly string[] | undefined;
  for (const layer of [...groupChain(test.group).map((group) => group.options), test.options]) {
    if (layer.targets !== undefined) targets = layer.targets;
    if (layer.agent !== undefined) pin = typeof layer.agent === 'string' ? [layer.agent] : layer.agent;
  }

  for (const name of pin ?? []) {
    if (config.agents.has(name)) continue;
    throw new CollectionError(
      `test "${test.titlePath.join(' > ')}" in ${test.file} names agent "${name}", which agents does not define; configured: ${[...config.agents.keys()].join(', ')}${didYouMean(name, [...config.agents.keys()])}`,
    );
  }

  const targetNames = config.targets.map((target) => target.name);
  for (const name of targets ?? []) {
    if (targetNames.includes(name)) continue;
    throw new CollectionError(
      `test "${test.titlePath.join(' > ')}" in ${test.file} names target "${name}", which targets does not define; configured: ${targetNames.join(', ')}${didYouMean(name, targetNames)}`,
    );
  }

  return { pin, targets };
}
