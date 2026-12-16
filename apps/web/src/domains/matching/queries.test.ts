import { describe, expect, it, vi } from 'vitest';
import type { DbExecutor } from '@/lib/db';
import { getLatestJobMatches } from './queries';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/redis/client', () => ({ getRedis: () => null }));

function selectQuery(result: unknown) {
  const promise = Promise.resolve(result);
  const query = {
    from: () => query,
    where: () => query,
    orderBy: () => query,
    leftJoin: () => query,
    limit: () => query,
    offset: () => query,
    then: promise.then.bind(promise),
  };
  return query;
}

function mockExecutor(results: unknown[]): DbExecutor {
  return {
    select: vi.fn(() => selectQuery(results.shift())),
  } as unknown as DbExecutor;
}

describe('getLatestJobMatches', () => {
  it('returns a pending outbox timestamp when no run exists', async () => {
    const pendingAt = new Date();
    const executor = mockExecutor([[], [{ nextAttemptAt: pendingAt }]]);

    await expect(
      getLatestJobMatches(executor, 'job-1', { page: 1, pageSize: 20 }),
    ).resolves.toEqual({
      run: null,
      failedRun: null,
      matches: [],
      total: 0,
      pendingAt,
    });
  });

  it('does not treat an older pending event as newer than the latest run', async () => {
    const createdAt = new Date('2026-12-02T15:00:00.000Z');
    const executor = mockExecutor([
      [
        {
          id: 'run-1',
          jobId: 'job-1',
          triggerType: 'MANUAL',
          status: 'COMPLETED',
          criteriaVersion: 1,
          scoringVersion: 'v1',
          candidateCount: 0,
          eligibleCount: 0,
          error: null,
          createdAt,
          startedAt: null,
          completedAt: createdAt,
        },
      ],
      [{ nextAttemptAt: new Date(createdAt.getTime() - 1_000) }],
      [{ total: 0 }],
      [],
    ]);

    const result = await getLatestJobMatches(executor, 'job-1', { page: 1, pageSize: 20 });

    expect(result.run?.status).toBe('COMPLETED');
    expect(result.pendingAt).toBeNull();
  });

  it('shows the last completed shortlist while retaining the latest failed run', async () => {
    const completedAt = new Date('2026-12-02T15:00:00.000Z');
    const failedAt = new Date('2026-12-02T15:05:00.000Z');
    const completedRun = {
      id: 'run-completed',
      jobId: 'job-1',
      triggerType: 'MANUAL',
      status: 'COMPLETED',
      criteriaVersion: 1,
      scoringVersion: 'v4',
      candidateCount: 13,
      eligibleCount: 1,
      error: null,
      createdAt: completedAt,
      startedAt: completedAt,
      completedAt,
    };
    const failedRun = {
      ...completedRun,
      id: 'run-failed',
      status: 'FAILED',
      error: 'UndefinedTable: relation "embeddings" does not exist',
      createdAt: failedAt,
      startedAt: failedAt,
      completedAt: failedAt,
    };
    const executor = mockExecutor([
      [failedRun],
      [],
      [completedRun],
      [{ total: 1 }],
      [
        {
          match: {
            id: 'match-1',
            applicantId: 'applicant-1',
            score: 84,
            reviewStatus: 'NEW',
            reviewReasonCode: null,
            reviewNote: null,
            applicantResponse: null,
            refusalReasonCode: null,
            summary: 'Exact skill match',
          },
          fullName: 'TEST Applicant Recheck',
        },
      ],
      [],
    ]);

    const result = await getLatestJobMatches(executor, 'job-1', { page: 1, pageSize: 20 });

    expect(result.run?.id).toBe('run-completed');
    expect(result.run?.completedAt).toEqual(completedAt);
    expect(result.failedRun?.id).toBe('run-failed');
    expect(result.failedRun?.error).toContain('embeddings');
    expect(result.total).toBe(1);
    expect(result.matches).toMatchObject([
      { applicantId: 'applicant-1', fullName: 'TEST Applicant Recheck', score: 84 },
    ]);
  });
});
