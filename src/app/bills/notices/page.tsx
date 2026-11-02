import Link from "next/link";
import { cycleLabel, thaiDate } from "@/lib/format";
import { requireContext } from "@/lib/guard";
import { chunk } from "@/lib/meter-slip";
import { NOTICE_BODY, NOTICE_TITLE, buildNotices } from "@/lib/notices";
import { listBills } from "@/lib/repo";
import { sarabun } from "../../meter/slips/font";
import { PrintBar } from "../../meter/slips/PrintBar";
import "../../meter/slips/slips.css";
import "./notices.css";

export const dynamic = "force-dynamic";

const FILTERS = [
  { days: 1, label: "ค้างทุกห้อง" },
  { days: 8, label: "เกิน 7 วัน" },
  { days: 31, label: "เกิน 30 วัน" },
];

/** ใบเตือนค้างชำระติดประตู — A4 แผ่นละ 2 ใบ ตัดตามเส้นประ ห้องละใบ */
export default async function NoticesPage({ searchParams }: { searchParams: Promise<{ min?: string; room?: string }> }) {
  const { min, room } = await searchParams;
  const { property } = await requireContext();
  const minDays = /^\d{1,3}$/.test(min ?? "") ? Math.max(1, Number(min)) : 1;

  const today = new Date();
  const notices = buildNotices(await listBills(property.id), today, minDays).filter((n) => !room || n.roomNo === room);
  const issued = today.toISOString().slice(0, 10);
  const pay = property.payment;

  return (
    <main className={`${sarabun.className} slips`}>
      <PrintBar backHref="/world" />
      <nav className="notice-filter">
        {FILTERS.map((f) => (
          <Link key={f.days} href={`/bills/notices?min=${f.days}`} className={f.days === minDays ? "on" : ""}>
            {f.label}
          </Link>
        ))}
      </nav>

      {notices.length === 0 ? (
        <div className="empty">
          <p className="empty-title">ไม่มีห้องค้างชำระ</p>
          <p>ไม่มีบิลที่เลยกำหนดตามเงื่อนไขนี้</p>
          <Link href="/world" className="empty-link">กลับไป W World</Link>
        </div>
      ) : (
        chunk(notices, 2).map((page, i) => (
          <section className="page" key={i}>
            {page.map((n) => (
              <article className="slip notice" key={n.roomId}>
                <p className={`title ${n.tone}`}>{NOTICE_TITLE[n.tone]}</p>
                <p className="org">
                  {property.name}
                  {property.phone ? ` · โทร ${property.phone}` : ""}
                </p>
                <div className="meta">
                  <div>
                    <p className="room">ห้อง {n.roomNo}</p>
                    <p>เรียน {n.tenantName || "ผู้เช่า"}</p>
                  </div>
                  <p>วันที่ {thaiDate(issued, "full")}</p>
                </div>
                <p className="body">{NOTICE_BODY[n.tone]}</p>
                <table>
                  <thead>
                    <tr>
                      <th>รอบ</th>
                      <th>ครบกำหนด</th>
                      <th className="num">เกินมา</th>
                      <th className="num">ยอดค้าง (บาท)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {n.bills.map((b) => (
                      <tr key={b.id}>
                        <td>{cycleLabel(b.cycle, "full")}</td>
                        <td>{thaiDate(b.dueDate)}</td>
                        <td className="num">{b.days} วัน</td>
                        <td className="num">{b.balance.toLocaleString("th-TH")}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={3}>รวมยอดค้างชำระ</td>
                      <td className="num">{n.total.toLocaleString("th-TH")}</td>
                    </tr>
                  </tfoot>
                </table>
                {pay?.accountNo ? (
                  <p className="pay">
                    ชำระได้ที่ {pay.method} {pay.accountNo}
                    {pay.accountName ? ` (${pay.accountName})` : ""}
                    {pay.note ? ` · ${pay.note}` : ""}
                  </p>
                ) : null}
                <div className="foot">
                  <span>หากชำระแล้ว โปรดแจ้งผู้ดูแลพร้อมหลักฐานการโอน</span>
                  <span>ผู้ดูแลหอพัก</span>
                </div>
              </article>
            ))}
          </section>
        ))
      )}
    </main>
  );
}
