import type { Metadata } from "next";
import "./globals.css";
import "./extras.css";
import "./phase3.css";

export const metadata: Metadata = {
  title: "ResolveOS — Intelligent customer service operations",
  description: "Classify, prioritize and route customer requests through one accountable workspace.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
