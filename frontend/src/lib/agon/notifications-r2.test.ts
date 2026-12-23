import assert from "node:assert/strict";
import test from "node:test";

import { noticeLook, timeAgo } from "./notifications-r2.ts";

const NOW = Date.parse("2026-12-23T12:00:00.000Z");
const ago = (minutes: number) => timeAgo(new Date(NOW - minutes * 60_000).toISOString(), NOW);

test("the age of a notification reads in words", () => {
  assert.deepEqual([-5, 0, 1, 59, 60, 150, 1440, 4320].map(ago), ["Just now", "Just now", "1 min ago", "59 min ago", "1 hour ago", "2 hours ago", "1 day ago", "3 days ago"]);
  assert.equal(timeAgo("not a date", NOW), "");
});

test("only alerts are coloured; a finished job never looks like a success on its own", () => {
  assert.equal(noticeLook("agon_delivery").tone, "evidence");
  assert.equal(noticeLook("agon_resolution_watch").tone, "evidence");
  assert.equal(noticeLook("agon_service_lifecycle", "info").tone, "attention");
  assert.equal(noticeLook("agon_service_lifecycle", "critical").tone, "error");
  assert.equal(noticeLook("something_new").tone, "waiting");
});
