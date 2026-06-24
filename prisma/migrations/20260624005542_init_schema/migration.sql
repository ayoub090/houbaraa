-- CreateEnum
CREATE TYPE "Sex" AS ENUM ('MALE', 'FEMALE');

-- CreateEnum
CREATE TYPE "BirdStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'VET_CARE', 'DEAD', 'RELEASED');

-- CreateEnum
CREATE TYPE "RearingOrigin" AS ENUM ('IMPRINTED_KEEPER', 'PARENT_REARED');

-- CreateEnum
CREATE TYPE "AgeClass" AS ENUM ('SUB_ADULT_1Y', 'YOUNG_MATURE_2Y', 'FULL_MATURE_3_6Y', 'SENESCING_OVER_6Y');

-- CreateEnum
CREATE TYPE "CageType" AS ENUM ('FEMALE', 'MALE');

-- CreateEnum
CREATE TYPE "CageStatus" AS ENUM ('ACTIVE', 'MAINTENANCE', 'QUARANTINE');

-- CreateEnum
CREATE TYPE "OviductGrade" AS ENUM ('GRADE_0_CLOSED', 'GRADE_1_TRANSITION', 'GRADE_2_RECEPTIVE');

-- CreateEnum
CREATE TYPE "ShellQuality" AS ENUM ('GOOD', 'SMALL_EGG', 'HARD_SHELL', 'ROUGH_SHELL', 'WHITE_COLOUR');

-- CreateEnum
CREATE TYPE "CandlingStatus" AS ENUM ('PENDING', 'FERTILE', 'INFERTILE', 'EARLY_MORTALITY');

-- CreateEnum
CREATE TYPE "EggStatus" AS ENUM ('INCUBATING', 'DRY_AREA_TRANSFER', 'HUMID_AREA_TRANSFER', 'TRANSFERRED_TO_HATCHER', 'HATCHED', 'EARLY_DEAD', 'PIP_DEAD', 'STUCK', 'INFERTILE_DISCARDED');

-- CreateEnum
CREATE TYPE "ChickStage" AS ENUM ('CR1_0_10_DAYS', 'CR2_11_38_DAYS', 'JUVENILE_OVER_38_DAYS', 'FINAL_RELEASED', 'FINAL_SPARE');

-- CreateEnum
CREATE TYPE "HatchQuality" AS ENUM ('GOOD', 'WEAK', 'ASSIST', 'HANDICAPPED', 'STUCK');

