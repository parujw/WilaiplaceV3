/**
 * ใบเตือนค้างชำระติดประตู — จัดกลุ่มบิลค้างตามห้อง คำนวณล้วน ไม่แตะฐานข้อมูล
 *
 * ห้องเดียวค้างหลายรอบรวมเป็นใบเดียว ไม่งั้นติดประตูสามใบซ้อนกันดูเหมือนประจาน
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

export const NOTICE_TITLE: Record<NoticeTone, string> = {
  upcoming: "แจ้งยอดค่าเช่าที่ต้องชำระ",
  gentle: "แจ้งเตือนการชำระค่าเช่า",
  firm: "แจ้งค้างชำระค่าเช่า",
  formal: "หนังสือทวงถามค่าเช่าค้างชำระ",
};

export const NOTICE_BODY: Record<NoticeTone, string> = {
  upcoming: "ทางหอพักขอแจ้งยอดค่าเช่าตามรายการด้านล่าง กรุณาชำระภายในวันครบกำหนด หากท่านชำระแล้ว ขอขอบคุณมาก",
  gentle: "ทางหอพักขอแจ้งยอดค่าเช่าที่ครบกำหนดแล้วตามรายการด้านล่าง หากท่านชำระแล้ว ขออภัยและขอบคุณมาก",
  firm: "ยอดค่าเช่าตามรายการด้านล่างเลยกำหนดชำระแล้ว กรุณาชำระภายใน 3 วันนับจากวันที่ในใบนี้ หรือติดต่อแจ้งกำหนดวันชำระกับผู้ดูแล",
  formal:
    "ยอดค่าเช่าตามรายการด้านล่างค้างชำระเกินกว่า 30 วัน ขอให้ติดต่อผู้ดูแลเพื่อชำระหรือตกลงแผนการชำระภายใน 7 วันนับจากวันที่ในใบนี้ มิฉะนั้นทางหอพักจำเป็นต้องดำเนินการตามสัญญาเช่าต่อไป",
};

/** ยอดรวมของใบทั้งหมด — แสดงบนจอก่อนพิมพ์ ให้รู้ว่ากำลังจะแจกกี่ห้อง เป็นเงินเท่าไหร่ */
export function noticeSummary(notices: Notice[]): { rooms: number; total: number; overdueRooms: number } {
  return {
    rooms: notices.length,
    total: notices.reduce((sum, n) => sum + n.total, 0),
    overdueRooms: notices.filter((n) => n.maxDays > 0).length,
  };
}
