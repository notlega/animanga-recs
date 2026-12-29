import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

import { afterEach, describe, expect, it } from "vitest";

import { rotateRaws } from "@/scripts/rotate-raws";

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function makeRaw(): string {
  const dir = mkdtempSync(join(tmpdir(), "rotate-"));

  dirs.push(dir);

  return dir;
}

function gunzipToString(path: string): string {
  return gunzipSync(readFileSync(path)).toString();
}

describe("rotateRaws", () => {
  it("archives jsonls and empties the raw dir with identical content", async () => {
    const raw = makeRaw();

    writeFileSync(join(raw, "anilist-anime.jsonl"), "anime rows\n");
    writeFileSync(join(raw, "mal-manga.jsonl"), "manga rows\n");

    const stats = await rotateRaws(raw, "data-2026-12-30");

    expect(stats).toEqual({ archived: 2, skipped: 0, staleGz: 0 });
    expect(readdirSync(raw)).toEqual(["archive"]);

    const archive = join(raw, "archive", "data-2026-12-30");

    expect(gunzipToString(join(archive, "anilist-anime.jsonl.gz"))).toBe(
      "anime rows\n",
    );
    expect(gunzipToString(join(archive, "mal-manga.jsonl.gz"))).toBe(
      "manga rows\n",
    );
  });

  it("is a no-op when the tag archive already exists", async () => {
    const raw = makeRaw();

    writeFileSync(join(raw, "anilist-anime.jsonl"), "anime rows\n");

    await rotateRaws(raw, "data-2026-12-30");

    writeFileSync(join(raw, "stray.jsonl"), "late arrival\n");

    const stats = await rotateRaws(raw, "data-2026-12-30");

    expect(stats).toEqual({ archived: 0, skipped: 1, staleGz: 0 });
    expect(existsSync(join(raw, "stray.jsonl"))).toBe(true);
  });

  it("leaves non-jsonl files in place and reports stale gz", async () => {
    const raw = makeRaw();

    writeFileSync(join(raw, "anilist-anime.jsonl"), "anime rows\n");
    writeFileSync(join(raw, "mal-manga.jsonl.gz"), "stale round\n");

    const stats = await rotateRaws(raw, "data-2026-12-30");

    expect(stats.staleGz).toBe(1);
    expect(existsSync(join(raw, "mal-manga.jsonl.gz"))).toBe(true);
  });

  it("does nothing on a dir without jsonls", async () => {
    const raw = makeRaw();

    const stats = await rotateRaws(raw, "data-2026-12-30");

    expect(stats).toEqual({ archived: 0, skipped: 0, staleGz: 0 });
    expect(existsSync(join(raw, "archive"))).toBe(false);
  });
});
