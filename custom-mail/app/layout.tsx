import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SERAAI OS — Email Automation",
  description: "Studio Seraai inbox automation. Client mail stays visible; likely marketing mail is safely reviewed.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
