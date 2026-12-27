import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AskMeAnything",
  description: "A chat that answers visitors' questions from your website",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
