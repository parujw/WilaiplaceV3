import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { IconBack } from "@/components/icons";
import { Badge, EmptyState } from "@/components/ui";
import { formatPhone } from "@/lib/drafts";
import { baht, cycleLabel } from "@/lib/format";
import { requireContext } from "@/lib/guard";
import { LINE_CONTACT } from "@/lib/line-contact";
import { buildNotices, noticeMessage, noticeSummary } from "@/lib/notices";
import { paymentFor } from "@/lib/payment-default";
import { getRoomViews, listBills } from "@/lib/repo";
import { CopyMessage } from "./CopyMessage";

export const dynamic = "force-dynamic";

/* ตัวเลือกเดียวกับใบแจ้งเตือน — 0 = ทุกห้องที่ยังไม่จ่าย รวมบิลที่ยังไม่เลยกำหนด */
const FILTERS = [
  { days: 0, label: "รอชำระทั้งหมด" },
  { days: 1, label: "เลยกำหนดแล้ว" },
  { days: 8, label: "เกิน 7 วัน" },
  { days: 31, label: "เกิน 30 วัน" },
];

/**
 * ติดตามค่าชำระ — ห้องที่ยังไม่จ่าย เรียงจากค้างนานสุด ห้องละการ์ด พร้อมสิ่งที่ต้องทำต่อ
 * โทร · คัดลอกข้อความทวงไปส่ง LINE · พิมพ์ใบแจ้งเตือนห้องนั้น · เปิดบิลเพื่อรับชำระ
 *
 * ยอดคิดแบบเดียวกับใบแจ้งเตือน (buildNotices) — ยอดยกมาในบิลใหม่ไม่นับซ้ำ
 * โทรหรือทักไปแล้วเห็นยอดเดียวกับที่พิมพ์ในใบ ไม่ใช่คนละตัวเลข
 */
export default async function CollectionsPage({ searchParams }: { searchParams: Promise<{ min?: string }> }) {
  const { min } = await searchParams;
  const { property } = await requireContext();
  const minDays = /^\d{1,3}$/.test(min ?? "") ? Number(min) : 0;

  const [bills, views] = await Promise.all([listBills(property.id), getRoomViews(property.id)]);
  const notices = buildNotices(bills, new Date(), minDays).sort(
    (a, b) => b.maxDays - a.maxDays || a.roomNo.localeCompare(b.roomNo, "th", { numeric: true }),
  );
  const summary = noticeSummary(notices);
  const phoneOf = new Map(views.map((v) => [v.room.id, v.tenant?.phone ?? ""]));
  const pay = paymentFor(property.payment);

  return (
    <AppShell>
      <header className="flex items-center gap-3 px-4 pb-4 pt-8">
        <Link href="/" aria-label="กลับ" className="grid h-10 w-10 place-items-center rounded-full bg-surface">
          <IconBack />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-[20px] font-bold leading-tight tracking-tight">ติดตามค่าชำระ</h1>
          <p className="text-[13px] text-muted">
            {summary.rooms} ห้อง · รวม {baht(summary.total)} บาท
            {summary.overdueRooms > 0 ? ` · เลยกำหนด ${summary.overdueRooms} ห้อง` : ""}
          </p>
        </div>
        {notices.length > 0 ? (
          <Link href={`/bills/notices?min=${minDays}`} className="shrink-0 rounded-full bg-surface px-3.5 py-2.5 text-[13px] font-bold">
            พิมพ์ใบเตือน
          </Link>
        ) : null}
      </header>

      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-4">
        {FILTERS.map((f) => (
          <Link
            key={f.days}
            href={`/collections?min=${f.days}`}
            className={`shrink-0 rounded-full px-3.5 py-2 text-[13px] font-semibold ${
              f.days === minDays ? "bg-accent text-white" : "bg-surface text-ink-2"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <section className="space-y-2.5 px-4 pb-8">
        {notices.length === 0 ? (
          <EmptyState title="ไม่มีห้องค้างชำระ" detail="ไม่มีบิลที่ยังไม่ชำระตามเงื่อนไขนี้" />
        ) : (
          notices.map((n) => {
            const phone = phoneOf.get(n.roomId) || "";
            // บิลเก่าสุดก่อน — รับเงินห้องที่ค้างหลายรอบ ปิดรอบเก่าก่อนเสมอ
            const oldest = n.bills[0];
            return (
              <article key={n.roomId} className="card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[17px] font-bold tracking-tight">ห้อง {n.roomNo}</p>
                    <p className="truncate text-[13px] text-muted">{n.tenantName || "ผู้เช่า"}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[17px] font-bold tabular-nums">{baht(n.total)} ฿</p>
                    {n.maxDays > 30 ? (
                      <Badge tone="danger">เกิน {n.maxDays} วัน</Badge>
                    ) : n.maxDays > 0 ? (
                      <Badge tone="warn">เกิน {n.maxDays} วัน</Badge>
                    ) : (
                      <Badge tone="accent">รอชำระ</Badge>
                    )}
                  </div>
                </div>

                <p className="mt-2 text-[12px] text-muted">
                  {n.bills.map((b) => `${cycleLabel(b.cycle)} ${baht(b.balance)}`).join(" · ")}
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  {phone ? (
                    <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="rounded-xl bg-accent px-3 py-2 text-[12px] font-bold text-white">
                      โทร {formatPhone(phone)}
                    </a>
                  ) : null}
                  <CopyMessage text={noticeMessage(n, property, pay, LINE_CONTACT.id)} />
                  <Link
                    href={`/bills/notices?min=0&room=${encodeURIComponent(n.roomNo)}`}
                    className="rounded-xl bg-surface-2 px-3 py-2 text-[12px] font-bold"
                  >
                    พิมพ์ใบเตือน
                  </Link>
                  <Link href={`/bills/${encodeURIComponent(oldest.id)}`} className="rounded-xl bg-surface-2 px-3 py-2 text-[12px] font-bold">
                    รับชำระ
                  </Link>
                </div>
              </article>
            );
          })
        )}
      </section>
    </AppShell>
  );
}
