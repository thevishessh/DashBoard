import { describe, expect, it } from "vitest";
import { byProgramme, cardsCsv, countCards, filterCards, stageOf, validateCardsPayload, type IdCard } from "./cards";

const card = (p: Partial<IdCard>): IdCard => ({ uid: "26LBCS1001", name: "A", programme: "BTECH_CSE", printing: "", delivered: "", ...p });

describe("stageOf", () => {
  it("reads the Sheet's words in any case", () => {
    expect(stageOf(card({ printing: "Printed", delivered: "YES" }))).toBe("Delivered");
    expect(stageOf(card({ printing: " printed ", delivered: "" }))).toBe("Printed");
    expect(stageOf(card({ printing: "Not Printed" }))).toBe("Not printed");
    expect(stageOf(card({ printing: "" }))).toBe("Not printed");
    expect(stageOf(card({ printing: "Printed", delivered: "yes " }))).toBe("Delivered");
    expect(stageOf(card({ printing: "Printed", delivered: "Printed" }))).toBe("Delivered");
    expect(stageOf(card({ printing: "Printed", delivered: "LEFT" }))).toBe("Printed");
  });
});

describe("counts", () => {
  const cards = [
    card({ uid: "26LBCS1001", printing: "Printed", delivered: "YES" }),
    card({ uid: "26LBCS1002", printing: "Printed" }),
    card({ uid: "26LBCS1003", printing: "Not Printed" }),
    card({ uid: "26LBIT1001", programme: "BTECH_IT", printing: "Not Printed" }),
    card({ uid: "26LBIT1002", programme: "BTECH_IT", printing: "Not Printed" }),
  ];
  it("adds up to the total", () => {
    expect(countCards(cards)).toEqual({ total: 5, notPrinted: 3, printed: 1, delivered: 1 });
    expect(countCards([])).toEqual({ total: 0, notPrinted: 0, printed: 0, delivered: 0 });
  });
  it("groups by programme, most still to print first", () => {
    expect(byProgramme(cards).map((p) => [p.programme, p.notPrinted, p.total])).toEqual([
      ["BTECH_IT", 2, 2],
      ["BTECH_CSE", 1, 3],
    ]);
  });
  it("filters by stage, programme and search", () => {
    expect(filterCards(cards, { stage: "Not printed" })).toHaveLength(3);
    expect(filterCards(cards, { programme: "BTECH_IT", stage: "Not printed" })).toHaveLength(2);
    expect(filterCards(cards, { search: "lbit1002" }).map((c) => c.uid)).toEqual(["26LBIT1002"]);
  });
});

describe("cardsCsv", () => {
  it("quotes and neutralises formulas", () => {
    const csv = cardsCsv([card({ name: '=HYPERLINK("x"), Ram' })]);
    expect(csv.split("\r\n")[1]).toBe(`26LBCS1001,"'=HYPERLINK(""x""), Ram",BTECH_CSE,,,Not printed`);
  });
});

describe("validateCardsPayload", () => {
  it("keeps valid rows, normalises UIDs, drops bad and duplicate rows", () => {
    const r = validateCardsPayload({
      cards: [
        { uid: " 26lbcs1001 ", name: "A", programme: "BTECH_CSE", printing: "Printed", delivered: "YES" },
        { uid: "26LBCS1001", programme: "BTECH_CSE" }, // same tab, same UID
        { uid: "26LBCS1001", programme: "BTECH_CSE-DS" }, // another tab
        { uid: "not-a-uid", programme: "X" },
        { uid: "26LBCS1002" }, // no programme
        null,
      ],
    });
    expect(r.ok && r.cards.map((c) => `${c.programme}:${c.uid}`)).toEqual(["BTECH_CSE:26LBCS1001", "BTECH_CSE-DS:26LBCS1001"]);
  });
  it("refuses empty or malformed bodies", () => {
    expect(validateCardsPayload({ cards: [] }).ok).toBe(false);
    expect(validateCardsPayload({}).ok).toBe(false);
    expect(validateCardsPayload(null).ok).toBe(false);
    expect(validateCardsPayload({ cards: [{ uid: "bad" }] }).ok).toBe(false);
  });
});
