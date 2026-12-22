import { describe, expect, it } from "vitest";
import { copyDraft, fieldSuggest, newDraft, rebateDraft, saveDraft } from "../src/core/editor";
import { net } from "../src/core/money";
import type { Category } from "../src/core/types";
import { ledger, tx } from "./helpers";

const CATS: Category[] = [
  { id: "meal", name: "正餐", type: "expense", groupId: "food" },
  { id: "snack", name: "點心", type: "expense", groupId: "food" },
  { id: "bus", name: "公車", type: "expense", groupId: "traffic" },
];

describe("商家建議：同一個主類別都會列出", () => {
  const L = ledger(
    [
      tx({ catId: "meal", merchant: "葡吉手工包子", amount: 60, date: "2026-12-01" }),
      tx({ catId: "snack", merchant: "全家", amount: 30, date: "2026-12-02" }),
      tx({ catId: "bus", merchant: "台北客運", amount: 15, date: "2026-12-03" }),
    ],
    { categories: CATS },
  );
  const t = { ...newDraft(L, null, { date: "2026-12-14", now: new Date(2026, 11, 14, 10), id: "new" }).t, catId: "snack" };

  it("選點心時也會出現在正餐用過的商家，同子類別的排前面", () => {
    const r = fieldSuggest(L, t, "merchant", "", { name: "", merchant: "" });
    expect(r.list.slice(0, 2)).toEqual(["全家", "葡吉手工包子"]);
  });
});

describe("只填折扣的支出存成收入", () => {
  const CATS2: Category[] = [...CATS, { id: "sal", name: "薪資", type: "income", groupId: "inc" }, { id: "oth", name: "其他收入", type: "income", groupId: "inc" }];
  const L = ledger([], { categories: CATS2 });
  const base = newDraft(L, null, { date: "2026-12-14", now: new Date(2026, 11, 14, 10), id: "new" });
  const d = { ...base, t: { ...base.t, catId: "snack", merchant: "CAMA", pay: "card" as const, cardId: "J" }, ex: { amount: "", fee: "", discount: "5" } };
  const saved = (r: ReturnType<typeof saveDraft>) => (r.ok ? Object.values(r.months).flat() : []);

  it("金額 0、折扣 5 → 一筆 +5 的收入，類別預設其他收入，商家照留", () => {
    const r = saveDraft(L, d, "2026-12-14", () => "x");
    expect(r.ok).toBe(true);
    const [t] = saved(r);
    expect(t).toMatchObject({ type: "income", amount: 5, catId: "oth", merchant: "CAMA" });
    expect(t.pay).toBeUndefined();
    expect(t.discount).toBeUndefined();
    expect(net(t)).toBe(5);
  });

  it("設定裡選的類別優先", () => {
    const L2 = ledger([], { categories: CATS2, rebateCat: "sal" });
    expect(saved(saveDraft(L2, d, "2026-12-14", () => "x"))[0].catId).toBe("sal");
  });

  it("沒有收入類別時提示", () => {
    expect(rebateDraft(ledger([], { categories: CATS }).settings, d)).toHaveProperty("err");
  });

  it("有金額時照一般支出", () => {
    expect(rebateDraft(L.settings, { ...d, ex: { amount: "40", fee: "", discount: "5" } })).toBeNull();
  });

  it("金額 0、沒有折扣還是不能存", () => {
    expect(saveDraft(L, { ...d, ex: { amount: "", fee: "", discount: "" } }, "2026-12-14", () => "x").ok).toBe(false);
  });
});

describe("複製成新的一筆", () => {
  const src = tx({ id: "a1", catId: "meal", amount: 120, fee: 2, discount: 10, merchant: "葡吉", name: "包子", tags: ["早餐"], note: "外帶", invoice: "AB12345678", grp: "g1", rc: "next", rec: { id: "r1", i: 3 }, date: "2026-12-01", time: "08:00" });
  const L = ledger([src], { categories: CATS });
  const d = copyDraft(L, src, { date: "2026-12-22", now: new Date(2026, 11, 22, 17, 30), id: "new1" });

  it("內容照原本的，日期和時間用現在", () => {
    expect(d.orig).toBeNull();
    expect(d.t).toMatchObject({ id: "new1", catId: "meal", amount: 120, fee: 2, discount: 10, merchant: "葡吉", name: "包子", tags: ["早餐"], note: "外帶", date: "2026-12-22", time: "17:30" });
    expect(d.ex).toEqual({ amount: "120", fee: "2", discount: "10" });
  });

  it("發票、群組、對帳、週期不帶過去", () => {
    for (const k of ["invoice", "grp", "rc", "rec", "inst", "pending"]) expect((d.t as unknown as Record<string, unknown>)[k]).toBeUndefined();
  });

  it("改標籤不會動到原本的記錄", () => {
    d.t.tags!.push("x");
    expect(src.tags).toEqual(["早餐"]);
  });
});
