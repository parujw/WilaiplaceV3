/**
 * ข้อความร่างที่พนักงาน W World เตรียมไว้ให้ — คำนวณล้วน ไม่แตะฐานข้อมูล ไม่ส่งเอง
 *
 * ทุกข้อความเป็น "ร่าง" ให้เจ้าของกดคัดลอกหรือเปิดแอป SMS แล้วตรวจก่อนส่งเอง
 * ใช้ได้ทันทีโดยไม่ต้องต่อ LINE: โพสต์ Facebook/Marketplace, SMS, ปริ้นติดประตู
 *
 * ใส่เฉพาะข้อมูลที่มีจริงในระบบ ห้ามแต่งสิ่งอำนวยความสะดวกที่ไม่รู้
 */

import { cycleLabel, thaiDate } from "./format";
import type { Bill, Property, Room } from "./types";

const n = (v: number) => v.toLocaleString("th-TH");

/* --------------------------- ROOMY: ประกาศหาผู้เช่า --------------------------- */

export function listingDraft(property: Pick<Property, "name" | "address" | "phone" | "defaultRates">, rooms: Room[]): string {
  if (rooms.length === 0) return "";
  const sorted = [...rooms].sort((a, b) => a.roomNo.localeCompare(b.roomNo, "th", { numeric: true }));
  const prices = sorted.map((r) => r.baseRent);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const rates = property.defaultRates;

  const lines: string[] = [
    `🏠 ห้องว่างให้เช่า — ${property.name}`,
    sorted.length === 1
      ? `ว่าง 1 ห้อง พร้อมเข้าอยู่ ${n(min)} บาท/เดือน`
      : `ว่าง ${sorted.length} ห้อง พร้อมเข้าอยู่ ${min === max ? `${n(min)}` : `${n(min)}–${n(max)}`} บาท/เดือน`,
    "",
    ...sorted.map((r) => `🚪 ห้อง ${r.roomNo} · ชั้น ${r.floor} · ${r.type} · ${n(r.baseRent)} บาท/เดือน`),
    "",
    "💡 ค่าใช้จ่ายอื่น",
    `• ค่าไฟ หน่วยละ ${n(rates.elec)} บาท`,
    `• ค่าน้ำ หน่วยละ ${n(rates.water)} บาท`,
  ];
  if (rates.ac > 0) lines.push(`• ค่าแอร์ ${n(rates.ac)} บาท/เดือน`);
  if (rates.internet > 0) lines.push(`• อินเทอร์เน็ต ${n(rates.internet)} บาท/เดือน`);
  if (rates.parking > 0) lines.push(`• ที่จอดรถ ${n(rates.parking)} บาท/เดือน`);

  lines.push("");
  if (property.address.trim()) lines.push(`📍 ${property.address.trim()}`);
  if (property.phone.trim()) lines.push(`📞 สนใจดูห้อง โทร ${formatPhone(property.phone)}`);
  else lines.push("📩 สนใจดูห้อง ทักข้อความมาได้เลย");
  lines.push("", "#ห้องว่าง #หอพัก #ห้องเช่ารายเดือน");

  return lines.join("\n");
}

/** 0812345678 → 081-234-5678 อ่านง่ายในโพสต์ */
export function formatPhone(phone: string): string {
  const d = phone.replace(/\D/g, "");
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  if (d.length === 9) return `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}`;
  return phone.trim();
}

/**
 * "นายสมชาย ใจดี" → "คุณสมชาย ใจดี" — ตัดคำนำหน้าเดิมออกก่อนเติม "คุณ"
 * ไม่งั้นได้ "คุณนายสมชาย" ซึ่งความหมายเพี้ยน
 */
export function salutation(rawName: string): string {
  const name = rawName
    .trim()
    .replace(/^(คุณ|นางสาว|นาง|นาย|น\.ส\.|น\.ส|ด\.ช\.|ด\.ญ\.|Mr\.?|Mrs\.?|Ms\.?|Miss)\s*/i, "")
    .trim();
  return name ? `คุณ${name}` : "คุณผู้เช่า";
}

/* --------------------------- CASHY: ข้อความเตือนชำระ --------------------------- */

export type ReminderTone = "gentle" | "firm" | "formal";

