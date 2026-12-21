"use client";

import { ArrowLeft, Loader2, Search, Trash2, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PlacePupilChoiceDialog, type PlacePupilChoice } from "@/components/dashboard/PlacePupilChoiceDialog";
import { useUiLanguage } from "@/components/i18n/UiLanguageProvider";
import { ICON_INLINE } from "@/components/ui/iconSizes";
import type { SchoolStudentWithClasses } from "@/lib/data/schoolStudents";

type StatusFilter = "all" | "active" | "inactive";

type Props = {
  tenantId: string;
  /** School name for the “You are viewing” banner (full Pupils card). */
  schoolName?: string;
  /** Close Pupils and return to the school control panel menu. */
  onBackToControlPanel?: () => void;
  onRosterChanged?: () => void;
  /** When set, Place enrolls into this class only (class workspace). */
  placeIntoClassId?: string;
  placeIntoClassName?: string;
  /** Hide pupils already enrolled in placeIntoClassId. */
  excludeClassId?: string;
  /** Called after a successful place into placeIntoClassId. */
  onPlacedIntoClass?: (studentId: string | null) => void;
  compact?: boolean;
};

function sortByDisplayName(a: SchoolStudentWithClasses, b: SchoolStudentWithClasses) {
  return a.display_name.localeCompare(b.display_name, undefined, { sensitivity: "base" });
}

