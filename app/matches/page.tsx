"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { browserApi } from "../lib/browser-api";
import { formatTokyo } from "../lib/format-jp";
import { isChatWindowOpen } from "../lib/chat-window";
import { matchNoticeKind } from "../lib/match-notice";
import { MATCH_STATUS_LABEL, type MatchStatusLabel } from "../lib/match-status";

type MatchSummary = {
  id: string;
  status: MatchStatusLabel;
  meetupAt: string;
  meetupStation: {
    id: string;
    name: string;
    lineName: string | null;
  };
  checkedInAt: string | null;
  partnerCheckedInAt: string | null;
};

export default function MatchesPage() {
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await browserApi<{ matches: MatchSummary[] }>("/api/matches");
        if (!cancelled) setMatches(data.matches);
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "マッチの取得に失敗しました。");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 px-4 pb-16 pt-20">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">マッチ</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            集合場所と日時を確認して、参加・チェックイン・キャンセル・チャットができます。時刻は日本時間です。
          </p>
        </div>
        <Link href="/availability" className="text-sm font-medium text-slate-700 underline">
          空き日程
        </Link>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
          {error.includes("ログイン") ? (
            <>
              {" "}
              <Link href="/login" className="underline">
                ログインへ
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
      {loading ? <p className="text-sm text-slate-500">読み込み中...</p> : null}
      {!loading && !error && matches.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-600">
          まだマッチはありません。空き日程を登録すると、日次のマッチングの対象になります。
        </p>
      ) : null}

      <ul className="space-y-3">
        {matches.map((match) => (
          <li key={match.id}>
            <Link
              href={`/matches/${match.id}`}
              className="block rounded-2xl border border-slate-200 bg-white px-4 py-4 transition hover:border-slate-400"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-base font-medium text-slate-900">
                  {match.meetupStation.name}
                  {match.meetupStation.lineName ? `（${match.meetupStation.lineName}）` : ""}
                </p>
                <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700">
                  {MATCH_STATUS_LABEL[match.status]}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-600">{formatTokyo(match.meetupAt)}</p>
              {matchNoticeKind(match) === "pending" ? (
                <p className="mt-2 text-sm text-amber-800">参加の確認がまだです。</p>
              ) : null}
              {(match.status === "MATCHED" || match.status === "COMPLETED") &&
              isChatWindowOpen(new Date(match.meetupAt), new Date()) ? (
                <p className="mt-2 text-sm text-slate-700">いまチャットできます。</p>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
