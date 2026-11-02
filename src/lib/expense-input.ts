/**
 * ตรวจข้อมูลรายจ่ายที่กรอกเข้ามา — คำนวณล้วน แยกออกมาให้ทดสอบได้
 */
import type { PaymentMethod } from "./types";

import { UTILITY_EXPENSE_CATEGORY } from "./accounting";

export const EXPENSE_CATEGORIES = [UTILITY_EXPENSE_CATEGORY.electricity, UTILITY_EXPENSE_CATEGORY.water, "ซ่อมบำรุง", "ทำความสะอาด", "เงินเดือน", "อินเทอร์เน็ต", "ภาษี/ค่าธรรมเนียม", "อื่นๆ"];
const METHODS: PaymentMethod[] = ["cash", "transfer", "promptpay", "other"];

export interface ExpenseInput {
  date?: string;
  category?: string;
  description?: string;
  amount?: number | string;
  method?: string;
  vendor?: string;
}

export interface CleanExpense {
  date: string;
  category: string;
  description: string;
  amount: number;
  method: PaymentMethod;
  vendor: string;
}

/** คืนข้อความผิดพลาดเป็นภาษาคน หรือข้อมูลที่สะอาดแล้ว */
export function parseExpense(input: ExpenseInput, today = new Date()): CleanExpense | string {
  const date = (input.date ?? "").trim() || today.toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return "วันที่ไม่ถูกต้อง";
  const amount = typeof input.amount === "string" ? Number(input.amount.replace(/[,\s]/g, "")) : Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) return "จำนวนเงินต้องมากกว่า 0";
  if (amount > 10_000_000) return "จำนวนเงินสูงผิดปกติ ตรวจอีกครั้ง";
  const category = (input.category ?? "").trim() || "อื่นๆ";
  const description = (input.description ?? "").trim();
  if (!description && category === "อื่นๆ") return "ต้องระบุรายละเอียดของรายจ่าย";
  return {
    date,
    category,
    description: description || category,
    amount: Math.round(amount * 100) / 100,
    method: METHODS.includes(input.method as PaymentMethod) ? (input.method as PaymentMethod) : "transfer",
    vendor: (input.vendor ?? "").trim(),
  };
}
