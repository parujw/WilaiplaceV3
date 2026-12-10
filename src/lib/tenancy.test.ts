import { describe, expect, it } from "vitest";
import { carryOverFor, outstandingOfTenancy, ownOutstanding, tenancyLeaseIds } from "./tenancy";
import type { Bill, Lease, Rates } from "./types";

const RATES: Rates = { elec: 8, water: 20, ac: 0, internet: 0, parking: 0 };

const lease = (id: string, over: Partial<Lease> = {}): Lease => ({
  id, propertyId: "wlp1", roomId: "wlp1-502", tenantId: "T0001", status: "ended",
  startDate: "2026-01-01", endDate: null, rent: 4000, deposit: 8000, advance: 0,
  rates: RATES, dueDay: 5, depositRefund: null, ...over,
});

const bill = (over: Partial<Bill> = {}): Bill => ({
  id: "B1", propertyId: "wlp1", billNo: "BILL-202608-0001", invoiceNo: "INV-202608-0001",
  cycle: "202608", roomId: "wlp1-502", roomNo: "502", leaseId: "L-A",
  tenantSnapshot: { tenantId: "T0001", name: "ผู้เช่าเดิม", phone: "" },
  lines: [], total: 4000, paid: 0, balance: 4000, status: "unpaid",
  issuedAt: "2026-08-31", dueDate: "2026-09-05", sentToLineAt: null, ...over,
});

describe("tenancyLeaseIds", () => {
  it("สัญญาเดี่ยวได้ตัวเอง", () => {
    expect([...tenancyLeaseIds([lease("L-A")], "L-A")]).toEqual(["L-A"]);
  });

  it("ย้ายห้องสองทอด ไล่ย้อนได้ครบสาย", () => {
    const leases = [
      lease("L-A"),
      lease("L-B", { transferredFrom: "L-A" }),
      lease("L-C", { transferredFrom: "L-B", status: "active" }),
    ];
    expect([...tenancyLeaseIds(leases, "L-C")].sort()).toEqual(["L-A", "L-B", "L-C"]);
  });

  it("สัญญาของผู้เช่าใหม่ที่ไม่ได้ย้ายมา ได้แค่ตัวเอง ไม่ลากของคนเก่ามาด้วย", () => {
    const leases = [lease("L-เก่า"), lease("L-ใหม่", { tenantId: "T0002", status: "active" })];
    expect([...tenancyLeaseIds(leases, "L-ใหม่")]).toEqual(["L-ใหม่"]);
  });

  it("ไม่มีสัญญาที่ใช้งานอยู่ = ว่างเปล่า", () => {
    expect(tenancyLeaseIds([lease("L-A")], null).size).toBe(0);
  });

  it("ข้อมูลวนกลับมาหาตัวเองต้องไม่ค้าง", () => {
    const loop = [lease("L-A", { transferredFrom: "L-B" }), lease("L-B", { transferredFrom: "L-A" })];
    expect([...tenancyLeaseIds(loop, "L-A")].sort()).toEqual(["L-A", "L-B"]);
  });
});

describe("outstandingOfTenancy", () => {
  it("นับหนี้ของสัญญาในสายเดียวกัน รวมห้องเก่าที่ย้ายมา", () => {
    const bills = [bill({ id: "1", leaseId: "L-A" }), bill({ id: "2", leaseId: "L-B", balance: 1000 })];
    expect(outstandingOfTenancy(bills, new Set(["L-A", "L-B"]), "T0001")).toBe(5000);
  });

  it("หนี้ของผู้เช่าคนก่อนไม่ตกใส่คนใหม่ — เคสที่เคยเรียกเก็บเงินผิดคน", () => {
    const bills = [
      bill({ id: "เก่า", leaseId: "L-เก่า", balance: 4000 }),
      bill({ id: "ใหม่", leaseId: "L-ใหม่", balance: 1200, tenantSnapshot: { tenantId: "T0002", name: "คนใหม่", phone: "" } }),
    ];
    expect(outstandingOfTenancy(bills, new Set(["L-ใหม่"]), "T0002")).toBe(1200);
  });

  it("บิลที่ไม่ผูกสัญญาแต่ออกในชื่อคนเดียวกันนับด้วย เช่น มัดจำตอนจอง", () => {
    const deposit = bill({ id: "มัดจำ", leaseId: null, balance: 8000 });
    expect(outstandingOfTenancy([deposit], new Set(["L-A"]), "T0001")).toBe(8000);
  });

  it("บิลไม่ผูกสัญญาของคนอื่นไม่นับ", () => {
    const other = bill({ id: "x", leaseId: null, tenantSnapshot: { tenantId: "T0099", name: "คนอื่น", phone: "" } });
    expect(outstandingOfTenancy([other], new Set(["L-A"]), "T0001")).toBe(0);
  });

  it("บิลที่จ่ายครบหรือยกเลิกแล้วไม่นับ", () => {
    const bills = [bill({ id: "1", balance: 0, status: "paid" }), bill({ id: "2", status: "void" })];
    expect(outstandingOfTenancy(bills, new Set(["L-A"]), "T0001")).toBe(0);
  });
});

