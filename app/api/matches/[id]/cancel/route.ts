import { ApiError, handleApiError, ok } from "../../../../lib/api";
import { ensureProfileCompleted, getAuthUserId } from "../../../../lib/auth";
import { cancelMatch, MatchCancelError } from "../../../../lib/match-timeout";
import { prisma } from "../../../../lib/prisma";
import { cancelMatchSchema } from "../../../../lib/validators";

type Context = {
  params: Promise<{
    id: string;
  }>;
};

export async function POST(request: Request, context: Context) {
  try {
    const userId = await getAuthUserId(request);
    await ensureProfileCompleted(userId);
    const { id } = await context.params;
    const { reason } = cancelMatchSchema.parse(await request.json());
    const result = await cancelMatch(prisma, { matchId: id, userId, reason });
    return ok(result);
  } catch (error) {
    if (error instanceof MatchCancelError) {
      return handleApiError(new ApiError(error.status, error.code, error.message));
    }
    return handleApiError(error);
  }
}
