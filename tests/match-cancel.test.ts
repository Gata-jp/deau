import assert from "node:assert/strict";
import test from "node:test";
import { cancelMatch, expireMatchIfTimedOut, MatchCancelError } from "../app/lib/match-timeout.ts";

type MatchRow = {
  id: string;
  status: "PENDING" | "MATCHED" | "CANCELLED" | "COMPLETED" | "EXPIRED";
  meetupAt: Date;
  userAId: string;
  userBId: string;
  userACheckedInAt: Date | null;
  userBCheckedInAt: Date | null;
  userAAvailabilityId: string | null;
  userBAvailabilityId: string | null;
  cancelledAt: Date | null;
  cancellationBy: string | null;
  cancelReason: string | null;
};

type UpdateManyArgs = {
  where: {
    id?: string;
    status?: "MATCHED" | { in: string[] };
    meetupAt?: { lt: Date };
  };
  data: Partial<MatchRow> & { status?: MatchRow["status"] };
};

function baseMatch(overrides: Partial<MatchRow> = {}): MatchRow {
  return {
    id: "match-1",
    status: "PENDING",
    meetupAt: new Date("2026-12-02T10:00:00.000Z"),
    userAId: "user-a",
    userBId: "user-b",
    userACheckedInAt: null,
    userBCheckedInAt: null,
    userAAvailabilityId: "slot-a",
    userBAvailabilityId: "slot-b",
    cancelledAt: null,
    cancellationBy: null,
    cancelReason: null,
    ...overrides,
  };
}

function createDb(
  initial: MatchRow,
  options: {
    otherHolder?: boolean;
    loseRaceTo?: MatchRow["status"];
  } = {}
) {
  const state = {
    match: { ...initial },
    booked: { "slot-a": true, "slot-b": true } as Record<string, boolean>,
    releases: [] as string[][],
    penalty: 0,
  };

  const db = {
    $transaction: async (fn: (tx: typeof db) => Promise<unknown>) => fn(db),
    match: {
      findUnique: async () => ({ ...state.match }),
      findFirst: async () => (options.otherHolder ? { id: "match-2" } : null),
      updateMany: async (args: UpdateManyArgs) => {
        if (options.loseRaceTo) {
          state.match.status = options.loseRaceTo;
          return { count: 0 };
        }
        if (args.where.id && args.where.id !== state.match.id) return { count: 0 };
        if (args.where.status === "MATCHED" && state.match.status !== "MATCHED") {
          return { count: 0 };
        }
        if (
          args.where.status &&
          typeof args.where.status === "object" &&
          !args.where.status.in.includes(state.match.status)
        ) {
          return { count: 0 };
        }
        if (args.where.meetupAt && !(state.match.meetupAt < args.where.meetupAt.lt)) {
          return { count: 0 };
        }
        Object.assign(state.match, args.data);
        return { count: 1 };
      },
    },
    availability: {
      updateMany: async (args: { where: { id: { in: string[] } } }) => {
        state.releases.push(args.where.id.in);
        for (const id of args.where.id.in) state.booked[id] = false;
        return { count: args.where.id.in.length };
      },
    },
    user: {
      update: async () => {
        state.penalty += 1;
        return {};
      },
    },
  };

  return { db, state };
}

const now = new Date("2026-12-01T12:00:00.000Z");

test("pending and matched cancels release slots once", async () => {
  for (const status of ["PENDING", "MATCHED"] as const) {
    const { db, state } = createDb(baseMatch({ status }));
    const result = await cancelMatch(db as never, {
      matchId: "match-1",
      userId: "user-a",
      reason: "都合が悪くなった",
      now,
    });
    assert.equal(result.match.status, "CANCELLED");
    assert.equal(result.penalized, true);
    assert.equal(state.penalty, 1);
    assert.deepEqual(state.releases, [["slot-a", "slot-b"]]);
    assert.equal(state.booked["slot-a"], false);
    assert.equal(state.booked["slot-b"], false);
  }
});

test("completed and expired cancels return 409 and leave slots booked", async () => {
  for (const status of ["COMPLETED", "EXPIRED"] as const) {
    const { db, state } = createDb(baseMatch({ status }));
    await assert.rejects(
      () =>
        cancelMatch(db as never, {
          matchId: "match-1",
          userId: "user-a",
          now,
        }),
      (error: unknown) => error instanceof MatchCancelError && error.status === 409
    );
    assert.equal(state.match.status, status);
    assert.equal(state.penalty, 0);
    assert.deepEqual(state.releases, []);
    assert.equal(state.booked["slot-a"], true);
    assert.equal(state.booked["slot-b"], true);
  }
});

