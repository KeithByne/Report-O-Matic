import { getServiceSupabase } from "@/lib/supabase/service";
import { listClasses } from "@/lib/data/classesDb";
import { listReportStatsForTenant } from "@/lib/data/reportsDb";
import type { TenantMemberRow } from "@/lib/data/memberships";
import { listStudentEventCountsByActor } from "@/lib/data/studentEvents";

function formatErr(e: { message: string; details?: string | null; hint?: string | null }): string {
  const parts = [e.message, e.details, e.hint].filter((x): x is string => Boolean(x && String(x).trim()));
  return parts.join(" — ") || "Database error.";
}

export type TenantSummaryStats = {
  teachers: number;
  classes: number;
  students: number;
  reportsRendered: number;
};

export async function getTenantSummaryStats(tenantId: string): Promise<TenantSummaryStats> {
  // Uses service role. If DB isn't configured, return zeros.
  const supabase = getServiceSupabase();
  if (!supabase) return { teachers: 0, classes: 0, students: 0, reportsRendered: 0 };

  const [members, classes, students, reports] = await Promise.all([
    supabase
      .from("memberships")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("role", "teacher"),
    supabase.from("classes").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId),
    supabase.from("students").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId),
    supabase
      .from("reports")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .neq("body", ""),
  ]);

  if (members.error) throw new Error(formatErr(members.error));
  if (classes.error) throw new Error(formatErr(classes.error));
  if (students.error) throw new Error(formatErr(students.error));
  if (reports.error) throw new Error(formatErr(reports.error));

  return {
    teachers: members.count ?? 0,
    classes: classes.count ?? 0,
    students: students.count ?? 0,
    reportsRendered: reports.count ?? 0,
  };
}

export type TeacherStats = {
  email: string;
  classes: number;
  students: number;
  reportsByTerm: { first: number; second: number; third: number };
  studentEvents: { added: number; deleted: number; moved: number };
};

export async function getTeacherStatsForTenant(opts: {
  tenantId: string;
  roster: TenantMemberRow[];
}): Promise<TeacherStats[]> {
  const teacherEmails = opts.roster
    .filter((m) => m.role === "teacher")
    .map((m) => m.user_email.trim().toLowerCase())
    .filter(Boolean);

  if (teacherEmails.length === 0) return [];

  const supabase = getServiceSupabase();
  const [classes, studentRows, reportsAll, eventCounts] = await Promise.all([
    listClasses(opts.tenantId),
    supabase
      ? supabase
          .from("students")
          .select("id, class_id")
          .eq("tenant_id", opts.tenantId)
          .is("enrollment_ended_at", null)
      : Promise.resolve({ data: [], error: null }),
    listReportStatsForTenant(opts.tenantId),
    listStudentEventCountsByActor({ tenantId: opts.tenantId, actorEmails: teacherEmails }),
  ]);
  if (studentRows.error) throw new Error(formatErr(studentRows.error));

  const classesByTeacher = new Map<string, string[]>();
  for (const c of classes) {
    const em = (c.assigned_teacher_email || "").trim().toLowerCase();
    if (!em) continue;
    if (!classesByTeacher.has(em)) classesByTeacher.set(em, []);
    classesByTeacher.get(em)!.push(c.id);
  }

  const studentsByClass = new Map<string, number>();
  const classIdByStudent = new Map<string, string>();
  for (const row of (studentRows.data ?? []) as { id: string; class_id: string }[]) {
    classIdByStudent.set(row.id, row.class_id);
    studentsByClass.set(row.class_id, (studentsByClass.get(row.class_id) ?? 0) + 1);
  }
  const assignedTeacherByClass = new Map(
    classes
      .map((c) => [c.id, (c.assigned_teacher_email || "").trim().toLowerCase()] as const)
      .filter(([, em]) => Boolean(em)),
  );
  const reportsByTeacher: Record<string, { first: number; second: number; third: number }> = {};
  for (const em of teacherEmails) reportsByTeacher[em] = { first: 0, second: 0, third: 0 };
  for (const r of reportsAll) {
    // "rendered" = has non-empty body
    if (!r.has_body) continue;

    // Prefer `author_email` attribution. If that isn't a teacher (e.g. owner created the report),
    // fall back to the assigned teacher for the student's class.
    const author = r.author_email.trim().toLowerCase();
    let em = reportsByTeacher[author] ? author : "";
    if (!em) {
      const classId = classIdByStudent.get(r.student_id);
      const assigned = classId ? assignedTeacherByClass.get(classId) : "";
      if (assigned && reportsByTeacher[assigned]) em = assigned;
    }
    if (!em) continue;
    const term = r.report_period;
    if (term === "first" || term === "second" || term === "third") reportsByTeacher[em][term] += 1;
  }

  return teacherEmails.map((email) => {
    const classIds = classesByTeacher.get(email) ?? [];
    const studentCount = classIds.reduce((sum, cid) => sum + (studentsByClass.get(cid) ?? 0), 0);
    return {
      email,
      classes: classIds.length,
      students: studentCount,
      reportsByTerm: reportsByTeacher[email] ?? { first: 0, second: 0, third: 0 },
      studentEvents: eventCounts[email] ?? { added: 0, deleted: 0, moved: 0 },
    };
  });
}

