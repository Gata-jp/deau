export type MatchNoticeKind = "pending" | "meetup" | "chat";

export type MatchNoticeInput = {
  id: string;
  status: string;
  meetupAt: string | Date;
};

export function matchNoticeKind(match: MatchNoticeInput, now = new Date()): MatchNoticeKind | null {
  if (match.status === "PENDING") return "pending";

  const meetupAt = match.meetupAt instanceof Date ? match.meetupAt : new Date(match.meetupAt);
  if (Number.isNaN(meetupAt.getTime())) return null;

  const chatOpen = now >= meetupAt && now.getTime() <= meetupAt.getTime() + 60 * 60 * 1000;
  if ((match.status === "MATCHED" || match.status === "COMPLETED") && chatOpen) {
    return "chat";
  }
  if (match.status === "MATCHED" && meetupAt.getTime() > now.getTime()) {
    return "meetup";
  }
  return null;
}

export function selectMatchNotices<T extends MatchNoticeInput>(matches: T[], now = new Date()) {
  const notices: Array<{ match: T; kind: MatchNoticeKind }> = [];
  for (const match of matches) {
    const kind = matchNoticeKind(match, now);
    if (kind) notices.push({ match, kind });
  }
  return notices;
}

export function matchNoticeHeadline(kinds: MatchNoticeKind[]): string {
  if (kinds.includes("pending")) {
    const count = kinds.filter((kind) => kind === "pending").length;
    return count === 1 ? "確認していないマッチがあります" : `確認していないマッチが${count}件あります`;
  }
  if (kinds.includes("chat")) return "いまチャットできるマッチがあります";
  if (kinds.includes("meetup")) return "待ち合わせがあります";
  return "";
}

export function matchNoticeAction(kind: MatchNoticeKind): string {
  if (kind === "pending") return "参加を確認する";
  if (kind === "chat") return "チャットを開く";
  return "待ち合わせを見る";
}
