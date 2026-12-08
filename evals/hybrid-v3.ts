import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { benchmarkCases } from "../fixtures/benchmark-v3.ts";
import { hash } from "../fixtures/fresh-capture.ts";
import {
  judgeHybrid,
  hybridPrompt,
  hybridVerdicts,
  keys,
  type Verdicts,
} from "../packages/judge/hybrid.ts";
import { fallbackModel } from "../packages/judge/fallback.ts";
import { checkpoint, type Saved } from "./checkpoint.ts";
import { metrics } from "./metrics.ts";
const schema = z.object({
  version: z.literal(3),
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
      crops: z
        .array(
          z.object({
            path: z.string(),
            sha256: z.string(),
            bounds: z.object({
              x: z.number(),
              y: z.number(),
              width: z.number(),
              height: z.number(),
            }),
          }),
        )
        .max(2),
      evidence: z
        .object({
          complete: z.boolean(),
          overlaps: z.array(z.unknown()),
          clips: z.array(z.unknown()),
        })
        .passthrough(),
    }),
  ),
});
type Row = {
  id: string;
  split: "tuning" | "heldout";
  bug: string;
  raw: Saved;
  hybrid: Verdicts | null;
};
async function main() {
  const dir = resolve(process.argv[2] ?? "artifacts/benchmark-v3");
  const out = resolve(process.argv[3] ?? "artifacts/hybrid-v3");
  const manifest = schema.parse(
    JSON.parse(await readFile(resolve(dir, "manifest.json"), "utf8")),
  );
  const expected = benchmarkCases();
  if (
    manifest.entries.length !== expected.length ||
    new Set(manifest.entries.map((e) => e.id)).size !== expected.length
  )
    throw new Error("Dataset count mismatch");
  for (const e of manifest.entries) {
    const row = expected.find((c) => c.id === e.id);
    if (
      !row ||
      Object.entries(row).some(([k, v]) => e[k as keyof typeof e] !== v) ||
      e.image !== e.id + ".png" ||
      e.crops.some((c, i) => c.path !== e.id + "-crop-" + i + ".png")
    )
      throw new Error("Dataset label/path mismatch");
  }
  await mkdir(out, { recursive: true });
  const rows: Row[] = [];
  const start = performance.now();
  // Fixed binary threshold for all four questions. No holdout threshold tuning.
  for (const e of manifest.entries) {
    const images = await Promise.all(
      [e.image, ...e.crops.map((c) => c.path)].map((p) =>
        readFile(resolve(dir, p)),
      ),
    );
    if (
      images.some(
        (b, i) => hash(b) !== [e.sha256, ...e.crops.map((c) => c.sha256)][i],
      )
    )
      throw new Error("Image hash mismatch");
    const evidence = {
      ...e.evidence,
      cropBounds: e.crops.map((c) => c.bounds),
    };
    const raw = await checkpoint(
      resolve(out, "checkpoints"),
      {
        version: "hybrid-v3",
        model: fallbackModel,
        prompt: hybridPrompt,
        browser: manifest.browser,
        imageHashes: [e.sha256, ...e.crops.map((c) => c.sha256)],
        evidence,
      },
      () => judgeHybrid(images, evidence),
    );
    const probabilities = raw.value?.probabilities;
    const verdicts =
      probabilities && keys.every((k) => Object.hasOwn(probabilities, k))
        ? (Object.fromEntries(
            keys.map((k) => [k, probabilities[k] ?? null]),
          ) as Verdicts)
        : null;
    rows.push({
      id: e.id,
      split: e.split,
      bug: e.bug,
      raw,
      hybrid: verdicts ? hybridVerdicts(verdicts, e.evidence) : null,
    });
    await writeFile(resolve(out, "rows.json"), JSON.stringify(rows, null, 2));
    console.log(
      "Evaluated " + rows.length + "/" + manifest.entries.length + " " + e.id,
    );
    if (rows.length >= 5 && rows.slice(-5).every((r) => r.hybrid === null))
      throw new Error("Five consecutive incomplete cases; checkpointed");
  }
  const experiments = keys.map((key) => {
    const sample = (split: Row["split"], raw: boolean) =>
      rows
        .filter((r) => r.split === split)
        .map((r) => ({
          truth: r.bug === key,
          probability:
            (raw ? r.raw.value?.probabilities[key] : r.hybrid?.[key]) ?? null,
        }));
    const tuning = metrics(sample("tuning", false), 0.5),
      heldout = metrics(sample("heldout", false), 0.5);
    return {
      key,
      model: fallbackModel,
      tuning,
      heldout,
      rawTuning: metrics(sample("tuning", true), 0.5),
      rawHeldout: metrics(sample("heldout", true), 0.5),
      gatePass: tuning.pass && heldout.pass,
      decision: tuning.pass && heldout.pass ? "pivot_validated" : "blocked",
    };
  });
  const unique = [...new Map(rows.map((r) => [r.raw.key, r.raw])).values()];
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
    version: 3,
    dataset: rows.length,
    uniqueRequests: unique.length,
    usage,
    wallMs: performance.now() - start,
    experiments,
    gatePass:
      experiments.every((e) => e.gatePass) &&
      rows.every((r) => r.hybrid !== null),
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
    "Hybrid evaluation failed:",
    e instanceof Error ? e.message : "unknown",
  );
  process.exitCode = 1;
});