export function DashboardPupilsPanel({
  tenantId,
  schoolName,
  onBackToControlPanel,
  onRosterChanged,
  placeIntoClassId,
  placeIntoClassName,
  excludeClassId,
  onPlacedIntoClass,
  compact = false,
}: Props) {
  const { t } = useUiLanguage();
  const base = `/api/tenants/${encodeURIComponent(tenantId)}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<SchoolStudentWithClasses[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editFirst, setEditFirst] = useState("");
  const [editLast, setEditLast] = useState("");
  const [editGender, setEditGender] = useState("");
  const [relocateClassId, setRelocateClassId] = useState("");
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [placeChoice, setPlaceChoice] = useState<(PlacePupilChoice & { modeTarget: "class" | "dashboard" }) | null>(
    null,
  );

  const classScoped = Boolean(placeIntoClassId);

  useEffect(() => {
    if (classScoped) return;
    void (async () => {
      try {
        const res = await fetch(`${base}/classes`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return;
        const list = (data.classes ?? []) as { id: string; name: string }[];
        setClasses(list.map((c) => ({ id: c.id, name: c.name })));
      } catch {
        setClasses([]);
      }
    })();
  }, [base, classScoped]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch(`${base}/school-students?status=all`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || t("common.failed"));
      setRows((data.students ?? []) as SchoolStudentWithClasses[]);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : t("common.failed"));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [base, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const exclude = excludeClassId?.trim() || placeIntoClassId?.trim() || "";
    return rows
      .filter((row) => {
        if (statusFilter !== "all" && row.status !== statusFilter) return false;
        if (exclude && row.class_ids.includes(exclude)) return false;
        if (!q) return true;
        const hay =
          `${row.display_name} ${row.first_name} ${row.last_name} ${row.class_names.join(" ")} ${row.last_class_name ?? ""}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 80);
  }, [rows, query, statusFilter, excludeClassId, placeIntoClassId]);

  /** Counts for filter chips — full roster allocation (not search-filtered). */
  const statusCounts = useMemo(() => {
    const exclude = excludeClassId?.trim() || placeIntoClassId?.trim() || "";
    let all = 0;
    let active = 0;
    let inactive = 0;
    for (const row of rows) {
      if (exclude && row.class_ids.includes(exclude)) continue;
      all += 1;
      if (row.status === "active") active += 1;
      else if (row.status === "inactive") inactive += 1;
    }
    return { all, active, inactive };
  }, [rows, excludeClassId, placeIntoClassId]);

  const selected = useMemo(
    () => (selectedId ? rows.find((r) => r.id === selectedId) ?? null : null),
    [rows, selectedId],
  );

  useEffect(() => {
    if (!selectedId) return;
    if (!visible.some((r) => r.id === selectedId)) {
      setSelectedId(null);
    }
  }, [visible, selectedId]);

  useEffect(() => {
    if (!selected) {
      setEditFirst("");
      setEditLast("");
      setEditGender("");
      setRelocateClassId("");
      return;
    }
    setEditFirst(selected.first_name);
    setEditLast(selected.last_name);
    setEditGender(selected.gender ?? "");
    setRelocateClassId("");
  }, [selected]);

  function selectRow(row: SchoolStudentWithClasses) {
    setSelectedId((cur) => (cur === row.id ? null : row.id));
    setErr(null);
  }

  async function addToRoster(e: React.FormEvent) {
    e.preventDefault();
    setBusy("add");
    setErr(null);
    try {
      const res = await fetch(`${base}/school-students`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          gender: gender || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || t("common.failed"));
      setFirstName("");
      setLastName("");
      setGender("");
      const created = data.student as SchoolStudentWithClasses | undefined;
      if (created?.id) {
        const row: SchoolStudentWithClasses = {
          ...created,
          class_names: created.class_names ?? [],
          class_ids: created.class_ids ?? [],
          enrollment_ids: created.enrollment_ids ?? [],
          last_class_name: created.last_class_name ?? null,
          last_class_id: created.last_class_id ?? null,
          status: created.status ?? "inactive",
        };
        setRows((prev) => [...prev.filter((r) => r.id !== row.id), row].sort(sortByDisplayName));
        setQuery(created.display_name);
        // Unplaced pupils land on Inactive until assigned to a class.
        setStatusFilter("inactive");
        setSelectedId(created.id);
      }
      onRosterChanged?.();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : t("common.failed"));
    } finally {
      setBusy(null);
    }
  }

  async function saveSelectedName(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setBusy("edit");
    setErr(null);
    try {
      const res = await fetch(`${base}/school-students/${encodeURIComponent(selected.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          first_name: editFirst.trim(),
          last_name: editLast.trim(),
          gender: editGender || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || t("common.failed"));
      const updated = data.student as
        | { id: string; first_name: string; last_name: string; display_name: string; gender: string | null }
        | undefined;
      if (updated?.id) {
        setRows((prev) =>
          [...prev]
            .map((r) =>
              r.id === updated.id
                ? {
                    ...r,
                    first_name: updated.first_name,
                    last_name: updated.last_name,
                    display_name: updated.display_name,
                    gender: (updated.gender as SchoolStudentWithClasses["gender"]) ?? null,
                  }
                : r,
            )
            .sort(sortByDisplayName),
        );
      }
      onRosterChanged?.();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : t("common.failed"));
    } finally {
      setBusy(null);
    }
  }

  async function removeFromActive(id: string, name: string) {
    if (!confirm(t("dash.activeStudentsConfirmRemove", { name }))) return;
    setBusy("remove");
    setErr(null);
    try {
      const res = await fetch(`${base}/school-students/${encodeURIComponent(id)}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || t("common.failed"));
      setSelectedId(null);
      setRows((prev) =>
        prev.map((r) =>
          r.id === id
            ? {
                ...r,
                status: "inactive" as const,
                inactivated_at: new Date().toISOString(),
                class_ids: [],
                class_names: [],
                enrollment_ids: [],
                last_class_name: r.class_names[0] ?? r.last_class_name,
                last_class_id: r.class_ids[0] ?? r.last_class_id,
              }
            : r,
        ),
      );
      setStatusFilter("inactive");
      onRosterChanged?.();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : t("common.failed"));
    } finally {
      setBusy(null);
    }
  }

  async function erasePermanently(id: string, name: string) {
    if (!confirm(t("dash.inactiveStudentsConfirmErase", { name }))) return;
    setBusy("erase");
    setErr(null);
    try {
      const res = await fetch(
        `${base}/school-students/${encodeURIComponent(id)}?erase=1`,
        { method: "DELETE" },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || t("common.failed"));
      setSelectedId(null);
      setRows((prev) => prev.filter((r) => r.id !== id));
      onRosterChanged?.();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : t("common.failed"));
    } finally {
      setBusy(null);
    }
  }

  function requestPlace() {
    if (!selected) return;
    const classId = (classScoped ? placeIntoClassId : relocateClassId)?.trim() || "";
    if (!classId) return;
    const alreadyElsewhere = selected.class_ids.some((id) => id && id !== classId);
    if (alreadyElsewhere) {
      setPlaceChoice({
        displayName: selected.display_name,
        targetClassName: classScoped
          ? placeIntoClassName?.trim() || "—"
          : classes.find((c) => c.id === classId)?.name ?? "—",
        currentClassNames: selected.class_names,
        modeTarget: classScoped ? "class" : "dashboard",
      });
      return;
    }
    void placeSelected("add");
  }

  async function placeSelected(mode: "add" | "move") {
    if (!selected) return;
    const classId = (classScoped ? placeIntoClassId : relocateClassId)?.trim() || "";
    if (!classId) return;
    setPlaceChoice(null);
    setBusy("place");
    setErr(null);
    try {
      if (classScoped && placeIntoClassId) {
        const studentId = selected.enrollment_ids[0]?.trim() || "";
        const res = await fetch(`${base}/students/import`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            class_id: placeIntoClassId,
            mode,
            ...(studentId
              ? { student_id: studentId }
              : { school_student_id: selected.id }),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || t("common.failed"));
        const placedId = typeof data.student?.id === "string" ? data.student.id : null;
        const placedName = placeIntoClassName?.trim() || "—";
        setSelectedId(null);
        // Placed into this class — drop from the placeable list (exclude filter).
        setRows((prev) =>
          prev.map((r) =>
            r.id === selected.id
              ? {
                  ...r,
                  status: "active" as const,
                  inactivated_at: null,
                  class_ids:
                    mode === "move"
                      ? [placeIntoClassId]
                      : [...new Set([...r.class_ids, placeIntoClassId])],
                  class_names:
                    mode === "move"
                      ? [placedName]
                      : r.class_names.includes(placedName)
                        ? r.class_names
                        : [...r.class_names, placedName],
                  enrollment_ids:
                    mode === "move"
                      ? placedId
                        ? [placedId]
                        : r.enrollment_ids
                      : placedId
                        ? [...new Set([...r.enrollment_ids, placedId])]
                        : r.enrollment_ids,
                }
              : r,
          ),
        );
        onRosterChanged?.();
        onPlacedIntoClass?.(placedId);
        return;
      }

      const sourceEnrollmentId = selected.enrollment_ids[0]?.trim() || "";
      const res =
        mode === "move" && sourceEnrollmentId
          ? await fetch(`${base}/students/${encodeURIComponent(sourceEnrollmentId)}`, {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ class_id: classId, mode: "move" }),
            })
          : await fetch(`${base}/school-students/${encodeURIComponent(selected.id)}/enrollments`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ class_id: classId }),
            });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || t("common.failed"));
      const className = classes.find((c) => c.id === classId)?.name ?? "—";
      const enrollmentId =
        typeof data.student?.id === "string"
          ? data.student.id
          : typeof data.enrollment?.id === "string"
            ? data.enrollment.id
            : typeof data.enrollment_id === "string"
              ? data.enrollment_id
              : null;
      setRelocateClassId("");
      // Placing into a class reactivates Inactive students — show them on Active.
      setStatusFilter("active");
      setRows((prev) =>
        prev.map((r) =>
          r.id === selected.id
            ? {
                ...r,
                status: "active" as const,
                inactivated_at: null,
                class_ids:
                  mode === "move"
                    ? [...new Set([classId, ...r.class_ids.slice(1)])]
                    : [...new Set([...r.class_ids, classId])],
                class_names:
                  mode === "move"
                    ? [className, ...r.class_names.slice(1)].filter((n, i, all) => n && all.indexOf(n) === i)
                    : r.class_names.includes(className)
                      ? r.class_names
                      : [...r.class_names, className],
                enrollment_ids:
                  mode === "move"
                    ? enrollmentId
                      ? [enrollmentId, ...r.enrollment_ids.slice(1)]
                      : r.enrollment_ids
                    : enrollmentId
                      ? [...new Set([...r.enrollment_ids, enrollmentId])]
                      : r.enrollment_ids,
              }
            : r,
        ),
      );
      onRosterChanged?.();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : t("common.failed"));
    } finally {
      setBusy(null);
    }
  }

  const filterChip = (id: StatusFilter, label: string, count: number) => {
    const active = statusFilter === id;
    return (
      <button
        key={id}
        type="button"
        aria-pressed={active}
        onClick={() => setStatusFilter(id)}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
          active
            ? "border-emerald-600 bg-emerald-100 text-emerald-950"
            : "border-emerald-200 bg-white text-zinc-700 hover:bg-emerald-50"
        }`}
      >
        <span>{label}</span>
        <span
          className={`tabular-nums ${active ? "text-emerald-900" : "text-zinc-500"}`}
          aria-label={String(count)}
        >
          {count}
        </span>
      </button>
    );
  };

  const selectedActive = selected?.status === "active";
  const selectedInactive = selected?.status === "inactive";

  return (
    <section
      id={compact ? undefined : "dash-workspace-panel-pupils"}
      className={
        compact
          ? "rounded-xl border border-emerald-100 bg-white p-4"
          : "rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm"
      }
      aria-labelledby="dash-pupils-title"
    >
      {!compact && schoolName ? (
        <p className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-sm font-medium text-emerald-950">
          {t("dash.ownerViewingSchool", { name: schoolName })}
        </p>
      ) : null}
      <h2 id="dash-pupils-title" className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
        <Users className={ICON_INLINE} aria-hidden />
        {classScoped ? t("class.studentsActionPlace") : t("dash.panelPupils")}
      </h2>
      {!compact && onBackToControlPanel ? (
        <button
          type="button"
          onClick={onBackToControlPanel}
          className="mt-2 inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-emerald-50/80"
        >
          <ArrowLeft className={ICON_INLINE} aria-hidden />
          {t("profile.backToDashboard")}
        </button>
      ) : null}
      <p className="mt-1 text-sm text-zinc-600">
        {classScoped
          ? t("class.placePupilHint", { className: placeIntoClassName?.trim() || "—" })
          : t("dash.pupilsHint")}
      </p>

      {err ? (
        <p className="mt-3 text-sm text-red-800" role="alert">
          {err}
        </p>
      ) : null}

      <div className="mt-4 space-y-3 rounded-xl border border-emerald-100 bg-emerald-50/40 p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          {filterChip("all", t("dash.pupilsFilterAll"), statusCounts.all)}
          {filterChip("active", t("dash.findStudentStatusActive"), statusCounts.active)}
          {filterChip("inactive", t("dash.findStudentStatusInactive"), statusCounts.inactive)}
        </div>

        <label className="block min-w-0 text-sm">
          <span className="mb-1 block text-zinc-600">{t("dash.findStudentSearchLabel")}</span>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden
            />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="block w-full rounded-lg border border-emerald-200 bg-white py-2 pl-9 pr-3 text-sm"
              placeholder={t("dash.findStudentSearchPlaceholder")}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        </label>

        {!classScoped ? (
          <form
            onSubmit={addToRoster}
            className="grid gap-3 border-t border-emerald-100 pt-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            <label className="block text-sm">
              <span className="mb-1 block text-zinc-600">{t("class.firstName")}</span>
              <input
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
                className="block w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-zinc-600">{t("class.lastName")}</span>
              <input
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                required
                className="block w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-zinc-600">{t("class.genderOptional")}</span>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="block w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">—</option>
                <option value="male">{t("class.genderMale")}</option>
                <option value="female">{t("class.genderFemale")}</option>
                <option value="non_binary">{t("class.genderNonBinaryOpt")}</option>
              </select>
            </label>
            <div className="flex items-end sm:col-span-2">
              <button
                type="submit"
                disabled={busy !== null}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-50"
              >
                {busy === "add" ? (
                  <Loader2 className={`${ICON_INLINE} animate-spin`} aria-hidden />
                ) : (
                  <UserPlus className={ICON_INLINE} aria-hidden />
                )}
                {t("dash.activeStudentsAdd")}
              </button>
            </div>
          </form>
        ) : null}

        {selected ? (
          <div className="space-y-3 border-t border-emerald-100 pt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {t("dash.pupilsSelectedLabel", { name: selected.display_name })}
            </p>

            {!classScoped ? (
              <form
                onSubmit={saveSelectedName}
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
              >
                <label className="block text-sm">
                  <span className="mb-1 block text-zinc-600">{t("class.firstName")}</span>
                  <input
                    value={editFirst}
                    onChange={(e) => setEditFirst(e.target.value)}
                    required
                    className="block w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-zinc-600">{t("class.lastName")}</span>
                  <input
                    value={editLast}
                    onChange={(e) => setEditLast(e.target.value)}
                    required
                    className="block w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-zinc-600">{t("class.genderOptional")}</span>
                  <select
                    value={editGender}
                    onChange={(e) => setEditGender(e.target.value)}
                    className="block w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">—</option>
                    <option value="male">{t("class.genderMale")}</option>
                    <option value="female">{t("class.genderFemale")}</option>
                    <option value="non_binary">{t("class.genderNonBinaryOpt")}</option>
                  </select>
                </label>
                <div className="flex items-end sm:col-span-2">
                  <button
                    type="submit"
                    disabled={busy !== null}
                    className="rounded-lg border border-emerald-300 bg-white px-4 py-2 text-sm font-semibold text-emerald-950 hover:bg-emerald-50 disabled:opacity-50"
                  >
                    {busy === "edit" ? (
                      <Loader2 className={`${ICON_INLINE} animate-spin`} aria-hidden />
                    ) : (
                      t("class.savePupilEdits")
                    )}
                  </button>
                </div>
              </form>
            ) : null}

            <div className="flex flex-wrap items-end gap-2">
              {classScoped && placeIntoClassId ? (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => requestPlace()}
                  className="rounded-lg border border-emerald-300 bg-emerald-800 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  {t("class.placePupilButton")}
                </button>
              ) : selectedActive || selectedInactive ? (
                <>
                  <label className="block min-w-[12rem] flex-1 text-sm">
                    <span className="mb-1 block text-zinc-600">{t("dash.pupilsPlaceClass")}</span>
                    <select
                      value={relocateClassId}
                      onChange={(e) => setRelocateClassId(e.target.value)}
                      className="block w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">{t("dash.pupilsPlaceClass")}</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    disabled={busy !== null || !relocateClassId}
                    onClick={() => requestPlace()}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-950 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    {t("dash.pupilsPlaceButton")}
                  </button>
                  {selectedActive ? (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void removeFromActive(selected.id, selected.display_name)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className={`${ICON_INLINE} h-3.5 w-3.5`} aria-hidden />
                      {t("dash.activeStudentsRemove")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void erasePermanently(selected.id, selected.display_name)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm font-semibold text-red-900 hover:bg-red-100 disabled:opacity-50"
                    >
                      <Trash2 className={`${ICON_INLINE} h-3.5 w-3.5`} aria-hidden />
                      {t("dash.inactiveStudentsErase")}
                    </button>
                  )}
                </>
              ) : null}
            </div>
          </div>
        ) : (
          <p className="border-t border-emerald-100 pt-3 text-xs text-zinc-500">
            {t("dash.pupilsSelectHint")}
          </p>
        )}
      </div>

      {loading ? (
        <p className="mt-6 flex items-center gap-2 text-sm text-zinc-500">
          <Loader2 className={`${ICON_INLINE} animate-spin`} aria-hidden />
          …
        </p>
      ) : visible.length === 0 ? (
        <p className="mt-6 text-sm text-zinc-500">
          {query.trim() ? t("dash.findStudentEmpty") : t("dash.pupilsEmptyFilter")}
        </p>
      ) : (
        <div className="mt-4 max-h-[min(70vh,42rem)] overflow-y-auto overscroll-y-contain rounded-xl border border-emerald-100">
          <ul className="divide-y divide-emerald-100" role="listbox" aria-label={t("dash.panelPupils")}>
            {visible.map((row) => {
              const isInactive = row.status === "inactive";
              const isSelected = selectedId === row.id;
              const classLine =
                row.class_names.length > 0
                  ? t("dash.findStudentClasses", { classes: row.class_names.join(", ") })
                  : isInactive && row.last_class_name
                    ? t("dash.findStudentLastClass", { className: row.last_class_name })
                    : isInactive
                      ? t("dash.findStudentNoLastClass")
                      : t("dash.activeStudentsNoClasses");
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => selectRow(row)}
                    className={`flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors ${
                      isSelected
                        ? "bg-emerald-50 ring-2 ring-inset ring-emerald-400/60"
                        : "hover:bg-emerald-50/50"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-zinc-900">{row.display_name}</p>
                      {isInactive ? (
                        <span className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-900">
                          {t("dash.findStudentStatusInactive")}
                        </span>
                      ) : (
                        <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-900">
                          {t("dash.findStudentStatusActive")}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-600">{classLine}</p>
                    {!classScoped && row.class_ids.length > 0 ? (
                      <div className="mt-1 flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {row.class_ids.map((classId, i) => (
                          <Link
                            key={`${row.id}-${classId}`}
                            href={`/reports/${encodeURIComponent(tenantId)}/classes/${encodeURIComponent(classId)}?panel=students`}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2 py-0.5 text-[11px] font-medium text-emerald-950 hover:bg-emerald-50"
                          >
                            {row.class_names[i] || t("dash.findStudentOpenClass")}
                          </Link>
                        ))}
                      </div>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {placeChoice ? (
        <PlacePupilChoiceDialog
          choice={placeChoice}
          busy={busy !== null}
          onCancel={() => setPlaceChoice(null)}
          onAdd={() => void placeSelected("add")}
          onMove={() => void placeSelected("move")}
        />
      ) : null}
    </section>
  );
}

/** @deprecated Prefer {@link DashboardPupilsPanel} */
export { DashboardPupilsPanel as DashboardFindStudentPanel };
