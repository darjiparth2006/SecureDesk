-- SecureDesk Phase 2: Complete 16-model normalized schema migration

-- New Enums
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'INVITED', 'SUSPENDED', 'DEACTIVATED');
CREATE TYPE "AssetStatus" AS ENUM ('AVAILABLE', 'ASSIGNED', 'UNDER_MAINTENANCE', 'RETIRED');
CREATE TYPE "NotificationType" AS ENUM ('TICKET_CREATED', 'TICKET_ASSIGNED', 'TICKET_STATUS_UPDATED', 'COMMENT_ADDED', 'SLA_WARNING', 'ASSET_ASSIGNED', 'SYSTEM');

-- Extend existing Enums
ALTER TYPE "TicketStatus" ADD VALUE IF NOT EXISTS 'ASSIGNED';
ALTER TYPE "TicketStatus" ADD VALUE IF NOT EXISTS 'PENDING';

ALTER TYPE "AssetType" ADD VALUE IF NOT EXISTS 'KEYBOARD';
ALTER TYPE "AssetType" ADD VALUE IF NOT EXISTS 'MOUSE';
ALTER TYPE "AssetType" ADD VALUE IF NOT EXISTS 'PRINTER';
ALTER TYPE "AssetType" ADD VALUE IF NOT EXISTS 'NETWORK_DEVICE';
ALTER TYPE "AssetType" ADD VALUE IF NOT EXISTS 'SOFTWARE_LICENSE';
ALTER TYPE "AssetType" ADD VALUE IF NOT EXISTS 'OTHER';

ALTER TYPE "ActivityAction" ADD VALUE IF NOT EXISTS 'USER_LOGIN';
ALTER TYPE "ActivityAction" ADD VALUE IF NOT EXISTS 'USER_LOGOUT';
ALTER TYPE "ActivityAction" ADD VALUE IF NOT EXISTS 'USER_UPDATED';
ALTER TYPE "ActivityAction" ADD VALUE IF NOT EXISTS 'ATTACHMENT_UPLOADED';
ALTER TYPE "ActivityAction" ADD VALUE IF NOT EXISTS 'ASSET_UPDATED';
ALTER TYPE "ActivityAction" ADD VALUE IF NOT EXISTS 'ASSET_RETURNED';
ALTER TYPE "ActivityAction" ADD VALUE IF NOT EXISTS 'SETTINGS_UPDATED';

-- Update users table for authentication, status, availability, and normalized skills
ALTER TABLE "users"
    DROP COLUMN IF EXISTS "skills",
    ADD COLUMN "password_hash" TEXT,
    ADD COLUMN "account_status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN "location" TEXT,
    ADD COLUMN "avatar_url" TEXT,
    ADD COLUMN "is_available" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "last_login_at" TIMESTAMP(3);

CREATE INDEX "users_organization_id_account_status_idx" ON "users"("organization_id", "account_status");

-- Update assets table with lifecycle status
ALTER TABLE "assets"
    ADD COLUMN "status" "AssetStatus" NOT NULL DEFAULT 'AVAILABLE';

DROP INDEX IF EXISTS "assets_organization_id_device_type_idx";
CREATE INDEX "assets_organization_id_device_type_status_idx" ON "assets"("organization_id", "device_type", "status");

-- Update tickets table with SLA and AI fields
ALTER TABLE "tickets"
    ADD COLUMN "first_response_at" TIMESTAMP(3),
    ADD COLUMN "closed_at" TIMESTAMP(3),
    ADD COLUMN "resolution_minutes" INTEGER,
    ADD COLUMN "resolution_summary" TEXT,
    ADD COLUMN "ai_summary" TEXT,
    ADD COLUMN "ai_suggested_priority" "TicketPriority";

CREATE INDEX "tickets_due_at_idx" ON "tickets"("due_at");

-- Update activity_logs with IP metadata
ALTER TABLE "activity_logs"
    ADD COLUMN "ip_address" TEXT;

