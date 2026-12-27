import { ApiError, handleApiError, ok } from "../../../lib/api";
import { ensureMatchParticipant, ensureProfileCompleted, getAuthUserId } from "../../../lib/auth";
import { expireMatchIfTimedOut } from "../../../lib/match-timeout";
import { toViewerMatch } from "../../../lib/match-view";
import { prisma } from "../../../lib/prisma";

export const dynamic = "force-dynamic";

type Context = {
  params: Promise<{
    id: string;
  }>;
};

export async function GET(request: Request, context: Context) {
  try {
    const userId = await getAuthUserId(request);
    await ensureProfileCompleted(userId);
    const { id } = await context.params;

    const match = await prisma.match.findUnique({
      where: { id },
      include: {
        meetupStation: {
          select: { id: true, name: true, lineName: true },
        },
      },
    });
    if (!match) {
      throw new ApiError(404, "NOT_FOUND", "Match not found");
    }
    ensureMatchParticipant(match, userId);
    await expireMatchIfTimedOut(prisma, match);

    const current = await prisma.match.findUnique({
      where: { id: match.id },
      include: {
        meetupStation: {
          select: { id: true, name: true, lineName: true },
        },
      },
    });
    if (!current) {
      throw new ApiError(404, "NOT_FOUND", "Match not found");
    }

    return ok({
      viewerId: userId,
      match: toViewerMatch(current, userId),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
