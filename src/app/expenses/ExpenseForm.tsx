"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { EXPENSE_CATEGORIES } from "@/lib/expense-input";

const FIELD = "w-full rounded-xl border border-line bg-surface-2 px-3.5 py-3 text-[15px] outline-none focus:border-accent";

export function ExpenseForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("transfer");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, category, description, amount, method }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "บันทึกไม่สำเร็จ");
      setDescription("");
      setAmount("");
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-2xl bg-accent px-5 py-3.5 text-[15px] font-bold text-white shadow-[0_8px_24px_-12px_rgb(232_112_58/0.9)]"
      >
        + บันทึกรายจ่าย
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <h3 className="text-[16px] font-bold tracking-tight">บันทึกรายจ่าย</h3>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-[12px] text-muted">วันที่จ่าย</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={FIELD} required />
        </label>
        <label className="block">
          <span className="mb-1 block text-[12px] text-muted">จำนวนเงิน (บาท)</span>
          <input
            inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)}
            placeholder="0" className={FIELD} required
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-[12px] text-muted">หมวด</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={FIELD}>
            {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[12px] text-muted">จ่ายด้วย</span>
          <select value={method} onChange={(e) => setMethod(e.target.value)} className={FIELD}>
            <option value="transfer">โอน</option>
            <option value="cash">เงินสด</option>
            <option value="promptpay">พร้อมเพย์</option>
            <option value="other">อื่นๆ</option>
          </select>
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block text-[12px] text-muted">รายละเอียด</span>
        <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="เช่น บิลการไฟฟ้า ต.ค." className={FIELD} />
      </label>
      {error ? <p className="text-[13px] font-semibold text-danger">{error}</p> : null}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => setOpen(false)} className="rounded-xl bg-surface-2 py-3 text-[14px] font-bold">ยกเลิก</button>
        <button type="submit" disabled={busy} className="rounded-xl bg-accent py-3 text-[14px] font-bold text-white disabled:opacity-60">
          {busy ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      </div>
    </form>
  );
}
