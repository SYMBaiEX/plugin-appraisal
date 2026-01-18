/**
 * @fileoverview InspectSituation Action - Debugging tool for motivation flow
 *
 * This action provides a snapshot of the agent's current situational awareness:
 * - All registered appraisals with confidence and age
 * - Homeostasis state (if available)
 * - Motivation interpretation (if available)
 *
 * Useful for:
 * - Debugging why an agent is prioritizing certain behaviors
 * - Verifying evaluators are publishing correctly
 * - Understanding the agent's "view of the world"
 */

import type {
  Action,
  ActionExample,
  HandlerCallback,
  IAgentRuntime,
  Memory,
  State,
} from '@elizaos/core';
import type { AppraisalService } from '../services/appraisal-service.ts';
import type { Appraisal } from '../types.ts';
import { APPRAISAL_SERVICE_TYPE } from '../constants.ts';

/**
 * Format an appraisal for display.
 */
function formatAppraisal(appraisal: Appraisal): string {
  const ageMs = Date.now() - appraisal.ts;
  const ageStr = formatAge(ageMs);
  const confidencePercent = Math.round(appraisal.confidence * 100);

  const lines: string[] = [];
  lines.push(`  **${appraisal.id}**`);
  lines.push(`    Confidence: ${confidencePercent}%`);
  lines.push(`    Source: ${appraisal.source}`);
  lines.push(`    Age: ${ageStr}`);
  lines.push(`    Payload: ${JSON.stringify(appraisal.payload, null, 2).replace(/\n/g, '\n    ')}`);

  return lines.join('\n');
}

/**
 * Format milliseconds as human-readable age.
 */
function formatAge(ms: number): string {
  if (ms < 1000) return 'just now';
  if (ms < 60000) return `${Math.round(ms / 1000)}s ago`;
  if (ms < 3600000) return `${Math.round(ms / 60000)}m ago`;
  return `${Math.round(ms / 3600000)}h ago`;
}

/**
 * InspectSituation Action
 *
 * Displays the current state of all situational awareness systems.
 */
