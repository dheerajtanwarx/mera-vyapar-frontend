import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "MeraVyapar — Cloud billing for wholesalers",
  description:
    "Fraud-proof cloud business OS for garment & textile wholesalers: GST invoices, inventory, payments, and a tamper-proof activity trail.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
