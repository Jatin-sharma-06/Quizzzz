import { expect, test, type Browser, type Page } from "@playwright/test";
import { cleanupUser, createQuiz, createTestHost, type TestHost } from "../helpers/seed";

/**
 * Full happy path with a real host browser and two player browsers:
 * login, host live, join, start, answer, reveal, leaderboard, auto-advance, final results, export.
 */
let host: TestHost;
let quizId: string;
let q1: { id: string; optionIds: string[] };

test.beforeAll(async () => {
  host = await createTestHost();
  const quiz = await createQuiz(
    host.id,
    [
      { text: "Capital of France?", options: ["Paris", "Rome", "Madrid"], correct: 0, points: 100, seconds: 5 },
      { text: "2 + 2 = ?", options: ["3", "4", "5"], correct: 1, points: 100, seconds: 5 },
    ],
    "E2E Geography",
  );
  quizId = quiz.id;
  q1 = quiz.questions[0];
});

test.afterAll(async () => {
  if (host) await cleanupUser(host.id);
});

async function newPlayer(browser: Browser, code: string, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/join");
  await page.getByPlaceholder("ABC123").fill(code);
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Join quiz" }).click();
  await expect(page.getByText("Waiting for the host to start")).toBeVisible();
  return page;
}

test("host runs a quiz with two players end to end", async ({ browser, page: hostPage }) => {
  // 1. Host signs in and opens a live session
  await hostPage.goto("/login");
  await hostPage.getByLabel("Email").fill(host.email);
  await hostPage.getByLabel("Password").fill(host.password);
  await hostPage.getByRole("button", { name: /sign in|log in/i }).click();
  await expect(hostPage).toHaveURL(/dashboard/);

  await hostPage.goto(`/quizzes/${quizId}`);
  await hostPage.getByRole("button", { name: "Host live" }).click();
  await expect(hostPage).toHaveURL(/\/sessions\/[0-9a-f-]{36}$/);
  const sessionId = hostPage.url().split("/").pop()!;
  const code = ((await hostPage.getByLabel(/Join code/).textContent()) ?? "").trim();
  expect(code).toMatch(/^[A-Z0-9]{6}$/);

  // 2. Players join; the host lobby updates by itself (realtime, no refresh)
  const alice = await newPlayer(browser, code, "Alice");
  const bob = await newPlayer(browser, code, "Bob");
  await expect(hostPage.getByText(/Players \(2\//)).toBeVisible();
  await expect(hostPage.getByText("Alice", { exact: true })).toBeVisible();

  // A duplicate name is refused
  const dupe = await (await browser.newContext()).newPage();
  await dupe.goto("/join");
  await dupe.getByPlaceholder("ABC123").fill(code);
  await dupe.getByLabel("Your name").fill("alice");
  await dupe.getByRole("button", { name: "Join quiz" }).click();
  await expect(dupe.getByText(/already taken/i)).toBeVisible();

  // 3. Start. Both players see question 1
  await hostPage.getByRole("button", { name: "Start quiz" }).click();
  await expect(alice.getByText("Capital of France?")).toBeVisible();
  await expect(bob.getByText("Capital of France?")).toBeVisible();

  // The correct answer must NOT be available to a player while the question is open
  const sync = await alice.request.post("/api/sync");
  expect(await sync.text()).not.toContain("correctOptionId");

  // 4. Alice answers right, Bob wrong
  await alice.getByRole("button", { name: "Paris" }).click();
  await bob.getByRole("button", { name: "Rome" }).click();
  await expect(alice.getByText(/locked in/i)).toBeVisible();

  // Answering twice is refused by the server
  const answerAgain = await alice.request.post("/api/answer", { data: { questionId: q1.id, optionId: q1.optionIds[1] } });
  expect(answerAgain.status()).toBe(409);

  // 5. Reveal after the timer: result messages, own rank, host leaderboard
  await expect(alice.getByText(/Correct! \+100 points/)).toBeVisible({ timeout: 30_000 });
  await expect(bob.getByText(/Not quite/)).toBeVisible();
  await expect(alice.getByText(/You are #1 of 2/)).toBeVisible();
  await expect(bob.getByText(/You are #2 of 2/)).toBeVisible();
  await expect(hostPage.getByRole("heading", { name: "Leaderboard" })).toBeVisible();

  // 6. Auto-advance to question 2 (no host click)
  await expect(alice.getByText("2 + 2 = ?")).toBeVisible({ timeout: 30_000 });
  await alice.getByRole("button", { name: "4" }).click();
  await bob.getByRole("button", { name: "4" }).click();

  // 7. Last question closes and the quiz finishes by itself
  await expect(hostPage.getByRole("heading", { name: "Final results" })).toBeVisible({ timeout: 60_000 });
  await expect(alice.getByText(/end of the quiz/i)).toBeVisible();
  await expect(alice.getByText("#1", { exact: false }).first()).toBeVisible();
  await expect(alice.getByText(/200 points/)).toBeVisible({ timeout: 20_000 });

  // 8. Host export includes both players; a player cannot use the host export
  const csv = await hostPage.request.get(`/api/sessions/${sessionId}/export?format=csv`);
  expect(csv.status()).toBe(200);
  const body = await csv.text();
  expect(body).toContain("Alice");
  expect(body).toContain("Bob");
  const asPlayer = await alice.request.get(`/api/sessions/${sessionId}/export?format=csv`);
  expect(asPlayer.status()).toBe(401);
});

test("protected pages and endpoints reject strangers", async ({ page, request }) => {
  await page.goto("/mymamji");
  await expect(page).toHaveURL(/login/);
  await page.goto("/sessions");
  await expect(page).toHaveURL(/login/);
  expect((await request.post("/api/answer", { data: { questionId: "x", optionId: "y" } })).status()).toBe(401);
  expect((await request.post("/api/sync")).status()).toBe(401);
  expect((await request.post("/api/standing", { data: {} })).status()).toBe(401);
  expect((await request.post("/api/internal/close-question", { data: {} })).status()).toBe(401);
});

test("a normal (non-admin) host cannot open the admin area", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(host.email);
  await page.getByLabel("Password").fill(host.password);
  await page.getByRole("button", { name: /sign in|log in/i }).click();
  await expect(page).toHaveURL(/dashboard/);
  await page.goto("/mymamji");
  await expect(page).toHaveURL(/dashboard/);
});
