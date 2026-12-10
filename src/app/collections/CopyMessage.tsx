"use client";

import { useState } from "react";

/** คัดลอกข้อความทวงไปวางใน LINE/SMS — คัดลอกไม่ได้ (http, บางเบราว์เซอร์) ก็เปิดข้อความให้กดค้างคัดลอกเอง */
export function CopyMessage({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "show">("idle");
  return (
    <>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setState("copied");
          } catch {
            setState("show");
          }
        }}
        className="rounded-xl bg-surface-2 px-3 py-2 text-[12px] font-bold"
      >
        {state === "copied" ? "คัดลอกแล้ว ✓" : "คัดลอกข้อความทวง"}
      </button>
      {state === "show" ? (
        <textarea readOnly value={text} rows={7} className="mt-2 w-full rounded-xl bg-surface-2 p-2 text-[12px]" />
      ) : null}
    </>
  );
}
