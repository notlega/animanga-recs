import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { mkdir, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { createGzip } from "node:zlib";

import { fail, runCli } from "@/libs/cli";

const RAW_DIR = join(process.cwd(), "data", "raw");

const helpMessage = `rotate:raws: archive the raw jsonl set into a dated release directory

moves every top-level *.jsonl in data/raw into data/raw/archive/<tag>/ as
gzip, one directory per weekly release tag. run this before unzipping the
new release set so the download can never overwrite the previous raws.

usage:
  pnpm rotate:raws <tag>   archive data/raw into data/raw/archive/<tag>/
  pnpm rotate:raws --help  show this message`;

export interface RotateStats {
  /** jsonl files compressed into the archive */
  archived: number;

  /** 1 when the archive directory already existed and the run was a no-op */
  skipped: number;

  /** stale .jsonl.gz files from older rounds left in data/raw, reported only */
  staleGz: number;
}

/**
 * archives the top-level jsonl files of a raw directory under a release tag
 *
 * each file is streamed through gzip into the archive directory and the
 * source is unlinked only after the compressed write completes, so a crash
 * mid-file leaves the original in place and a rerun recompresses it. an
 * existing archive directory means the tag was already rotated and the
 * whole call is a no-op
 *
 * @param rawDir - the raw directory holding the current jsonl set
 * @param tag - the release tag naming the archive directory
 * @returns the archived, skipped and stale counts
 */
export async function rotateRaws(
  rawDir: string,
  tag: string,
): Promise<RotateStats> {
  const entries = await readdir(rawDir, { withFileTypes: true });

  const jsonls = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".jsonl"))
    .map((entry) => entry.name);

  const staleGz = entries.filter(
    (entry) => entry.isFile() && entry.name.endsWith(".jsonl.gz"),
  ).length;

  if (jsonls.length === 0) {
    return { archived: 0, skipped: 0, staleGz };
  }

  const archiveDir = join(rawDir, "archive", tag);

  if (existsSync(archiveDir)) {
    return { archived: 0, skipped: 1, staleGz };
  }

  await mkdir(archiveDir, { recursive: true });

  for (const name of jsonls) {
    const source = join(rawDir, name);
    const target = join(archiveDir, `${name}.gz`);

    await pipeline(
      createReadStream(source),
      createGzip(),
      createWriteStream(target),
    );

    await rm(source);
  }

  return { archived: jsonls.length, skipped: 0, staleGz };
}

/**
 * rotates the raw jsonl set into a dated archive directory
 *
 * @param argv - process.argv.slice(2)
 * @returns the process exit code
 */
async function main(argv: string[]): Promise<number> {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    strict: true,
    options: {
      help: { type: "boolean" },
    },
  });

  if (values.help) {
    console.info(helpMessage);

    return 0;
  }

  if (positionals.length !== 1) {
    fail("expected exactly one release tag", helpMessage);
  }

  const tag = positionals[0] as string;

  const stats = await rotateRaws(RAW_DIR, tag);

  if (stats.skipped > 0) {
    console.info(
      `archive data/raw/archive/${tag} already exists, nothing rotated`,
    );

    return 0;
  }

  console.info(
    `archived ${stats.archived} jsonl files into data/raw/archive/${tag}`,
  );

  if (stats.staleGz > 0) {
    console.info(
      `warning: ${stats.staleGz} stale .jsonl.gz files from older rounds remain in data/raw, remove them by hand`,
    );
  }

  return 0;
}

const entryUrl =
  process.argv[1] === undefined ? null : pathToFileURL(process.argv[1]).href;

if (entryUrl === import.meta.url) {
  await runCli(() => main(process.argv.slice(2)));
}
