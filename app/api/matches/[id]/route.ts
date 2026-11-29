import { ApiError, handleApiError, ok } from "../../../lib/api";
import { ensureMatchParticipant, ensureProfileCompleted, getAuthUserId } from "../../../lib/auth";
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

    return ok({
      viewerId: userId,
      match: toViewerMatch(match, userId),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
