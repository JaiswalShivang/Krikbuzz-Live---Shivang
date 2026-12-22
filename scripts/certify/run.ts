import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { runPhaseAContractAndAuth } from "./01-contract-auth.js";
import { runPhaseBScorecardMath } from "./02-scorecard-math.js";
import { runPhaseCWsStress } from "./03-ws-stress.js";
import { runPhaseDPredictionsRace } from "./04-predictions-race.js";
import { runPhaseEChatStress } from "./05-chat-stress.js";
import { runPhaseFAiRedteam } from "./06-ai-redteam.js";
import { runPhaseGFailoverChaos } from "./07-failover-chaos.js";
import { loadCertifyConfig, type PhaseResult } from "./config.js";

function formatReport(
  config: ReturnType<typeof loadCertifyConfig>,
  results: readonly PhaseResult[],
  startedIso: string,
): string {
  const passed = results.filter((r) => r.status === "PASS").length;
  const failed = results.filter((r) => r.status === "FAIL").length;
  const skipped = results.filter((r) => r.status === "SKIP").length;

  const lines: string[] = [
    "# Krikbuzz Live — Production Stress & Full-Spec Certification Report",
    "",
    `- **Timestamp:** ${startedIso}`,
    `- **API URL:** \`${config.apiUrl}\``,
    `- **WS URL:** \`${config.wsUrl}\``,
    `- **Web URL:** \`${config.webUrl}\``,
    `- **Overall:** ${failed === 0 ? "PASS" : "FAIL"} (${passed} passed, ${failed} failed, ${skipped} skipped)`,
    "",
    "## Phase Summary",
    "",
    "| Phase | Suite | Status | Duration | Summary |",
    "| --- | --- | --- | ---: | --- |",
  ];

  for (const r of results) {
    lines.push(
      `| ${r.id} | ${r.name} | **${r.status}** | ${(r.durationMs / 1000).toFixed(1)}s | ${r.summary} |`,
    );
  }

  lines.push("", "## Detailed Metrics & Assertions", "");
  for (const r of results) {
    lines.push(`### ${r.id} — ${r.name} (${r.status})`, "");
    const metricEntries = Object.entries(r.metrics);
    if (metricEntries.length > 0) {
      lines.push("| Metric | Value |", "| --- | --- |");
      for (const [key, value] of metricEntries) {
        lines.push(`| \`${key}\` | \`${value}\` |`);
      }
      lines.push("");
    }
    for (const detail of r.details) {
      lines.push(`- ${detail}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

async function main(): Promise<void> {
  const config = loadCertifyConfig();
  const startedIso = new Date().toISOString();
  const results: PhaseResult[] = [];

  const phases: Array<{
    id: string;
    name: string;
    run: () => Promise<PhaseResult>;
  }> = [
    { id: "PHASE A", name: "API Contract & M1 Auth/RBAC", run: () => runPhaseAContractAndAuth(config) },
    { id: "PHASE B", name: "M2 Live Feed & Scorecard Math", run: () => runPhaseBScorecardMath(config) },
    { id: "PHASE C", name: "Heavy Staircase WS Stress & Reconnect Storm", run: () => runPhaseCWsStress(config) },
    { id: "PHASE D", name: "M4 Predictions Race & Scoring", run: () => runPhaseDPredictionsRace(config) },
    { id: "PHASE E", name: "M5 Chat Flood & Adversarial Moderation", run: () => runPhaseEChatStress(config) },
    { id: "PHASE F", name: "M6 & G2 AI Grounding & Red-Team", run: () => runPhaseFAiRedteam(config) },
    { id: "PHASE G", name: "G1 Multi-Instance Failover Chaos", run: () => runPhaseGFailoverChaos(config) },
  ];

  console.log(`\nKrikbuzz Live Certification Suite`);
  console.log(`Target API: ${config.apiUrl} | WS: ${config.wsUrl} | WEB: ${config.webUrl}\n`);

  for (const phase of phases) {
    process.stdout.write(`Running ${phase.id} — ${phase.name}... `);
    const start = Date.now();
    try {
      const result = await phase.run();
      results.push(result);
      console.log(`${result.status} (${(result.durationMs / 1000).toFixed(1)}s) — ${result.summary}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const failure: PhaseResult = {
        id: phase.id,
        name: phase.name,
        status: "FAIL",
        durationMs: Date.now() - start,
        summary: message,
        metrics: {},
        details: [`Failure: ${message}`],
      };
      results.push(failure);
      console.log(`FAIL (${(failure.durationMs / 1000).toFixed(1)}s) — ${message}`);
    }
  }

  results.push({
    id: "PHASE H",
    name: "M7 Accessibility, UX & Bonus E2E (Playwright)",
    status: "SKIP",
    durationMs: 0,
    summary: "Spec generated at scripts/certify/08-e2e-ux-bonus.spec.ts (run via npx playwright test)",
    metrics: { specPath: "scripts/certify/08-e2e-ux-bonus.spec.ts" },
    details: [
      "Install @playwright/test and @axe-core/playwright to execute automated WCAG/offline E2E checks.",
    ],
  });

  const reportPath = resolve(process.cwd(), "STRESS_TEST_REPORT.md");
  writeFileSync(reportPath, formatReport(config, results, startedIso), "utf8");
  console.log(`\nReport written to ${reportPath}\n`);

  const hasFailure = results.some((r) => r.status === "FAIL");
  process.exit(hasFailure ? 1 : 0);
}

main().catch((err: unknown) => {
  console.error("Certification runner crashed:", err);
  process.exitCode = 1;
});
