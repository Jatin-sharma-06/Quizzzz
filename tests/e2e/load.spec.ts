import { spawn } from "node:child_process";
import { expect, test } from "@playwright/test";
import { cleanupUser, createQuiz, createTestHost } from "../helpers/seed";

/**
 * Automated load test: seeds a quiz, a host browser opens the lobby, N bots join (scripts/loadtest.mjs), then the host
 * starts the quiz and the run goes to the end. Skipped unless LOAD_PLAYERS is set:
 *   LOAD_PLAYERS=100 npx playwright test load.spec.ts
 */
const players = Number(process.env.LOAD_PLAYERS ?? 0);
test.skip(!players, "set LOAD_PLAYERS to run");
test.setTimeout(15 * 60_000);

test(`load: ${players} players`, async ({ page }) => {
  const host = await createTestHost();
  try {
    const quiz = await createQuiz(
      host.id,
      Array.from({ length: 3 }, (_, i) => ({ text: `Load question ${i + 1}`, options: ["A", "B", "C", "D"], correct: i % 4, seconds: 15 })),
      "Load test quiz",
    );
    await page.goto("/login");
    await page.getByLabel("Email").fill(host.email);
    await page.getByLabel("Password").fill(host.password);
    await page.getByRole("button", { name: /sign in|log in/i }).click();
    await expect(page).toHaveURL(/dashboard/);
    await page.goto(`/quizzes/${quiz.id}`);
    await page.getByRole("button", { name: "Host live" }).click();
    await expect(page).toHaveURL(/\/sessions\/[0-9a-f-]{36}$/);
    const code = ((await page.getByLabel(/Join code/).textContent()) ?? "").trim();

    let out = "";
    const child = spawn(process.execPath, ["scripts/loadtest.mjs", "--url", process.env.E2E_BASE_URL ?? "http://localhost:3000", "--code", code, "--players", String(players), "--join-seconds", "20"], { cwd: process.cwd() });
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    const done = new Promise<void>((r) => child.on("close", () => r()));

    await expect(page.getByText(new RegExp(`Players \\(${players}/`))).toBeVisible({ timeout: 120_000 });
    await page.getByRole("button", { name: "Start quiz" }).click();
    await expect(page.getByRole("heading", { name: "Final results" })).toBeVisible({ timeout: 10 * 60_000 });
    await done;
    console.log("\n" + out);
    const failedAnswers = /answer\s+(\d+)\s+(\d+)/.exec(out);
    expect(failedAnswers, "load test summary missing").not.toBeNull();
    expect(out).toContain("PASS");
  } finally {
    await cleanupUser(host.id);
  }
});