describe("carryOverFor", () => {
  it("ยกเฉพาะรอบก่อนหน้า ไม่รวมรอบที่กำลังจะออก", () => {
    const bills = [bill({ id: "1", cycle: "202608" }), bill({ id: "2", cycle: "202609", balance: 999 })];
    expect(carryOverFor(bills, new Set(["L-A"]), "T0001", "202609")).toBe(4000);
  });

  it("ย้ายห้องแล้วหนี้ห้องเก่ายังตามมาที่บิลห้องใหม่", () => {
    const bills = [bill({ id: "เก่า", cycle: "202608", roomId: "wlp1-502", leaseId: "L-A" })];
    expect(carryOverFor(bills, new Set(["L-A", "L-B"]), "T0001", "202609")).toBe(4000);
  });
});

describe("ownOutstanding — ยอดยกมาไม่นับซ้ำ", () => {
  const rent = (amount: number) => ({ type: "rent" as const, label: "ค่าเช่าห้อง", qty: 1, rate: amount, amount });
  const carry = (amount: number) => ({ type: "carryOver" as const, label: "ยอดค้างยกมา", qty: 1, rate: amount, amount });
  // ค้างสามเดือนติดกัน แต่ละเดือนค่าเช่า 5,960 — บิลใหม่ยกยอดเดิมมาทั้งก้อน
  const oct = bill({ id: "oct", cycle: "202610", lines: [rent(5960)], total: 5960, balance: 5960 });
  const nov = bill({ id: "nov", cycle: "202611", lines: [rent(5960), carry(5960)], total: 11920, balance: 11920 });
  // บิล ธ.ค. ที่ออกด้วยวิธีเดิม ยกมา 17,880 (นับ ต.ค. ซ้ำ) — ยอดของรอบนี้เองยังต้องได้ 5,960
  const dec = bill({ id: "dec", cycle: "202612", lines: [rent(5960), carry(17880)], total: 23840, balance: 23840 });

  it("ค้างสามเดือน หนี้จริงคือสามเดือน ไม่ใช่ 41,720", () => {
    const own = ownOutstanding([oct, nov, dec]);
    expect([own.get("oct"), own.get("nov"), own.get("dec")]).toEqual([5960, 5960, 5960]);
    expect(outstandingOfTenancy([oct, nov, dec], new Set(["L-A"]), "T0001")).toBe(17880);
  });

  it("ยอดยกมาของบิลใหม่ไม่ทบซ้ำ — ธ.ค. ยกมาแค่ ต.ค. + พ.ย.", () => {
    expect(carryOverFor([oct, nov], new Set(["L-A"]), "T0001", "202612")).toBe(11920);
  });

  it("จ่ายบิลล่าสุดเต็มจำนวน บิลเก่าปิดไปด้วย", () => {
    const paidNov = { ...nov, paid: 11920, balance: 0, status: "paid" as const };
    const own = ownOutstanding([oct, paidNov]);
    expect([own.get("oct"), own.get("nov")]).toEqual([0, 0]);
  });

  it("จ่ายบางส่วนในบิลที่มียอดยกมา ตัดหนี้เก่าก่อน", () => {
    const partNov = { ...nov, paid: 3000, balance: 8920, status: "partial" as const };
    const own = ownOutstanding([oct, partNov]);
    expect([own.get("oct"), own.get("nov")]).toEqual([2960, 5960]);
  });

  it("บิลที่ไม่มียอดยกมา ใช้ยอดค้างตามบิล", () => {
    expect(ownOutstanding([oct]).get("oct")).toBe(5960);
  });
});