-- CreateEnum
CREATE TYPE "BreedingEventToken" AS ENUM ('LOOKED', 'FINS', 'INS', 'WAIT', 'FEGG', 'EGG');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'BREEDING', 'INCUBATION', 'VET', 'READ_ONLY');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'BREEDING',
    "displayName" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blocks" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT,
    "femaleRows" INTEGER NOT NULL DEFAULT 300,
    "maleRows" INTEGER NOT NULL DEFAULT 100,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cages" (
    "id" TEXT NOT NULL,
    "blockId" TEXT NOT NULL,
    "type" "CageType" NOT NULL,
    "index" INTEGER NOT NULL,
    "status" "CageStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cage_bird_logs" (
    "id" TEXT NOT NULL,
    "cageId" TEXT NOT NULL,
    "birdId" TEXT NOT NULL,
    "movedIn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "movedOut" TIMESTAMP(3),

    CONSTRAINT "cage_bird_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "birds" (
    "id" TEXT NOT NULL,
    "ringNumber" TEXT NOT NULL,
    "sex" "Sex" NOT NULL,
    "status" "BirdStatus" NOT NULL DEFAULT 'ACTIVE',
    "rearingOrigin" "RearingOrigin" NOT NULL,
    "ageClass" "AgeClass" NOT NULL,
    "inbreedingCoefficient" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "fatherId" TEXT,
    "motherId" TEXT,
    "currentCageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "birds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "female_readiness_logs" (
    "id" TEXT NOT NULL,
    "femaleId" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "oviductGrade" "OviductGrade" NOT NULL,
    "notes" TEXT,
    "recheckDelayDays" INTEGER NOT NULL DEFAULT 3,
    "vetReferralTriggered" BOOLEAN NOT NULL DEFAULT false,
    "sourceToken" "BreedingEventToken",

    CONSTRAINT "female_readiness_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "semen_ejaculates" (
    "id" TEXT NOT NULL,
    "maleId" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "volumeUl" DOUBLE PRECISION NOT NULL,
    "concentrationMillionMl" DOUBLE PRECISION NOT NULL,
    "totalMotilityPct" DOUBLE PRECISION NOT NULL,
    "progressiveMotilityPct" DOUBLE PRECISION NOT NULL,
    "contaminationFlag" BOOLEAN NOT NULL DEFAULT false,
    "lake71DiluentAddedUl" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "semen_ejaculates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "insemination_events" (
    "id" TEXT NOT NULL,
    "femaleId" TEXT NOT NULL,
    "ejaculateId" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "doseVolumeUl" DOUBLE PRECISION NOT NULL DEFAULT 60,
    "notes" TEXT,
    "sourceToken" "BreedingEventToken",

    CONSTRAINT "insemination_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eggs" (
    "id" TEXT NOT NULL,
    "eggCode" TEXT NOT NULL,
    "femaleId" TEXT NOT NULL,
    "assumedPaternalId" TEXT,
    "layingDate" TIMESTAMP(3) NOT NULL,
    "setOnDate" TIMESTAMP(3),
    "transferDateDay10" TIMESTAMP(3),
    "weightInitialG" DOUBLE PRECISION,
    "weightDay10G" DOUBLE PRECISION,
    "weightDay20G" DOUBLE PRECISION,
    "shellQuality" "ShellQuality",
    "candlingStatus" "CandlingStatus" NOT NULL DEFAULT 'PENDING',
    "currentStatus" "EggStatus" NOT NULL DEFAULT 'INCUBATING',
    "multiplePaternityRisk" BOOLEAN NOT NULL DEFAULT false,
    "sourceToken" "BreedingEventToken",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "eggs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chick_rearing_logs" (
    "id" TEXT NOT NULL,
    "eggId" TEXT NOT NULL,
    "chickId" TEXT NOT NULL,
    "plasticRingColorId" TEXT,
    "currentStage" "ChickStage" NOT NULL DEFAULT 'CR1_0_10_DAYS',
    "birthWeightG" DOUBLE PRECISION,
    "weightAtTransferCr2G" DOUBLE PRECISION,
    "weightAtJuvenileG" DOUBLE PRECISION,
    "hatchQuality" "HatchQuality",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chick_rearing_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE INDEX "users_role_idx" ON "users"("role");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_tokenHash_key" ON "sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "sessions_userId_idx" ON "sessions"("userId");

-- CreateIndex
CREATE INDEX "sessions_expiresAt_idx" ON "sessions"("expiresAt");

-- CreateIndex
CREATE INDEX "audit_events_entityType_entityId_idx" ON "audit_events"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "audit_events_createdAt_idx" ON "audit_events"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "blocks_code_key" ON "blocks"("code");

-- CreateIndex
CREATE INDEX "cages_blockId_idx" ON "cages"("blockId");

-- CreateIndex
CREATE INDEX "cages_status_idx" ON "cages"("status");

-- CreateIndex
CREATE UNIQUE INDEX "cages_blockId_type_index_key" ON "cages"("blockId", "type", "index");

-- CreateIndex
CREATE INDEX "cage_bird_logs_cageId_idx" ON "cage_bird_logs"("cageId");

-- CreateIndex
CREATE INDEX "cage_bird_logs_birdId_idx" ON "cage_bird_logs"("birdId");

-- CreateIndex
CREATE UNIQUE INDEX "birds_ringNumber_key" ON "birds"("ringNumber");

-- CreateIndex
CREATE UNIQUE INDEX "birds_currentCageId_key" ON "birds"("currentCageId");

-- CreateIndex
CREATE INDEX "birds_sex_idx" ON "birds"("sex");

-- CreateIndex
CREATE INDEX "birds_status_idx" ON "birds"("status");

-- CreateIndex
CREATE INDEX "birds_fatherId_idx" ON "birds"("fatherId");

-- CreateIndex
CREATE INDEX "birds_motherId_idx" ON "birds"("motherId");

-- CreateIndex
CREATE INDEX "birds_ageClass_idx" ON "birds"("ageClass");

-- CreateIndex
CREATE INDEX "female_readiness_logs_femaleId_timestamp_idx" ON "female_readiness_logs"("femaleId", "timestamp");

-- CreateIndex
CREATE INDEX "female_readiness_logs_oviductGrade_idx" ON "female_readiness_logs"("oviductGrade");

-- CreateIndex
CREATE INDEX "semen_ejaculates_maleId_timestamp_idx" ON "semen_ejaculates"("maleId", "timestamp");

-- CreateIndex
CREATE INDEX "semen_ejaculates_contaminationFlag_idx" ON "semen_ejaculates"("contaminationFlag");

-- CreateIndex
CREATE INDEX "insemination_events_femaleId_timestamp_idx" ON "insemination_events"("femaleId", "timestamp");

-- CreateIndex
CREATE INDEX "insemination_events_ejaculateId_idx" ON "insemination_events"("ejaculateId");

-- CreateIndex
CREATE UNIQUE INDEX "eggs_eggCode_key" ON "eggs"("eggCode");

-- CreateIndex
CREATE INDEX "eggs_femaleId_layingDate_idx" ON "eggs"("femaleId", "layingDate");

-- CreateIndex
CREATE INDEX "eggs_currentStatus_idx" ON "eggs"("currentStatus");

-- CreateIndex
CREATE INDEX "eggs_candlingStatus_idx" ON "eggs"("candlingStatus");

-- CreateIndex
CREATE INDEX "eggs_layingDate_idx" ON "eggs"("layingDate");

-- CreateIndex
CREATE UNIQUE INDEX "chick_rearing_logs_eggId_key" ON "chick_rearing_logs"("eggId");

-- CreateIndex
CREATE UNIQUE INDEX "chick_rearing_logs_chickId_key" ON "chick_rearing_logs"("chickId");

-- CreateIndex
CREATE INDEX "chick_rearing_logs_currentStage_idx" ON "chick_rearing_logs"("currentStage");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cages" ADD CONSTRAINT "cages_blockId_fkey" FOREIGN KEY ("blockId") REFERENCES "blocks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cage_bird_logs" ADD CONSTRAINT "cage_bird_logs_cageId_fkey" FOREIGN KEY ("cageId") REFERENCES "cages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cage_bird_logs" ADD CONSTRAINT "cage_bird_logs_birdId_fkey" FOREIGN KEY ("birdId") REFERENCES "birds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "birds" ADD CONSTRAINT "birds_fatherId_fkey" FOREIGN KEY ("fatherId") REFERENCES "birds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "birds" ADD CONSTRAINT "birds_motherId_fkey" FOREIGN KEY ("motherId") REFERENCES "birds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "birds" ADD CONSTRAINT "birds_currentCageId_fkey" FOREIGN KEY ("currentCageId") REFERENCES "cages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "female_readiness_logs" ADD CONSTRAINT "female_readiness_logs_femaleId_fkey" FOREIGN KEY ("femaleId") REFERENCES "birds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "semen_ejaculates" ADD CONSTRAINT "semen_ejaculates_maleId_fkey" FOREIGN KEY ("maleId") REFERENCES "birds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "insemination_events" ADD CONSTRAINT "insemination_events_femaleId_fkey" FOREIGN KEY ("femaleId") REFERENCES "birds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "insemination_events" ADD CONSTRAINT "insemination_events_ejaculateId_fkey" FOREIGN KEY ("ejaculateId") REFERENCES "semen_ejaculates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eggs" ADD CONSTRAINT "eggs_femaleId_fkey" FOREIGN KEY ("femaleId") REFERENCES "birds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eggs" ADD CONSTRAINT "eggs_assumedPaternalId_fkey" FOREIGN KEY ("assumedPaternalId") REFERENCES "birds"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chick_rearing_logs" ADD CONSTRAINT "chick_rearing_logs_eggId_fkey" FOREIGN KEY ("eggId") REFERENCES "eggs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