CREATE INDEX "activity_logs_actor_id_idx" ON "activity_logs"("actor_id");

-- Create technician_skills
CREATE TABLE "technician_skills" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "skill_name" TEXT NOT NULL,
    "proficiency" TEXT NOT NULL DEFAULT 'INTERMEDIATE',
    "years_of_exp" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "technician_skills_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "technician_skills_user_id_skill_name_key" ON "technician_skills"("user_id", "skill_name");
CREATE INDEX "technician_skills_skill_name_idx" ON "technician_skills"("skill_name");

ALTER TABLE "technician_skills"
    ADD CONSTRAINT "technician_skills_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Create asset_assignments
CREATE TABLE "asset_assignments" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "assigned_by_id" UUID,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "returned_at" TIMESTAMP(3),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "asset_assignments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "asset_assignments_organization_id_asset_id_idx" ON "asset_assignments"("organization_id", "asset_id");
CREATE INDEX "asset_assignments_user_id_returned_at_idx" ON "asset_assignments"("user_id", "returned_at");

ALTER TABLE "asset_assignments"
    ADD CONSTRAINT "asset_assignments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "asset_assignments_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "asset_assignments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "asset_assignments_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Create ticket_attachments
CREATE TABLE "ticket_attachments" (
    "id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "storage_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_attachments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ticket_attachments_storage_key_key" ON "ticket_attachments"("storage_key");
CREATE INDEX "ticket_attachments_ticket_id_idx" ON "ticket_attachments"("ticket_id");
CREATE INDEX "ticket_attachments_uploaded_by_id_idx" ON "ticket_attachments"("uploaded_by_id");

ALTER TABLE "ticket_attachments"
    ADD CONSTRAINT "ticket_attachments_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "ticket_attachments_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Create ticket_history
CREATE TABLE "ticket_history" (
    "id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "actor_id" UUID,
    "field_name" TEXT NOT NULL,
    "old_value" TEXT,
    "new_value" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_history_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ticket_history_ticket_id_created_at_idx" ON "ticket_history"("ticket_id", "created_at");
CREATE INDEX "ticket_history_actor_id_idx" ON "ticket_history"("actor_id");

ALTER TABLE "ticket_history"
    ADD CONSTRAINT "ticket_history_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "ticket_history_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Create notifications
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "related_entity_type" TEXT,
    "related_entity_id" TEXT,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "notifications_user_id_is_read_created_at_idx" ON "notifications"("user_id", "is_read", "created_at");
CREATE INDEX "notifications_organization_id_created_at_idx" ON "notifications"("organization_id", "created_at");

ALTER TABLE "notifications"
    ADD CONSTRAINT "notifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Create knowledge_base_articles
CREATE TABLE "knowledge_base_articles" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "author_id" UUID,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "view_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_base_articles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "knowledge_base_articles_organization_id_slug_key" ON "knowledge_base_articles"("organization_id", "slug");
CREATE INDEX "knowledge_base_articles_organization_id_category_is_published_idx" ON "knowledge_base_articles"("organization_id", "category", "is_published");

ALTER TABLE "knowledge_base_articles"
    ADD CONSTRAINT "knowledge_base_articles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "knowledge_base_articles_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Create sla_configurations
CREATE TABLE "sla_configurations" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "priority" "TicketPriority" NOT NULL,
    "first_response_minutes" INTEGER NOT NULL,
    "resolution_minutes" INTEGER NOT NULL,
    "escalation_minutes" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sla_configurations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "sla_configurations_organization_id_priority_key" ON "sla_configurations"("organization_id", "priority");

ALTER TABLE "sla_configurations"
    ADD CONSTRAINT "sla_configurations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Create password_reset_tokens
CREATE TABLE "password_reset_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");
CREATE INDEX "password_reset_tokens_user_id_expires_at_idx" ON "password_reset_tokens"("user_id", "expires_at");

ALTER TABLE "password_reset_tokens"
    ADD CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