/** โทนตามจำนวนวันที่ค้าง — สัปดาห์แรกแค่เตือนเผื่อลืม เกินเดือนเป็นทางการ */
export function reminderTone(days: number): ReminderTone {
  if (days <= 7) return "gentle";
  if (days <= 30) return "firm";
  return "formal";
}

export function reminderDraft(
  bill: Pick<Bill, "roomNo" | "cycle" | "balance" | "dueDate" | "tenantSnapshot">,
  days: number,
  property: Pick<Property, "name" | "phone" | "payment">,
): string {
  const who = salutation(bill.tenantSnapshot.name);
  const what = `ค่าเช่าห้อง ${bill.roomNo} รอบ ${cycleLabel(bill.cycle, "full")} ยอด ${n(bill.balance)} บาท`;
  const tone = reminderTone(days);

  const body =
    tone === "gentle"
      ? [`สวัสดีค่ะ ${who}`, `${property.name} ขอแจ้งเตือน${what} ครบกำหนดเมื่อ ${thaiDate(bill.dueDate)} ค่ะ`, "หากชำระแล้วขออภัยและขอบคุณมากค่ะ 🙏"]
      : tone === "firm"
        ? [`เรียน ${who}`, `${what} เกินกำหนดชำระมา ${days} วันแล้วค่ะ`, "รบกวนชำระโดยเร็ว หรือแจ้งกำหนดวันชำระกลับมาด้วยนะคะ"]
        : [
            // ถ้อยคำและกำหนดชำระเดียวกับหนังสือแจ้งเตือนฉบับพิมพ์ — ดู NOTICE_DEADLINE_DAYS ใน notices.ts
            `เรียน ${who}`,
            `${property.name} ขอแจ้งว่า${what} เกินกำหนดชำระมาแล้ว ${days} วัน`,
            "ขอความร่วมมือให้ชำระภายใน 30 วัน นับแต่วันที่ได้รับข้อความนี้ หากมีข้อขัดข้องสามารถติดต่อเพื่อร่วมกันพิจารณาแนวทางการชำระได้",
            "หากพ้นกำหนดและยังไม่ได้รับการชำระ ทางอาคารขอสงวนสิทธิดำเนินการตามเงื่อนไขของสัญญาเช่าและกฎหมายที่เกี่ยวข้อง",
          ];

  const pay = property.payment;
  if (pay?.accountNo) body.push("", `ช่องทางชำระ: ${pay.method} ${pay.accountNo}${pay.accountName ? ` (${pay.accountName})` : ""}`);
  if (property.phone.trim()) body.push(`สอบถาม ${formatPhone(property.phone)}`);
  return body.join("\n");
}

/* --------------------------- CONTRA: ถามเรื่องต่อสัญญา --------------------------- */

export function renewalDraft(input: {
  tenantName: string;
  roomNo: string;
  endDate: string;
  rent: number;
  expired: boolean;
  propertyName: string;
}): string {
  const who = salutation(input.tenantName);
  return [
    `สวัสดีค่ะ ${who}`,
    input.expired
      ? `สัญญาเช่าห้อง ${input.roomNo} ที่${input.propertyName} ครบกำหนดไปเมื่อ ${thaiDate(input.endDate)} แล้วค่ะ`
      : `สัญญาเช่าห้อง ${input.roomNo} ที่${input.propertyName} จะครบกำหนดวันที่ ${thaiDate(input.endDate)} ค่ะ`,
    `ไม่ทราบว่าสนใจต่อสัญญาไหมคะ ค่าเช่าเดิม ${n(input.rent)} บาท/เดือน`,
    "รบกวนแจ้งกลับภายใน 7 วัน หากไม่ต่อสัญญาจะได้นัดวันตรวจห้องและคืนเงินประกันค่ะ 🙏",
  ].join("\n");
}

/** ลิงก์เปิดแอป SMS พร้อมข้อความ — ใช้ได้ทั้ง iPhone และ Android */
export function smsHref(phone: string, body: string): string | null {
  const digits = phone.replace(/[^\d+]/g, "");
  if (digits.length < 9) return null;
  return `sms:${digits}?&body=${encodeURIComponent(body)}`;
}
