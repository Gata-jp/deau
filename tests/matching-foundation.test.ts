import assert from "node:assert/strict";
import test from "node:test";
import { isChatWindowOpen } from "../app/lib/chat-window.ts";
import { tokyoDateTimeLocalToIso } from "../app/lib/format-jp.ts";
import {
  matchNoticeHeadline,
  matchNoticeKind,
  selectMatchNotices,
} from "../app/lib/match-notice.ts";
import { toViewerMatch } from "../app/lib/match-view.ts";
import { resolveMeetupStationId } from "../app/lib/matchmaking.ts";
import { expireMatchIfTimedOut, expireTimedOutMatches } from "../app/lib/match-timeout.ts";
import { isProfileComplete, profileCompletionSelect } from "../app/lib/profile.ts";

const shibuya = { id: "shibuya", latitude: 35.658034, longitude: 139.701636 };
const shinjuku = { id: "shinjuku", latitude: 35.690921, longitude: 139.700258 };
const sapporo = { id: "sapporo", latitude: 43.06866, longitude: 141.35077 };
const tokyo = { id: "tokyo", latitude: 35.681236, longitude: 139.767125 };

test("profile completion reads prefecture and city", () => {
  const birthDate = new Date("1995-04-01T00:00:00.000Z");
  assert.equal(profileCompletionSelect.prefecture, true);
  assert.equal(profileCompletionSelect.city, true);
  assert.equal(
    isProfileComplete({
      birthDate,
      nearestStationId: null,
    }),
    false
  );
  assert.equal(
    isProfileComplete({
      birthDate,
      prefecture: "東京都",
      city: "渋谷区",
      nearestStationId: null,
    }),
    true
  );
  assert.equal(
    isProfileComplete({
      birthDate: new Date("1970-01-01T00:00:00.000Z"),
      prefecture: "東京都",
      city: "渋谷区",
      nearestStationId: null,
    }),
    false
  );
});

test("pairs without a measurable station trip are not sent to Tokyo", () => {
  assert.equal(
    resolveMeetupStationId({
      stationA: null,
      stationB: shibuya,
      stationAId: null,
      stationBId: shibuya.id,
      candidates: [tokyo],
      maxTravelMinutes: 120,
    }),
    null
  );
  assert.equal(
    resolveMeetupStationId({
      stationA: { id: "bare", latitude: null, longitude: null },
      stationB: shibuya,
      stationAId: "bare",
      stationBId: shibuya.id,
      candidates: [tokyo],
      maxTravelMinutes: 120,
    }),
    null
  );
  assert.equal(
    resolveMeetupStationId({
      stationA: shibuya,
      stationB: sapporo,
      stationAId: shibuya.id,
      stationBId: sapporo.id,
      candidates: [tokyo],
      maxTravelMinutes: 120,
    }),
    null
  );

  const close = resolveMeetupStationId({
    stationA: shibuya,
    stationB: shinjuku,
    stationAId: shibuya.id,
    stationBId: shinjuku.id,
    candidates: [],
    maxTravelMinutes: 120,
  });
  assert.equal(close?.meetupStationId, shibuya.id);
  assert.ok(close && close.travelMinutes <= 120);
});

