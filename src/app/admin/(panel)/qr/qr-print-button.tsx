"use client";

import { Printer } from "lucide-react";

export function QrPrintButton({
  posterId,
  label,
  variant = "primary",
}: {
  posterId?: string;
  label: string;
  variant?: "primary" | "secondary";
}) {
  function handlePrint() {
    const root = document.documentElement;
    const cleanup = () => {
      delete root.dataset.printQr;
    };

    if (posterId) {
      root.dataset.printQr = posterId;
      window.addEventListener("afterprint", cleanup, { once: true });
      window.print();
      // Fallback cleanup in browsers where afterprint does not fire reliably.
      window.setTimeout(cleanup, 300);
    } else {
      cleanup();
      window.print();
    }
  }

  const variantClass = variant === "secondary" ? "btn-secondary" : "btn-primary";

  return (
    <button
      type="button"
      onClick={handlePrint}
      className={`${variantClass} admin-btn`}
    >
      <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
