/**
 * ใบแจ้งเตือนการชำระค่าเช่า — จัดกลุ่มบิลค้างตามห้อง คำนวณล้วน ไม่แตะฐานข้อมูล
 *
 * ห้องเดียวค้างหลายรอบรวมเป็นใบเดียว ส่งถึงผู้เช่าเป็นการส่วนตัว ไม่ติดประกาศในที่สาธารณะ
 *
 * minDays = 0 รวมบิลที่ยังไม่ถึงกำหนดด้วย — แจกใบแจ้งยอดล่วงหน้าทั้งตึกได้
 * ใบที่ยังไม่มีบิลไหนเลยกำหนด ใช้ถ้อยคำแจ้งยอด ไม่ใช่ทวง
 */

import { daysOverdue } from "./billing";
import { reminderTone, type ReminderTone } from "./drafts";
import { ownOutstanding } from "./tenancy";
import type { Bill } from "./types";

/** "upcoming" = ยังไม่มีบิลไหนเลยกำหนด แค่แจ้งยอดที่ต้องชำระ */
export type NoticeTone = ReminderTone | "upcoming";

export interface Notice {
  roomId: string;
  roomNo: string;
  tenantName: string;
  bills: Array<{ id: string; billNo: string; cycle: string; dueDate: string; balance: number; days: number }>;
  total: number;
  maxDays: number;
  tone: NoticeTone;
}

export function buildNotices(bills: Bill[], today = new Date(), minDays = 1): Notice[] {
  const byRoom = new Map<string, Notice>();
  // ยอดของรอบนั้นเอง — บิลที่มียอดยกมา ถ้านับ balance ตรงๆ หนี้เดือนเก่าจะขึ้นซ้ำในใบเดียวกัน
  const own = ownOutstanding(bills);
  for (const b of bills) {
    const balance = own.get(b.id) ?? 0;
    if (b.status === "void" || balance <= 0) continue;
    const days = daysOverdue(b.dueDate, today);
    if (days < minDays) continue;
    const n =
      byRoom.get(b.roomId) ??
      ({ roomId: b.roomId, roomNo: b.roomNo, tenantName: b.tenantSnapshot.name, bills: [], total: 0, maxDays: 0, tone: "gentle" } as Notice);
    n.bills.push({ id: b.id, billNo: b.billNo, cycle: b.cycle, dueDate: b.dueDate, balance, days });
    n.total += balance;
    n.maxDays = Math.max(n.maxDays, days);
    byRoom.set(b.roomId, n);
  }
  return [...byRoom.values()]
    .map((n) => ({ ...n, tone: n.maxDays === 0 ? ("upcoming" as const) : reminderTone(n.maxDays), bills: n.bills.sort((a, b) => a.cycle.localeCompare(b.cycle)) }))
    .sort((a, b) => a.roomNo.localeCompare(b.roomNo, "th", { numeric: true }));
}

/**
 * กำหนดชำระในหนังสือแจ้งเตือนฉบับทางการ — นับแต่วันที่ผู้เช่าได้รับหนังสือ
 *
 * ป.พ.พ. มาตรา 560 ค่าเช่ารายเดือนต้องบอกกล่าวให้ชำระไม่น้อยกว่า 15 วัน ก่อนใช้สิทธิบอกเลิกสัญญา
 * ประกาศควบคุมสัญญาเช่าอาคารเพื่ออยู่อาศัย พ.ศ. 2568 (ผู้ให้เช่าตั้งแต่ 3 หน่วยที่เข้าเงื่อนไข) ใช้ 30 วัน
 * ใช้ 30 วันซึ่งครอบคลุมทั้งสองกรณี — เจ้าของควรตรวจกับสัญญาเช่าและประเภทกิจการจริงอีกครั้ง
 * เดิมเขียน 7 วันนับจากวันที่ในใบ ซึ่งสั้นกว่าที่กฎหมายกำหนด ใช้เป็นหลักฐานก่อนบอกเลิกสัญญาไม่ได้
 */
export const NOTICE_DEADLINE_DAYS = 30;

/** หัวใบ — สุภาพทุกระดับ ไม่ใช้คำว่าทวงถาม เพื่อรักษาความสัมพันธ์กับผู้เช่า */
export const NOTICE_TITLE: Record<NoticeTone, string> = {
  upcoming: "แจ้งยอดค่าเช่าที่ต้องชำระ",
  gentle: "แจ้งเตือนการชำระค่าเช่า",
  firm: "แจ้งค่าเช่าเกินกำหนดชำระ",
  formal: "หนังสือแจ้งเตือนการชำระค่าเช่า",
};

