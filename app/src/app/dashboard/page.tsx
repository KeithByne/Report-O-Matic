import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DashboardClientView } from "@/components/dashboard/DashboardClientView";
import { verifySession } from "@/lib/auth/session";
import {
  getMembershipsForEmail,
  listMembersForTenant,
  type MembershipWithTenant,
  type TenantMemberRow,
} from "@/lib/data/memberships";
import { getOwnerCreditBalance, getTenantCreditBalance } from "@/lib/data/credits";
import { formatDisplayNameFromProfile, getProfileForEmail } from "@/lib/data/userProfile";
import { getTeacherStatsForTenant, getTenantSummaryStats, type TeacherStats, type TenantSummaryStats } from "@/lib/data/tenantDashboardStats";
import { isCardPaymentsEnabled } from "@/lib/payments/enabled";

function isUuid(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const token = (await cookies()).get("rom_session")?.value || "";
  const session = token ? verifySession(token) : null;
  if (!session) redirect("/landing.html");

  const profilePromise = getProfileForEmail(session.email).catch(() => null);

  let memberships: MembershipWithTenant[] = [];
  let loadError: string | null = null;
  try {
    memberships = await getMembershipsForEmail(session.email);
    memberships.sort((a, b) => a.tenantName.localeCompare(b.tenantName, undefined, { sensitivity: "base" }));
  } catch (e: unknown) {
    loadError = e instanceof Error ? e.message : "Could not load your schools.";
  }

  const rosterTenantIds = [
    ...new Set(memberships.filter((m) => m.role === "owner" || m.role === "department_head").map((m) => m.tenantId)),
  ];
  const isAccountOwner = memberships.some((m) => m.role === "owner");
  const firstOwnerTenantId = isAccountOwner
    ? (memberships.find((m) => m.role === "owner")?.tenantId ?? null)
    : null;

  const [rosterEntries, summaryEntries, ownerReportCredits, reportCreditBalance, profile] = await Promise.all([
    rosterTenantIds.length > 0
      ? Promise.all(
          rosterTenantIds.map(async (tid) => {
            try {
              return [tid, await listMembersForTenant(tid)] as const;
            } catch {
              return [tid, [] as TenantMemberRow[]] as const;
            }
          }),
        )
      : Promise.resolve([] as (readonly [string, TenantMemberRow[]])[]),
    Promise.all(
      rosterTenantIds.map(async (tid) => {
        try {
          return [tid, await getTenantSummaryStats(tid)] as const;
        } catch {
          return [tid, { teachers: 0, classes: 0, students: 0, reportsRendered: 0 }] as const;
        }
      }),
    ),
    isAccountOwner ? getOwnerCreditBalance(session.email).catch(() => 0) : Promise.resolve(null),
    memberships.length > 0 ? getTenantCreditBalance(memberships[0].tenantId).catch(() => 0) : Promise.resolve(null),
    profilePromise,
  ]);

  const rosterByTenant: Record<string, TenantMemberRow[]> = Object.fromEntries(rosterEntries);
  const summaryByTenant: Record<string, TenantSummaryStats> = Object.fromEntries(summaryEntries);

  let teacherStatsByTenant: Record<string, TeacherStats[]> = {};
  try {
    const entries = await Promise.all(
      rosterTenantIds.map(async (tid) => {
        const roster = rosterByTenant[tid] ?? [];
        return [tid, await getTeacherStatsForTenant({ tenantId: tid, roster })] as const;
      }),
    );
    teacherStatsByTenant = Object.fromEntries(entries);
  } catch {
    teacherStatsByTenant = {};
  }

  const userDisplayName = formatDisplayNameFromProfile(profile);

  const sp = searchParams ? await searchParams : {};
  const panelRaw = sp.panel;
  const panelParam = Array.isArray(panelRaw) ? panelRaw[0] : panelRaw;
  const tenantRaw = sp.tenant;
  const tenantParam = Array.isArray(tenantRaw) ? tenantRaw[0] : tenantRaw;
  const wantsClassesPanel =
    typeof panelParam === "string" && panelParam.toLowerCase().trim() === "classes";
  const wantsTimetablePanel =
    typeof panelParam === "string" && panelParam.toLowerCase().trim() === "timetable";
  const bootClassesTenantId =
    typeof tenantParam === "string" && isUuid(tenantParam.trim()) ? tenantParam.trim() : null;
  const bootOpenClassesPanel = wantsClassesPanel && bootClassesTenantId ? bootClassesTenantId : null;
  const bootOpenTimetablePanel = wantsTimetablePanel && bootClassesTenantId ? bootClassesTenantId : null;
  const bootFocusTenant =
    bootClassesTenantId && !wantsClassesPanel && !wantsTimetablePanel ? bootClassesTenantId : null;

  const stripePaymentsEnabled = isCardPaymentsEnabled();

  return (
    <DashboardClientView
      email={session.email}
      userDisplayName={userDisplayName}
      loadError={loadError}
      memberships={memberships}
      rosterByTenant={rosterByTenant}
      summaryByTenant={summaryByTenant}
      teacherStatsByTenant={teacherStatsByTenant}
      ownerReportCredits={ownerReportCredits}
      reportCreditBalance={reportCreditBalance}
      firstOwnerTenantId={firstOwnerTenantId}
      bootOpenClassesPanel={bootOpenClassesPanel}
      bootOpenTimetablePanel={bootOpenTimetablePanel}
      bootFocusTenant={bootFocusTenant}
      stripePaymentsEnabled={stripePaymentsEnabled}
    />
  );
}
