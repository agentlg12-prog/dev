// Executes the jobs that production registered in cron.job (via the stubbed
// cron.schedule) as the sim clock advances. Failures are findings: a job that
// breaks here would break on the real pg_cron too.
import type { Db } from "./db.ts";
import { actAsService } from "./db.ts";
import { recordFinding } from "./actions.ts";

interface Job {
  jobname: string;
  schedule: string;
  command: string;
}

function cadence(schedule: string): "frequent" | "daily" | "monthly" {
  const parts = schedule.trim().split(/\s+/); // m h dom mon dow
  if (parts[2] !== "*" ) return "monthly";
  if (parts[0].includes("*/") || parts[0] === "*" || parts[1].includes("*/") || parts[1] === "*") {
    // sub-daily (every N minutes / every N hours / 5-second style strings fall here too)
    if (parts[1] !== "*" && !parts[1].includes("*/")) return "daily";
    return "frequent";
  }
  return "daily";
}

export async function listJobs(db: Db): Promise<Job[]> {
  const r = await db.query<Job>("SELECT jobname, schedule, command FROM cron.job WHERE active");
  return r.rows;
}

async function runJob(db: Db, job: Job, simDay: number): Promise<void> {
  await actAsService(db); // pg_cron jobs run as the privileged postgres/cron role
  const start = await db.query<{ t: string }>("SELECT sim.now()::text AS t");
  try {
    await db.exec(job.command);
    await db.query(
      "INSERT INTO cron.job_run_details (jobid, command, status, return_message, start_time, end_time) SELECT jobid, $2, 'succeeded', '', $3::timestamptz, sim.now() FROM cron.job WHERE jobname = $1",
      [job.jobname, job.command, start.rows[0].t]
    );
  } catch (e) {
    await db.exec("ROLLBACK;").catch(() => {});
    const msg = (e as Error).message;
    await db.query(
      "INSERT INTO cron.job_run_details (jobid, command, status, return_message, start_time, end_time) SELECT jobid, $2, 'failed', $4, $3::timestamptz, sim.now() FROM cron.job WHERE jobname = $1",
      [job.jobname, job.command, start.rows[0].t, msg]
    );
    await recordFinding(db, {
      simDay,
      severity: "high",
      source: "cron",
      code: `cron_job_failed:${job.jobname}`,
      detail: `Il job pg_cron '${job.jobname}' fallisce in esecuzione: ${msg}`,
      context: { schedule: job.schedule, command: job.command },
    });
  }
}

/** Run all sub-daily jobs (expire claims, reminders, email queue…). */
export async function runFrequentJobs(db: Db, simDay: number): Promise<void> {
  for (const j of await listJobs(db)) {
    if (cadence(j.schedule) === "frequent") await runJob(db, j, simDay);
  }
}

/** Run daily jobs (retention, clustering…) — call once per sim day. */
export async function runDailyJobs(db: Db, simDay: number): Promise<void> {
  for (const j of await listJobs(db)) {
    if (cadence(j.schedule) === "daily") await runJob(db, j, simDay);
  }
}

/** Run monthly jobs (finalize winners…) — call when the month rolls over. */
export async function runMonthlyJobs(db: Db, simDay: number): Promise<void> {
  for (const j of await listJobs(db)) {
    if (cadence(j.schedule) === "monthly") await runJob(db, j, simDay);
  }
}
