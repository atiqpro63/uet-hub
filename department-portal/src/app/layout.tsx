import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "UET Hub | Data Science Class Portal",
  icons: { icon: "/brand-mark.svg" },
  description: "First-semester Data Science classes, attendance, timetable, and study resources in one place.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
