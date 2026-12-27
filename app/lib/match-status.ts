export const MATCH_STATUS_LABEL = {
  PENDING: "確認待ち",
  MATCHED: "待ち合わせ",
  COMPLETED: "完了",
  CANCELLED: "キャンセル済み",
  EXPIRED: "不成立",
} as const;

export type MatchStatusLabel = keyof typeof MATCH_STATUS_LABEL;
