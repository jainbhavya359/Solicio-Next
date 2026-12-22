"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export default function QrCodeImage({
  value,
  size = 112,
  alt = "GST e-Invoice QR Code",
}: {
  value: string;
  size?: number;
  alt?: string;
}) {
  const [dataUrl, setDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#111827", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch((err) => {
        console.error("QR generation failed:", err);
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="border border-slate-200 rounded bg-slate-50 flex items-center justify-center text-[9px] text-slate-400"
      >
        QR…
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={dataUrl}
      width={size}
      height={size}
      alt={alt}
      className="rounded border border-slate-300 bg-white shrink-0"
    />
  );
}
