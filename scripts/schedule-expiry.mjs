// One-time setup: creates an hourly QStash schedule that ends sessions left open for more than 24 hours.
// Usage:  npm run schedule:expiry      (reads .env.local)
// Safe to re-run: it does nothing if the schedule already exists.
import { Client } from "@upstash/qstash";

const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");
if (!/^https:\/\//.test(appUrl)) {
  console.error("NEXT_PUBLIC_APP_URL must be your public https URL (QStash cannot reach localhost).");
  process.exit(1);
}
if (!process.env.QSTASH_TOKEN) {
  console.error("QSTASH_TOKEN is not set.");
  process.exit(1);
}

const client = new Client({ token: process.env.QSTASH_TOKEN, ...(process.env.QSTASH_URL ? { baseUrl: process.env.QSTASH_URL } : {}) });
const destination = `${appUrl}/api/internal/expire-sessions`;

const existing = (await client.schedules.list()).find((s) => s.destination === destination);
if (existing) {
  console.log(`Already scheduled (${existing.scheduleId}, cron "${existing.cron}").`);
} else {
  const { scheduleId } = await client.schedules.create({ destination, cron: "0 * * * *", body: "{}", retries: 2 });
  console.log(`Created hourly schedule ${scheduleId} -> ${destination}`);
}
