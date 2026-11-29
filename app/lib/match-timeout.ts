import type { Match, PrismaClient } from "@prisma/client";

const MATCH_TIMEOUT_MS = 60 * 60 * 1000;

type SlotMatch = Pick<Match, "userAAvailabilityId" | "userBAvailabilityId">;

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

async function releaseMatchAvailabilities(
  db: Pick<PrismaClient, "availability">,
  match: SlotMatch
) {
  const ids = [match.userAAvailabilityId, match.userBAvailabilityId].filter(
    (id): id is string => Boolean(id)
  );
  if (ids.length === 0) return;
  await db.availability.updateMany({
    where: { id: { in: ids } },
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

export async function expireTimedOutMatches(prisma: PrismaClient, now = new Date()) {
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
