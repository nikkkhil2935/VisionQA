import { readFile } from "node:fs/promises";
import { createJudge, model } from "../packages/judge/decisions.ts";
async function main() {
  const path = process.argv[2];
  if (!path) throw new Error("Usage: pnpm decisions:smoke <fixture.png>");
  const judge = createJudge();
  const result = await judge(await readFile(path), "high", "a", "desktop");
  console.log(JSON.stringify({ model, ...result }, null, 2));
}
main().catch((e) => {
  console.error(
    "Live smoke failed:",
    e instanceof Error ? e.name : "unknown error",
  );
  process.exitCode = 1;
});