/** เนื้อความเป็นย่อหน้า — ฉบับทางการยาวกว่าและระบุกำหนดชำระ ใช้เป็นหลักฐานการแจ้งเตือนได้ */
export const NOTICE_BODY: Record<NoticeTone, string[]> = {
  upcoming: ["ทางอาคารขอแจ้งยอดค่าเช่าตามรายละเอียดด้านล่าง กรุณาชำระภายในวันครบกำหนด"],
  gentle: ["ทางอาคารขอแจ้งยอดค่าเช่าที่ครบกำหนดชำระแล้วตามรายละเอียดด้านล่าง เผื่อท่านอาจหลงลืม กรุณาชำระเมื่อสะดวก"],
  firm: [
    "ยอดค่าเช่าตามรายละเอียดด้านล่างเกินกำหนดชำระแล้ว ทางอาคารขอความร่วมมือให้ท่านชำระโดยเร็ว " +
      "หากมีข้อขัดข้อง สามารถติดต่อผู้ดูแลอาคารเพื่อแจ้งกำหนดวันชำระได้",
  ],
  formal: [
    "ตามที่ท่านได้เช่าห้องพักกับทางอาคาร จากการตรวจสอบพบว่าท่านมียอดค่าเช่าที่เกินกำหนดชำระ ตามรายละเอียดด้านล่าง",
    `ทางอาคารจึงขอความร่วมมือให้ท่านดำเนินการชำระยอดค้างภายใน ${NOTICE_DEADLINE_DAYS} วัน นับแต่วันที่ได้รับหนังสือฉบับนี้ ` +
      "หากท่านมีข้อขัดข้องในการชำระเงิน สามารถติดต่อผู้ดูแลอาคารเพื่อร่วมกันพิจารณาแนวทางการชำระเงินได้",
    "หากพ้นกำหนดดังกล่าวและยังไม่ได้รับการชำระเงิน ทางอาคารขอสงวนสิทธิในการดำเนินการตามเงื่อนไขของสัญญาเช่าและกฎหมายที่เกี่ยวข้องต่อไป",
  ],
};

/** แยกยอดที่เกินกำหนดแล้วกับยอดที่ยังไม่ถึงกำหนด — ผู้เช่าจะได้เห็นว่าส่วนไหนเลยกำหนดจริง */
export function noticeTotals(n: Notice): { overdue: number; notYetDue: number; total: number } {
  const overdue = n.bills.filter((b) => b.days > 0).reduce((sum, b) => sum + b.balance, 0);
  return { overdue, notYetDue: n.total - overdue, total: n.total };
}

/** ยอดรวมของใบทั้งหมด — แสดงบนจอก่อนพิมพ์ ให้รู้ว่ากำลังจะแจกกี่ห้อง เป็นเงินเท่าไหร่ */
export function noticeSummary(notices: Notice[]): { rooms: number; total: number; overdueRooms: number } {
  return {
    rooms: notices.length,
    total: notices.reduce((sum, n) => sum + n.total, 0),
    overdueRooms: notices.filter((n) => n.maxDays > 0).length,
  };
}

/**
 * จัดหน้ากระดาษ — ฉบับทางการได้ทั้งแผ่น A4 ใบอื่นแผ่นละ 2 ใบ
 *
 * ฉบับทางการเนื้อความยาวกว่าและมีช่องเซ็นรับ ใส่ครึ่งแผ่นแล้วช่องทางชำระกับช่องเซ็นถูกตัด
 * และเป็นหนังสือที่อาจต้องเก็บสำเนาเป็นหลักฐาน ควรเป็นหนังสือเต็มแผ่นอยู่แล้ว
 * ใบที่เหลือยังจับคู่ตามลำดับห้อง ตัดตามเส้นประได้เหมือนเดิม
 */
export function paginateNotices(notices: Notice[]): Notice[][] {
  const pages: Notice[][] = [];
  let half: Notice[] = [];
  for (const n of notices) {
    if (n.tone === "formal") {
      pages.push([n]);
      continue;
    }
    half.push(n);
    if (half.length === 2) {
      pages.push(half);
      half = [];
    }
  }
  if (half.length > 0) pages.push(half);
  return pages;
}
