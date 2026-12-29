import { type Kysely, sql } from "kysely";

import type { Database } from "@/db/types";

/** relation labels that form a franchise, stored lowercase */
export const FRANCHISE_RELATIONS = [
  "sequel",
  "prequel",
  "parent",
  "side_story",
  "spin_off",
  "alternative",
  "summary",
] as const;

/** minimum normalised base length, shorter titles carry no franchise signal */
const BASE_MIN_LENGTH = 4;

/**
 * normalises a title to its franchise base
 *
 * lowercase + NFKD first, subtitle markers cut the tail (": ", " - ", "(",
 * "["), then ordinal seasons, season N, part N and standalone format tokens
 * strip away, then trailing roman numerals. "Re:Zero" keeps its colon
 * because the marker needs the space, "Gundam 00" keeps its number because
 * bare digits never strip
 *
 * @param title - the romaji title, english fallback accepted
 * @returns the base or null when nothing usable remains
 */
export function franchiseBase(title: string | null | undefined): string | null {
  if (title === null || title === undefined || title.length === 0) {
    return null;
  }

  let base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9:()[\] -]/g, "");

  for (const marker of [": ", " - ", " (", " ["]) {
    const cut = base.indexOf(marker);

    if (cut >= 0) {
      base = base.slice(0, cut);
    }
  }

  base = base
    .replace(
      /\b(1st|2nd|3rd|4th|5th|\d+(?:st|nd|rd|th))\s+(season|cour)\b/g,
      "",
    )
    .replace(/\b(season|part|chapter|episode|cour)\s+\d+\b/g, "")
    .replace(
      /\b(ova|ona|movie|special|pv|cm|recap|prologue|finale)\s+\d+\b/g,
      "",
    )
    .replace(/\b(ova|ona|movie|special|pv|cm|recap|prologue|finale)\b/g, "")
    .replace(/\s+(ii|iii|iv|v|vi|vii|viii|ix|x)$/g, "")
    .replace(/[\s()[\]:-]+$/g, "")
    .replace(/^[([:-\s]+/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (base.length < BASE_MIN_LENGTH) {
    return null;
  }

  return base;
}

/**
 * joins two components in the union-find
 *
 * @param parent - the parent map, every node initialised to itself
 * @param a - one member
 * @param b - the other member
 */
function union(parent: Map<number, number>, a: number, b: number): void {
  let rootA = a;

  while (parent.get(rootA) !== rootA) {
    rootA = parent.get(rootA) as number;
  }

  let rootB = b;

  while (parent.get(rootB) !== rootB) {
    rootB = parent.get(rootB) as number;
  }

  if (rootA !== rootB) {
    parent.set(rootB, rootA);
  }
}

/**
 * clusters works from undirected edges
 *
 * @param edges - internal id pairs, any direction
 * @returns the multi-member clusters, singletons left out
 */
export function clusterWorks(edges: [number, number][]): number[][] {
  const parent = new Map<number, number>();

  for (const [a, b] of edges) {
    if (!parent.has(a)) {
      parent.set(a, a);
    }

    if (!parent.has(b)) {
      parent.set(b, b);
    }

    union(parent, a, b);
  }

  const groups = new Map<number, number[]>();

  for (const id of parent.keys()) {
    let root = id;

    while (parent.get(root) !== root) {
      root = parent.get(root) as number;
    }

    const group = groups.get(root);

    if (group === undefined) {
      groups.set(root, [id]);
    } else {
      group.push(id);
    }
  }

  const clusters: number[][] = [];

  for (const members of groups.values()) {
    if (members.length > 1) {
      clusters.push(members);
    }
  }

  return clusters;
}

export interface FranchiseStats {
  /** clusters written, multi-member only */
  clusters: number;

  /** rows in media_franchises */
  members: number;

  /** relation rows whose target has no media row, dropped */
  dropped: number;
}

/** rows per franchise insert batch, inside the bind cap */
const INSERT_CHUNK = 4000;

/**
 * rebuilds media_franchises from relation edges plus title clusters
 *
 * relation edges resolve against the source provider namespace and only
 * franchise-forming labels within one media type join, so character
 * crossovers and cross-type adaptations never merge clusters. title edges
 * cover the rows relations miss: mangabaka-only works and works whose
 * provider never listed the sibling. both edge sets feed one union-find,
 * franchise ids are the lowest member internal id so reruns stay stable
 *
 * @param db - open catalog database
 * @returns the cluster, member and dropped counts
 */
export async function deriveFranchises(
  db: Kysely<Database>,
): Promise<FranchiseStats> {
  const resolved = await sql<{ a: number; b: number }>`
    select r.internal_id as a, t.internal_id as b
    from media_relations r
    join media s on s.internal_id = r.internal_id
    join media t
      on t.provider = s.provider
      and t.type = r.related_type
      and t.external_id = r.related_external_id
    where r.relation in (${sql.join(
      FRANCHISE_RELATIONS.map((label) => sql`${label}`),
      sql`, `,
    )})
      and s.type = t.type
  `.execute(db);

  const edges: [number, number][] = resolved.rows.map((row) => [row.a, row.b]);

  const dropped = await sql<{ n: number }>`
    select count(*) as n
    from media_relations r
    join media s on s.internal_id = r.internal_id
    where r.relation in (${sql.join(
      FRANCHISE_RELATIONS.map((label) => sql`${label}`),
      sql`, `,
    )})
      and not exists (
        select 1 from media t
        where t.provider = s.provider
          and t.type = r.related_type
          and t.external_id = r.related_external_id
      )
  `.execute(db);

  const rows = await db
    .selectFrom("media")
    .select(["internal_id", "type", "title_romaji", "title_english"])
    .execute();

  const byBase = new Map<string, number[]>();

  for (const row of rows) {
    const base = franchiseBase(row.title_romaji ?? row.title_english);

    if (base === null) {
      continue;
    }

    const key = `${row.type} ${base}`;
    const members = byBase.get(key);

    if (members === undefined) {
      byBase.set(key, [row.internal_id]);
    } else {
      members.push(row.internal_id);
    }
  }

  for (const members of byBase.values()) {
    const first = members[0];

    if (first === undefined) {
      continue;
    }

    for (let i = 1; i < members.length; i += 1) {
      edges.push([first, members[i] as number]);
    }
  }

  await db.deleteFrom("media_franchises").execute();

  const clusters = clusterWorks(edges);
  let written = 0;

  for (const members of clusters) {
    const franchiseId = Math.min(...members);
    const batch = members.map((internalId) => ({
      internal_id: internalId,
      franchise_id: franchiseId,
    }));

    for (let start = 0; start < batch.length; start += INSERT_CHUNK) {
      await db
        .insertInto("media_franchises")
        .values(batch.slice(start, start + INSERT_CHUNK))
        .execute();

      written += Math.min(INSERT_CHUNK, batch.length - start);
    }
  }

  return {
    clusters: clusters.length,
    members: written,
    dropped: Number(dropped.rows[0]?.n ?? 0),
  };
}
