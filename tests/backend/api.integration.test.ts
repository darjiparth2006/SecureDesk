// @vitest-environment node
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApiApp } from '../../server/src/app.ts';

const app = createApiApp();

describe('SecureDesk Express API Integration & Security Controls', () => {
  it('returns service health and security headers without exposing X-Powered-By', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.service).toBe('SecureDesk API');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.headers['ratelimit-limit']).toBeTruthy();
  });

  it('rejects untrusted CORS origins with HTTP 403 CORS_ORIGIN_DENIED instead of 500', async () => {
    const res = await request(app)
      .get('/api/health')
      .set('Origin', 'https://untrusted-evil.example');
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('CORS_ORIGIN_DENIED');
  });

  it('allows configured localhost origin via CORS', async () => {
    const res = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:3000');
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');
  });

  it('validates authentication payloads with Zod before hitting the database', async () => {
    const invalidLogin = await request(app).post('/api/auth/login').send({ email: 'not-an-email' });
    expect(invalidLogin.status).toBe(400);
    expect(invalidLogin.body.error.code).toBe('VALIDATION_ERROR');

    const weakPassword = await request(app).post('/api/auth/register').send({
      fullName: 'Test User',
      email: 'test@northbridge.io',
      password: 'short',
    });
    expect(weakPassword.status).toBe(400);
    expect(weakPassword.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('validates AI assistant request bodies and enforces rate-limit headers', async () => {
    const res = await request(app).post('/api/ai/analyze-ticket').send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.headers['ratelimit-limit']).toBe('30');
  });

  it('returns structured 503 DATABASE_NOT_CONFIGURED across protected domain routes when DB is unset', async () => {
    const endpoints = [
      '/api/tickets',
      '/api/assets',
      '/api/employees',
      '/api/technicians',
      '/api/sla/configurations',
      '/api/notifications',
      '/api/reports/overview',
      '/api/activity',
    ];

    for (const path of endpoints) {
      const res = await request(app).get(path);
      expect(res.status).toBe(503);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('DATABASE_NOT_CONFIGURED');
    }
  });

  it('returns structured 404 NOT_FOUND for unknown API routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
