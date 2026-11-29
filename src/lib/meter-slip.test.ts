import { describe, expect, it } from "vitest";
import {
  BLANK_PAGES_DEFAULT,
  BLANK_PAGES_MAX,
  blankPageCount,
  chunk,
  parseSlipMeters,
  slipMeterKinds,
  slipTitle,
  cycleFromMonthInput,
  slipDueDate,
  SLIPS_PER_PAGE,
} from "./meter-slip";

describe("slipDueDate", () => {
  it("คืนวันที่ตามรอบบิล", () => {
    expect(slipDueDate("202610", 25)).toBe("2026-10-25");
  });

  it("เดือนที่มี 30 วัน ขอวันที่ 31 ให้เลื่อนมาวันสุดท้าย ไม่ล้นไปเดือนหน้า", () => {
    expect(slipDueDate("202611", 31)).toBe("2026-11-30");
  });

  it("กุมภาพันธ์ปีอธิกสุรทินได้ 29 ไม่ใช่ 28", () => {
    expect(slipDueDate("202402", 31)).toBe("2024-02-29");
    expect(slipDueDate("202502", 31)).toBe("2025-02-28");
  });

  it("เดือนธันวาคมไม่ข้ามปี", () => {
    expect(slipDueDate("202612", 25)).toBe("2026-12-25");
  });

  it("รอบบิลหรือวันที่ที่ใช้ไม่ได้ คืน null ไม่เดาให้", () => {
    expect(slipDueDate("2026", 25)).toBeNull();
    expect(slipDueDate("202613", 25)).toBeNull();
    expect(slipDueDate("202600", 25)).toBeNull();
    expect(slipDueDate("202610", 0)).toBeNull();
    expect(slipDueDate("202610", 2.5)).toBeNull();
  });
});

describe("chunk", () => {
  it("แบ่งเท่าๆ กันเมื่อหารลงตัว", () => {
    expect(chunk([1, 2, 3, 4, 5, 6], 3)).toEqual([
      [1, 2, 3],
      [4, 5, 6],
    ]);
  });

  it("หน้าสุดท้ายไม่ครบก็ปล่อยไว้ ไม่เติมช่องว่าง", () => {
    expect(chunk([1, 2, 3, 4], 3)).toEqual([[1, 2, 3], [4]]);
  });

  it("17 ห้องตามจำนวนใบต่อแผ่นที่ใช้จริง — ไม่มีใบตกหล่น แผ่นสุดท้ายไม่ครบได้", () => {
    const pages = chunk(Array.from({ length: 17 }, (_, i) => i), SLIPS_PER_PAGE);
    expect(pages).toHaveLength(Math.ceil(17 / SLIPS_PER_PAGE));
    expect(pages.flat()).toHaveLength(17);
    expect(pages.every((p) => p.length <= SLIPS_PER_PAGE)).toBe(true);
  });

  it("ไม่มีอะไรเลย ก็ไม่มีหน้า", () => {
    expect(chunk([], 3)).toEqual([]);
  });

  it("ขนาดหน้าที่ใช้ไม่ได้ ให้รวมเป็นหน้าเดียวแทนที่จะวนไม่จบ", () => {
    expect(chunk([1, 2], 0)).toEqual([[1, 2]]);
    expect(chunk([1, 2], -3)).toEqual([[1, 2]]);
    expect(chunk([], 0)).toEqual([]);
  });
});

describe("blankPageCount", () => {
  it("อ่านจำนวนแผ่นที่ขอมา", () => {
    expect(blankPageCount("5")).toBe(5);
  });

  it("ไม่ได้ระบุหรืออ่านไม่ออก ใช้ค่าเริ่มต้น", () => {
    expect(blankPageCount(undefined)).toBe(BLANK_PAGES_DEFAULT);
    expect(blankPageCount("")).toBe(BLANK_PAGES_DEFAULT);
    expect(blankPageCount("abc")).toBe(BLANK_PAGES_DEFAULT);
    expect(blankPageCount("-2")).toBe(BLANK_PAGES_DEFAULT);
    expect(blankPageCount("0")).toBe(BLANK_PAGES_DEFAULT);
  });

  it("พิมพ์ผิดหลักไม่ทำให้ได้กระดาษเป็นร้อยแผ่น", () => {
    expect(blankPageCount("200")).toBe(BLANK_PAGES_MAX);
    expect(blankPageCount("99999")).toBe(BLANK_PAGES_DEFAULT);
  });
});

describe("cycleFromMonthInput", () => {
  it("แปลงค่าจากช่องเลือกเดือนเป็นรอบบิล", () => {
    expect(cycleFromMonthInput("2026-10")).toBe("202610");
  });

  it("ว่างหรือใช้ไม่ได้ คืน null ให้ผู้เช่าเขียนเดือนเอง", () => {
    expect(cycleFromMonthInput(undefined)).toBeNull();
    expect(cycleFromMonthInput("")).toBeNull();
    expect(cycleFromMonthInput("2026-13")).toBeNull();
    expect(cycleFromMonthInput("2026-00")).toBeNull();
    expect(cycleFromMonthInput("202610")).toBeNull();
  });
});

describe("เลือกมิเตอร์ที่จะพิมพ์", () => {
  it("ไม่ระบุหรือค่าแปลกๆ พิมพ์ทั้งคู่เหมือนใบเดิม", () => {
    expect(parseSlipMeters(undefined)).toBe("both");
    expect(parseSlipMeters("gas")).toBe("both");
    expect(slipMeterKinds("both")).toEqual(["elec", "water"]);
  });

  it("เลือกอย่างเดียวได้แถวเดียวและหัวใบบอกชัดว่าจดอะไร", () => {
    expect(slipMeterKinds(parseSlipMeters("water"))).toEqual(["water"]);
    expect(slipTitle("water")).toBe("ใบจดมิเตอร์น้ำ ด้วยตนเอง");
    expect(slipTitle("elec")).toBe("ใบจดมิเตอร์ไฟฟ้า ด้วยตนเอง");
    expect(slipTitle("both")).toBe("ใบจดมิเตอร์น้ำ–ไฟ ด้วยตนเอง");
  });
});
