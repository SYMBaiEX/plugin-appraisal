/**
 * @fileoverview Evaluator Configuration Utilities
 *
 * Utilities for checking if domain evaluators are enabled/disabled per character.
 *
 * ## Why This Exists
 *
 * Not all characters need all domain evaluators:
 * - A vendor character (Maple) shouldn't evaluate money for survival
 * - A power-broker character might disable notoriety evaluator
 * - A fame-focused character might disable power evaluator
 *
 * This utility provides a consistent way to check if an evaluator
 * should run for the current character.
 *
 * ## Configuration
 *
 * Characters can specify enabled/disabled evaluators in settings:
 *
 * ```typescript
 * settings: {
 *   // Option 1: Whitelist - only enable specific evaluators
 *   APPRAISAL_ENABLED_EVALUATORS: 'money,relationship',
 *
 *   // Option 2: Blacklist - disable specific evaluators
 *   APPRAISAL_DISABLED_EVALUATORS: 'power,notoriety',
 *
 *   // Option 3: Disable all appraisal evaluators
 *   APPRAISAL_EVALUATORS_ENABLED: 'false',
 * }
 * ```
 *
 * Priority:
 * 1. APPRAISAL_EVALUATORS_ENABLED=false disables all
 * 2. APPRAISAL_ENABLED_EVALUATORS whitelist (if set, only these run)
 * 3. APPRAISAL_DISABLED_EVALUATORS blacklist (if set, these don't run)
 * 4. Default: all evaluators enabled
 */

import type { IAgentRuntime } from '@elizaos/core';

/**
 * Check if a domain evaluator is enabled for the current character.
 *
 * @param runtime - Agent runtime
 * @param domainId - Domain identifier (e.g., 'money', 'power', 'notoriety')
 * @returns true if the evaluator should run, false if disabled
 */
export function isEvaluatorEnabled(runtime: IAgentRuntime, domainId: string): boolean {
  // Check for global disable
  const globalEnabled = runtime.getSetting('APPRAISAL_EVALUATORS_ENABLED');
  if (globalEnabled === 'false' || globalEnabled === false) {
    return false;
  }

  // Check whitelist (if set, only these evaluators are enabled)
  const whitelist = runtime.getSetting('APPRAISAL_ENABLED_EVALUATORS');
  if (whitelist && typeof whitelist === 'string') {
    const enabled = whitelist.split(',').map(s => s.trim().toLowerCase());
    return enabled.includes(domainId.toLowerCase());
  }

  // Check blacklist
  const blacklist = runtime.getSetting('APPRAISAL_DISABLED_EVALUATORS');
  if (blacklist && typeof blacklist === 'string') {
    const disabled = blacklist.split(',').map(s => s.trim().toLowerCase());
    return !disabled.includes(domainId.toLowerCase());
  }

  // Default: enabled
  return true;
}

/**
 * Get list of enabled evaluator domains for the current character.
 *
 * @param runtime - Agent runtime
 * @param allDomains - List of all possible domain IDs
 * @returns Array of enabled domain IDs
 */
export function getEnabledEvaluators(runtime: IAgentRuntime, allDomains: string[]): string[] {
  return allDomains.filter(domain => isEvaluatorEnabled(runtime, domain));
}

/**
 * Get evaluator configuration summary for logging/debugging.
 *
 * @param runtime - Agent runtime
 * @returns Configuration summary string
 */
export function getEvaluatorConfigSummary(runtime: IAgentRuntime): string {
  const globalEnabled = runtime.getSetting('APPRAISAL_EVALUATORS_ENABLED');
  const whitelist = runtime.getSetting('APPRAISAL_ENABLED_EVALUATORS');
  const blacklist = runtime.getSetting('APPRAISAL_DISABLED_EVALUATORS');

  if (globalEnabled === 'false' || globalEnabled === false) {
    return 'All evaluators disabled (APPRAISAL_EVALUATORS_ENABLED=false)';
  }

  if (whitelist && typeof whitelist === 'string') {
    return `Whitelist mode: only [${whitelist}] enabled`;
  }

  if (blacklist && typeof blacklist === 'string') {
    return `Blacklist mode: [${blacklist}] disabled`;
  }

  return 'Default: all evaluators enabled';
}


