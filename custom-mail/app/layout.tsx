import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Seraai Mail — calm, clear inbox",
  description: "A private Studio Seraai inbox assistant that keeps client mail visible and safely files marketing mail.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
