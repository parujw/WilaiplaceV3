/**
 * กำไรขาดทุนรายรอบ + ค่าน้ำไฟที่เก็บได้เทียบกับที่จ่ายจริง — คำนวณล้วน ไม่แตะฐานข้อมูล
 *
 * ใช้โดย ACCY ใน W World ตอบสองคำถาม
 *   1) เดือนนี้เหลือเงินจริงเท่าไหร่ หลังหักค่าน้ำไฟที่จ่ายการไฟฟ้า/ประปาและรายจ่ายอื่น
 *   2) ค่าน้ำ/ไฟ/แอร์ ที่เก็บจากผู้เช่า พอจ่ายต้นทุนจริงไหม — ถ้าไม่พอคือขาดทุนเงียบๆ ทุกเดือน
 *
 * กติกาเดียวกับ revenue-mix: เงินประกันและยอดค้างยกมาไม่ใช่รายได้ ส่วนลดเป็นตัวหัก
 */

import type { Bill, Cycle, Expense, UtilityCost } from "./types";

/** หมวดรายจ่ายที่เป็นบิลน้ำไฟจริง — ถ้าบันทึกไว้ ใช้ยอดจริงแทนการประมาณจากหน่วย */
export const UTILITY_EXPENSE_CATEGORY = { electricity: "ค่าไฟการไฟฟ้า", water: "ค่าน้ำการประปา" } as const;

export interface UtilityMargin {
  kind: "electricity" | "water" | "ac";
  label: string;
  units: number | null;
  billed: number;
  cost: number;
  margin: number;
}

export interface Pnl {
  cycle: Cycle;
  revenue: number;
  rent: number;
  collected: number;
  utilityCost: number;
  expenses: number;
  expenseCount: number;
  net: number;
  utilities: UtilityMargin[];
  /** ต้นทุนค่าน้ำไฟที่ใช้คำนวณมาจากรอบไหน (null = ไม่มีข้อมูลต้นทุนเลย) */
  costCycle: Cycle | null;
  /** ใช้ยอดบิลจริงจากรายจ่ายแทนการประมาณ */
  actualUtility: { electricity: boolean; water: boolean };
}

const NOT_REVENUE = new Set(["deposit", "carryOver"]);

/** ต้นทุนของรอบนั้น ถ้าไม่มีใช้ของรอบล่าสุดก่อนหน้า (อัตราการไฟฟ้าไม่ได้เปลี่ยนทุกเดือน) */
export function costFor(costs: UtilityCost[], cycle: Cycle): UtilityCost | null {
  return (
    costs
      .filter((c) => c.cycle <= cycle)
      .sort((a, b) => b.cycle.localeCompare(a.cycle))[0] ?? null
  );
}

/** รอบล่าสุดที่มีบิลค่าเช่าจริง และไม่เลยเดือนปัจจุบัน */
export function latestBilledCycle(bills: Bill[], upTo: Cycle): Cycle | null {
  const cycles = bills
    .filter((b) => b.status !== "void" && b.cycle <= upTo && b.lines.some((l) => l.type === "rent"))
    .map((b) => b.cycle)
    .sort();
  return cycles.at(-1) ?? null;
}

export function monthlyPnl(cycle: Cycle, bills: Bill[], costs: UtilityCost[], expenses: Expense[]): Pnl {
  const ofCycle = bills.filter((b) => b.status !== "void" && b.cycle === cycle);
  const lines = ofCycle.flatMap((b) => b.lines).filter((l) => !NOT_REVENUE.has(l.type));

  const sum = (type: string) => lines.filter((l) => l.type === type).reduce((s, l) => s + l.amount, 0);
  const units = (type: string) => lines.filter((l) => l.type === type).reduce((s, l) => s + l.qty, 0);

  const revenue = lines.reduce((s, l) => s + l.amount, 0);
  const cost = costFor(costs, cycle);

  // รายจ่ายนับตามเดือนของรอบบิล — บิลการไฟฟ้าเดือน ก.ย. จ่ายใน ก.ย.
  const monthOf = `${cycle.slice(0, 4)}-${cycle.slice(4, 6)}`;
  const spent = expenses.filter((e) => e.date.startsWith(monthOf));
  const actual = (category: string) => spent.filter((e) => e.category === category).reduce((s, e) => s + e.amount, 0);
  const actualElec = actual(UTILITY_EXPENSE_CATEGORY.electricity);
  const actualWater = actual(UTILITY_EXPENSE_CATEGORY.water);

  const utilities: UtilityMargin[] = [];
  if (cost || actualElec > 0 || actualWater > 0) {
    const elecUnits = units("electricity");
    const waterUnits = units("water");
    const kinds: UtilityMargin[] = [
      { kind: "electricity", label: "ค่าไฟ", units: elecUnits, billed: sum("electricity"), cost: actualElec || elecUnits * (cost?.elecCostPerUnit ?? 0), margin: 0 },
      { kind: "water", label: "ค่าน้ำ", units: waterUnits, billed: sum("water"), cost: actualWater || waterUnits * (cost?.waterCostPerUnit ?? 0), margin: 0 },
      { kind: "ac", label: "ค่าแอร์", units: null, billed: sum("ac"), cost: cost?.acCostMonthly ?? 0, margin: 0 },
    ];
    for (const k of kinds) {
      k.cost = Math.round(k.cost);
      k.margin = k.billed - k.cost;
      if (k.billed > 0 || k.cost > 0) utilities.push(k);
    }
  }
  const utilityCost = utilities.reduce((s, u) => s + u.cost, 0) + (cost?.internetCostMonthly ?? 0);

  // บิลน้ำไฟจริงถูกนับในต้นทุนน้ำไฟแล้ว ไม่หักซ้ำในรายจ่ายอื่น
  const others = spent.filter((e) => e.category !== UTILITY_EXPENSE_CATEGORY.electricity && e.category !== UTILITY_EXPENSE_CATEGORY.water);
  const expenseTotal = others.reduce((s, e) => s + e.amount, 0);

  return {
    cycle,
    revenue,
    rent: sum("rent"),
    collected: ofCycle.reduce((s, b) => s + b.paid, 0),
    utilityCost,
    expenses: expenseTotal,
    expenseCount: others.length,
    net: revenue - utilityCost - expenseTotal,
    utilities,
    costCycle: cost?.cycle ?? null,
    actualUtility: { electricity: actualElec > 0, water: actualWater > 0 },
  };
}
