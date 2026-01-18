/**
 * @fileoverview Debug Routes for plugin-appraisal
 *
 * HTTP endpoints for inspecting the appraisal system state.
 * Useful for debugging and monitoring the motivation flow.
 *
 * Routes:
 * - GET /debug/appraisals - All current appraisals
 * - GET /debug/appraisals/:id - Specific appraisal by domain ID
 * - GET /debug/appraisals/health - Health metrics for appraisal system
 */

import type { IAgentRuntime, Route } from '@elizaos/core';
import type { AppraisalService } from '../services/appraisal-service.ts';
import type { Appraisal } from '../types.ts';
import { APPRAISAL_SERVICE_TYPE } from '../constants.ts';

/**
 * Format appraisal for JSON response.
 */
function formatAppraisal(appraisal: Appraisal<unknown>) {
  const ageMs = Date.now() - appraisal.ts;
  return {
    id: appraisal.id,
    confidence: appraisal.confidence,
    confidencePercent: Math.round(appraisal.confidence * 100),
    source: appraisal.source,
    timestamp: appraisal.ts,
    ageMs,
    ageSeconds: Math.round(ageMs / 1000),
    ageFormatted: formatAge(ageMs),
    payload: appraisal.payload,
  };
}

/**
 * Format age in human-readable form.
 */
function formatAge(ms: number): string {
  if (ms < 1000) return 'just now';
  if (ms < 60000) return `${Math.round(ms / 1000)}s ago`;
  if (ms < 3600000) return `${Math.round(ms / 60000)}m ago`;
  return `${Math.round(ms / 3600000)}h ago`;
}

/**
 * GET /debug/appraisals - All current appraisals
 */
const getAllAppraisalsRoute: Route = {
  type: 'GET',
  path: '/debug/appraisals',
  name: 'debug-appraisals-all',

  handler: async (_req: any, res: any, runtime: IAgentRuntime) => {
    const service = runtime.getService(APPRAISAL_SERVICE_TYPE) as AppraisalService | null;

    if (!service) {
      res.status(503).json({
        error: 'Appraisal service not available',
        hint: 'Ensure plugin-appraisal is loaded',
      });
      return;
    }

    const appraisals = service.getAll();
    const ids = service.getIds();

    const formatted = ids.map((id) => formatAppraisal(appraisals[id]));

    res.json({
      agent: runtime.agentId,
      timestamp: Date.now(),
      count: ids.length,
      domains: ids,
      appraisals: formatted,
    });
  },
};

/**
 * GET /debug/appraisals/health - Health metrics
 */
const getAppraisalHealthRoute: Route = {
  type: 'GET',
  path: '/debug/appraisals/health',
  name: 'debug-appraisals-health',

  handler: async (_req: any, res: any, runtime: IAgentRuntime) => {
    const service = runtime.getService(APPRAISAL_SERVICE_TYPE) as AppraisalService | null;

    if (!service) {
      res.status(503).json({
        error: 'Appraisal service not available',
        status: 'unhealthy',
      });
      return;
    }

    const appraisals = service.getAll();
    const ids = Object.keys(appraisals);
    const now = Date.now();

    // Calculate health metrics
    let totalConfidence = 0;
    let totalAge = 0;
    let staleCount = 0;
    const criticalDomains: string[] = [];

    for (const id of ids) {
      const appraisal = appraisals[id];
      totalConfidence += appraisal.confidence;
      const age = now - appraisal.ts;
      totalAge += age;

      // Consider stale if > 10 minutes
      if (age > 600000) {
        staleCount++;
      }

      // Check for critical status
      const payload = appraisal.payload as Record<string, unknown>;
      if (
        payload.status === 'critical' ||
        payload.status === 'vulnerable' ||
        payload.status === 'isolated' ||
        payload.sentiment === 'negative'
      ) {
        criticalDomains.push(id);
      }
    }

    const avgConfidence = ids.length > 0 ? totalConfidence / ids.length : 0;
    const avgAgeMs = ids.length > 0 ? totalAge / ids.length : 0;

    res.json({
      agent: runtime.agentId,
      status: ids.length > 0 ? 'healthy' : 'no_data',
      timestamp: now,
      metrics: {
        domainCount: ids.length,
        avgConfidence: Math.round(avgConfidence * 100) / 100,
        avgConfidencePercent: Math.round(avgConfidence * 100),
        avgAgeMs: Math.round(avgAgeMs),
        avgAgeSeconds: Math.round(avgAgeMs / 1000),
        staleCount,
        criticalDomains,
        hasCritical: criticalDomains.length > 0,
      },
      domains: ids,
    });
  },
};

/**
 * GET /debug/appraisals/:id - Specific appraisal
 */
const getAppraisalByIdRoute: Route = {
  type: 'GET',
  path: '/debug/appraisals/:id',
  name: 'debug-appraisals-by-id',

  handler: async (req: any, res: any, runtime: IAgentRuntime) => {
    const service = runtime.getService(APPRAISAL_SERVICE_TYPE) as AppraisalService | null;
    const id = req.params?.id;

    if (!service) {
      res.status(503).json({
        error: 'Appraisal service not available',
      });
      return;
    }

    if (!id) {
      res.status(400).json({
        error: 'Missing id parameter',
      });
      return;
    }

    const appraisal = service.get<unknown>(id);

    if (!appraisal) {
      res.status(404).json({
        error: `No appraisal found for domain: ${id}`,
        availableDomains: service.getIds(),
      });
      return;
    }

    res.json({
      agent: runtime.agentId,
      timestamp: Date.now(),
      appraisal: formatAppraisal(appraisal as Appraisal<unknown>),
    });
  },
};

/**
 * All debug routes for plugin-appraisal.
 */
export const appraisalDebugRoutes: Route[] = [
  getAllAppraisalsRoute,
  getAppraisalHealthRoute,
  getAppraisalByIdRoute,
];

export default appraisalDebugRoutes;

