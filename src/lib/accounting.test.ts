import { describe, expect, it } from "vitest";
import { costFor, latestBilledCycle, monthlyPnl } from "./accounting";
import { parseExpense } from "./expense-input";
import { buildNotices, noticeMessage, noticeSummary, paginateNotices, printedDueDate, type Notice } from "./notices";
import type { Bill, BillLine, Expense, UtilityCost } from "./types";

const line = (type: BillLine["type"], qty: number, rate: number): BillLine => ({ type, label: type, qty, rate, amount: qty * rate });
const bill = (over: Partial<Bill> = {}): Bill => ({
  id: "B1", propertyId: "p", billNo: "B", invoiceNo: "I", cycle: "202609", roomId: "r1", roomNo: "101", leaseId: "L1",
  tenantSnapshot: { tenantId: "T", name: "สมชาย", phone: "" },
  lines: [line("rent", 1, 3000), line("electricity", 100, 8), line("water", 10, 20), line("deposit", 1, 2000)],
  total: 6000, paid: 3000, balance: 3000, status: "partial",
  issuedAt: "2026-09-28", dueDate: "2026-10-05", sentToLineAt: null, ...over,
});
const cost: UtilityCost = { id: "c", propertyId: "p", cycle: "202608", elecCostPerUnit: 4.7, waterCostPerUnit: 15, acCostMonthly: 0, internetCostMonthly: 0 };
const exp = (over: Partial<Expense>): Expense => ({
  id: "E", propertyId: "p", date: "2026-09-10", category: "ซ่อมบำรุง", description: "x", amount: 500, method: "cash", vendor: "", ...over,
});

describe("monthlyPnl", () => {
  it("ไม่นับเงินประกันเป็นรายได้ และใช้ต้นทุนรอบก่อนหน้าถ้ารอบนี้ไม่มี", () => {
    const p = monthlyPnl("202609", [bill()], [cost], [exp({})]);
    expect(p.revenue).toBe(3000 + 800 + 200);
    expect(p.costCycle).toBe("202608");
    expect(p.utilities.find((u) => u.kind === "electricity")).toMatchObject({ billed: 800, cost: 470, margin: 330 });
    expect(p.expenses).toBe(500);
    expect(p.net).toBe(4000 - 470 - 150 - 500);
  });

  it("บิลการไฟฟ้าที่บันทึกไว้ใช้แทนการประมาณ และไม่หักซ้ำ", () => {
    const p = monthlyPnl("202609", [bill()], [cost], [exp({ category: "ค่าไฟการไฟฟ้า", amount: 1200 })]);
    const elec = p.utilities.find((u) => u.kind === "electricity")!;
    expect(elec.cost).toBe(1200);
    expect(elec.margin).toBe(-400);
    expect(p.expenses).toBe(0);
    expect(p.actualUtility.electricity).toBe(true);
  });

  it("บิล void ไม่นับ, รายจ่ายนอกเดือนไม่นับ", () => {
    const p = monthlyPnl("202609", [bill({ status: "void" })], [], [exp({ date: "2026-08-30" })]);
    expect(p.revenue).toBe(0);
    expect(p.expenses).toBe(0);
  });

  it("หารอบล่าสุดที่มีค่าเช่า ไม่เกินเดือนปัจจุบัน", () => {
    const bills = [bill({ cycle: "202608" }), bill({ cycle: "202609" }), bill({ cycle: "202612" }), bill({ cycle: "202610", lines: [line("deposit", 1, 2000)] })];
    expect(latestBilledCycle(bills, "202611")).toBe("202609");
    expect(costFor([cost], "202607")).toBeNull();
  });
});

describe("parseExpense", () => {
  it("ตรวจจำนวนเงินและวันที่", () => {
    expect(parseExpense({ amount: "1,250.5", category: "ซ่อมบำรุง" })).toMatchObject({ amount: 1250.5, description: "ซ่อมบำรุง" });
    expect(parseExpense({ amount: 0 })).toBe("จำนวนเงินต้องมากกว่า 0");
    expect(parseExpense({ amount: 10, date: "2026-13-40" })).toBe("วันที่ไม่ถูกต้อง");
    expect(parseExpense({ amount: 10, category: "อื่นๆ" })).toBe("ต้องระบุรายละเอียดของรายจ่าย");
  });
});

