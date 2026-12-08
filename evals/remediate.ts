import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { freshScenarios, bugs } from "../fixtures/fresh.ts";
import { hash } from "../fixtures/fresh-capture.ts";
import { createJudge, model, questions } from "../packages/judge/decisions.ts";
import {
  fallback,
  fallbackModel,
  fallbackPrompt,
} from "../packages/judge/fallback.ts";
import { checkpoint, type Saved } from "./checkpoint.ts";
import { metrics, chooseThreshold } from "./metrics.ts";

const expected = freshScenarios();
const schema = z.object({
  version: z.literal(2),
  browser: z.string(),
  entries: z.array(
    z.object({
      id: z.string(),
      group: z.string(),
      page: z.string(),
      split: z.enum(["tuning", "heldout"]),
      viewport: z.string(),
      variant: z.number(),
      bug: z.string(),
      pairedBug: z.string(),
      image: z.string(),
      sha256: z.string(),
      geometry: z.record(z.unknown()),
    }),
  ),
});
async function main() {
  const dir = resolve(process.argv[2] ?? "artifacts/fresh");
  const out = resolve(process.argv[3] ?? "artifacts/remediation");
  const manifest = schema.parse(
    JSON.parse(await readFile(resolve(dir, "manifest.json"), "utf8")),
  );
  if (
    manifest.entries.length !== expected.length ||
    new Set(manifest.entries.map((e) => e.id)).size !== expected.length
  )
    throw new Error("Dataset count mismatch");
  for (const e of manifest.entries) {
    const row = expected.find((s) => s.id === e.id);
    if (
      !row ||
      Object.entries(row).some(([k, v]) => e[k as keyof typeof e] !== v) ||
      e.image !== e.id + ".png"
    )
      throw new Error("Unexpected dataset label or path");
  }
  await mkdir(out, { recursive: true });
  const judge = createJudge();
  const rows: {
    id: string;
    split: "tuning" | "heldout";
    bug: string;
    decision: Saved;
    fallback: Saved;
  }[] = [];
  for (const e of manifest.entries) {
    const image = await readFile(resolve(dir, e.image));
    if (hash(image) !== e.sha256) throw new Error("Screenshot hash mismatch");
    const common = {
      version: "remediation-v2",
      browser: manifest.browser,
      image: e.sha256,
      viewport: e.viewport,
    };
    const decision = await checkpoint(
      resolve(out, "checkpoints"),
      { ...common, model, questions: questions("b"), resolution: "medium" },
      async () => {
        const r = await judge(image, "medium", "b", e.viewport);
        return {
          probabilities: r.probabilities,
          input: r.tokens,
          output: 0,
          cost: r.paidEquivalentUsd,
        };
      },
    );
    const generated = await checkpoint(
      resolve(out, "checkpoints"),
      {
        ...common,
        model: fallbackModel,
        prompt: fallbackPrompt,
        geometry: e.geometry,
      },
      () => fallback(image, e.geometry),
    );
    rows.push({
      id: e.id,
      split: e.split,
      bug: e.bug,
      decision,
      fallback: generated,
    });
    await writeFile(resolve(out, "rows.json"), JSON.stringify(rows, null, 2));
    console.log(
      "Evaluated " + rows.length + "/" + manifest.entries.length + " " + e.id,
    );
    // Stop early on persistent request failures, preserving all checkpoints.
    if (
      rows.length >= 5 &&
      rows.slice(-5).every((r) => !r.fallback.value || !r.decision.value)
    )
      throw new Error(
        "Repeated incomplete cases; resume after quota or contract repair",
      );
  }
  const experiments = bugs.map((key) => {
    const generative = key === "clipping" || key === "blocking_popup";
    const samples = (split: "tuning" | "heldout") =>
      rows
        .filter((r) => r.split === split)
        .map((r) => ({
          truth: r.bug === key,
          probability:
            (generative ? r.fallback : r.decision).value?.probabilities[key] ??
            null,
        }));
    const tuned = generative
      ? metrics(samples("tuning"), 0.5)
      : chooseThreshold(samples("tuning"));
    const heldout = tuned ? metrics(samples("heldout"), tuned.threshold) : null;
    const gatePass = !!tuned?.pass && !!heldout?.pass;
    return {
      key,
      model: generative ? fallbackModel : model,
      tuning: tuned,
      heldout,
      gatePass,
      decision: gatePass ? (generative ? "pivot_validated" : "go") : "blocked",
    };
  });
  const unique = [
    ...new Map(
      rows.flatMap((r) => [r.decision, r.fallback]).map((r) => [r.key, r]),
    ).values(),
  ];
  const usage = unique.reduce(
    (u, r) => ({
      attempts: u.attempts + r.attempts.length,
      errors: u.errors + r.attempts.filter((a) => a.error !== null).length,
      latencyMs: u.latencyMs + r.attempts.reduce((n, a) => n + a.elapsedMs, 0),
      input: u.input + (r.value?.input ?? 0),
      output: u.output + (r.value?.output ?? 0),
      paidEquivalentUsd: u.paidEquivalentUsd + (r.value?.cost ?? 0),
    }),
    {
      attempts: 0,
      errors: 0,
      latencyMs: 0,
      input: 0,
      output: 0,
      paidEquivalentUsd: 0,
    },
  );
  const summary = {
    version: 2,
    dataset: rows.length,
    uniqueRequests: unique.length,
    usage,
    experiments,
    gatePass:
      experiments.every((e) => e.gatePass) &&
      unique.every((r) => r.value !== null),
    manualReview: "pending",
  };
  await writeFile(
    resolve(out, "summary.json"),
    JSON.stringify(summary, null, 2),
  );
  console.log(JSON.stringify(summary, null, 2));
  if (!summary.gatePass) process.exitCode = 1;
}
main().catch((e) => {
  console.error(
    "Remediation failed:",
    e instanceof Error ? e.message : "unknown",
  );
  process.exitCode = 1;
});
