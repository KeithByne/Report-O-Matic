import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { canAccessClass } from "@/lib/auth/classAccess";
import { verifySession } from "@/lib/auth/session";
import { ClassWorkspace } from "@/components/reports/ClassWorkspace";
import { ReportCreditsFloatingBanner } from "@/components/credits/ReportCreditsFloatingBanner";
import { ReportsFlowHeader } from "@/components/layout/ReportsFlowHeader";
import { enrichClassWithAssignedTeacherDisplay, getClassInTenant } from "@/lib/data/classesDb";
import { getRoleForTenant, getTenantName } from "@/lib/data/memberships";
import { getTenantCreditBalance } from "@/lib/data/credits";
import { listReportSummariesForStudentIds } from "@/lib/data/reportsDb";
import { listStudents } from "@/lib/data/students";
import { formatDisplayNameFromProfile, getProfileForEmail } from "@/lib/data/userProfile";

function isUuid(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
}

export default async function ClassReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string; classId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { tenantId, classId } = await params;
  const sp = searchParams ? await searchParams : {};
  const rawPanel = sp.panel;
  const panelParam = Array.isArray(rawPanel) ? rawPanel[0] : rawPanel;
  const normalizedPanel = typeof panelParam === "string" ? panelParam.toLowerCase().trim() : "";
  const rawStudent = sp.student;
  const studentParam = Array.isArray(rawStudent) ? rawStudent[0] : rawStudent;
  const studentIdFromUrl =
    typeof studentParam === "string" && isUuid(studentParam.trim()) ? studentParam.trim() : null;
  /** `panel=students` or `student=` opens pupils; `overview` or omitted = class overview (no section expanded). */
  const initialOpenPanel =
    normalizedPanel === "students" || studentIdFromUrl ? ("students" as const) : undefined;
  if (!isUuid(tenantId) || !isUuid(classId)) redirect("/reports");

  const token = (await cookies()).get("rom_session")?.value || "";
  const session = token ? verifySession(token) : null;
  if (!session) redirect("/landing.html");

  const [role, cls, tenantName, creditBalance, profile] = await Promise.all([
    getRoleForTenant(session.email, tenantId),
    getClassInTenant(tenantId, classId),
    getTenantName(tenantId),
    getTenantCreditBalance(tenantId).catch(() => 0),
    getProfileForEmail(session.email).catch(() => null),
  ]);
  if (!role) redirect("/reports");
  if (!cls) redirect(`/reports/${tenantId}`);
  if (!canAccessClass({ role, viewerEmail: session.email, klass: cls })) {
    redirect(`/reports/${tenantId}`);
  }

  const [detail, students] = await Promise.all([
    enrichClassWithAssignedTeacherDisplay(tenantId, cls),
    listStudents(tenantId, classId),
  ]);
  const reports = await listReportSummariesForStudentIds(
    tenantId,
    students.map((s) => s.id),
  );

  const schoolName = tenantName || "School";
  const userDisplayName = formatDisplayNameFromProfile(profile);

  return (
    <div className="min-h-screen bg-emerald-50/80 text-zinc-950">
      <ReportsFlowHeader
        mode="class"
        title={schoolName}
        tenantId={tenantId}
        classId={classId}
        showAllSchoolsLink={false}
        userDisplayName={userDisplayName}
        viewerRole={role}
      />
      <main className="mx-auto max-w-4xl px-5 py-8">
        <ClassWorkspace
          tenantId={tenantId}
          classId={classId}
          schoolName={schoolName}
          className={cls.name}
          viewerRole={role}
          initialOpenPanel={initialOpenPanel}
          initialFocusStudentId={studentIdFromUrl}
          creditBalance={creditBalance}
          initialClass={detail}
          initialStudents={students}
          initialReports={reports}
        />
      </main>
      <ReportCreditsFloatingBanner
        creditBalance={creditBalance}
        billingTenantId={tenantId}
        viewerRole={role}
      />
    </div>
  );
}
