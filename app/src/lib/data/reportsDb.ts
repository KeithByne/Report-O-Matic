import type { ReportInputs } from "@/lib/reportInputs";
import { parseReportInputs } from "@/lib/reportInputs";
import type { ReportLanguageCode } from "@/lib/i18n/reportLanguages";
import { isReportLanguageCode } from "@/lib/i18n/reportLanguages";
import { getServiceSupabase } from "@/lib/supabase/service";

function formatErr(e: { message: string; details?: string | null; hint?: string | null }): string {
  const parts = [e.message, e.details, e.hint].filter((x): x is string => Boolean(x && String(x).trim()));
  return parts.join(" — ") || "Database error.";
}

export type ReportRow = {
  id: string;
  tenant_id: string;
  student_id: string;
  author_email: string;
  title: string | null;
  body: string;
  body_teacher_preview: string;
  teacher_preview_language: ReportLanguageCode;
  status: "draft" | "final";
  output_language: ReportLanguageCode;
  inputs: ReportInputs;
  created_at: string;
  updated_at: string;
};

const reportSelect =
  "id, tenant_id, student_id, author_email, title, body, body_teacher_preview, teacher_preview_language, status, output_language, inputs, created_at, updated_at";

function rowFromDb(data: Record<string, unknown>): ReportRow {
  const outLang = isReportLanguageCode(String(data.output_language)) ? (data.output_language as ReportLanguageCode) : "en";
  const teacherLang = isReportLanguageCode(String(data.teacher_preview_language))
    ? (data.teacher_preview_language as ReportLanguageCode)
    : "en";
  return {
    id: data.id as string,
    tenant_id: data.tenant_id as string,
    student_id: data.student_id as string,
    author_email: data.author_email as string,
    title: (data.title as string | null) ?? null,
    body: (data.body as string) ?? "",
    body_teacher_preview: typeof data.body_teacher_preview === "string" ? data.body_teacher_preview : "",
    teacher_preview_language: teacherLang,
    status: data.status as "draft" | "final",
    output_language: outLang,
    inputs: parseReportInputs(data.inputs),
    created_at: data.created_at as string,
    updated_at: data.updated_at as string,
  };
}

export async function listReportsForTenant(tenantId: string, studentId?: string): Promise<ReportRow[]> {
  const supabase = getServiceSupabase();
  if (!supabase) return [];
  let q = supabase.from("reports").select(reportSelect)
    .eq("tenant_id", tenantId)
    .order("updated_at", { ascending: false });
  if (studentId) q = q.eq("student_id", studentId);
  const { data, error } = await q;
  if (error) throw new Error(formatErr(error));
  return (data ?? []).map((r) => rowFromDb(r as Record<string, unknown>));
}

/** Slim report rows for dashboard teacher stats — no comment bodies. */
export async function listReportStatsForTenant(
  tenantId: string,
): Promise<{ student_id: string; author_email: string; report_period: string | null; has_body: boolean }[]> {
  const supabase = getServiceSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("reports")
    .select("student_id, author_email, report_period:inputs->report_period")
    .eq("tenant_id", tenantId)
    .neq("body", "");
  if (error) throw new Error(formatErr(error));
  return (data ?? []).map((r) => {
    const raw = (r as { report_period?: unknown }).report_period;
    const period = typeof raw === "string" ? raw.replace(/^"|"$/g, "") : "";
    return {
      student_id: String((r as { student_id?: unknown }).student_id ?? ""),
      author_email: String((r as { author_email?: unknown }).author_email ?? ""),
      report_period: period === "first" || period === "second" || period === "third" ? period : null,
      has_body: true,
    };
  });
}

export type ReportListRow = {
  id: string;
  student_id: string;
  title: string | null;
  status: "draft" | "final";
  inputs: ReportInputs;
  updated_at: string;
};

const reportListSelect = "id, student_id, title, status, inputs, updated_at";

function listRowFromDb(data: Record<string, unknown>): ReportListRow {
  return {
    id: data.id as string,
    student_id: data.student_id as string,
    title: (data.title as string | null) ?? null,
    status: data.status as "draft" | "final",
    inputs: parseReportInputs(data.inputs),
    updated_at: data.updated_at as string,
  };
}

/** Class list rows: term and status only, without report comment text. */
export async function listReportSummariesForStudentIds(
  tenantId: string,
  studentIds: string[],
): Promise<ReportListRow[]> {
  const ids = [...new Set(studentIds.map((id) => id.trim()).filter(Boolean))];
  if (ids.length === 0) return [];
  const supabase = getServiceSupabase();
  if (!supabase) return [];

  const out: ReportListRow[] = [];
  const chunkSize = 80;
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize);
    const { data, error } = await supabase
      .from("reports")
      .select(reportListSelect)
      .eq("tenant_id", tenantId)
      .in("student_id", chunk)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(formatErr(error));
    for (const r of data ?? []) out.push(listRowFromDb(r as Record<string, unknown>));
  }
  return out;
}

/** List reports for many students (chunked). Used by class pages to avoid loading the whole school. */
export async function listReportsForStudentIds(tenantId: string, studentIds: string[]): Promise<ReportRow[]> {
  const ids = [...new Set(studentIds.map((id) => id.trim()).filter(Boolean))];
  if (ids.length === 0) return [];
  const supabase = getServiceSupabase();
  if (!supabase) return [];

  const out: ReportRow[] = [];
  const chunkSize = 80;
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize);
    const { data, error } = await supabase
      .from("reports")
      .select(reportSelect)
      .eq("tenant_id", tenantId)
      .in("student_id", chunk)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(formatErr(error));
    for (const r of data ?? []) out.push(rowFromDb(r as Record<string, unknown>));
  }
  return out;
}

