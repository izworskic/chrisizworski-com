"use strict";
const { secureHeaders, requireOwner } = require("../lib/growth/owner-auth");
const { authorizeGscRequest, verifyEarningsToken } = require("../lib/gsc/github-actions-oidc.js");
const { stateReady } = require("../lib/tool-state");
const { agentAuthorized, agentConfigured, buildAgentSummary } = require("../lib/growth/agent-summary");

module.exports = async function growthCommandCenter(req, res) {
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  secureHeaders(res);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  const view = String(req.query?.view || "report");
  const method = String(req.method || "GET").toUpperCase();

  // Server-to-server only. No dashboard, agent, public workflow or cron credential.
  if (method === "POST" && view === "earnings") {
    const auth = req.headers?.authorization;
    if (process.env.VERCEL_ENV !== "production" || typeof auth !== "string" ||
        !auth.startsWith("Bearer ") || !(await verifyEarningsToken(auth.slice(7)))) {
      return res.status(401).json({ error: "private-collector-required" });
    }
    const days = req.headers["x-report-days"];
    if (typeof days !== "string" || !/^(5[6-9]|6[0-9]|70)$/.test(days)) {
      return res.status(400).json({ error: "invalid-window" });
    }
    const profile = req.headers["x-report-profile"];
    if (profile !== undefined && (profile !== "advertising-v1" || Number(days) < 58)) {
      return res.status(400).json({ error: "invalid-profile" });
    }
    try {
      const { archiveEarnings, archiveAdvertising } = await import("../lib/growth/auto-ingest.mjs");
      const read = profile === "advertising-v1" ? archiveAdvertising : archiveEarnings;
      return res.status(200).json(await read(Number(days)));
    } catch (error) {
      const code = /^(?:adsense|oauth)-[45]\d\d$|^archive-(?:schema|date|row|cells)$/.test(error?.message)
        ? error.message : "report-unavailable";
      return res.status(502).json({ error: code });
    }
  }

  if (method === "GET" && ["report", "health", "preliminary"].includes(view)) {
    if (!requireOwner(req, res)) return;
    try {
      if (view === "preliminary") {
        const { collectPreliminaryGsc } = await import("../lib/gsc/preliminary.mjs");
        return res.status(200).json(await collectPreliminaryGsc());
      }
      if (view === "health") {
        return res.status(200).json({ ok: true,
          collectorConfigured: stateReady(),
          ga4Configured: /^\d{6,20}$/.test(String(process.env.GROWTH_GA4_PROPERTY_ID || "")),
          adsenseConfigured: Boolean(process.env.GROWTH_ADSENSE_ACCOUNT && process.env.GROWTH_ADSENSE_CLIENT_ID &&
            process.env.GROWTH_ADSENSE_CLIENT_SECRET && process.env.GROWTH_ADSENSE_REFRESH_TOKEN),
          agentAccessConfigured: agentConfigured() });
      }
      const { readGrowthSnapshot } = await import("../lib/growth/auto-ingest.mjs");
      const snapshot = await readGrowthSnapshot();
      if (!snapshot) return res.status(404).json({ error: "no-private-growth-report-yet" });
      return res.status(200).json(snapshot);
    } catch (error) {
      console.error("growth_private_report_error", error?.code || "storage-read-failure");
      return res.status(503).json({ error: "growth-private-report-unavailable" });
    }
  }

  // Read-only summary for coding agents: its own bearer token, never the owner's password.
  if (method === "GET" && view === "agent") {
    if (!agentAuthorized(req.headers?.authorization || "")) {
      res.setHeader("WWW-Authenticate", 'Bearer realm="Growth agent summary"');
      return res.status(401).json({ error: "agent-token-required" });
    }
    try {
      const { readGrowthSnapshot } = await import("../lib/growth/auto-ingest.mjs");
      const snapshot = await readGrowthSnapshot();
      if (!snapshot) return res.status(404).json({ error: "no-private-growth-report-yet" });
      return res.status(200).json(buildAgentSummary(snapshot, { limit: req.query?.limit }));
    } catch (error) {
      console.error("growth_agent_summary_error", error?.code || "storage-read-failure");
      return res.status(503).json({ error: "growth-agent-summary-unavailable" });
    }
  }

  if (method === "POST" && view === "collect") {
    const valid = await authorizeGscRequest({
      authorization: req.headers.authorization || "",
      cronSecret: process.env.CRON_SECRET || "",
    });
    if (!valid) return res.status(401).json({ error: "collector-authorization-required" });
    if (!stateReady()) return res.status(503).json({ error: "private-tool-state-not-configured" });
    try {
      const { createGrowthSnapshot, storeGrowthSnapshot } = await import("../lib/growth/auto-ingest.mjs");
      const snapshot = await createGrowthSnapshot();
      const written = await storeGrowthSnapshot(snapshot);
      return res.status(200).json({
        ok: true, collectedAt: written.collectedAt,
        sources: written.statuses, reasons: written.reasons, stored: written.stored,
      });
    } catch (error) {
      console.error("growth_collect_error", error?.code || "collector-failure");
      return res.status(503).json({ error: "growth-collection-failed" });
    }
  }
  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ error: "unsupported-method-or-view" });
};
