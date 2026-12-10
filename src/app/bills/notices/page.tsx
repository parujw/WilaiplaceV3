import Link from "next/link";
import { cycleLabel, thaiDate } from "@/lib/format";
import { requireContext } from "@/lib/guard";
import { LINE_CONTACT } from "@/lib/line-contact";
import { chunk } from "@/lib/meter-slip";
import { NOTICE_BODY, NOTICE_TITLE, buildNotices, noticeSummary } from "@/lib/notices";
import { paymentFor } from "@/lib/payment-default";
import { listBills } from "@/lib/repo";
import { sarabun } from "../../meter/slips/font";
import { PrintBar } from "../../meter/slips/PrintBar";
import "../../meter/slips/slips.css";
import "./notices.css";

export const dynamic = "force-dynamic";

/*
 * 0 = ทุกห้องที่ยังไม่จ่าย รวมบิลที่ยังไม่ถึงกำหนด — แจกใบแจ้งยอดทั้งตึกได้ในครั้งเดียว
 * ค่าอื่นนับเฉพาะบิลที่เลยกำหนดมาแล้วอย่างน้อยกี่วัน
 */
const FILTERS = [
  { days: 0, label: "รอชำระทั้งหมด" },
  { days: 1, label: "เลยกำหนดแล้ว" },
  { days: 8, label: "เกิน 7 วัน" },
  { days: 31, label: "เกิน 30 วัน" },
];

/** ใบเตือนชำระค่าเช่าติดประตู — A4 แผ่นละ 2 ใบ ตัดตามเส้นประ ห้องละใบ ค้างหลายรอบรวมในใบเดียว */
export default async function NoticesPage({ searchParams }: { searchParams: Promise<{ min?: string; room?: string }> }) {
  const { min, room } = await searchParams;
  const { property } = await requireContext();
  const minDays = /^\d{1,3}$/.test(min ?? "") ? Number(min) : 0;

  const today = new Date();
  const notices = buildNotices(await listBills(property.id), today, minDays).filter((n) => !room || n.roomNo === room);
  const summary = noticeSummary(notices);
  const issued = today.toISOString().slice(0, 10);
  // อาคารที่ยังไม่ได้ตั้งช่องทางรับเงิน ใช้ค่าเริ่มต้นเดียวกับใบแจ้งหนี้ ไม่ปล่อยให้ใบเตือนไม่บอกว่าจ่ายที่ไหน
  const pay = paymentFor(property.payment);

  return (
    <main className={`${sarabun.className} slips`}>
      <PrintBar backHref="/bills" />
      <nav className="notice-filter">
        {FILTERS.map((f) => (
          <Link key={f.days} href={`/bills/notices?min=${f.days}`} className={f.days === minDays ? "on" : ""}>
            {f.label}
          </Link>
        ))}
      </nav>

      {notices.length > 0 ? (
        <div className="notice-summary">
          <p>
            <strong>{summary.rooms} ห้อง</strong> · รวม <strong>{summary.total.toLocaleString("th-TH")} บาท</strong>
            {summary.overdueRooms < summary.rooms ? ` · เลยกำหนดแล้ว ${summary.overdueRooms} ห้อง` : ""}
            {` · ${Math.ceil(summary.rooms / 2)} แผ่น`}
          </p>
          {/* พิมพ์ใหม่ห้องเดียวได้ เผื่อใบหายหรือติดแล้วโดนแกะ */}
          <p className="notice-rooms">
            {room ? (
              <Link href={`/bills/notices?min=${minDays}`}>‹ ทุกห้อง</Link>
            ) : (
              notices.map((n) => (
                <Link key={n.roomId} href={`/bills/notices?min=${minDays}&room=${encodeURIComponent(n.roomNo)}`}>
                  {n.roomNo}
                </Link>
              ))
            )}
          </p>
        </div>
      ) : null}

      {notices.length === 0 ? (
        <div className="empty">
          <p className="empty-title">ไม่มีห้องค้างชำระ</p>
          <p>ไม่มีบิลที่ยังไม่ชำระตามเงื่อนไขนี้</p>
          <Link href="/bills" className="empty-link">กลับไปหน้าบิล</Link>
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
                        <td className="num">{b.days > 0 ? `${b.days} วัน` : "ยังไม่เลย"}</td>
                        <td className="num">{b.balance.toLocaleString("th-TH")}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={3}>รวมยอดที่ต้องชำระ</td>
                      <td className="num">{n.total.toLocaleString("th-TH")}</td>
                    </tr>
                  </tfoot>
                </table>

                {/* สแกนจ่ายได้จากหน้าประตูเลย ไม่ต้องไปหาเลขบัญชีจากที่อื่น */}
                <div className="notice-pay">
                  {pay.qrUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={pay.qrUrl} alt="QR พร้อมเพย์" className="qr" />
                  ) : null}
                  <div>
                    <p className="notice-pay-title">ชำระได้ที่ {pay.method}</p>
                    {pay.accountNo ? (
                      <p>
                        {pay.accountNo}
                        {pay.accountName ? ` · ${pay.accountName}` : ""}
                      </p>
                    ) : null}
                    <p>
                      โอนแล้วส่งสลิปทางไลน์ <strong className="line-id">{LINE_CONTACT.id}</strong>
                      {pay.note && !pay.note.includes("LINE") ? ` · ${pay.note}` : ""}
                    </p>
                  </div>
                </div>

                <div className="foot">
                  <span>หากชำระแล้ว ขออภัยและขอบคุณมาก</span>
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
