# @elizaos/plugin-appraisal

Situational appraisal registry for elizaOS agents.

## Overview

This plugin provides a typed registry for domain evaluator outputs. Domain evaluators (money, power, notoriety, etc.) publish appraisals, and motivation reads them via provider to inform priorities.

### Architecture

```
homeostasis (internal state) + appraisal (external situation) → motivation (priorities)
```

- **Homeostasis**: How the agent feels inside (hunger, fatigue, drives)
- **Appraisal**: What's happening outside (financial position, influence, reputation)
- **Motivation**: What to prioritize based on both

## Installation

```bash
npm install @elizaos/plugin-appraisal
```

## Usage

### Adding to Your Agent

```typescript
import { appraisalPlugin } from '@elizaos/plugin-appraisal';

const character = {
  name: 'MyAgent',
  plugins: [appraisalPlugin],
};
```

### Publishing Appraisals (for Evaluator Plugin Authors)

Domain evaluators publish appraisals when they assess situations:

```typescript
import { AppraisalService } from '@elizaos/plugin-appraisal';

// In your evaluator plugin
async function evaluateMoneyPosition(runtime: IAgentRuntime) {
  const appraisalService = runtime.getService('appraisal') as AppraisalService;

  // Analyze financial position...
  const assessment = analyzeFinances();

  // Publish appraisal
  appraisalService.publish({
    id: 'money',
    ts: Date.now(),
    confidence: 0.85,
    source: 'plugin-money',
    payload: {
      status: assessment.status,      // 'secure', 'cautious', 'critical'
      reserves: assessment.reserves,  // 'high', 'moderate', 'low'
      trend: assessment.trend,        // 'improving', 'stable', 'declining'
    },
  });
}
```

### Reading Appraisals

Appraisals are available via provider during `composeState()`:

```typescript
const state = await runtime.composeState(message, ['APPRAISALS']);
// state.data.providers.APPRAISALS contains:
// {
//   appraisals: { money: {...}, power: {...}, ... },
//   appraisalCount: 3,
//   appraisalIds: ['money', 'power', 'notoriety']
// }
```

Or directly via service:

```typescript
const appraisalService = runtime.getService('appraisal') as AppraisalService;

// Get specific appraisal
const money = appraisalService.get('money');

// Get all appraisals
const snapshot = appraisalService.getAll();

// Get registered domain ids
const domains = appraisalService.getIds();
```

## API Reference

### Appraisal Interface

```typescript
interface Appraisal<T = Record<string, unknown>> {
  /** Unique domain identifier (e.g., 'money', 'power', 'notoriety') */
  id: string;

  /** Timestamp when computed (ms) - used for ordering */
  ts: number;

  /** Confidence in this assessment (0-1) */
  confidence: number;

  /** Which plugin published this appraisal */
  source: string;

  /** Domain-specific data */
  payload: T;
}
```

### AppraisalService Methods

| Method | Returns | Description |
|--------|---------|-------------|
| `publish(appraisal)` | `boolean` | Publish an appraisal. Returns `true` if accepted, `false` if rejected (older timestamp). |
| `get(id)` | `Appraisal \| null` | Get a specific appraisal by domain id. |
| `getAll()` | `Record<string, Appraisal>` | Get all current appraisals. |
| `getIds()` | `string[]` | Get all registered domain ids. |
| `clear(id)` | `boolean` | Remove an appraisal. Returns `true` if removed. |

### Events

| Event | Payload | When |
|-------|---------|------|
| `APPRAISAL_UPDATED` | `{ appraisalId, appraisal, previousAppraisal? }` | An appraisal is published or updated |
| `APPRAISAL_CLEARED` | `{ appraisalId, clearedAppraisal }` | An appraisal is explicitly cleared |

## Design Principles

### Latest Wins

When a new appraisal arrives for an existing domain:
- If `ts > existing.ts` → replace
- If `ts <= existing.ts` → reject (stale)

No accumulation, no merging. The most recent assessment wins.

### No Time-Based Expiry

Appraisals don't expire on a timer. If expiry is needed:

```typescript
// Schedule a task to invalidate after 5 minutes
runtime.scheduleTask({
  name: 'invalidate-money-appraisal',
  runAt: Date.now() + 300000,
  handler: () => appraisalService.publish({
    id: 'money',
    ts: Date.now(),
    confidence: 0, // Mark as invalid
    source: 'plugin-money',
    payload: { status: 'unknown' }
  })
});
```

### Plumbing, Not Intelligence

This plugin is a registry. It does NOT:
- Interpret appraisals (that's motivation's job)
- Prioritize or rank domains
- Execute actions
- Call LLMs

Evaluators own meaning; motivation owns arbitration.

## Writing an Evaluator Plugin

Example structure for a domain evaluator:

```typescript
// packages/plugin-money/src/plugin.ts
import type { Plugin } from '@elizaos/core';
import { AppraisalService } from '@elizaos/plugin-appraisal';

export const moneyPlugin: Plugin = {
  name: 'money',
  description: 'Financial position evaluator',
  dependencies: ['@elizaos/plugin-appraisal'],

  init: async (config, runtime) => {
    // Subscribe to relevant events or set up evaluation triggers
  },

  evaluators: [
    {
      name: 'money-evaluator',
      description: 'Evaluates financial position',
      handler: async (runtime, message) => {
        const appraisalService = runtime.getService('appraisal') as AppraisalService;

        // Your domain-specific analysis...
        const assessment = await analyzeFinancialPosition(runtime);

        // Publish appraisal
        appraisalService.publish({
          id: 'money',
          ts: Date.now(),
          confidence: assessment.confidence,
          source: 'plugin-money',
          payload: assessment.data,
        });
      },
    },
  ],
};
```

## Testing

```bash
cd packages/plugin-appraisal
bun test
```

## License

MIT

