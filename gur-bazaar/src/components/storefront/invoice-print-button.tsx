"use client";

import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Print / Save-as-PDF trigger for the invoice page. */
export function InvoicePrintButton() {
  return (
    <Button
      onClick={() => window.print()}
      className="gap-2 bg-forest-700 font-bold hover:bg-forest-800 print:hidden"
    >
      <Printer className="h-4 w-4" />
      প্রিন্ট করুন / PDF সেভ করুন
    </Button>
  );
}