describe("buildNotices", () => {
  it("รวมบิลค้างหลายรอบของห้องเดียวเป็นใบเดียว และใช้โทนตามที่ค้างนานสุด", () => {
    const today = new Date("2026-10-20T00:00:00Z");
    const notices = buildNotices(
      [
        bill({ id: "a", cycle: "202608", dueDate: "2026-09-05" }),
        bill({ id: "b", cycle: "202609", dueDate: "2026-10-05" }),
        bill({ id: "c", roomId: "r2", roomNo: "102", dueDate: "2026-10-30" }),
      ],
      today,
    );
    expect(notices).toHaveLength(1);
    expect(notices[0].bills.map((b) => b.id)).toEqual(["a", "b"]);
    expect(notices[0].total).toBe(6000);
    expect(notices[0].tone).toBe("formal");
    expect(buildNotices([bill({ dueDate: "2026-10-15" })], today, 8)).toHaveLength(0);
  });

  it("minDays 0 รวมบิลที่ยังไม่ถึงกำหนด ใบที่ไม่มีอะไรเลยกำหนดใช้ถ้อยคำแจ้งยอด ไม่ใช่ทวง", () => {
    const today = new Date("2026-10-20T00:00:00Z");
    const notices = buildNotices(
      [
        bill({ id: "a", dueDate: "2026-10-05" }),
        bill({ id: "c", roomId: "r2", roomNo: "102", dueDate: "2026-10-30" }),
      ],
      today,
      0,
    );
    expect(notices.map((n) => [n.roomNo, n.tone])).toEqual([
      ["101", "firm"],
      ["102", "upcoming"],
    ]);
    expect(noticeSummary(notices)).toEqual({ rooms: 2, total: 6000, overdueRooms: 1 });
  });
});

describe("paginateNotices", () => {
  const n = (roomNo: string, tone: Notice["tone"]) => ({ roomNo, tone }) as Notice;

  it("ฉบับทางการได้เต็มแผ่น ใบอื่นจับคู่แผ่นละ 2 ตามลำดับห้อง", () => {
    const pages = paginateNotices([n("101", "formal"), n("102", "firm"), n("103", "gentle"), n("104", "formal"), n("105", "firm")]);
    expect(pages.map((p) => p.map((x) => x.roomNo))).toEqual([["101"], ["102", "103"], ["104"], ["105"]]);
  });
});

describe("printedDueDate", () => {
  it("บิลต้องจ่ายทันทีที่ออก — วันครบกำหนดในอนาคตไม่พิมพ์ลงใบ", () => {
    expect(printedDueDate({ dueDate: "2027-01-05", days: 0 })).toBeNull();
    expect(printedDueDate({ dueDate: "2026-11-05", days: 35 })).toBe("2026-11-05");
  });
});

describe("noticeMessage", () => {
  it("รวมทุกรอบที่ค้างของห้องในข้อความเดียว ยอดรวมตรงกับใบแจ้งเตือน", () => {
    const [n] = buildNotices(
      [bill({ id: "a", cycle: "202610", dueDate: "2026-11-05" }), bill({ id: "b", cycle: "202611", dueDate: "2026-12-05" })],
      new Date("2026-12-10T00:00:00Z"),
    );
    const text = noticeMessage(n, { name: "วิไลเพลส", phone: "" }, { method: "KBank", accountNo: "123", accountName: "วิไล" }, "@933yhkou");
    expect(text).toContain("ตุลาคม 2569 3,000 บาท");
    expect(text).toContain("พฤศจิกายน 2569 3,000 บาท");
    expect(text).toContain("รวม 6,000 บาท");
    expect(text).toContain("ที่เกินกำหนดชำระ");
    expect(text).toContain("@933yhkou");
  });
});
