import crypto from 'crypto';
import dotenv from 'dotenv';
import { PrismaClient, TicketPriority, AssetType, AssetStatus, WarrantyStatus, AssetCondition } from '@prisma/client';

dotenv.config({ quiet: true });

if (!process.env.DATABASE_URL) {
  console.error('Error: DATABASE_URL must be configured before running the seed script.');
  process.exit(1);
}

const rawSeedPassword = process.env.SEED_DEMO_PASSWORD?.trim();
if (!rawSeedPassword || rawSeedPassword.length < 10) {
  console.error(
    'Error: Set SEED_DEMO_PASSWORD (min 10 characters) in your environment to hash initial seed accounts safely.'
  );
  process.exit(1);
}
const validatedSeedPassword: string = rawSeedPassword;

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

const prisma = new PrismaClient();

async function main() {
  console.log('[SecureDesk Seed] Starting idempotent database seed...');

  const org = await prisma.organization.upsert({
    where: { slug: 'northbridge-meridian' },
    update: {},
    create: {
      name: 'Northbridge Meridian Corp',
      slug: 'northbridge-meridian',
      domain: 'northbridge.io',
      supportEmail: 'it-desk@northbridge.io',
      timezone: 'America/New_York',
    },
  });

  // Roles
  const roleDefinitions = [
    { code: 'ADMIN', name: 'Administrator', description: 'Full organization access', permissions: ['*'] },
    {
      code: 'TECHNICIAN',
      name: 'IT Technician',
      description: 'Ticket triage, resolution, and assigned asset operations',
      permissions: ['tickets:read', 'tickets:update', 'tickets:comment', 'assets:read', 'assets:update'],
    },
    {
      code: 'EMPLOYEE',
      name: 'Employee',
      description: 'Submit personal tickets and inspect assigned assets',
      permissions: ['tickets:create', 'tickets:read:own', 'tickets:comment:own', 'assets:read:own'],
    },
  ];

  const roles = new Map<string, string>();
  for (const r of roleDefinitions) {
    const record = await prisma.role.upsert({
      where: { organizationId_code: { organizationId: org.id, code: r.code } },
      update: {},
      create: {
        organizationId: org.id,
        code: r.code,
        name: r.name,
        description: r.description,
        permissions: r.permissions,
      },
    });
    roles.set(r.code, record.id);
  }

  // Departments
  const deptDefinitions = [
    { code: 'IT-OPS', name: 'IT Operations', costCenter: 'CC-100' },
    { code: 'ENG', name: 'Platform Engineering', costCenter: 'CC-210' },
    { code: 'FIN', name: 'Finance & Payroll', costCenter: 'CC-305' },
    { code: 'DES', name: 'Product Design', costCenter: 'CC-240' },
    { code: 'LEGAL', name: 'Legal & Compliance', costCenter: 'CC-410' },
  ];

  const departments = new Map<string, string>();
  for (const d of deptDefinitions) {
    const record = await prisma.department.upsert({
      where: { organizationId_code: { organizationId: org.id, code: d.code } },
      update: {},
      create: { organizationId: org.id, ...d },
    });
    departments.set(d.code, record.id);
  }

  // SLA Configurations
  const slaDefaults: Array<{
    priority: TicketPriority;
    firstResponseMinutes: number;
    resolutionMinutes: number;
    escalationMinutes: number;
  }> = [
    { priority: 'CRITICAL', firstResponseMinutes: 15, resolutionMinutes: 60, escalationMinutes: 45 },
    { priority: 'HIGH', firstResponseMinutes: 60, resolutionMinutes: 240, escalationMinutes: 180 },
    { priority: 'MEDIUM', firstResponseMinutes: 240, resolutionMinutes: 720, escalationMinutes: 540 },
    { priority: 'LOW', firstResponseMinutes: 480, resolutionMinutes: 2880, escalationMinutes: 2160 },
  ];

  for (const sla of slaDefaults) {
    await prisma.sLAConfiguration.upsert({
      where: { organizationId_priority: { organizationId: org.id, priority: sla.priority } },
      update: {},
      create: { organizationId: org.id, ...sla },
    });
  }

  const passwordHash = hashPassword(validatedSeedPassword);

  // Seed Users
  const admin = await prisma.user.upsert({
    where: { organizationId_email: { organizationId: org.id, email: 'elena.vance@northbridge.io' } },
    update: {},
    create: {
      organizationId: org.id,
      roleId: roles.get('ADMIN')!,
      departmentId: departments.get('IT-OPS')!,
      employeeCode: 'ADM-001',
      fullName: 'Elena Vance',
      email: 'elena.vance@northbridge.io',
      passwordHash,
      jobTitle: 'IT Operations Lead',
      location: 'New York HQ · Floor 4',
      isTechnician: false,
      isActive: true,
    },
  });

  const tech = await prisma.user.upsert({
    where: { organizationId_email: { organizationId: org.id, email: 'liam.patel@northbridge.io' } },
    update: {},
    create: {
      organizationId: org.id,
      roleId: roles.get('TECHNICIAN')!,
      departmentId: departments.get('IT-OPS')!,
      employeeCode: 'TEC-012',
      fullName: 'Liam Patel',
      email: 'liam.patel@northbridge.io',
      passwordHash,
      jobTitle: 'Senior Network & Systems Engineer',
      location: 'New York HQ · Floor 4',
      isTechnician: true,
      isActive: true,
      isAvailable: true,
      maxActiveTickets: 10,
    },
  });

  await prisma.technicianSkill.upsert({
    where: { userId_skillName: { userId: tech.id, skillName: 'WireGuard VPN' } },
    update: {},
    create: { userId: tech.id, skillName: 'WireGuard VPN', proficiency: 'EXPERT', yearsOfExp: 5 },
  });

  const employee = await prisma.user.upsert({
    where: { organizationId_email: { organizationId: org.id, email: 'marcus.chen@northbridge.io' } },
    update: {},
    create: {
      organizationId: org.id,
      roleId: roles.get('EMPLOYEE')!,
      departmentId: departments.get('ENG')!,
      employeeCode: 'EMP-108',
      fullName: 'Marcus Chen',
      email: 'marcus.chen@northbridge.io',
      passwordHash,
      jobTitle: 'Staff Infrastructure Engineer',
      location: 'New York HQ · Floor 4',
      isTechnician: false,
      isActive: true,
    },
  });

  // Seed Sample Asset
  const asset = await prisma.asset.upsert({
    where: { organizationId_assetTag: { organizationId: org.id, assetTag: 'AST-0412' } },
    update: {},
    create: {
      organizationId: org.id,
      assetTag: 'AST-0412',
      serialNumber: 'C02YM49KMD6R',
      deviceName: 'MacBook Pro 16" M3 Pro',
      deviceType: AssetType.LAPTOP,
      status: AssetStatus.ASSIGNED,
      manufacturer: 'Apple',
      model: 'MacBook Pro 16 (2024)',
      assignedToId: employee.id,
      purchaseDate: new Date('2024-03-18'),
      warrantyExpiresAt: new Date('2027-03-18'),
      warrantyStatus: WarrantyStatus.ACTIVE,
      condition: AssetCondition.EXCELLENT,
    },
  });

  // Seed Knowledge Base Article
  await prisma.knowledgeBaseArticle.upsert({
    where: { organizationId_slug: { organizationId: org.id, slug: 'macos-vpn-split-dns-reset' } },
    update: {},
    create: {
      organizationId: org.id,
      authorId: tech.id,
      slug: 'macos-vpn-split-dns-reset',
      title: 'Resolving Split-DNS Drops on macOS WireGuard VPN',
      category: 'Network & VPN',
      content:
        '1. Confirm WireGuard tunnel interface status.\n2. Run `sudo dscacheutil -flushcache && sudo killall -HUP mDNSResponder`.\n3. Verify corporate search domains using `scutil --dns`.',
      tags: ['vpn', 'macos', 'dns'],
      isPublished: true,
    },
  });

  // Seed Sample Ticket
  const ticket = await prisma.ticket.upsert({
    where: { organizationId_ticketNumber: { organizationId: org.id, ticketNumber: 'SD-1048' } },
    update: {},
    create: {
      organizationId: org.id,
      ticketNumber: 'SD-1048',
      subject: 'VPN split-tunnel failure on macOS Sequoia endpoints',
      description: 'WireGuard corporate tunnel drops DNS resolution after sleep resume.',
      category: 'Network & VPN',
      priority: 'CRITICAL',
      status: 'IN_PROGRESS',
      requesterId: employee.id,
      assigneeId: tech.id,
      assetId: asset.id,
      dueAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });

  await prisma.activityLog.create({
    data: {
      organizationId: org.id,
      actorId: admin.id,
      action: 'TICKET_ASSIGNED',
      entityType: 'Ticket',
      entityId: ticket.id,
      entityLabel: ticket.ticketNumber,
      details: 'Initial seed assignment to Liam Patel.',
    },
  });

  console.log('[SecureDesk Seed] Completed successfully.');
}

main()
  .catch((error) => {
    console.error('[SecureDesk Seed] Failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
