import Link from "next/link";
import { Card } from "@/components/admin/ui";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <Link href="/" className="text-lg font-bold text-gray-900">
            AskMeAnything <span className="text-indigo-600">Admin</span>
          </Link>
        </div>
        <Card>{children}</Card>
      </div>
    </div>
  );
}
