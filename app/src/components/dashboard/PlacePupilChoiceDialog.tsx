"use client";

import { useEffect, useState } from "react";
import { useUiLanguage } from "@/components/i18n/UiLanguageProvider";

export type PlaceSourceClass = {
  id: string;
  name: string;
  enrollmentId: string;
};

export type PlacePupilChoice = {
  schoolStudentId: string;
  displayName: string;
  targetClassId: string;
  targetClassName: string;
  otherClasses: PlaceSourceClass[];
};

type Props = {
  choice: PlacePupilChoice;
  busy: boolean;
  onCancel: () => void;
  onKeep: () => void;
  onMove: (leaveClassIds: string[]) => void;
};

export function PlacePupilChoiceDialog({ choice, busy, onCancel, onKeep, onMove }: Props) {
  const { t } = useUiLanguage();
  const multi = choice.otherClasses.length > 1;
  const [leaveIds, setLeaveIds] = useState<string[]>(() => choice.otherClasses.map((c) => c.id));

  useEffect(() => {
    setLeaveIds(choice.otherClasses.map((c) => c.id));
  }, [choice]);

  const fromLabel = choice.otherClasses.map((c) => c.name).join(", ");

  function toggleLeave(classId: string) {
    setLeaveIds((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId],
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="place-pupil-choice-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-emerald-200 bg-white p-5 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="place-pupil-choice-title" className="text-base font-semibold text-zinc-900">
          {t("dash.placeChoiceTitle", {
            who: choice.displayName,
            to: choice.targetClassName,
          })}
        </h3>
        <p className="mt-2 text-sm text-zinc-600">
          {t("dash.placeChoiceBody", { from: fromLabel || "—" })}
        </p>

        {multi ? (
          <fieldset className="mt-4 rounded-lg border border-emerald-100 bg-emerald-50/40 p-3">
            <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-emerald-900">
              {t("dash.placeChoiceLeaveWhich")}
            </legend>
            <p className="mb-2 text-xs text-zinc-600">{t("dash.placeChoiceLeaveHint")}</p>
            <div className="flex flex-col gap-2">
              {choice.otherClasses.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm text-zinc-800">
                  <input
                    type="checkbox"
                    checked={leaveIds.includes(c.id)}
                    onChange={() => toggleLeave(c.id)}
                    disabled={busy}
                    className="rounded border-emerald-300 text-emerald-800 focus:ring-emerald-600"
                  />
                  {c.name}
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            disabled={busy}
            onClick={onKeep}
            className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-50"
          >
            {t("dash.placeChoiceKeep")}
          </button>
          <button
            type="button"
            disabled={busy || (multi && leaveIds.length === 0)}
            onClick={() => onMove(multi ? leaveIds : choice.otherClasses.map((c) => c.id))}
            className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-950 hover:bg-emerald-100 disabled:opacity-50"
          >
            {t("dash.placeChoiceMove")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-lg border border-emerald-200 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-emerald-50/70 disabled:opacity-50"
          >
            {t("common.cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}
