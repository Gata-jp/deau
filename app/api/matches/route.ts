import { handleApiError, ok } from "../../lib/api";
import { ensureProfileCompleted, getAuthUserId } from "../../lib/auth";
import { expireMatchIfTimedOut } from "../../lib/match-timeout";
import { toViewerMatch } from "../../lib/match-view";
import { prisma } from "../../lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const userId = await getAuthUserId(request);
    await ensureProfileCompleted(userId);

    const listed = await prisma.match.findMany({
      where: {
        OR: [{ userAId: userId }, { userBId: userId }],
      },
      orderBy: { meetupAt: "desc" },
      take: 100,
      include: {
        meetupStation: {
          select: { id: true, name: true, lineName: true },
        },
      },
    });

    for (const match of listed) {
      await expireMatchIfTimedOut(prisma, match);
    }

    const matches = await prisma.match.findMany({
      where: {
        OR: [{ userAId: userId }, { userBId: userId }],
      },
      orderBy: { meetupAt: "desc" },
      take: 100,
      include: {
        meetupStation: {
          select: { id: true, name: true, lineName: true },
        },
      },
    });

    return ok({
      matches: matches.map((match) => toViewerMatch(match, userId)),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