export async function getReport(tenantId: string, reportId: string): Promise<ReportRow | null> {
  const supabase = getServiceSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("reports")
    .select(reportSelect)
    .eq("tenant_id", tenantId)
    .eq("id", reportId)
    .maybeSingle();
  if (error) throw new Error(formatErr(error));
  return data ? rowFromDb(data as Record<string, unknown>) : null;
}

export async function insertReport(opts: {
  tenantId: string;
  studentId: string;
  authorEmail: string;
  title: string | null;
  body: string;
  outputLanguage: ReportLanguageCode;
  inputs: ReportInputs;
}): Promise<ReportRow> {
  const supabase = getServiceSupabase();
  if (!supabase) throw new Error("Database not configured.");
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("reports")
    .insert({
      tenant_id: opts.tenantId,
      student_id: opts.studentId,
      author_email: opts.authorEmail.trim().toLowerCase(),
      title: opts.title?.trim() || null,
      body: opts.body,
      status: "draft",
      output_language: opts.outputLanguage,
      inputs: opts.inputs as unknown as Record<string, unknown>,
      updated_at: now,
    })
    .select(reportSelect)
    .single();
  if (error) throw new Error(formatErr(error));
  return rowFromDb(data as Record<string, unknown>);
}

export async function deleteReport(tenantId: string, reportId: string): Promise<void> {
  const supabase = getServiceSupabase();
  if (!supabase) throw new Error("Database not configured.");
  const { error } = await supabase.from("reports").delete().eq("tenant_id", tenantId).eq("id", reportId);
  if (error) throw new Error(formatErr(error));
}

export async function updateReport(
  tenantId: string,
  reportId: string,
  patch: {
    title?: string | null;
    body?: string;
    body_teacher_preview?: string;
    teacher_preview_language?: ReportLanguageCode;
    status?: "draft" | "final";
    output_language?: ReportLanguageCode;
    inputs?: ReportInputs;
  },
): Promise<ReportRow> {
  const supabase = getServiceSupabase();
  if (!supabase) throw new Error("Database not configured.");
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.body !== undefined) row.body = patch.body;
  if (patch.body_teacher_preview !== undefined) row.body_teacher_preview = patch.body_teacher_preview;
  if (patch.teacher_preview_language !== undefined) row.teacher_preview_language = patch.teacher_preview_language;
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.output_language !== undefined) row.output_language = patch.output_language;
  if (patch.inputs !== undefined) row.inputs = patch.inputs as unknown as Record<string, unknown>;
  const { data, error } = await supabase
    .from("reports")
    .update(row)
    .eq("tenant_id", tenantId)
    .eq("id", reportId)
    .select(reportSelect)
    .single();
  if (error) throw new Error(formatErr(error));
  return rowFromDb(data as Record<string, unknown>);
}

/**
 * When class `default_output_language` is saved: set every pupil report’s parent/PDF `output_language`
 * to that default (also used to heal stale rows when the class default already matched but reports did not).
 * If `teacher_preview_language` matched the **previous** class default, move it to the new language too
 * (custom preview languages are left unchanged). If there is no valid previous default, only null/matching
 * updates run for preview language.
 */
export async function syncReportsLanguagesAfterClassOutputDefaultChange(
  tenantId: string,
  classId: string,
  newClassOutputLanguage: ReportLanguageCode,
  previousClassOutputLanguage: ReportLanguageCode | null | undefined,
): Promise<void> {
  const supabase = getServiceSupabase();
  if (!supabase) throw new Error("Database not configured.");
  const { data: studs, error: sErr } = await supabase
    .from("students")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("class_id", classId);
  if (sErr) throw new Error(formatErr(sErr));
  const ids = (studs ?? []).map((r) => r.id as string);
  if (ids.length === 0) return;
  const now = new Date().toISOString();
  const chunkSize = 400;
  for (let i = 0; i < ids.length; i += chunkSize) {
    const slice = ids.slice(i, i + chunkSize);
    const { error: outErr } = await supabase
      .from("reports")
      .update({ output_language: newClassOutputLanguage, updated_at: now })
      .eq("tenant_id", tenantId)
      .in("student_id", slice);
    if (outErr) throw new Error(formatErr(outErr));
    const prev =
      previousClassOutputLanguage != null && isReportLanguageCode(previousClassOutputLanguage)
        ? previousClassOutputLanguage
        : null;
    if (prev != null) {
      const { error: prevErr } = await supabase
        .from("reports")
        .update({ teacher_preview_language: newClassOutputLanguage, updated_at: now })
        .eq("tenant_id", tenantId)
        .in("student_id", slice)
        .eq("teacher_preview_language", prev);
      if (prevErr) throw new Error(formatErr(prevErr));
    }
    const { error: nullPrevErr } = await supabase
      .from("reports")
      .update({ teacher_preview_language: newClassOutputLanguage, updated_at: now })
      .eq("tenant_id", tenantId)
      .in("student_id", slice)
      .is("teacher_preview_language", null);
    if (nullPrevErr) throw new Error(formatErr(nullPrevErr));
  }
}
