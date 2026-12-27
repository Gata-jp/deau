import { supabase } from "./supabase";

export class ClientApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ClientApiError";
    this.status = status;
    this.code = code;
  }
}

const MESSAGE_BY_CODE: Record<string, string> = {
  UNAUTHORIZED: "ログインしてください。",
  PROFILE_SETUP_REQUIRED: "プロフィール設定が必要です。",
  SLOT_BOOKED: "この空きはマッチに使われています。マッチをキャンセルすると取り消せます。",
  NOT_FOUND: "見つかりませんでした。",
  CONFLICT: "その時間は、すでに登録した空きと重なっています。",
  ALREADY_CONFIRMED: "すでに確認済みです。",
  ALREADY_CHECKED_IN: "すでにチェックイン済みです。",
  INVALID_STATUS: "この操作は、今の状態ではできません。",
  CHAT_WINDOW_CLOSED: "チャットは集合時刻から1時間だけ開けます。",
  FORBIDDEN: "この操作はできません。",
  VALIDATION_ERROR: "入力内容を確認してください。",
};

export async function browserApi<T>(path: string, init?: RequestInit): Promise<T> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new ClientApiError("ログインセッションがありません。再ログインしてください。", 401, "UNAUTHORIZED");
  }

  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${session.access_token}`);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, { ...init, headers });
  const json = (await response.json().catch(() => null)) as {
    ok?: boolean;
    data?: T;
    error?: { code?: string; message?: string };
  } | null;

  if (!response.ok || !json?.ok || typeof json.data === "undefined") {
    const code = json?.error?.code;
    const message = (code && MESSAGE_BY_CODE[code]) || json?.error?.message || "リクエストに失敗しました。";
    throw new ClientApiError(message, response.status, code);
  }

  return json.data;
}
