import type { Match, Prisma, PrismaClient } from "@prisma/client";

const MATCH_TIMEOUT_MS = 60 * 60 * 1000;

const ACTIVE_SLOT_STATUSES = ["PENDING", "MATCHED", "COMPLETED"] as const;

type SlotMatch = Pick<Match, "id" | "userAAvailabilityId" | "userBAvailabilityId">;

type ReleaseDb = Pick<Prisma.TransactionClient, "availability" | "match">;

function isTimedOut(match: Pick<Match, "meetupAt">, now: Date) {
  return now.getTime() > match.meetupAt.getTime() + MATCH_TIMEOUT_MS;
}

function expiredWhere(now: Date, id?: string) {
  const threshold = new Date(now.getTime() - MATCH_TIMEOUT_MS);
  return {
    ...(id ? { id } : {}),
    status: "MATCHED" as const,
    meetupAt: { lt: threshold },
    OR: [{ userACheckedInAt: null }, { userBCheckedInAt: null }],
  };
}

export function shouldExpireMatch(
  match: Pick<Match, "status" | "meetupAt" | "userACheckedInAt" | "userBCheckedInAt">,
  now = new Date()
) {
  if (match.status !== "MATCHED") return false;
  if (match.userACheckedInAt && match.userBCheckedInAt) return false;
  return isTimedOut(match, now);
}

export async function releaseMatchAvailabilities(db: ReleaseDb, match: SlotMatch) {
  const ids = [match.userAAvailabilityId, match.userBAvailabilityId].filter(
    (id): id is string => Boolean(id)
  );
  if (ids.length === 0) return;

  const releasable: string[] = [];
  for (const id of ids) {
    const holder = await db.match.findFirst({
      where: {
        id: { not: match.id },
        status: { in: [...ACTIVE_SLOT_STATUSES] },
        OR: [{ userAAvailabilityId: id }, { userBAvailabilityId: id }],
      },
      select: { id: true },
    });
    if (!holder) releasable.push(id);
  }
  if (releasable.length === 0) return;

  await db.availability.updateMany({
    where: { id: { in: releasable } },
    data: { isBooked: false },
  });
}

export async function expireMatchIfTimedOut(
  prisma: PrismaClient,
  match: Pick<Match, "id" | "status" | "meetupAt" | "userACheckedInAt" | "userBCheckedInAt">,
  now = new Date()
) {
  if (!shouldExpireMatch(match, now)) return null;
  return prisma.$transaction(async (tx) => {
    const current = await tx.match.findUnique({ where: { id: match.id } });
    if (!current || !shouldExpireMatch(current, now)) return null;

    // Free the slots only if this transaction is the one that moves MATCHED to EXPIRED.
    // A cancel that committed first may already have given the slots to a new match.
    const updated = await tx.match.updateMany({
      where: expiredWhere(now, current.id),
      data: { status: "EXPIRED" },
    });
    if (updated.count !== 1) return null;

    await releaseMatchAvailabilities(tx, current);
    return tx.match.findUnique({ where: { id: current.id } });
  });
}

export async function expireTimedOutMatches(
  prisma: PrismaClient,
  now = new Date()
) {
  return prisma.$transaction(async (tx) => {
    const targets = await tx.match.findMany({
      where: expiredWhere(now),
      select: {
        id: true,
        userAAvailabilityId: true,
        userBAvailabilityId: true,
      },
    });

    let expiredCount = 0;
    for (const target of targets) {
      const updated = await tx.match.updateMany({
        where: expiredWhere(now, target.id),
        data: { status: "EXPIRED" },
      });
      if (updated.count !== 1) continue;
      await releaseMatchAvailabilities(tx, target);
      expiredCount += 1;
    }
    return expiredCount;
  });
}

const CANCELLABLE_STATUSES = ["PENDING", "MATCHED"] as const;
const PENALTY_WINDOW_MS = 24 * 60 * 60 * 1000;

export class MatchCancelError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "MatchCancelError";
    this.status = status;
    this.code = code;
  }
}

function isCancellable(status: Match["status"]) {
  return status === "PENDING" || status === "MATCHED";
}

function blockedCancelMessage(status: Match["status"]) {
  if (status === "COMPLETED") return "Completed match cannot be cancelled";
  if (status === "EXPIRED") return "Expired match cannot be cancelled";
  return "Match cannot be cancelled";
}

function assertParticipant(match: Pick<Match, "userAId" | "userBId">, userId: string) {
  if (match.userAId !== userId && match.userBId !== userId) {
    throw new MatchCancelError(403, "FORBIDDEN", "User does not belong to this match");
  }
}

export async function cancelMatch(
  prisma: PrismaClient,
  input: {
    matchId: string;
    userId: string;
    reason?: string;
    now?: Date;
  }
) {
  const now = input.now ?? new Date();
  const match = await prisma.match.findUnique({ where: { id: input.matchId } });
  if (!match) throw new MatchCancelError(404, "NOT_FOUND", "Match not found");
  assertParticipant(match, input.userId);

  if (match.status === "CANCELLED") {
    return { match, penalized: false };
  }

  await expireMatchIfTimedOut(prisma, match, now);

  const current = await prisma.match.findUnique({ where: { id: match.id } });
  if (!current) throw new MatchCancelError(404, "NOT_FOUND", "Match not found");
  if (current.status === "CANCELLED") {
    return { match: current, penalized: false };
  }
  if (!isCancellable(current.status)) {
    throw new MatchCancelError(409, "INVALID_STATUS", blockedCancelMessage(current.status));
  }

  const cancellationBy = current.userAId === input.userId ? "USER_A" : "USER_B";
  const cancelReason = typeof input.reason === "string" ? input.reason.slice(0, 300) : null;

  return prisma.$transaction(async (tx) => {
    const latest = await tx.match.findUnique({ where: { id: current.id } });
    if (!latest) throw new MatchCancelError(404, "NOT_FOUND", "Match not found");
    if (latest.status === "CANCELLED") {
      return { match: latest, penalized: false };
    }
    if (!isCancellable(latest.status)) {
      throw new MatchCancelError(409, "INVALID_STATUS", blockedCancelMessage(latest.status));
    }

    const within24h = latest.meetupAt.getTime() - now.getTime() <= PENALTY_WINDOW_MS;
    const updated = await tx.match.updateMany({
      where: {
        id: latest.id,
        status: { in: [...CANCELLABLE_STATUSES] },
      },
      data: {
        status: "CANCELLED",
        cancelledAt: now,
        cancellationBy,
        cancelReason,
      },
    });

    if (updated.count !== 1) {
      const again = await tx.match.findUnique({ where: { id: latest.id } });
      if (!again) throw new MatchCancelError(404, "NOT_FOUND", "Match not found");
      if (again.status === "CANCELLED") {
        return { match: again, penalized: false };
      }
      throw new MatchCancelError(409, "INVALID_STATUS", blockedCancelMessage(again.status));
    }

    await releaseMatchAvailabilities(tx, latest);

    if (within24h) {
      await tx.user.update({
        where: { id: input.userId },
        data: { penaltyPoints: { increment: 1 } },
      });
    }

    const cancelled = await tx.match.findUnique({ where: { id: latest.id } });
    if (!cancelled) throw new MatchCancelError(404, "NOT_FOUND", "Match not found");
    return { match: cancelled, penalized: within24h };
  });
}
