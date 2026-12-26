import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ok, fail, safeMessage } from "@/lib/http";
import { withOrgAuth } from "@/lib/orgScope";
import { getUsage } from "@/lib/usage";
import { isOrgVerified } from "@/lib/verification";

export const runtime = "nodejs";

/** GET /api/account   the signed-in customer's email status, plan and usage. */
export const GET = withOrgAuth(async (_req, _ctx, organizationId) => {
  try {
    const session = await auth();
    const [user, verified, usage] = await Promise.all([
      prisma.user.findUnique({
        where: { id: session?.user?.id ?? "" },
        select: { email: true },
      }),
      isOrgVerified(organizationId),
      getUsage(organizationId),
    ]);
    if (!user) return fail("Unauthorized", 401);
    return ok({ email: user.email, verified, ...usage });
  } catch (err) {
    return fail(safeMessage(err), 500);
  }
});
