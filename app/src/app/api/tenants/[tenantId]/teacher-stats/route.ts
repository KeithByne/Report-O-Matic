import { NextResponse } from "next/server";
import { requireTenantMember } from "@/lib/auth/tenantApi";
import { listMembersForTenant } from "@/lib/data/memberships";
import { getTeacherStatsForTenant } from "@/lib/data/tenantDashboardStats";

function isUuid(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
}

/** Teacher activity figures for the dashboard roster. Loaded after the dashboard itself. */
export async function GET(_req: Request, context: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await context.params;
  if (!isUuid(tenantId)) return NextResponse.json({ error: "Invalid organisation id." }, { status: 400 });
  const gate = await requireTenantMember(tenantId);
  if (!gate.ok) return gate.res;
  if (gate.role !== "owner" && gate.role !== "department_head") {
    return NextResponse.json({ error: "Only owners and department heads can view teacher statistics." }, { status: 403 });
  }
  try {
    const roster = await listMembersForTenant(tenantId);
    const stats = await getTeacherStatsForTenant({ tenantId, roster });
    return NextResponse.json({ stats });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Failed to load teacher statistics.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
