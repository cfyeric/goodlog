import { describe, expect, it } from "vitest";
import { cleanDraft, fieldSuggest, newDraft } from "../src/core/editor";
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

describe("只有折扣的支出", () => {
  const L = ledger([], { categories: CATS });
  const base = newDraft(L, null, { date: "2026-12-14", now: new Date(2026, 11, 14, 10), id: "new" });
  const d = { ...base, t: { ...base.t, catId: "snack" } };

  it("金額 0、折扣 5 可以存，算成 −5 的支出", () => {
    const r = cleanDraft({ ...d, ex: { amount: "", fee: "", discount: "5" } });
    expect(r.ok).toBe(true);
    if (r.ok) expect(net(r.tx)).toBe(-5);
  });

  it("金額 0、沒有折扣還是不能存", () => {
    expect(cleanDraft({ ...d, ex: { amount: "", fee: "", discount: "" } }).ok).toBe(false);
  });

  it("收入不能只有手續費", () => {
    expect(cleanDraft({ ...d, t: { ...d.t, type: "income" }, ex: { amount: "", fee: "5", discount: "" } }).ok).toBe(false);
  });
});
