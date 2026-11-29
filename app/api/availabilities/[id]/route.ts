import { ApiError, handleApiError, ok } from "../../../lib/api";
import { ensureActiveUser, ensureProfileCompleted, getAuthUserId } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";

export const dynamic = "force-dynamic";

type Context = {
  params: Promise<{
    id: string;
  }>;
};

export async function DELETE(request: Request, context: Context) {
  try {
    const userId = await getAuthUserId(request);
    await ensureActiveUser(userId);
    await ensureProfileCompleted(userId);
    const { id } = await context.params;

    const deleted = await prisma.availability.deleteMany({
      where: { id, userId, isBooked: false },
    });
    if (deleted.count === 1) {
      return ok({ deleted: true });
    }

    const existing = await prisma.availability.findFirst({
      where: { id, userId },
      select: { isBooked: true },
    });
    if (!existing) {
      throw new ApiError(404, "NOT_FOUND", "Availability not found");
    }
    throw new ApiError(409, "SLOT_BOOKED", "Booked availability cannot be deleted");
  } catch (error) {
    return handleApiError(error);
  }
}
