import { handle, readJson, requireEditor, ApiError } from "@/lib/api";
import { db } from "@/lib/db";
import { parseExpense, type ExpenseInput } from "@/lib/expense-input";
import { audit } from "@/lib/repo";
import type { Expense } from "@/lib/types";

/** บันทึกรายจ่ายของอาคาร — ACCY ใน W World เอาไปหักเป็นกำไรขาดทุน */
export async function POST(request: Request) {
  return handle(async () => {
    const { user, propertyId } = await requireEditor("บันทึกรายจ่าย");
    const parsed = parseExpense(await readJson<ExpenseInput>(request));
    if (typeof parsed === "string") throw new ApiError(parsed);

    const seq = await db().nextSequence("expense");
    const id = `EX-${String(seq).padStart(5, "0")}`;
    const expense: Expense = { id, propertyId, ...parsed };
    await db().set("expenses", id, expense as unknown as Record<string, unknown>);
    await audit(user, { propertyId, action: "expense.create", targetType: "expense", targetId: id, before: null, after: expense });
    return { ok: true, id };
  });
}