export const inspectSituationAction: Action = {
  name: 'INSPECT_SITUATION',

  description:
    'Show current situational awareness - all appraisals, homeostasis, and motivation state',

  similes: [
    'SHOW_APPRAISALS',
    'DEBUG_SITUATION',
    'SITUATION_STATUS',
    'WHATS_MY_SITUATION',
    'MOTIVATION_DEBUG',
    'APPRAISAL_DEBUG',
  ],

  examples: [
    [
      {
        name: '{{user1}}',
        content: { text: 'What is your current situation?' },
      },
      {
        name: '{{agentName}}',
        content: {
          text: 'Let me check my situational awareness...',
          action: 'INSPECT_SITUATION',
        },
      },
    ],
    [
      {
        name: '{{user1}}',
        content: { text: 'Debug your appraisals' },
      },
      {
        name: '{{agentName}}',
        content: {
          text: "Here's my current situational snapshot:",
          action: 'INSPECT_SITUATION',
        },
      },
    ],
    [
      {
        name: '{{user1}}',
        content: { text: 'Show me your motivation state' },
      },
      {
        name: '{{agentName}}',
        content: {
          text: 'Checking my internal and external state...',
          action: 'INSPECT_SITUATION',
        },
      },
    ],
  ] as ActionExample[][],

  /**
   * Validate: Always available for debugging.
   */
  validate: async (_runtime: IAgentRuntime, _message: Memory): Promise<boolean> => {
    return true;
  },

  /**
   * Handler: Gather and display all situational data.
   */
  handler: async (
    runtime: IAgentRuntime,
    message: Memory,
    _state?: State,
    _options?: Record<string, unknown>,
    callback?: HandlerCallback
  ): Promise<void> => {
    const sections: string[] = [];

    // =========================================================================
    // APPRAISALS SECTION
    // =========================================================================

    const appraisalService = runtime.getService(
      APPRAISAL_SERVICE_TYPE
    ) as AppraisalService | null;

    if (appraisalService) {
      const appraisals = appraisalService.getAll();
      const ids = appraisalService.getIds();

      sections.push('## 📊 Appraisals (External Situation)\n');

      if (ids.length === 0) {
        sections.push('*No appraisals registered.*\n');
      } else {
        sections.push(`Registered domains: ${ids.join(', ')}\n`);

        for (const id of ids) {
          const appraisal = appraisals[id];
          if (appraisal) {
            sections.push(formatAppraisal(appraisal));
            sections.push('');
          }
        }
      }
    } else {
      sections.push('## 📊 Appraisals\n');
      sections.push('*Appraisal service not available.*\n');
    }

    // =========================================================================
    // HOMEOSTASIS SECTION (if available)
    // =========================================================================

    const homeostasisService = runtime.getService('homeostasis') as any;

    sections.push('## 🫀 Homeostasis (Internal State)\n');

    if (homeostasisService && typeof homeostasisService.getState === 'function') {
      try {
        const state = homeostasisService.getState();
        if (state) {
          sections.push('```json');
          sections.push(JSON.stringify(state, null, 2));
          sections.push('```');
        } else {
          sections.push('*Homeostasis state not initialized.*');
        }
      } catch (error) {
        sections.push('*Error reading homeostasis state.*');
      }
    } else {
      sections.push('*Homeostasis service not available.*');
    }

    sections.push('');

    // =========================================================================
    // MOTIVATION SECTION (if available)
    // =========================================================================

    const motivationService = runtime.getService('motivation') as any;

    sections.push('## 🎯 Motivation (Interpretation)\n');

    if (motivationService && typeof motivationService.getCurrentMotivation === 'function') {
      try {
        const motivation = motivationService.getCurrentMotivation();
        if (motivation) {
          sections.push('```json');
          sections.push(JSON.stringify(motivation, null, 2));
          sections.push('```');
        } else {
          sections.push('*Motivation not computed yet.*');
        }
      } catch (error) {
        sections.push('*Error reading motivation state.*');
      }
    } else {
      sections.push('*Motivation service not available.*');
    }

    sections.push('');

    // =========================================================================
    // SUMMARY SECTION
    // =========================================================================

    sections.push('## 📋 Summary\n');

    const summary: string[] = [];

    // Appraisal summary
    if (appraisalService) {
      const appraisals = appraisalService.getAll();
      const ids = Object.keys(appraisals);

      if (ids.length > 0) {
        const avgConfidence =
          ids.reduce((sum, id) => sum + appraisals[id].confidence, 0) / ids.length;

        summary.push(`- **Appraisals:** ${ids.length} domains tracked`);
        summary.push(`- **Avg Confidence:** ${Math.round(avgConfidence * 100)}%`);

        // Find any critical/urgent appraisals
        const critical: string[] = [];
        for (const id of ids) {
          const payload = appraisals[id].payload as Record<string, unknown>;
          if (payload.status === 'critical' || payload.status === 'vulnerable') {
            critical.push(id);
          }
        }

        if (critical.length > 0) {
          summary.push(`- **⚠️ Critical domains:** ${critical.join(', ')}`);
        }
      } else {
        summary.push('- **Appraisals:** None registered');
      }
    }

    // Homeostasis summary
    if (homeostasisService && typeof homeostasisService.getState === 'function') {
      try {
        const state = homeostasisService.getState();
        if (state) {
          // Look for low values that might indicate issues
          const lowValues: string[] = [];
          for (const [key, value] of Object.entries(state)) {
            if (typeof value === 'number' && value < 0.3) {
              lowValues.push(`${key}: ${Math.round((value as number) * 100)}%`);
            }
          }
          if (lowValues.length > 0) {
            summary.push(`- **⚠️ Low internal states:** ${lowValues.join(', ')}`);
          } else {
            summary.push('- **Internal state:** All values normal');
          }
        }
      } catch {
        // Ignore errors
      }
    }

    sections.push(summary.join('\n'));

    // =========================================================================
    // OUTPUT
    // =========================================================================

    const output = sections.join('\n');

    runtime.logger.info(
      { src: 'plugin:appraisal', action: 'INSPECT_SITUATION' },
      'Situation inspection requested'
    );

    if (callback) {
      await callback({
        text: output,
        action: 'INSPECT_SITUATION_RESULT',
      });
    }
  },
};

export default inspectSituationAction;