test("expired matches release slots only when the status change succeeds", async () => {
  const now = new Date("2026-11-29T12:00:00.000Z");
  const meetupAt = new Date("2026-11-29T10:00:00.000Z");
  const released: string[][] = [];

  function db(updateCount: number) {
    return {
      $transaction: async (fn: (tx: ReturnType<typeof db>) => Promise<unknown>) => fn(db(updateCount)),
      match: {
        findMany: async () => [
          { id: "match-1", userAAvailabilityId: "slot-a", userBAvailabilityId: "slot-b" },
        ],
        findUnique: async () => ({
          id: "match-1",
          status: "MATCHED",
          meetupAt,
          userACheckedInAt: null,
          userBCheckedInAt: null,
          userAAvailabilityId: "slot-a",
          userBAvailabilityId: "slot-b",
        }),
        findFirst: async () => null,
        updateMany: async () => ({ count: updateCount }),
      },
      availability: {
        updateMany: async (args: { where: { id: { in: string[] } } }) => {
          released.push(args.where.id.in);
          return { count: args.where.id.in.length };
        },
      },
    };
  }

  released.length = 0;
  const expired = await expireTimedOutMatches(db(0) as never, now);
  assert.equal(expired, 0);
  assert.deepEqual(released, []);

  released.length = 0;
  const expiredOnce = await expireTimedOutMatches(db(1) as never, now);
  assert.equal(expiredOnce, 1);
  assert.deepEqual(released, [["slot-a", "slot-b"]]);

  released.length = 0;
  const one = await expireMatchIfTimedOut(
    db(1) as never,
    {
      id: "match-1",
      status: "MATCHED",
      meetupAt,
      userACheckedInAt: null,
      userBCheckedInAt: null,
    },
    now
  );
  assert.equal(one?.status, "MATCHED");
  assert.deepEqual(released, [["slot-a", "slot-b"]]);

  released.length = 0;
  const pending = await expireMatchIfTimedOut(
    db(1) as never,
    {
      id: "match-1",
      status: "PENDING",
      meetupAt,
      userACheckedInAt: null,
      userBCheckedInAt: null,
    },
    now
  );
  assert.equal(pending, null);
  assert.deepEqual(released, []);
});

test("match view shows station and time without the other person's identity", () => {
  const meetupAt = new Date("2026-12-01T10:00:00.000Z");
  const checkedIn = new Date("2026-12-01T10:05:00.000Z");
  const view = toViewerMatch(
    {
      id: "match-1",
      status: "MATCHED",
      meetupAt,
      travelMinutes: 28,
      userAId: "user-a",
      userBId: "user-b",
      userACheckedInAt: checkedIn,
      userBCheckedInAt: null,
      cancelledAt: null,
      cancelReason: null,
      meetupStation: { id: "shibuya", name: "渋谷", lineName: "JR山手線" },
    },
    "user-b"
  );

  assert.equal(view.meetupStation.name, "渋谷");
  assert.equal(view.meetupAt, meetupAt);
  assert.equal(view.checkedInAt, null);
  assert.equal(view.partnerCheckedInAt, checkedIn);
  assert.equal("userAId" in view, false);
  assert.equal("userBId" in view, false);
  assert.throws(() =>
    toViewerMatch(
      {
        id: "match-1",
        status: "PENDING",
        meetupAt,
        travelMinutes: null,
        userAId: "user-a",
        userBId: "user-b",
        userACheckedInAt: null,
        userBCheckedInAt: null,
        cancelledAt: null,
        cancelReason: null,
        meetupStation: { id: "shibuya", name: "渋谷", lineName: null },
      },
      "someone-else"
    )
  );
});

test("availability times are stored as Japan time", () => {
  assert.equal(tokyoDateTimeLocalToIso("2026-12-01T19:00"), "2026-12-01T10:00:00.000Z");
});

test("opening the app can tell unconfirmed matches and open chat windows", () => {
  const now = new Date("2026-12-01T10:30:00.000Z");
  const pending = {
    id: "pending",
    status: "PENDING",
    meetupAt: "2026-12-02T10:00:00.000Z",
  };
  const upcoming = {
    id: "upcoming",
    status: "MATCHED",
    meetupAt: "2026-12-01T12:00:00.000Z",
  };
  const chatting = {
    id: "chatting",
    status: "MATCHED",
    meetupAt: "2026-12-01T10:00:00.000Z",
  };
  const done = {
    id: "done",
    status: "COMPLETED",
    meetupAt: "2026-12-01T08:00:00.000Z",
  };

  assert.equal(matchNoticeKind(pending, now), "pending");
  assert.equal(matchNoticeKind(upcoming, now), "meetup");
  assert.equal(matchNoticeKind(chatting, now), "chat");
  assert.equal(matchNoticeKind(done, now), null);
  assert.equal(isChatWindowOpen(new Date(chatting.meetupAt), now), true);
  assert.deepEqual(
    selectMatchNotices([pending, upcoming, chatting, done], now).map((item) => item.kind),
    ["pending", "meetup", "chat"]
  );
  assert.equal(matchNoticeHeadline(["pending", "meetup"]), "確認していないマッチがあります");
  assert.equal(matchNoticeHeadline(["pending", "pending"]), "確認していないマッチが2件あります");
  assert.equal(matchNoticeHeadline(["chat"]), "いまチャットできるマッチがあります");
});
