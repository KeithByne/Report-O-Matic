"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useUiLanguage } from "@/components/i18n/UiLanguageProvider";
import { AppHeaderRightControls } from "@/components/layout/AppHeaderRightControls";
import { ICON_INLINE } from "@/components/ui/iconSizes";

export function LegalAppHeader() {
  const { t } = useUiLanguage();
  return (
    <header className="rom-app-shell-header">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 py-4">
        <Link
          href="/landing.html"
          className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-emerald-50/80"
        >
          <ArrowLeft className={ICON_INLINE} aria-hidden />
          {t("auth.backToSignIn")}
        </Link>
        <AppHeaderRightControls />
      </div>
    </header>
  );
}
