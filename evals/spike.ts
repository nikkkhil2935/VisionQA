import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import {
  createJudge,
  questionKeys,
  model,
  type Resolution,
  type Wording,
} from "../packages/judge/decisions.ts";
import { metrics, chooseThreshold } from "./metrics.ts";
import { scenarios } from "../fixtures/site.ts";

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const manifestSchema = z.object({
  schemaVersion: z.literal(1),
  browserVersion: z.string(),
  entries: z.array(
    z.object({
      id: z.string(),
      group: z.string(),
      viewport: z.string(),
      mutation: z.string(),
      split: z.enum(["tuning", "heldout"]),
      full: z.string(),
      tiles: z.array(z.string()).min(1).max(6),
      sha256: z.string(),
      tileSha256: z.array(z.string()),
      truncated: z.boolean(),
    }),
  ),
});
const configs = (["medium", "high"] as const).flatMap((resolution) =>
  (["a", "b"] as const).flatMap((wording) =>
    (["full", "tiles"] as const).map((mode) => ({
      resolution,
      wording,
      mode,
      id: resolution + "-" + wording + "-" + mode,
    })),
  ),
);
type Result = {
  id: string;
  variant: string;
  split: "tuning" | "heldout";
  mutation: string;
  probabilities: Record<string, number> | null;
  requests: number;
  tokens: number;
  elapsedMs: number;
  costUsd: number;
  errors: string[];
};
const maxRequests = 3000;
async function main() {
  const dir = resolve(process.argv[2] ?? "artifacts/fixtures");
  const out = resolve(process.argv[3] ?? "artifacts/eval");
  const manifest = manifestSchema.parse(
    JSON.parse(await readFile(resolve(dir, "manifest.json"), "utf8")),
  );
  const expected = scenarios();
  if (
    manifest.entries.length !== expected.length ||
    new Set(manifest.entries.map((e) => e.id)).size !== expected.length
  )
    throw new Error("Dataset count mismatch");
  for (const e of manifest.entries) {
    const match = expected.find((s) => s.id === e.id);
    if (
      !match ||
      match.mutation !== e.mutation ||
      match.split !== e.split ||
      match.viewport !== e.viewport ||
      match.group !== e.group
    )
      throw new Error("Label mismatch: " + e.id);
    if (
      e.full !== e.id + ".png" ||
      e.tiles.some((tile, i) => tile !== e.id + "-tile-" + i + ".png") ||
      e.tiles.length !== e.tileSha256.length
    )
      throw new Error("Invalid artifact paths");
  }
  const planned = manifest.entries.reduce(
    (n, e) => n + 4 * (1 + e.tiles.length),
    0,
  );
  if (planned > maxRequests)
    throw new Error("Request cap exceeded: " + planned);
  const judge = createJudge();
  await mkdir(out, { recursive: true });
  const rows: Result[] = [];
  for (const e of manifest.entries) {
    const images = await Promise.all(
      [e.full, ...e.tiles].map((f) => readFile(resolve(dir, f))),
    );
    if (images.some((b, i) => sha(b) !== [e.sha256, ...e.tileSha256][i]))
      throw new Error("Screenshot integrity mismatch: " + e.id);
    for (const cfg of configs) {
      const r: Result = {
        id: e.id,
        variant: cfg.id,
        split: e.split,
        mutation: e.mutation,
        probabilities: {},
        requests: 0,
        tokens: 0,
        elapsedMs: 0,
        costUsd: 0,
        errors: [],
      };
      for (const png of cfg.mode === "full"
        ? images.slice(0, 1)
        : images.slice(1)) {
        r.requests++;
        const start = performance.now();
        try {
          const answer = await judge(
            png,
            cfg.resolution as Resolution,
            cfg.wording as Wording,
            e.viewport,
          );
          r.tokens += answer.tokens;
          r.costUsd += answer.paidEquivalentUsd;
          if (r.probabilities)
            for (const key of questionKeys)
              r.probabilities[key] = Math.max(
                r.probabilities[key] ?? 0,
                answer.probabilities[key]!,
              );
        } catch (error) {
          r.probabilities = null;
          r.errors.push(error instanceof Error ? error.name : "unknown error");
        } finally {
          r.elapsedMs += performance.now() - start;
        }
      }
      rows.push(r);
      await writeFile(
        resolve(out, "requests.json"),
        JSON.stringify(rows, null, 2),
      );
    }
    console.log("Evaluated " + e.id + " (" + rows.length + " variant results)");
  }
  const samples = (variant: string, key: string, split: Result["split"]) =>
    rows
      .filter((r) => r.variant === variant && r.split === split)
      .map((r) => ({
        truth: r.mutation === key,
        probability: r.probabilities?.[key] ?? null,
      }));
  const experiments = questionKeys.map((key) => {
    const variants = configs.map((c) => {
      const tuned = chooseThreshold(samples(c.id, key, "tuning"));
      return {
        variant: c.id,
        tuning: tuned,
        heldout: tuned
          ? metrics(samples(c.id, key, "heldout"), tuned.threshold)
          : null,
      };
    });
    const chosen = variants
      .filter((v) => v.tuning !== null)
      .sort(
        (a, b) =>
          b.tuning!.recall - a.tuning!.recall ||
          b.tuning!.precision - a.tuning!.precision ||
          a.variant.localeCompare(b.variant),
      )[0];
    return {
      question: key,
      variants,
      selected: chosen?.variant ?? null,
      decision: chosen?.heldout?.pass ? "go" : "pivot_required",
      gatePass: chosen?.heldout?.pass ?? false,
    };
  });
  const errors = rows.reduce((n, r) => n + r.errors.length, 0);
  const summary = {
    model,
    browserVersion: manifest.browserVersion,
    dataset: {
      total: manifest.entries.length,
      clean: manifest.entries.filter((e) => e.mutation === "clean").length,
      truncated: manifest.entries.filter((e) => e.truncated).length,
    },
    requests: rows.reduce((n, r) => n + r.requests, 0),
    errors,
    inputTokens: rows.reduce((n, r) => n + r.tokens, 0),
    latencyMs: rows.reduce((n, r) => n + r.elapsedMs, 0),
    paidEquivalentUsd: rows.reduce((n, r) => n + r.costUsd, 0),
    experiments,
    gatePass: errors === 0 && experiments.every((e) => e.gatePass),
  };
  await writeFile(
    resolve(out, "summary.json"),
    JSON.stringify(summary, null, 2) + "\n",
  );
  console.log(JSON.stringify(summary, null, 2));
  if (!summary.gatePass) process.exitCode = 1;
}
main().catch((e) => {
  console.error("Spike failed:", e instanceof Error ? e.name : "unknown error");
  process.exitCode = 1;
});
