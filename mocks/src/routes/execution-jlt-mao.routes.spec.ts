import express from 'express';
import { once } from 'node:events';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { ShotJltMaoResponse } from '../fixtures/execution/execution-store';
import { executionRouter } from './execution.routes';

const plannedSeries = '3fa85f64-5717-4562-b3fc-2c963f66afa1';
const plannedShot = '3fa85f64-5717-4562-b3fc-2c963f66bfa1';
const manualSeries = '3fa85f64-5717-4562-b3fc-2c963f66afa3';
const manualShot = '3fa85f64-5717-4562-b3fc-2c963f66bfa5';

describe('JLT MAO execution routes', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json(), executionRouter);
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing mock server address');
    baseUrl = `http://127.0.0.1:${address.port}/center/fire-trials`;
  });
  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  });
  const shotUrl = (trial: string, series = plannedSeries, shot = plannedShot) =>
    `${baseUrl}/${trial}/execution/jlt-mao/series/${series}/shots/${shot}`;
  const send = (url: string, body: object, method = 'PUT') =>
    fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  it('resolves planned zero values, permissions, default B-4 and full-precision Calibry results', async () => {
    const response = await fetch(shotUrl('w15-read'));
    expect(response.status).toBe(200);
    const body: ShotJltMaoResponse = await response.json();
    expect(body.jltMaoData).toMatchObject({
      picketId: 21250,
      lineOfFireOrientation: 0,
      lineOfFireOrientationUnit: 'DEGREES',
      lineOfFireOrientationReadOnly: true,
      shootingAngleReadOnly: true,
    });
    expect(body.jltMaoData).not.toHaveProperty('stakeId');
    expect(body.calibryCalculation?.status).toBe('UP_TO_DATE');
    expect(body.calibryResult?.calculatedAngularDifference).toBe(-3054.652735081932);
    expect(body.calibryResult?.picketBearingUnit).toBe('MILS');
  });

  it.each(['shootingAngle', 'lineOfFireOrientation', 'fuseGraduation'])(
    'rejects writing planned %s even when explicitly clearing it',
    async (field) => {
      const url = shotUrl(`w15-readonly-${field}`);
      const before: ShotJltMaoResponse = await (await fetch(url)).json();
      expect(before.jltMaoData?.[`${field}ReadOnly` as keyof NonNullable<ShotJltMaoResponse['jltMaoData']>]).toBe(true);
      expect((await send(url, { [field]: null })).status).toBe(400);
      expect(await (await fetch(url)).json()).toEqual(before);
    },
  );

  it('validates every bulk destination before changing the first editable shot', async () => {
    const trial = 'w15-atomic';
    const url = shotUrl(trial, manualSeries, manualShot);
    const before: ShotJltMaoResponse = await (await fetch(url)).json();
    const response = await send(
      `${baseUrl}/${trial}/execution/jlt-mao/bulk-configuration`,
      {
        assignedShotIds: [manualShot, plannedShot],
        shootingAngle: 3.46,
        theoreticalInitialVelocity: 999,
      },
      'POST',
    );
    expect(response.status).toBe(400);
    expect(await (await fetch(url)).json()).toEqual(before);
  });

  it('persists picketId and angular difference without converting or rounding and keeps omitted data', async () => {
    const trial = 'w15-write';
    const url = shotUrl(trial, manualSeries, manualShot);
    const before: ShotJltMaoResponse = await (await fetch(url)).json();
    const response = await send(url, {
      picketId: 21251,
      angularDifference: 3.46123456789,
      angularDifferenceUnit: 'MILS',
    });
    expect(response.status).toBe(200);
    const body: ShotJltMaoResponse = await response.json();
    expect(body.jltMaoData).toMatchObject({
      picketId: 21251,
      angularDifference: 3.46123456789,
      angularDifferenceUnit: 'MILS',
      theoreticalInitialVelocity: before.jltMaoData?.theoreticalInitialVelocity,
    });
    expect(body.calibryCalculation?.status).toBe('PENDING');
    expect(body.calibryResult).toBeNull();
    await fetch(`${baseUrl}/${trial}/execution/calibry-calculation?procedure=CET_MAO`, { method: 'POST' });
    const calculated: ShotJltMaoResponse = await (await fetch(url)).json();
    expect(calculated.calibryResult?.actualLineOfFireOrientation).toBe(3058.113969649822);
    expect(calculated.calibryResult?.calculatedAngularDifference).toBeNull();
  });

  it('accepts angular-difference-only bulk updates and rejects legacy or fractional picket IDs', async () => {
    const trial = 'w15-bulk';
    const url = `${baseUrl}/${trial}/execution/jlt-mao/bulk-configuration`;
    expect((await send(url, { assignedShotIds: [manualShot], angularDifference: 0 }, 'POST')).status).toBe(200);
    const body: ShotJltMaoResponse = await (await fetch(shotUrl(trial, manualSeries, manualShot))).json();
    expect(body.jltMaoData?.angularDifference).toBe(0);
    expect(body.jltMaoData?.angularDifferenceUnit).toBe('MILS');
    expect((await send(shotUrl(trial, manualSeries, manualShot), { stakeId: 'legacy' })).status).toBe(400);
    expect((await send(url, { assignedShotIds: [manualShot], picketId: 1.5 }, 'POST')).status).toBe(400);
  });
});