test("cancelling an expired match does not free slots a later match is using", async () => {
  const { db, state } = createDb(baseMatch({ status: "EXPIRED" }));
  await assert.rejects(
    () =>
      cancelMatch(db as never, {
        matchId: "match-1",
        userId: "user-b",
        now,
      }),
    (error: unknown) => error instanceof MatchCancelError && error.status === 409
  );
  assert.equal(state.booked["slot-a"], true);
  assert.equal(state.booked["slot-b"], true);
  assert.deepEqual(state.releases, []);
  assert.equal(state.penalty, 0);
});

test("resent cancel of an already cancelled match succeeds without side effects", async () => {
  const { db, state } = createDb(
    baseMatch({
      status: "CANCELLED",
      cancelledAt: new Date("2026-12-01T11:00:00.000Z"),
      cancellationBy: "USER_A",
    })
  );
  const result = await cancelMatch(db as never, {
    matchId: "match-1",
    userId: "user-a",
    now,
  });
  assert.equal(result.match.status, "CANCELLED");
  assert.equal(result.penalized, false);
  assert.equal(state.penalty, 0);
  assert.deepEqual(state.releases, []);
  assert.equal(state.booked["slot-a"], true);
});

test("a lost conditional update does not release slots or add a penalty", async () => {
  const cancelled = createDb(baseMatch({ status: "MATCHED" }), { loseRaceTo: "CANCELLED" });
  const resent = await cancelMatch(cancelled.db as never, {
    matchId: "match-1",
    userId: "user-a",
    now,
  });
  assert.equal(resent.match.status, "CANCELLED");
  assert.equal(resent.penalized, false);
  assert.equal(cancelled.state.penalty, 0);
  assert.deepEqual(cancelled.state.releases, []);

  const expired = createDb(baseMatch({ status: "MATCHED" }), { loseRaceTo: "EXPIRED" });
  await assert.rejects(
    () =>
      cancelMatch(expired.db as never, {
        matchId: "match-1",
        userId: "user-a",
        now,
      }),
    (error: unknown) => error instanceof MatchCancelError && error.status === 409
  );
  assert.equal(expired.state.penalty, 0);
  assert.deepEqual(expired.state.releases, []);
  assert.equal(expired.state.booked["slot-a"], true);
});

test("a timed-out matched cancel expires first and then returns 409", async () => {
  const { db, state } = createDb(
    baseMatch({
      status: "MATCHED",
      meetupAt: new Date("2026-12-01T10:00:00.000Z"),
    })
  );
  await assert.rejects(
    () =>
      cancelMatch(db as never, {
        matchId: "match-1",
        userId: "user-a",
        now,
      }),
    (error: unknown) => error instanceof MatchCancelError && error.status === 409
  );
  assert.equal(state.match.status, "EXPIRED");
  assert.equal(state.penalty, 0);
  assert.deepEqual(state.releases, [["slot-a", "slot-b"]]);
});

test("slot release skips a slot another active match is using", async () => {
  const { db, state } = createDb(baseMatch({ status: "MATCHED" }), { otherHolder: true });
  const result = await cancelMatch(db as never, {
    matchId: "match-1",
    userId: "user-a",
    now,
  });
  assert.equal(result.match.status, "CANCELLED");
  assert.deepEqual(state.releases, []);
  assert.equal(state.booked["slot-a"], true);
  assert.equal(state.booked["slot-b"], true);

  const timedOut = createDb(
    baseMatch({
      status: "MATCHED",
      meetupAt: new Date("2026-12-01T10:00:00.000Z"),
    }),
    { otherHolder: true }
  );
  await expireMatchIfTimedOut(
    timedOut.db as never,
    {
      id: "match-1",
      status: "MATCHED",
      meetupAt: new Date("2026-12-01T10:00:00.000Z"),
      userACheckedInAt: null,
      userBCheckedInAt: null,
    },
    now
  );
  assert.equal(timedOut.state.match.status, "EXPIRED");
  assert.deepEqual(timedOut.state.releases, []);
  assert.equal(timedOut.state.booked["slot-a"], true);
});
