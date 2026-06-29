-- ONCAST clean initial schema.
-- The previous database belonged to another project and is intentionally not migrated.

CREATE TYPE "StationDesiredState" AS ENUM ('idle', 'on_air', 'stopped');
CREATE TYPE "PlaybackMode" AS ENUM ('sequential', 'shuffle');
CREATE TYPE "PlaylistSwitchMode" AS ENUM ('after_current', 'immediate');
CREATE TYPE "AnnouncementKind" AS ENUM ('uploaded_audio', 'tts');
CREATE TYPE "AnnouncementStatus" AS ENUM ('queued', 'generating', 'ready', 'failed', 'sent');
CREATE TYPE "EngineEventStatus" AS ENUM ('received', 'processed', 'failed');

CREATE TABLE "User" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "displayName" TEXT,
  "password_hash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "deletedAt" TIMESTAMP(3),
  "isBanned" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Role" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "isSystem" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Permission" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "description" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RolePermission" (
  "id" TEXT NOT NULL,
  "roleId" TEXT NOT NULL,
  "permissionId" TEXT NOT NULL,
  CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RoleAssignment" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "roleId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdById" TEXT,
  CONSTRAINT "RoleAssignment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Station" (
  "id" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "description" TEXT,
  "genre" TEXT,
  "timezone" TEXT NOT NULL DEFAULT 'Europe/Moscow',
  "isPublic" BOOLEAN NOT NULL DEFAULT true,
  "mount" TEXT,
  "streamUrl" TEXT,
  "desiredState" "StationDesiredState" NOT NULL DEFAULT 'idle',
  "playbackMode" "PlaybackMode" NOT NULL DEFAULT 'sequential',
  "outputBitrateKbps" INTEGER NOT NULL DEFAULT 192,
  "transitionDefaults" JSONB,
  "announcementProfile" JSONB,
  "activePlaylistId" TEXT,
  "pendingPlaylistId" TEXT,
  "pendingSwitchMode" "PlaylistSwitchMode",
  "queueRevision" INTEGER NOT NULL DEFAULT 0,
  "shuffleCursor" JSONB,
  "runtimeSnapshot" JSONB,
  "lastEngineEventId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "Station_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Playlist" (
  "id" TEXT NOT NULL,
  "stationId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "Playlist_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PlaylistItem" (
  "id" TEXT NOT NULL,
  "playlistId" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "title" TEXT,
  "artist" TEXT,
  "durationMs" INTEGER,
  "mimeType" TEXT,
  "sizeBytes" INTEGER,
  "bucket" TEXT NOT NULL,
  "objectKey" TEXT NOT NULL,
  "versionId" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PlaylistItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DailyScheduleSlot" (
  "id" TEXT NOT NULL,
  "stationId" TEXT NOT NULL,
  "playlistId" TEXT NOT NULL,
  "startMinute" INTEGER NOT NULL,
  "label" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DailyScheduleSlot_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AnnouncementJob" (
  "id" TEXT NOT NULL,
  "stationId" TEXT NOT NULL,
  "kind" "AnnouncementKind" NOT NULL,
  "status" "AnnouncementStatus" NOT NULL DEFAULT 'queued',
  "autoplay" BOOLEAN NOT NULL DEFAULT true,
  "title" TEXT,
  "text" TEXT,
  "voiceId" TEXT,
  "language" TEXT NOT NULL DEFAULT 'ru-RU',
  "bucket" TEXT,
  "objectKey" TEXT,
  "versionId" TEXT,
  "mimeType" TEXT,
  "sizeBytes" INTEGER,
  "durationMs" INTEGER,
  "errorCode" TEXT,
  "errorMessage" TEXT,
  "sentAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AnnouncementJob_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EngineEvent" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "stationId" TEXT,
  "engineStationId" TEXT,
  "instanceId" TEXT,
  "sequence" INTEGER,
  "correlationId" TEXT,
  "payload" JSONB,
  "status" "EngineEventStatus" NOT NULL DEFAULT 'received',
  "errorMessage" TEXT,
  "occurredAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processedAt" TIMESTAMP(3),
  CONSTRAINT "EngineEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE INDEX "User_createdAt_idx" ON "User"("createdAt");
CREATE INDEX "User_deletedAt_idx" ON "User"("deletedAt");
CREATE INDEX "User_isBanned_idx" ON "User"("isBanned");

CREATE UNIQUE INDEX "Role_key_key" ON "Role"("key");
CREATE INDEX "Role_key_idx" ON "Role"("key");

CREATE UNIQUE INDEX "Permission_key_key" ON "Permission"("key");
CREATE INDEX "Permission_key_idx" ON "Permission"("key");

CREATE UNIQUE INDEX "RolePermission_roleId_permissionId_key" ON "RolePermission"("roleId", "permissionId");
CREATE INDEX "RolePermission_permissionId_idx" ON "RolePermission"("permissionId");

CREATE UNIQUE INDEX "RoleAssignment_userId_roleId_key" ON "RoleAssignment"("userId", "roleId");
CREATE INDEX "RoleAssignment_roleId_idx" ON "RoleAssignment"("roleId");

CREATE UNIQUE INDEX "Station_slug_key" ON "Station"("slug");
CREATE INDEX "Station_ownerId_idx" ON "Station"("ownerId");
CREATE INDEX "Station_slug_idx" ON "Station"("slug");
CREATE INDEX "Station_desiredState_idx" ON "Station"("desiredState");
CREATE INDEX "Station_deletedAt_idx" ON "Station"("deletedAt");

CREATE INDEX "Playlist_stationId_idx" ON "Playlist"("stationId");
CREATE INDEX "Playlist_deletedAt_idx" ON "Playlist"("deletedAt");

CREATE UNIQUE INDEX "PlaylistItem_playlistId_position_key" ON "PlaylistItem"("playlistId", "position");
CREATE INDEX "PlaylistItem_playlistId_idx" ON "PlaylistItem"("playlistId");

CREATE UNIQUE INDEX "DailyScheduleSlot_stationId_startMinute_key" ON "DailyScheduleSlot"("stationId", "startMinute");
CREATE INDEX "DailyScheduleSlot_stationId_idx" ON "DailyScheduleSlot"("stationId");
CREATE INDEX "DailyScheduleSlot_playlistId_idx" ON "DailyScheduleSlot"("playlistId");

CREATE INDEX "AnnouncementJob_stationId_idx" ON "AnnouncementJob"("stationId");
CREATE INDEX "AnnouncementJob_status_idx" ON "AnnouncementJob"("status");
CREATE INDEX "AnnouncementJob_kind_idx" ON "AnnouncementJob"("kind");

CREATE UNIQUE INDEX "EngineEvent_eventId_key" ON "EngineEvent"("eventId");
CREATE INDEX "EngineEvent_stationId_idx" ON "EngineEvent"("stationId");
CREATE INDEX "EngineEvent_type_idx" ON "EngineEvent"("type");
CREATE INDEX "EngineEvent_status_idx" ON "EngineEvent"("status");

ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RoleAssignment" ADD CONSTRAINT "RoleAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RoleAssignment" ADD CONSTRAINT "RoleAssignment_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RoleAssignment" ADD CONSTRAINT "RoleAssignment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Station" ADD CONSTRAINT "Station_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Station" ADD CONSTRAINT "Station_activePlaylistId_fkey" FOREIGN KEY ("activePlaylistId") REFERENCES "Playlist"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Station" ADD CONSTRAINT "Station_pendingPlaylistId_fkey" FOREIGN KEY ("pendingPlaylistId") REFERENCES "Playlist"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Playlist" ADD CONSTRAINT "Playlist_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlaylistItem" ADD CONSTRAINT "PlaylistItem_playlistId_fkey" FOREIGN KEY ("playlistId") REFERENCES "Playlist"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DailyScheduleSlot" ADD CONSTRAINT "DailyScheduleSlot_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DailyScheduleSlot" ADD CONSTRAINT "DailyScheduleSlot_playlistId_fkey" FOREIGN KEY ("playlistId") REFERENCES "Playlist"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnnouncementJob" ADD CONSTRAINT "AnnouncementJob_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EngineEvent" ADD CONSTRAINT "EngineEvent_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE SET NULL ON UPDATE CASCADE;
