"use client";

import { ClipboardList, UserPlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { DashboardRosterTable } from "@/components/dashboard/DashboardRosterTable";
import { InviteTeamForm } from "@/components/dashboard/InviteTeamForm";
import { useUiLanguage } from "@/components/i18n/UiLanguageProvider";
import { ICON_INLINE } from "@/components/ui/iconSizes";
import type { RomRole, TenantMemberRow } from "@/lib/data/memberships";
import type { TeacherStats } from "@/lib/data/tenantDashboardStats";

type Props = {
  tenantId: string;
  schoolName: string;
  viewerRole: RomRole;
  viewerEmail: string;
  roster: TenantMemberRow[];
  teacherStats: TeacherStats[];
};

/** Overview → Team Roster: edit names/roles, add members, remove members (owner + department head). */
export function DashboardTeamRosterCard({
  tenantId,
  schoolName,
  viewerRole,
  viewerEmail,
  roster,
  teacherStats,
}: Props) {
  const { t } = useUiLanguage();
  const [addOpen, setAddOpen] = useState(false);
  const [liveRoster, setLiveRoster] = useState(roster);

  useEffect(() => {
    setLiveRoster(roster);
  }, [roster]);

  async function reloadRoster() {
    try {
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/members`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !Array.isArray(data.members)) return;
      setLiveRoster(data.members as TenantMemberRow[]);
    } catch {
      /* keep the last list */
    }
  }

  if (viewerRole !== "owner" && viewerRole !== "department_head") return null;

  return (
    <section
      id="dash-workspace-panel-team-roster"
      className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm"
      aria-labelledby="dash-team-roster-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="dash-team-roster-title"
            className="flex items-center gap-2 text-sm font-semibold text-zinc-900"
          >
            <ClipboardList className={ICON_INLINE} aria-hidden />
            {t("dash.teamRoster")}
          </h2>
          <p className="mt-1 text-sm text-zinc-600">{t("dash.teamRosterHint")}</p>
        </div>
        <button
          type="button"
          aria-expanded={addOpen}
          onClick={() => setAddOpen((o) => !o)}
          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
            addOpen
              ? "border-emerald-600 bg-emerald-100 text-emerald-950"
              : "border-emerald-700 bg-emerald-800 text-white hover:bg-emerald-900"
          }`}
        >
          {addOpen ? (
            <X className={ICON_INLINE} aria-hidden />
          ) : (
            <UserPlus className={ICON_INLINE} aria-hidden />
          )}
          {addOpen ? t("dash.teamRosterCloseAdd") : t("dash.teamRosterAddMember")}
        </button>
      </div>

      {addOpen ? (
        <div className="mt-4">
          <InviteTeamForm
            tenantId={tenantId}
            schoolName={schoolName}
            variant={viewerRole === "owner" ? "owner" : "department_head"}
            onAdded={() => void reloadRoster()}
          />
        </div>
      ) : null}

      <div className="mt-4 overflow-x-auto">
        {liveRoster.length > 0 ? (
          <DashboardRosterTable
            tenantId={tenantId}
            viewerRole={viewerRole}
            viewerEmail={viewerEmail}
            roster={liveRoster}
            teacherStats={teacherStats}
            onChanged={() => void reloadRoster()}
          />
        ) : (
          <p className="text-sm text-zinc-500">{t("dash.teamRosterEmpty")}</p>
        )}
      </div>
    </section>
  );
}
