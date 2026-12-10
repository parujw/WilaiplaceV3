import { describe, expect, it } from "vitest";
import { formatPhone, salutation, listingDraft, reminderDraft, reminderTone, renewalDraft, smsHref } from "./drafts";
import type { Room } from "./types";

const property = {
  name: "วิไลเพลส 1",
  address: "",
  phone: "0812345678",
  defaultRates: { elec: 8, water: 20, ac: 500, internet: 0, parking: 0 },
  payment: undefined,
};
const room = (roomNo: string, baseRent: number, floor = 4): Room => ({
  id: roomNo, propertyId: "wlp1", roomNo, floor, type: "รายเดือน", baseRent, condition: "ready", activeLeaseId: null,
});

describe("listingDraft", () => {
  it("ห้องเดียว บอกราคาเดียว ค่าน้ำไฟ แอร์ และเบอร์", () => {
    const t = listingDraft(property, [room("401", 3500)]);
    expect(t).toContain("ว่าง 1 ห้อง พร้อมเข้าอยู่ 3,500 บาท/เดือน");
    expect(t).toContain("ค่าไฟ หน่วยละ 8 บาท");
    expect(t).toContain("ค่าแอร์ 500 บาท/เดือน");
    expect(t).toContain("081-234-5678");
    expect(t).not.toContain("อินเทอร์เน็ต"); // 0 = ไม่มี ห้ามแต่งขึ้นมา
    expect(t).not.toContain("📍"); // ไม่มีที่อยู่ก็ไม่ใส่
  });

  it("หลายห้องเรียงเลขห้อง และบอกช่วงราคา", () => {
    const t = listingDraft(property, [room("503", 3800, 5), room("401", 3500)]);
    expect(t).toContain("ว่าง 2 ห้อง พร้อมเข้าอยู่ 3,500–3,800");
    expect(t.indexOf("ห้อง 401")).toBeLessThan(t.indexOf("ห้อง 503"));
  });

  it("ไม่มีห้องว่างคืนค่าว่าง", () => {
    expect(listingDraft(property, [])).toBe("");
  });
});

describe("reminderDraft", () => {
  const bill = {
    roomNo: "301", cycle: "202609", balance: 4700, dueDate: "2026-09-05",
    tenantSnapshot: { tenantId: "T1", name: "สมชาย", phone: "" },
  };

  it("เปลี่ยนโทนตามวันที่ค้าง", () => {
    expect(reminderTone(3)).toBe("gentle");
    expect(reminderTone(15)).toBe("firm");
    expect(reminderTone(45)).toBe("formal");
    expect(reminderDraft(bill, 3, property)).toContain("หากชำระแล้วขออภัย");
    expect(reminderDraft(bill, 45, property)).toContain("เกินกำหนดชำระมาแล้ว 45 วัน");
    // กำหนดชำระเดียวกับหนังสือฉบับพิมพ์ ไม่สั้นกว่าที่กฎหมายกำหนดก่อนบอกเลิกสัญญา
    expect(reminderDraft(bill, 45, property)).toContain("ภายใน 30 วัน นับแต่วันที่ได้รับ");
  });

  it("เติมคำว่าคุณให้ครั้งเดียว และใส่ช่องทางชำระถ้ามี", () => {
    const t = reminderDraft(
      { ...bill, tenantSnapshot: { ...bill.tenantSnapshot, name: "คุณสมชาย" } },
      3,
      { ...property, payment: { method: "KBank", accountNo: "123-4-56789-0", accountName: "วิไล", reference: "", qrUrl: null, note: "" } },
    );
    expect(t).toContain("สวัสดีค่ะ คุณสมชาย");
    expect(t).not.toContain("คุณคุณ");
    expect(t).toContain("KBank 123-4-56789-0 (วิไล)");
    expect(t).toContain("4,700 บาท");
  });
});

describe("renewalDraft", () => {
  it("แยกข้อความกรณีหมดแล้วกับใกล้หมด", () => {
    const base = { tenantName: "สมหญิง", roomNo: "502", endDate: "2026-09-18", rent: 3500, propertyName: "วิไลเพลส 1" };
    expect(renewalDraft({ ...base, expired: true })).toContain("ครบกำหนดไปเมื่อ 18 ก.ย. 2569");
    expect(renewalDraft({ ...base, expired: false })).toContain("จะครบกำหนดวันที่");
  });
});

describe("เบอร์และ SMS", () => {
  it("จัดรูปเบอร์ และสร้างลิงก์ SMS ที่เข้ารหัสข้อความ", () => {
    expect(formatPhone("0812345678")).toBe("081-234-5678");
    expect(smsHref("081-234-5678", "สวัสดี ค่ะ")).toBe(`sms:0812345678?&body=${encodeURIComponent("สวัสดี ค่ะ")}`);
    expect(smsHref("", "x")).toBeNull();
  });
});

describe("salutation", () => {
  it("ตัดคำนำหน้าเดิมก่อนเติมคุณ", () => {
    expect(salutation("นายสมชาย ใจดี")).toBe("คุณสมชาย ใจดี");
    expect(salutation("นางสาวสมหญิง")).toBe("คุณสมหญิง");
    expect(salutation("น.ส. มาลี")).toBe("คุณมาลี");
    expect(salutation("คุณวิไล")).toBe("คุณวิไล");
    expect(salutation("  ")).toBe("คุณผู้เช่า");
  });
});
