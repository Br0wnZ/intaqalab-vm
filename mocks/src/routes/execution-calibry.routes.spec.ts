import express from 'express';
import { once } from 'node:events';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { getCalibryCalculation } from '../fixtures/execution/calibry-calculation-dispatcher';
import { executionRouter } from './execution.routes';

describe('Calibry execution routes', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(executionRouter);
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing mock server address');
    baseUrl = `http://127.0.0.1:${address.port}/center-1/fire-trials`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  });

  it.each(['CET_SEG_VEL', 'CET_MAO', 'CET_PRES_MAN', 'CET_ACON_MUNI'] as const)(
    'returns a one-element array for procedure %s',
    async (procedure) => {
      const response = await fetch(
        `${baseUrl}/route-${procedure}/execution/calibry-calculation?procedure=${procedure}`,
        {
          method: 'POST',
        },
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual([
        {
          procedure,
          status: 'UP_TO_DATE',
          calculatedAt: expect.any(String),
          error: null,
        },
      ]);
    },
  );

  it('rejects invalid procedures', async () => {
    const response = await fetch(`${baseUrl}/route-invalid/execution/calibry-calculation?procedure=INVALID`, {
      method: 'POST',
    });
    expect(response.status).toBe(400);
  });

  it('returns all procedures when the query parameter is omitted', async () => {
    const response = await fetch(`${baseUrl}/route-all/execution/calibry-calculation`, { method: 'POST' });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject([
      { procedure: 'CET_SEG_VEL', status: 'UP_TO_DATE' },
      { procedure: 'CET_MAO', status: 'UP_TO_DATE' },
      { procedure: 'CET_PRES_MAN', status: 'UP_TO_DATE' },
      { procedure: 'CET_ACON_MUNI', status: 'UP_TO_DATE' },
    ]);
  });

  it('returns HTTP 200 with a domain error when Calibry fails', async () => {
    const response = await fetch(`${baseUrl}/route-error/execution/calibry-calculation?procedure=CET_MAO&error=true`, {
      method: 'POST',
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject([
      {
        procedure: 'CET_MAO',
        status: 'ERROR',
        error: {
          code: 'CALIBRY_UNAVAILABLE',
          message: 'Calibry is temporarily unavailable',
        },
      },
    ]);
  });

  it('returns 409 only for the same running procedure and keeps the W8 GET as an object', async () => {
    const path = `${baseUrl}/route-conflict/execution`;
    const before: { calibryCalculation: unknown } = await (await fetch(`${path}/shot-measurements`)).json();
    const pending = fetch(`${path}/calibry-calculation?procedure=CET_MAO`, { method: 'POST' });
    await vi.waitFor(() =>
      expect(
        getCalibryCalculation(
          'route-conflict',
          {
            status: 'PENDING',
            calculatedAt: null,
            error: null,
          },
          'CET_MAO',
        ).status,
      ).toBe('CALCULATING'),
    );
    const conflict = await fetch(`${path}/calibry-calculation?procedure=CET_MAO`, { method: 'POST' });
    expect(conflict.status).toBe(409);
    expect((await pending).status).toBe(200);
    const measurements = await fetch(`${path}/shot-measurements`);
    expect(measurements.status).toBe(200);
    const body: { calibryCalculation: unknown } = await measurements.json();
    expect(body.calibryCalculation).toEqual(before.calibryCalculation);
    expect(Array.isArray(body.calibryCalculation)).toBe(false);
    expect(body.calibryCalculation).not.toHaveProperty('procedure');
  });
});
