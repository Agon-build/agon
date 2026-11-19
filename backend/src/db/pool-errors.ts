/// node-postgres emits "error" on the pool when an idle connection drops (the database
/// restarted, the disk filled, the network blinked). With no listener Node treats it as an
/// unhandled error and exits the process. That took auth, coordinator and indexer down on
/// 14 Nov 2026 and Docker could not restart them. The pool already discards the broken
/// connection and opens a new one on the next query, so logging is all that is needed.

type ErrorSource = { on(event: "error", listener: (error: Error) => void): unknown };

export function keepPoolAlive(pool: ErrorSource, log: (message: string) => void = (m) => console.error(m)): void {
  let last = 0;
  pool.on("error", (error) => {
    // One line a minute is enough to see the outage without flooding the log.
    const now = Date.now();
    if (now - last < 60_000) return;
    last = now;
    log(`[db] an idle database connection failed and was dropped; the next query opens a new one: ${error?.message ?? String(error)}`);
  });
}
