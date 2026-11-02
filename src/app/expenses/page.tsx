import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { IconBack } from "@/components/icons";
import { EmptyState, SectionHeader } from "@/components/ui";
import { thaiDate } from "@/lib/format";
import { requireContext } from "@/lib/guard";
import { listExpenses } from "@/lib/repo";
import { ExpenseForm } from "./ExpenseForm";

export const dynamic = "force-dynamic";

/** รายจ่ายของอาคาร — ACCY ใน W World เอาไปหักเป็นกำไรขาดทุนรายเดือน */
export default async function ExpensesPage() {
  const { property } = await requireContext();
  const expenses = (await listExpenses(property.id)).sort((a, b) => b.date.localeCompare(a.date));

  const byMonth = new Map<string, typeof expenses>();
  for (const e of expenses) {
    const key = e.date.slice(0, 7);
    byMonth.set(key, [...(byMonth.get(key) ?? []), e]);
  }

  return (
    <AppShell>
      <header className="flex items-center gap-3 px-4 pb-5 pt-8">
        <Link href="/world" aria-label="กลับ" className="grid h-10 w-10 place-items-center rounded-full bg-surface">
          <IconBack />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-[22px] font-bold leading-tight tracking-tight">รายจ่าย</h1>
          <p className="truncate text-[13px] text-muted">{expenses.length} รายการ · {property.name}</p>
        </div>
      </header>

      <div className="px-4">
        <ExpenseForm />
        <p className="mt-2 px-1 text-[12px] text-muted">
          บันทึกบิลค่าไฟ/ค่าน้ำที่หอจ่ายจริงด้วย ACCY จะได้เทียบกับที่เก็บจากผู้เช่า
        </p>
      </div>

      <section className="px-4 pt-6">
        {expenses.length === 0 ? (
          <EmptyState title="ยังไม่มีรายจ่าย" detail="เริ่มจากบันทึกบิลค่าไฟของเดือนล่าสุด" />
        ) : (
          [...byMonth.entries()].map(([month, items]) => (
            <div key={month} className="mb-5">
              <SectionHeader
                title={thaiDate(`${month}-01`, "full").replace(/^1 /, "")}
                action={`${items.reduce((s, e) => s + e.amount, 0).toLocaleString("th-TH")} บาท`}
              />
              <div className="card divide-y divide-line overflow-hidden">
                {items.map((e) => (
                  <div key={e.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold">{e.description}</p>
                      <p className="truncate text-[12px] text-muted">
                        {e.category} · {thaiDate(e.date)}
                      </p>
                    </div>
                    <p className="shrink-0 text-[14px] font-bold">{e.amount.toLocaleString("th-TH")} ฿</p>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </section>
    </AppShell>
  );
}
