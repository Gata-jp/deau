"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarDays, Menu, MessageCircle, Settings, UserCog, X } from "lucide-react";
import { browserApi } from "../lib/browser-api";
import { selectMatchNotices } from "../lib/match-notice";
import { supabase } from "../lib/supabase";

export function GlobalMenu() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [noticeCount, setNoticeCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function loadSession() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (cancelled) return;
      const loggedIn = Boolean(session?.access_token);
      setIsLoggedIn(loggedIn);
      if (!loggedIn) {
        setNoticeCount(0);
        return;
      }
      try {
        const data = await browserApi<{ matches: Array<{ id: string; status: string; meetupAt: string }> }>(
          "/api/matches"
        );
        if (!cancelled) setNoticeCount(selectMatchNotices(data.matches).length);
      } catch {
        if (!cancelled) setNoticeCount(0);
      }
    }
    void loadSession();
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  if (!isLoggedIn) {
    return null;
  }

  return (
    <div className="fixed left-4 top-4 z-50">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="relative inline-flex size-10 items-center justify-center rounded-full border border-gray-200 bg-white/95 text-gray-700 shadow-sm backdrop-blur transition hover:bg-gray-50"
        aria-label={noticeCount > 0 ? `メニューを開く。確認するマッチが${noticeCount}件あります` : "メニューを開く"}
      >
        {open ? <X className="size-4" /> : <Menu className="size-4" />}
        {!open && noticeCount > 0 ? (
          <span className="absolute -right-1 -top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-amber-600 px-1 text-[10px] font-medium text-white">
            {noticeCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="mt-2 w-64 rounded-2xl border border-gray-200 bg-white p-2 shadow-lg">
          <Link
            href="/availability"
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-gray-700 transition hover:bg-gray-100"
          >
            <CalendarDays className="size-4 text-gray-500" />
            空き日程
          </Link>
          <Link
            href="/matches"
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-gray-700 transition hover:bg-gray-100"
          >
            <MessageCircle className="size-4 text-gray-500" />
            マッチ
            {noticeCount > 0 ? (
              <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{noticeCount}</span>
            ) : null}
          </Link>
          <Link
            href="/profile/setup"
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-gray-700 transition hover:bg-gray-100"
          >
            <UserCog className="size-4 text-gray-500" />
            プロフィールを修正
          </Link>
          <button
            type="button"
            disabled
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-gray-400"
          >
            <Settings className="size-4" />
            設定（準備中）
          </button>
        </div>
      ) : null}
    </div>
  );
}
