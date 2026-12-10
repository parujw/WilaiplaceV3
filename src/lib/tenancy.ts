/**
 * การเช่าหนึ่งครั้งอาจกินหลายสัญญา — คำนวณล้วน ไม่แตะฐานข้อมูล
 *
 * ผู้เช่าคนหนึ่งย้ายจากห้อง 502 ไป 503 ในระบบคือสัญญาสองฉบับ
 * แต่ในความเป็นจริงคือการเช่าต่อเนื่องครั้งเดียว หนี้เก่ายังเป็นหนี้ของเขา
 * และเงินประกันก้อนเดิมก็ยังเป็นก้อนเดิม
 *
 * ไฟล์นี้ร้อยสัญญาที่ต่อกันด้วย transferredFrom กลับเป็นการเช่าครั้งเดียว
 *
 * ทำไมต้องมี: เดิมยอดค้างของห้องคิดจาก roomId อย่างเดียว
 * พอผู้เช่าเก่าย้ายออกโดยยังค้างเงิน ผู้เช่าใหม่ที่เข้ามาห้องนั้นจะเห็นหนี้ของคนเก่า
 * และร้ายกว่านั้นคือตอนออกบิล ยอดค้างเก่าจะถูกยกมาใส่บิลของผู้เช่าใหม่
 * กลายเป็นเรียกเก็บเงินผิดคนจริงๆ ไม่ใช่แค่แสดงผลผิด
 */

import type { Bill, Lease } from "./types";

/**
 * รหัสสัญญาทั้งหมดที่เป็นการเช่าครั้งเดียวกันกับสัญญาที่ให้มา
 * ไล่ย้อนตาม transferredFrom กลับไปจนสุดสาย
 */
export function tenancyLeaseIds(leases: Lease[], leaseId: string | null): Set<string> {
  const ids = new Set<string>();
  if (!leaseId) return ids;

  const byId = new Map(leases.map((l) => [l.id, l]));
  let current: string | undefined = leaseId;

  // กันลูปไว้ด้วย ข้อมูลเสียหายไม่ควรทำให้ทั้งหน้าค้าง
  while (current && !ids.has(current)) {
    ids.add(current);
    current = byId.get(current)?.transferredFrom;
  }
  return ids;
}

/**
 * ยอดค้างจริงของแต่ละบิล ไม่นับยอดที่ยกมาจากบิลก่อน
 *
 * บิลที่ออกตอนรอบก่อนยังค้าง มีรายการ "ยอดค้างยกมา" อยู่ในตัว แต่บิลรอบก่อนก็ยังค้างยอดเดิมอยู่
 * บวก balance ตรงๆ หนี้ก้อนเดียวจะถูกนับสองครั้ง ค้างสามเดือนติดถูกนับสามครั้ง
 * (ต.ค. 5,960 · พ.ย. 11,920 ที่มี ต.ค. อยู่ในตัว · ธ.ค. ยกมาทั้งสองใบ — รวมได้ 41,720 แทน 17,880)
 *
 * ยอดของแต่ละบิลจึงนับเฉพาะค่าใช้จ่ายของรอบนั้นเอง
 * ส่วนเงินที่รับมาในบิลที่มียอดยกมา ถือว่าจ่ายหนี้ยกมาก่อน แล้วไปตัดบิลเก่าสุดของคนเดียวกัน
 * ผู้เช่าจ่ายบิลล่าสุดเต็มจำนวน บิลเก่าก็ปิดไปด้วย ไม่ค้างลอยอยู่
 */
export function ownOutstanding(bills: Bill[]): Map<string, number> {
  const result = new Map<string, number>();
  const groups = new Map<string, Bill[]>();
  for (const b of bills) {
    if (b.status === "void") continue;
    // หนี้ยกมาตามตัวคน ไม่ใช่ตามห้อง — ย้ายห้องแล้วหนี้ก้อนเดิมยังตามไป
    const key = b.tenantSnapshot.tenantId ?? `room:${b.roomId}`;
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }

  for (const group of groups.values()) {
    group.sort((a, b) => a.cycle.localeCompare(b.cycle) || a.issuedAt.localeCompare(b.issuedAt) || a.id.localeCompare(b.id));
    const open: Array<{ id: string; amount: number }> = [];
    for (const b of group) {
      const carried = b.lines.filter((l) => l.type === "carryOver").reduce((sum, l) => sum + Math.max(0, l.amount), 0);
      if (carried <= 0) {
        open.push({ id: b.id, amount: Math.max(0, b.balance) });
        continue;
      }
      // เงินที่รับในบิลนี้ ไปปิดหนี้ยกมาก่อน เรียงจากบิลเก่าสุด
      let toSettle = Math.min(b.paid, carried);
      for (const older of open) {
        if (toSettle <= 0) break;
        const cut = Math.min(older.amount, toSettle);
        older.amount -= cut;
        toSettle -= cut;
      }
      const ownCharges = b.total - carried;
      const ownPaid = Math.max(0, b.paid - carried);
      open.push({ id: b.id, amount: Math.max(0, Math.round((ownCharges - ownPaid) * 100) / 100) });
    }
    for (const o of open) result.set(o.id, o.amount);
  }
  return result;
}

/**
 * ยอดค้างของผู้เช่าที่อยู่ห้องนี้ตอนนี้
 *
 * นับบิลของสัญญาในสายการเช่าเดียวกัน บวกบิลที่ไม่ได้ผูกสัญญาแต่ออกในชื่อคนเดียวกัน
 * (เช่น บิลมัดจำตอนจองที่ออกก่อนทำสัญญา)
 * บิลของผู้เช่าคนก่อนไม่นับ — หนี้นั้นยังอยู่ในระบบและตามตัวเขาได้จากหน้าผู้เช่า
 * แค่ไม่ใช่หนี้ของคนที่อยู่ห้องนี้ตอนนี้
 */
export function outstandingOfTenancy(
  bills: Bill[],
  leaseIds: Set<string>,
  tenantId: string | null,
): number {
  // นับยอดของรอบนั้นเอง ไม่นับยอดยกมาซ้ำ — ไม่งั้นบิลใหม่ยกหนี้เดิมมาทบซ้ำทุกเดือน
  const own = ownOutstanding(bills);
  return bills
    .filter((b) => b.status !== "void" && (own.get(b.id) ?? 0) > 0)
    .filter((b) =>
      b.leaseId ? leaseIds.has(b.leaseId) : Boolean(tenantId) && b.tenantSnapshot.tenantId === tenantId,
    )
    .reduce((sum, b) => sum + (own.get(b.id) ?? 0), 0);
}

/** ยอดค้างจากรอบก่อนๆ ที่ต้องยกมาใส่บิลใหม่ — ของการเช่าครั้งนี้เท่านั้น */
export function carryOverFor(
  bills: Bill[],
  leaseIds: Set<string>,
  tenantId: string | null,
  beforeCycle: string,
): number {
  return outstandingOfTenancy(
    bills.filter((b) => b.cycle < beforeCycle),
    leaseIds,
    tenantId,
  );
}
