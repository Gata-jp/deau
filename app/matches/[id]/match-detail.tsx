"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { browserApi } from "../../lib/browser-api";
import { isChatWindowOpen } from "../../lib/chat-window";
import { formatTokyo } from "../../lib/format-jp";
import { MATCH_STATUS_LABEL, type MatchStatusLabel } from "../../lib/match-status";

type MatchDetailData = {
  id: string;
  status: MatchStatusLabel;
  meetupAt: string;
  meetupStation: {
    id: string;
    name: string;
    lineName: string | null;
  };
  travelMinutes: number | null;
  checkedInAt: string | null;
  partnerCheckedInAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
};

type ChatMessage = {
  id: string;
  senderId: string;
  body: string;
  sentAt: string;
};

export function MatchDetail({ id }: { id: string }) {
  const [match, setMatch] = useState<MatchDetailData | null>(null);
  const [viewerId, setViewerId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const [detail, thread] = await Promise.all([
      browserApi<{ viewerId: string; match: MatchDetailData }>(`/api/matches/${id}`),
      browserApi<{ messages: ChatMessage[] }>(`/api/matches/${id}/messages`),
    ]);
    setViewerId(detail.viewerId);
    setMatch(detail.match);
    setMessages(thread.messages);
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        await load();
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "マッチの取得に失敗しました。");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [load]);

  useEffect(() => {
    const status = match?.status;
    if (!status || status === "CANCELLED" || status === "EXPIRED") return;
    const timer = window.setInterval(() => {
      void load().catch(() => undefined);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [load, match?.status]);

  async function runAction(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "操作に失敗しました。");
      await load().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  async function onSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    await runAction(async () => {
      await browserApi(`/api/matches/${id}/messages`, {
        method: "POST",
        body: JSON.stringify({ body }),
      });
      setDraft("");
    });
  }

  if (loading) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-3xl px-4 pb-16 pt-20">
        <p className="text-sm text-slate-500">読み込み中...</p>
      </main>
    );
  }

  if (!match) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-4 px-4 pb-16 pt-20">
        <p role="alert" className="text-sm text-rose-700">
          {error || "マッチが見つかりません。"}
        </p>
        <Link href="/matches" className="text-sm text-slate-700 underline">
          一覧へ戻る
        </Link>
      </main>
    );
  }

  const meetupAt = new Date(match.meetupAt);
  const chatOpen =
    (match.status === "MATCHED" || match.status === "COMPLETED") && isChatWindowOpen(meetupAt, new Date());
  const stationLabel = match.meetupStation.lineName
    ? `${match.meetupStation.name}（${match.meetupStation.lineName}）`
    : match.meetupStation.name;
  const showTravel = match.travelMinutes !== null && match.travelMinutes <= 180;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 px-4 pb-16 pt-20">
      <Link href="/matches" className="text-sm text-slate-600 underline">
        マッチ一覧
      </Link>
      <header className="space-y-2">
        <p className="text-sm text-slate-500">{MATCH_STATUS_LABEL[match.status]}</p>
        <h1 className="text-3xl font-semibold text-slate-900">{stationLabel}</h1>
        <p className="text-lg text-slate-700">{formatTokyo(match.meetupAt)}（日本時間）</p>
        {showTravel ? <p className="text-sm text-slate-500">移動の目安 {match.travelMinutes} 分</p> : null}
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
        <p>あなたのチェックイン: {match.checkedInAt ? formatTokyo(match.checkedInAt) : "まだ"}</p>
        <p className="mt-1">相手のチェックイン: {match.partnerCheckedInAt ? "済み" : "まだ"}</p>
        {match.status === "PENDING" ? (
          <p className="mt-3 text-slate-600">参加するを押すと、この待ち合わせが確定します。</p>
        ) : null}
      </section>

      {error ? (
        <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {notice ? <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{notice}</p> : null}

      <div className="flex flex-wrap gap-3">
        {match.status === "PENDING" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runAction(async () => {
                await browserApi(`/api/matches/${id}/confirm`, { method: "POST" });
              })
            }
            className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-medium text-white disabled:bg-slate-300"
          >
            参加する
          </button>
        ) : null}
        {match.status === "MATCHED" && !match.checkedInAt ? (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runAction(async () => {
                await browserApi(`/api/matches/${id}/checkin`, { method: "POST" });
              })
            }
            className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-medium text-white disabled:bg-slate-300"
          >
            チェックイン
          </button>
        ) : null}
        {match.status === "PENDING" || match.status === "MATCHED" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const warned =
                "このマッチをキャンセルしますか？集合まで24時間を切っている、または集合時刻を過ぎている場合は記録が残ります。";
              if (!window.confirm(warned)) return;
              void runAction(async () => {
                const result = await browserApi<{ penalized: boolean }>(`/api/matches/${id}/cancel`, {
                  method: "POST",
                  body: JSON.stringify({ reason: reason.trim() || undefined }),
                });
                if (result.penalized) {
                  setNotice("集合時刻に近いキャンセルとして記録しました。");
                }
              });
            }}
            className="rounded-full border border-slate-300 px-5 py-2.5 text-sm text-slate-700 disabled:text-slate-400"
          >
            キャンセル
          </button>
        ) : null}
      </div>

      {match.status === "PENDING" || match.status === "MATCHED" ? (
        <label className="block text-sm text-slate-700">
          キャンセル理由（任意）
          <input
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={300}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />
        </label>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">チャット</h2>
        <p className="text-sm text-slate-600">
          {match.status === "PENDING"
            ? "チャットは参加を確認したあと、集合時刻から1時間だけ開けます。"
            : chatOpen
              ? "いま送信できます。"
              : "送信できるのは集合時刻から1時間のあいだだけです。"}
        </p>
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
          {messages.length === 0 ? <p className="text-sm text-slate-500">まだメッセージはありません。</p> : null}
          {messages.map((message) => {
            const mine = message.senderId === viewerId;
            return (
              <div key={message.id} className={mine ? "text-right" : "text-left"}>
                <p className="text-xs text-slate-500">{mine ? "自分" : "相手"}</p>
                <p className="mt-1 inline-block max-w-full whitespace-pre-wrap rounded-2xl bg-slate-100 px-3 py-2 text-left text-sm text-slate-900">
                  {message.body}
                </p>
              </div>
            );
          })}
        </div>
        <form onSubmit={(event) => void onSend(event)} className="flex flex-col gap-3 sm:flex-row">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={1000}
            disabled={!chatOpen || busy}
            placeholder={chatOpen ? "メッセージ" : "チャットはまだ開けません"}
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm disabled:bg-slate-50"
          />
          <button
            type="submit"
            disabled={!chatOpen || busy || draft.trim().length === 0}
            className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-medium text-white disabled:bg-slate-300"
          >
            送信
          </button>
        </form>
      </section>
    </main>
  );
}
