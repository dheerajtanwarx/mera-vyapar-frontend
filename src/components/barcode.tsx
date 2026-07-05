"use client";

import JsBarcode from "jsbarcode";
import { useEffect, useRef } from "react";

/**
 * Renders a scannable barcode as SVG. Numeric 13-digit codes render as EAN-13
 * (what our generated codes are); anything else falls back to Code 128, which
 * covers alphanumeric supplier codes.
 */
export function BarcodeSvg({
  value,
  height = 44,
  showText = true,
}: {
  value: string;
  height?: number;
  showText?: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    try {
      JsBarcode(ref.current, value, {
        format: /^\d{13}$/.test(value) ? "EAN13" : "CODE128",
        height,
        width: 1.4,
        margin: 0,
        displayValue: showText,
        fontSize: 11,
        textMargin: 1,
      });
    } catch {
      // Invalid code (e.g. bad EAN check digit typed by hand) — leave blank
    }
  }, [value, height, showText]);

  return <svg ref={ref} />;
}
