/**
 * ใบเตือนค้างชำระติดประตู — จัดกลุ่มบิลค้างตามห้อง คำนวณล้วน ไม่แตะฐานข้อมูล
 *
 * ห้องเดียวค้างหลายรอบรวมเป็นใบเดียว ไม่งั้นติดประตูสามใบซ้อนกันดูเหมือนประจาน
 */

import { daysOverdue } from "./billing";
import { reminderTone, type ReminderTone } from "./drafts";
import type { Bill } from "./types";

export interface Notice {
  roomId: string;
  roomNo: string;
  tenantName: string;
  bills: Array<{ id: string; billNo: string; cycle: string; dueDate: string; balance: number; days: number }>;
  total: number;
  maxDays: number;
  tone: ReminderTone;
}

export function buildNotices(bills: Bill[], today = new Date(), minDays = 1): Notice[] {
  const byRoom = new Map<string, Notice>();
  for (const b of bills) {
    if (b.status === "void" || b.balance <= 0) continue;
    const days = daysOverdue(b.dueDate, today);
    if (days < minDays) continue;
    const n =
      byRoom.get(b.roomId) ??
      ({ roomId: b.roomId, roomNo: b.roomNo, tenantName: b.tenantSnapshot.name, bills: [], total: 0, maxDays: 0, tone: "gentle" } as Notice);
    n.bills.push({ id: b.id, billNo: b.billNo, cycle: b.cycle, dueDate: b.dueDate, balance: b.balance, days });
    n.total += b.balance;
    n.maxDays = Math.max(n.maxDays, days);
    byRoom.set(b.roomId, n);
  }
  return [...byRoom.values()]
    .map((n) => ({ ...n, tone: reminderTone(n.maxDays), bills: n.bills.sort((a, b) => a.cycle.localeCompare(b.cycle)) }))
    .sort((a, b) => a.roomNo.localeCompare(b.roomNo, "th", { numeric: true }));
}

export const NOTICE_TITLE: Record<ReminderTone, string> = {
  gentle: "แจ้งเตือนการชำระค่าเช่า",
  firm: "แจ้งค้างชำระค่าเช่า",
  formal: "หนังสือทวงถามค่าเช่าค้างชำระ",
};

export const NOTICE_BODY: Record<ReminderTone, string> = {
  gentle: "ทางหอพักขอแจ้งยอดค่าเช่าที่ครบกำหนดแล้วตามรายการด้านล่าง หากท่านชำระแล้ว ขออภัยและขอบคุณมาก",
  firm: "ยอดค่าเช่าตามรายการด้านล่างเลยกำหนดชำระแล้ว กรุณาชำระภายใน 3 วันนับจากวันที่ในใบนี้ หรือติดต่อแจ้งกำหนดวันชำระกับผู้ดูแล",
  formal:
    "ยอดค่าเช่าตามรายการด้านล่างค้างชำระเกินกว่า 30 วัน ขอให้ติดต่อผู้ดูแลเพื่อชำระหรือตกลงแผนการชำระภายใน 7 วันนับจากวันที่ในใบนี้ มิฉะนั้นทางหอพักจำเป็นต้องดำเนินการตามสัญญาเช่าต่อไป",
};
