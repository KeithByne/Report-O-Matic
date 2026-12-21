"use client";

import { useUiLanguage } from "@/components/i18n/UiLanguageProvider";

export type PlacePupilChoice = {
  displayName: string;
  targetClassName: string;
  currentClassNames: string[];
};

type Props = {
  choice: PlacePupilChoice;
  busy: boolean;
  onCancel: () => void;
  onAdd: () => void;
  onMove: () => void;
};

/** Two ways to put a student who is already in a class into another class. */
export function PlacePupilChoiceDialog({ choice, busy, onCancel, onAdd, onMove }: Props) {
  const { t } = useUiLanguage();
  const fromLabel = choice.currentClassNames.filter(Boolean).join(", ") || "—";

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
          {t("class.placeChoiceTitle", { who: choice.displayName, to: choice.targetClassName })}
        </h3>
        <p className="mt-2 text-sm text-zinc-600">{t("class.placeChoiceBody", { from: fromLabel })}</p>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onAdd}
            className="rounded-lg bg-emerald-800 px-4 py-2 text-left text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-50"
          >
            <span className="block">{t("class.placeChoiceAdd")}</span>
            <span className="mt-0.5 block text-xs font-normal text-emerald-50">{t("class.placeChoiceAddHint")}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onMove}
            className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-left text-sm font-medium text-emerald-950 hover:bg-emerald-100 disabled:opacity-50"
          >
            <span className="block">{t("class.placeChoiceMove")}</span>
            <span className="mt-0.5 block text-xs font-normal text-emerald-900">{t("class.placeChoiceMoveHint")}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-lg border border-emerald-200 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-emerald-50/70 disabled:opacity-50"
          >
            {t("class.placeChoiceCancel")}
          </button>
        </div>
      </div>
    </div>
  );
}
