"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { browserApi } from "../lib/browser-api";
import { formatTokyo } from "../lib/format-jp";
import {
  matchNoticeAction,
  matchNoticeHeadline,
  selectMatchNotices,
  type MatchNoticeKind,
} from "../lib/match-notice";
import { supabase } from "../lib/supabase";

type MatchSummary = {
  id: string;
  status: string;
  meetupAt: string;
  meetupStation: {
    name: string;
    lineName: string | null;
  };
};

type Notice = {
  match: MatchSummary;
  kind: MatchNoticeKind;
};

export function MatchNotice() {
  const pathname = usePathname();
  const [notices, setNotices] = useState<Notice[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        if (!cancelled) setNotices([]);
        return;
      }

      try {
        const data = await browserApi<{ matches: MatchSummary[] }>("/api/matches");
        if (!cancelled) setNotices(selectMatchNotices(data.matches));
      } catch {
        if (!cancelled) setNotices([]);
      }
    }

    void load();
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname]);

  if (notices.length === 0) return null;

  const headline = matchNoticeHeadline(notices.map((notice) => notice.kind));

  return (
    <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 pl-16">
      <p className="text-sm font-medium text-amber-950">{headline}</p>
      <ul className="mt-2 space-y-1">
        {notices.map(({ match, kind }) => {
          const station = match.meetupStation.lineName
            ? `${match.meetupStation.name}（${match.meetupStation.lineName}）`
            : match.meetupStation.name;
          return (
            <li key={match.id}>
              <Link href={`/matches/${match.id}`} className="text-sm text-amber-950 underline">
                {station} {formatTokyo(match.meetupAt)} — {matchNoticeAction(kind)}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
