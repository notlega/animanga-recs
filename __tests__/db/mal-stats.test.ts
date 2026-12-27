import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, expect, it } from "vitest";

import { deriveMalStatsFromMedia } from "@/db/build-db";
import { openDb } from "@/db/connection";

const dir = mkdtempSync(join(tmpdir(), "malstats-"));

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

it("derives crawl stats rows from mal media and refreshes stale ones", async () => {
  const db = await openDb(join(dir, "animanga.db"));

  await db
    .insertInto("media")
    .values({
      provider: "mal",
      external_id: "1",
      type: "anime",
      title_native: "カウボーイビバップ",
      score_raw: JSON.stringify({
        value: 8.75,
        scale: 10,
        votes: 1084315,
        rank: 275,
        kind: "mean",
      }),
      popularity: 2103400,
      popularity_rank: 41,
      updated_at: new Date().toISOString(),
    })
    .execute();

  await db
    .insertInto("media_mal_stats")
    .values({
      mal_id: "1",
      type: "anime",
      score: 1,
      scored_by: 1,
      rank: 1,
      popularity: 1,
      members: 1,
      title_japanese: null,
      source: "crawl",
      error: null,
    })
    .execute();

  const count = await deriveMalStatsFromMedia(db);

  expect(count).toBe(1);

  const row = await db
    .selectFrom("media_mal_stats")
    .selectAll()
    .where("mal_id", "=", "1")
    .where("type", "=", "anime")
    .executeTakeFirstOrThrow();

  expect(row).toMatchObject({
    score: 8.75,
    scored_by: 1084315,
    rank: 275,
    popularity: 41,
    members: 2103400,
    title_japanese: "カウボーイビバップ",
    source: "crawl",
    error: null,
  });

  await db.destroy();
});
