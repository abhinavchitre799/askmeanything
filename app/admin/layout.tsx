import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AccountProvider } from "@/components/admin/AccountContext";
import { VerifyEmailBanner } from "@/components/admin/VerifyEmailBanner";
import { ProjectProvider } from "@/components/admin/ProjectContext";
import { SignOutButton } from "@/components/admin/SignOutButton";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session) redirect("/login");

  return (
    <AccountProvider>
      <ProjectProvider>
        <div className="min-h-screen bg-gray-50">
          <header className="border-b border-gray-200 bg-white">
            <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <Link href="/admin" className="text-lg font-bold text-gray-900">
                AskMeAnything <span className="text-indigo-600">Admin</span>
              </Link>
              <nav className="flex flex-wrap items-center gap-4 text-sm font-medium">
                <Link
                  href="/admin"
                  className="text-gray-600 hover:text-indigo-600"
                >
                  Websites
                </Link>
                <Link
                  href="/admin/sources"
                  className="text-gray-600 hover:text-indigo-600"
                >
                  Knowledge base
                </Link>
                <Link
                  href="/admin/conversations"
                  className="text-gray-600 hover:text-indigo-600"
                >
                  Conversations
                </Link>
                <Link
                  href="/admin/leads"
                  className="text-gray-600 hover:text-indigo-600"
                >
                  Leads
                </Link>
                <Link
                  href="/admin/billing"
                  className="text-gray-600 hover:text-indigo-600"
                >
                  Billing
                </Link>
                <span className="text-gray-400">{session.user.email}</span>
                <SignOutButton />
              </nav>
            </div>
          </header>

          <main className="mx-auto max-w-5xl px-4 py-6">
            <VerifyEmailBanner />
            {children}
          </main>
        </div>
      </ProjectProvider>
    </AccountProvider>
  );
}
