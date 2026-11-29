import Link from "next/link";
import { SLIP_METER_OPTIONS, type SlipMeters } from "@/lib/meter-slip";

/**
 * เลือกว่าใบนี้ให้จดมิเตอร์อะไร — อยู่บนจออย่างเดียว ซ่อนตอนพิมพ์ด้วย .meter-choice ใน slips.css
 * เป็นลิงก์ ไม่ใช่ฟอร์ม เพราะหน้านี้ไม่มีช่องอื่นให้กรอก กดแล้วเปลี่ยนใบทันที
 */
export function MeterChoice({
  current,
  params,
}: {
  current: SlipMeters;
  /** ค่าอื่นใน URL ที่ต้องคงไว้ เช่น รอบบิลและห้อง */
  params: Record<string, string | undefined>;
}) {
  const hrefFor = (meters: SlipMeters) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
    if (meters !== "both") query.set("meters", meters);
    return `?${query.toString()}`;
  };

  return (
    <nav className="meter-choice" aria-label="เลือกมิเตอร์ที่จะพิมพ์">
      <span className="meter-choice-label">พิมพ์ช่องจด</span>
      {SLIP_METER_OPTIONS.map((option) => (
        <Link
          key={option.value}
          href={hrefFor(option.value)}
          className={option.value === current ? "active" : undefined}
          aria-current={option.value === current ? "true" : undefined}
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}
