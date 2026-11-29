"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { browserApi, ClientApiError } from "../lib/browser-api";
import { formatTokyo, tokyoDateTimeLocalToIso, tokyoNowInputValue } from "../lib/format-jp";

type Availability = {
  id: string;
  startAt: string;
  endAt: string;
  isBooked: boolean;
};

export default function AvailabilityPage() {
  const [availabilities, setAvailabilities] = useState<Availability[]>([]);
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [nowInput, setNowInput] = useState("");

  async function load() {
    const data = await browserApi<{ availabilities: Availability[] }>("/api/availabilities");
    setAvailabilities(data.availabilities);
  }

  useEffect(() => {
    let cancelled = false;
    setNowInput(tokyoNowInputValue());
    async function run() {
      try {
        await load();
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : "空きの取得に失敗しました。");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!startAt || !endAt) {
      setError("開始と終了を入力してください。");
      return;
    }
    let startIso = "";
    let endIso = "";
    try {
      startIso = tokyoDateTimeLocalToIso(startAt);
      endIso = tokyoDateTimeLocalToIso(endAt);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "日時の形式が正しくありません。");
      return;
    }
    if (startIso >= endIso) {
      setError("終了は開始より後にしてください。");
      return;
    }

    setSaving(true);
    try {
      await browserApi("/api/availabilities", {
        method: "POST",
        body: JSON.stringify({ startAt: startIso, endAt: endIso }),
      });
      setStartAt("");
      setEndAt("");
      await load();
    } catch (caught) {
      setError(caught instanceof ClientApiError ? caught.message : "空きの登録に失敗しました。");
    } finally {
      setSaving(false);
    }
  }

  async function removeSlot(slot: Availability) {
    if (slot.isBooked) return;
    if (!window.confirm("この空きを取り消しますか？")) return;
    setError("");
    try {
      await browserApi(`/api/availabilities/${slot.id}`, { method: "DELETE" });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "空きの取り消しに失敗しました。");
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 px-4 pb-16 pt-20">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">空き日程</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            会える時間を日本時間で登録します。相手の空きと重なった開始時刻が集合時刻になります。
          </p>
        </div>
        <Link href="/matches" className="text-sm font-medium text-slate-700 underline">
          マッチを見る
        </Link>
      </div>

      <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-700">
            開始（日本時間）
            <input
              type="datetime-local"
              value={startAt}
              min={nowInput || undefined}
              onChange={(event) => setStartAt(event.target.value)}
              required
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            終了（日本時間）
            <input
              type="datetime-local"
              value={endAt}
              min={startAt || nowInput || undefined}
              onChange={(event) => setEndAt(event.target.value)}
              required
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {saving ? "登録中..." : "空きを登録する"}
        </button>
      </form>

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

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">登録済み</h2>
        {loading ? <p className="text-sm text-slate-500">読み込み中...</p> : null}
        {!loading && !error && availabilities.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-600">
            まだ空きはありません。
          </p>
        ) : null}
        <ul className="space-y-3">
          {availabilities.map((slot) => (
            <li
              key={slot.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3"
            >
              <div>
                <p className="text-sm font-medium text-slate-900">
                  {formatTokyo(slot.startAt)} 〜 {formatTokyo(slot.endAt)}
                </p>
                <p className="mt-1 text-xs text-slate-500">{slot.isBooked ? "マッチに使用中" : "未使用"}</p>
              </div>
              <button
                type="button"
                disabled={slot.isBooked}
                onClick={() => void removeSlot(slot)}
                className="rounded-full border border-slate-300 px-4 py-2 text-sm text-slate-700 disabled:cursor-not-allowed disabled:text-slate-400"
              >
                取り消す
              </button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
