import Link from "next/link";
import { body, display } from "@/components/home/fonts";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${display.variable} ${body.className} flex min-h-screen items-center justify-center bg-night px-4 py-10`}
    >
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link href="/" className="font-display text-3xl text-moon">
            AskMeAnything
          </Link>
        </div>
        <div className="rounded-xl bg-[#fffaf0] p-6 shadow-[0_0_120px_#ffc46b59] sm:p-8">
          {children}
        </div>
      </div>
    </div>
  );
}
