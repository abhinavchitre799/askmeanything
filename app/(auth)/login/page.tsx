import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AuthForms } from "@/components/AuthForms";
import { safeCallbackUrl } from "@/lib/callbackUrl";

/** Sign in, or create an account with ?mode=signup. */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { mode, callbackUrl: raw } = await searchParams;
  const callbackUrl = typeof raw === "string" ? raw : null;
  if ((await auth())?.user) redirect(safeCallbackUrl(callbackUrl));

  return (
    <AuthForms
      initialMode={mode === "signup" ? "signup" : "login"}
      callbackUrl={callbackUrl}
    />
  );
}
