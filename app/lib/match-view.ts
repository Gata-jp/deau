import type { MatchStatus } from "@prisma/client";

export type ViewerMatch = {
  id: string;
  status: MatchStatus;
  meetupAt: Date;
  meetupStation: {
    id: string;
    name: string;
    lineName: string | null;
  };
  travelMinutes: number | null;
  checkedInAt: Date | null;
  partnerCheckedInAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
};

type MatchForViewer = {
  id: string;
  status: MatchStatus;
  meetupAt: Date;
  travelMinutes: number | null;
  userAId: string;
  userBId: string;
  userACheckedInAt: Date | null;
  userBCheckedInAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  meetupStation: {
    id: string;
    name: string;
    lineName: string | null;
  };
};

export function toViewerMatch(match: MatchForViewer, viewerId: string): ViewerMatch {
  const asUserA = match.userAId === viewerId;
  if (!asUserA && match.userBId !== viewerId) {
    throw new Error("Viewer is not a participant");
  }

  return {
    id: match.id,
    status: match.status,
    meetupAt: match.meetupAt,
    meetupStation: {
      id: match.meetupStation.id,
      name: match.meetupStation.name,
      lineName: match.meetupStation.lineName,
    },
    travelMinutes: match.travelMinutes,
    checkedInAt: asUserA ? match.userACheckedInAt : match.userBCheckedInAt,
    partnerCheckedInAt: asUserA ? match.userBCheckedInAt : match.userACheckedInAt,
    cancelledAt: match.cancelledAt,
    cancelReason: match.cancelReason,
  };
}
