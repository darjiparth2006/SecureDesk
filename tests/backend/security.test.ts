// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { computeWarrantyStatus } from '../../server/src/services/assetService.ts';
import { escapeCsvCell, buildCsvDocument } from '../../server/src/services/reportService.ts';
import { computeTicketSlaStatus } from '../../server/src/services/slaService.ts';
import { computeWorkloadMetrics } from '../../server/src/services/technicianService.ts';
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  isValidStatusTransition,
} from '../../server/src/services/ticketService.ts';
import {
  hashPassword,
  isAccessTokenRevoked,
  revokeAccessToken,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from '../../server/src/utils/security.ts';

describe('Authentication & Password Security', () => {
  it('hashes passwords with unique per-password scrypt salts and verifies safely', () => {
    const hashA = hashPassword('Str0ngP@ssword1');
    const hashB = hashPassword('Str0ngP@ssword1');

    expect(hashA).toMatch(/^scrypt:[a-f0-9]+:[a-f0-9]+$/);
    expect(hashA).not.toEqual(hashB);
    expect(verifyPassword('Str0ngP@ssword1', hashA)).toBe(true);
    expect(verifyPassword('WrongPassword', hashA)).toBe(false);
    expect(verifyPassword('Str0ngP@ssword1', null)).toBe(false);
  });

  it('signs HS256 JWT tokens, rejects tampered tokens, and supports jti revocation', () => {
    const signed = signAccessToken({
      userId: '11111111-1111-4111-8111-111111111111',
      organizationId: '22222222-2222-4222-8222-222222222222',
      roleCode: 'admin',
      email: 'admin@northbridge.io',
    });

    const verified = verifyAccessToken(signed.token);
    expect(verified).not.toBeNull();
    expect(verified?.role).toBe('ADMIN');
    expect(verified?.email).toBe('admin@northbridge.io');

    // Tampered signature must fail verification
    const tampered = `${signed.token.slice(0, -4)}zzzz`;
    expect(verifyAccessToken(tampered)).toBeNull();

    // Oversized token must be rejected immediately
    expect(verifyAccessToken('a'.repeat(5000))).toBeNull();

    // Revocation check
    revokeAccessToken(signed.payload.jti, signed.payload.exp);
    expect(isAccessTokenRevoked(signed.payload.jti)).toBe(true);
    expect(verifyAccessToken(signed.token)).toBeNull();
  });
});

describe('Ticket Workflow, MIME Allowlist & CSV Formula Hardening', () => {
  it('enforces valid ticket status transitions and blocks invalid shortcuts', () => {
    expect(isValidStatusTransition('OPEN', 'IN_PROGRESS')).toBe(true);
    expect(isValidStatusTransition('CLOSED', 'OPEN')).toBe(true);
    expect(isValidStatusTransition('CLOSED', 'IN_PROGRESS')).toBe(false);
    expect(isValidStatusTransition('RESOLVED', 'WAITING')).toBe(false);
  });

  it('restricts attachment metadata MIME types to safe office/image/archive formats', () => {
    expect(ALLOWED_ATTACHMENT_MIME_TYPES.has('application/pdf')).toBe(true);
    expect(ALLOWED_ATTACHMENT_MIME_TYPES.has('image/png')).toBe(true);
    expect(ALLOWED_ATTACHMENT_MIME_TYPES.has('application/x-msdownload')).toBe(false);
    expect(ALLOWED_ATTACHMENT_MIME_TYPES.has('text/html')).toBe(false);
  });

  it('neutralizes spreadsheet formula injection in CSV exports', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`);
    expect(escapeCsvCell('+1234')).toBe("'+1234");
    expect(escapeCsvCell('-1+1')).toBe("'-1+1");
    expect(escapeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(buildCsvDocument(['Ticket', 'Formula'], [['SD-1001', '=1+1']])).toBe(
      'Ticket,Formula\r\nSD-1001,\'=1+1'
    );
  });
});

describe('SLA, Asset Warranty & Technician Workload Engines', () => {
  it('computes accurate SLA health states across ticket lifecycle stages', () => {
    const now = new Date('2026-12-26T12:00:00Z');
    expect(
      computeTicketSlaStatus({
        status: 'OPEN',
        createdAt: '2026-12-26T11:00:00Z',
        dueAt: '2026-12-26T15:00:00Z',
        now,
      }).state
    ).toBe('ON_TRACK');

    expect(
      computeTicketSlaStatus({
        status: 'OPEN',
        createdAt: '2026-12-26T08:00:00Z',
        dueAt: '2026-12-26T12:30:00Z',
        now,
      }).state
    ).toBe('AT_RISK');

    expect(
      computeTicketSlaStatus({
        status: 'IN_PROGRESS',
        createdAt: '2026-12-26T08:00:00Z',
        dueAt: '2026-12-26T11:00:00Z',
        now,
      }).state
    ).toBe('BREACHED');

    expect(
      computeTicketSlaStatus({
        status: 'WAITING',
        createdAt: '2026-12-26T10:00:00Z',
        dueAt: '2026-12-26T14:00:00Z',
        now,
      }).state
    ).toBe('PAUSED');

    expect(
      computeTicketSlaStatus({
        status: 'RESOLVED',
        createdAt: '2026-12-26T08:00:00Z',
        dueAt: '2026-12-26T12:00:00Z',
        resolvedAt: '2026-12-26T11:30:00Z',
        now,
      }).state
    ).toBe('MET');
  });

  it('classifies asset warranty status and technician workload levels accurately', () => {
    const now = new Date('2026-12-26T00:00:00Z');
    expect(computeWarrantyStatus(new Date('2026-10-01T00:00:00Z'), now)).toBe('EXPIRED');
    expect(computeWarrantyStatus(new Date('2027-02-01T00:00:00Z'), now)).toBe('EXPIRING_SOON');
    expect(computeWarrantyStatus(new Date('2028-06-01T00:00:00Z'), now)).toBe('ACTIVE');

    expect(computeWorkloadMetrics(3, 10, true).workloadStatus).toBe('AVAILABLE');
    expect(computeWorkloadMetrics(7, 10, true).workloadStatus).toBe('BUSY');
    expect(computeWorkloadMetrics(9, 10, true).workloadStatus).toBe('OVERLOADED');
    expect(computeWorkloadMetrics(2, 10, false).workloadStatus).toBe('UNAVAILABLE');
  });
});
