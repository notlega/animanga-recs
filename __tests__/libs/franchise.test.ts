import { describe, expect, it } from "vitest";

import { clusterWorks, franchiseBase } from "@/libs/franchise";

describe("franchiseBase", () => {
  it("collapses rezero season entries to one base and keeps the colon", () => {
    expect(franchiseBase("Re:Zero kara Hajimeru Isekai Seikatsu")).toBe(
      "re:zero kara hajimeru isekai seikatsu",
    );

    expect(
      franchiseBase("Re:Zero kara Hajimeru Isekai Seikatsu 2nd Season"),
    ).toBe("re:zero kara hajimeru isekai seikatsu");

    expect(
      franchiseBase(
        "Re:Zero kara Hajimeru Isekai Seikatsu: Hyouketsu no Kizuna",
      ),
    ).toBe("re:zero kara hajimeru isekai seikatsu");
  });

  it("strips subtitle markers, format tokens and part numbering", () => {
    expect(franchiseBase("Tonikaku Kawaii: Joshikou-hen")).toBe(
      "tonikaku kawaii",
    );

    expect(
      franchiseBase("Made in Abyss Movie 3: Fukaki Tamashii no Reimei"),
    ).toBe("made in abyss");

    expect(franchiseBase("Attack on Titan Part 2")).toBe("attack on titan");

    expect(franchiseBase("Detective Conan OVA 9")).toBe("detective conan");
  });

  it("keeps Gundam 00 whole because bare digits never strip", () => {
    expect(franchiseBase("Kidou Senshi Gundam 00")).toBe(
      "kidou senshi gundam 00",
    );
  });

  it("strips trailing roman numerals", () => {
    expect(franchiseBase("Initial D Fourth Stage")).toBe(
      "initial d fourth stage",
    );

    expect(franchiseBase("Kono Subarashii Sekai II")).toBe(
      "kono subarashii sekai",
    );
  });

  it("returns null for short, empty or marker-only titles", () => {
    expect(franchiseBase("OVA")).toBeNull();

    expect(franchiseBase("")).toBeNull();

    expect(franchiseBase(null)).toBeNull();
  });
});

describe("clusterWorks", () => {
  it("unions chains through any direction and leaves singletons out", () => {
    const clusters = clusterWorks([
      [1, 2],
      [2, 3],
      [5, 4],
      [7, 7],
    ]);

    expect(clusters).toHaveLength(2);

    expect(clusters.find((members) => members.includes(1))).toHaveLength(3);
  });
});
