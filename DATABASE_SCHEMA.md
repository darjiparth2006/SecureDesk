# SecureDesk — PostgreSQL Database Schema

SecureDesk uses **PostgreSQL** managed by **Prisma ORM** (`server/prisma/schema.prisma`).  
All primary keys are **UUIDs** (`@db.Uuid`), all multi-tenant tables are scoped to `organization_id`, and all tables include `created_at` and `updated_at` timestamps.

## Entities (16 Models)

| Model | Table | Purpose | Key Constraints / Indexes |
| :--- | :--- | :--- | :--- |
| `Organization` | `organizations` | Multi-tenant root record | `slug` unique |
| `Role` | `roles` | RBAC definitions (`ADMIN`, `TECHNICIAN`, `EMPLOYEE`) | unique `(organization_id, code)` |
| `Department` | `departments` | Cost centers and org units | unique `(organization_id, code)` |
| `User` | `users` | Staff, technicians, and admins (`password_hash`, `account_status`) | unique `(organization_id, email)`, `(organization_id, employee_code)` |
| `TechnicianSkill` | `technician_skills` | Normalized skills & proficiency per technician | unique `(user_id, skill_name)` |
| `Asset` | `assets` | Hardware & software assets (`status`, `warranty_status`, `condition`) | unique `(organization_id, asset_tag)`, `(organization_id, serial_number)` |
| `AssetAssignment` | `asset_assignments` | Full assignment & return audit history | indexed `(organization_id, asset_id)`, `(user_id, returned_at)` |
| `Ticket` | `tickets` | Support incidents with SLA timestamps & optional AI metadata | unique `(organization_id, ticket_number)`, indexed `(organization_id, status, priority)` |
| `TicketComment` | `ticket_comments` | Public replies & internal technician notes | indexed `(ticket_id, created_at)` |
| `TicketAttachment` | `ticket_attachments` | Private attachment metadata (`storage_key`, `mime_type`, `size_bytes`) | unique `storage_key` |
| `TicketHistory` | `ticket_history` | Immutable field-level change history per ticket | indexed `(ticket_id, created_at)` |
| `Notification` | `notifications` | In-app notifications per user | indexed `(user_id, is_read, created_at)` |
| `ActivityLog` | `activity_logs` | Security & operational audit log | indexed `(organization_id, created_at)`, `(entity_type, entity_id)` |
| `KnowledgeBaseArticle` | `knowledge_base_articles` | Internal troubleshooting articles for technicians & AI RAG | unique `(organization_id, slug)` |
| `SLAConfiguration` | `sla_configurations` | First response, resolution & escalation targets by priority | unique `(organization_id, priority)` |
| `PasswordResetToken` | `password_reset_tokens` | One-time hashed password reset tokens | unique `token_hash`, indexed `(user_id, expires_at)` |

## Migrations

- `0001_init/migration.sql` — Initial core tables (`organizations`, `roles`, `departments`, `users`, `assets`, `tickets`, `ticket_comments`, `activity_logs`).
- `0002_full_securedesk_schema/migration.sql` — Additive migration adding the remaining 8 normalized tables, extended enums (`AccountStatus`, `AssetStatus`, `NotificationType`, expanded `TicketStatus` / `AssetType` / `ActivityAction`), and SLA/Auth/AI fields.

## Applying Migrations & Seeding

```bash
# 1. Configure server environment
export DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/securedesk?schema=public"

# 2. Validate & generate Prisma Client
npm run prisma:validate
npm run prisma:generate

# 3. Deploy SQL migrations
npx prisma migrate deploy --schema=server/prisma/schema.prisma

# 4. Seed initial data (requires SEED_DEMO_PASSWORD >= 10 chars)
SEED_DEMO_PASSWORD="ChangeMeNow!2026" npm run prisma:seed
```
