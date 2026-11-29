-- 空のデータベース向けの初期スキーマです。既に表があるデータベースでは実行しないでください。
-- 既存DBへはこのSQLを流さず、履歴だけ合わせます。
--   npx prisma migrate resolve --applied 20261129060000_init

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'NON_BINARY', 'OTHER');

-- CreateEnum
CREATE TYPE "PreferenceGender" AS ENUM ('MALE', 'FEMALE', 'NON_BINARY', 'ANY');

-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('PENDING', 'MATCHED', 'CANCELLED', 'COMPLETED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "CancellationBy" AS ENUM ('USER_A', 'USER_B', 'SYSTEM');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "authUserId" TEXT,
    "email" TEXT,
    "nickname" VARCHAR(40) NOT NULL,
    "birthDate" DATE NOT NULL,
    "gender" "Gender" NOT NULL,
    "preferenceGender" "PreferenceGender" NOT NULL DEFAULT 'ANY',
    "matchingEnabled" BOOLEAN NOT NULL DEFAULT true,
    "lastMatchedAt" TIMESTAMP(3),
    "lastMatchedUserId" TEXT,
    "matchWaitStartedAt" TIMESTAMP(3),
    "nearestStationId" TEXT,
    "prefecture" VARCHAR(20),
    "city" VARCHAR(80),
    "areaNote" VARCHAR(200),
    "stripeCustomerId" TEXT,
    "penaltyPoints" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Availability" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "isBooked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Availability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Match" (
    "id" TEXT NOT NULL,
    "userAId" TEXT NOT NULL,
    "userBId" TEXT NOT NULL,
    "userAAvailabilityId" TEXT,
    "userBAvailabilityId" TEXT,
    "meetupStationId" TEXT NOT NULL,
    "meetupAt" TIMESTAMP(3) NOT NULL,
    "travelMinutes" INTEGER,
    "travelTimeBucket" INTEGER,
    "matchedByBatchAt" TIMESTAMP(3),
    "userAAgeAtMatch" INTEGER,
    "userBAgeAtMatch" INTEGER,
    "status" "MatchStatus" NOT NULL DEFAULT 'PENDING',
    "userACheckedInAt" TIMESTAMP(3),
    "userBCheckedInAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancellationBy" "CancellationBy",
    "cancelReason" VARCHAR(300),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Match_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatMessage" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" VARCHAR(1000) NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Station" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "kana" VARCHAR(120),
    "lineName" VARCHAR(120),
    "operatorName" VARCHAR(120),
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "geohash" VARCHAR(20),
    "externalCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Station_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tag" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Tag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserTag" (
    "userId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserTag_pkey" PRIMARY KEY ("userId","tagId")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_authUserId_key" ON "User"("authUserId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_stripeCustomerId_key" ON "User"("stripeCustomerId");

-- CreateIndex
CREATE INDEX "User_nearestStationId_idx" ON "User"("nearestStationId");

-- CreateIndex
CREATE INDEX "User_authUserId_idx" ON "User"("authUserId");

-- CreateIndex
CREATE INDEX "User_email_idx" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_gender_preferenceGender_idx" ON "User"("gender", "preferenceGender");

-- CreateIndex
CREATE INDEX "User_matchingEnabled_isActive_idx" ON "User"("matchingEnabled", "isActive");

-- CreateIndex
CREATE INDEX "User_lastMatchedUserId_idx" ON "User"("lastMatchedUserId");

-- CreateIndex
CREATE INDEX "User_prefecture_city_idx" ON "User"("prefecture", "city");

-- CreateIndex
CREATE INDEX "Availability_userId_startAt_endAt_idx" ON "Availability"("userId", "startAt", "endAt");

-- CreateIndex
CREATE INDEX "Availability_startAt_endAt_idx" ON "Availability"("startAt", "endAt");

-- CreateIndex
CREATE INDEX "Match_userAId_idx" ON "Match"("userAId");

-- CreateIndex
CREATE INDEX "Match_userBId_idx" ON "Match"("userBId");

-- CreateIndex
CREATE INDEX "Match_meetupStationId_meetupAt_idx" ON "Match"("meetupStationId", "meetupAt");

-- CreateIndex
CREATE INDEX "Match_status_meetupAt_idx" ON "Match"("status", "meetupAt");

-- CreateIndex
CREATE INDEX "Match_matchedByBatchAt_idx" ON "Match"("matchedByBatchAt");

-- CreateIndex
CREATE INDEX "Match_travelTimeBucket_meetupAt_idx" ON "Match"("travelTimeBucket", "meetupAt");

-- CreateIndex
CREATE UNIQUE INDEX "Match_userAId_userBId_meetupAt_key" ON "Match"("userAId", "userBId", "meetupAt");

-- CreateIndex
CREATE INDEX "ChatMessage_matchId_sentAt_idx" ON "ChatMessage"("matchId", "sentAt");

-- CreateIndex
CREATE INDEX "ChatMessage_senderId_sentAt_idx" ON "ChatMessage"("senderId", "sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "Station_externalCode_key" ON "Station"("externalCode");

-- CreateIndex
CREATE INDEX "Station_name_idx" ON "Station"("name");

-- CreateIndex
CREATE INDEX "Station_lineName_name_idx" ON "Station"("lineName", "name");

-- CreateIndex
CREATE INDEX "Station_latitude_longitude_idx" ON "Station"("latitude", "longitude");

-- CreateIndex
CREATE UNIQUE INDEX "Tag_name_key" ON "Tag"("name");

-- CreateIndex
CREATE INDEX "UserTag_tagId_idx" ON "UserTag"("tagId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_nearestStationId_fkey" FOREIGN KEY ("nearestStationId") REFERENCES "Station"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Availability" ADD CONSTRAINT "Availability_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_userAId_fkey" FOREIGN KEY ("userAId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_userBId_fkey" FOREIGN KEY ("userBId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_userAAvailabilityId_fkey" FOREIGN KEY ("userAAvailabilityId") REFERENCES "Availability"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_userBAvailabilityId_fkey" FOREIGN KEY ("userBAvailabilityId") REFERENCES "Availability"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_meetupStationId_fkey" FOREIGN KEY ("meetupStationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserTag" ADD CONSTRAINT "UserTag_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserTag" ADD CONSTRAINT "UserTag_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

