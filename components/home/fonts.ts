import { Figtree, Gloock } from "next/font/google";

/** Headlines on the public pages; use with the font-display class. */
export const display = Gloock({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-display",
});

export const body = Figtree({ subsets: ["latin"] });
