import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { AttemptFailure, retry, type Attempt } from "./retry.ts";
export const resultSchema = z.object({
  probabilities: z.record(z.number().min(0).max(1).nullable()),
  input: z.number().int().nonnegative(),
  output: z.number().int().nonnegative(),
  cost: z.number().finite().nonnegative(),
});
export type JudgeResult = z.infer<typeof resultSchema>;
const attemptSchema = z.object({
  elapsedMs: z.number().finite().nonnegative(),
  error: z.string().nullable(),
});
const savedSchema = z.object({
  key: z.string(),
  value: resultSchema.nullable(),
  attempts: z.array(attemptSchema),
});
export type Saved = z.infer<typeof savedSchema>;
export const digest = (data: unknown) =>
  createHash("sha256").update(JSON.stringify(data)).digest("hex");
export async function checkpoint(
  dir: string,
  identity: unknown,
  run: () => Promise<JudgeResult>,
  execute = retry<JudgeResult>,
): Promise<Saved> {
  const key = digest(identity);
  await mkdir(dir, { recursive: true });
  const path = resolve(dir, key + ".json");
  let previous: Attempt[] = [];
  try {
    const saved = savedSchema.parse(JSON.parse(await readFile(path, "utf8")));
    if (saved.key !== key) throw new Error("Checkpoint identity mismatch");
    if (saved.value !== null) return saved;
    previous = saved.attempts;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
  let value: JudgeResult | null = null;
  let attempts: Attempt[];
  try {
    const result = await execute(async () => resultSchema.parse(await run()));
    value = result.value;
    attempts = result.attempts;
  } catch (e) {
    if (!(e instanceof AttemptFailure)) throw e;
    attempts = e.attempts;
  }
  const record = { key, value, attempts: [...previous, ...attempts] };
  const temp = path + ".tmp";
  await writeFile(temp, JSON.stringify(record));
  await rename(temp, path);
  return record;
}
