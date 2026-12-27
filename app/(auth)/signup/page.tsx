import { redirect } from "next/navigation";

/** Creating an account is part of the login page; keep old links working. */
export default function SignupPage() {
  redirect("/login?mode=signup");
}
