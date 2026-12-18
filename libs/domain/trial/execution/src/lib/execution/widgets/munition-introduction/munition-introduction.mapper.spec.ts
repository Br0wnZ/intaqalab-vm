import { TemperatureUnitEnum } from '@intaqalab/models';
import { describe, expect, it } from 'vitest';

import type { ShotMunitionResponse } from '../../models';
import {
  mapMunitionStateToRequest,
  mapPlanningSeriesToOptions,
  mapRemoteToMunitionState,
  mapShotMunitionResponseToLocalComponentIds,
  mapShotsToDisparoOptions,
  numToField,
  parseNum,
  resolveMunitionRequestComponentId,
  toDateTimeLocalInput,
  toUtcIsoDateTime,
} from './munition-introduction.mapper';

describe('munition-introduction.mapper', () => {
  describe('numToField & parseNum', () => {
    it('should convert numbers to InputFieldValue and parse them back', () => {
      expect(numToField(null)).toBeNull();
      expect(numToField(undefined)).toBeNull();
      expect(numToField(42.5, 'g')).toEqual({ value: '42.5', unit: 'g' });

      expect(parseNum(null)).toBeNull();
      expect(parseNum({ value: '42.5', unit: 'g' })).toBe(42.5);
      expect(parseNum({ value: '42,5', unit: 'g' })).toBe(42.5);
      expect(parseNum({ value: '', unit: 'g' })).toBeNull();
      expect(parseNum({ value: 'abc', unit: 'g' })).toBeNull();
    });
  });

  describe('weighing date-time conversion', () => {
    it('serializes local date-time values as UTC ISO strings with seconds', () => {
      const localValue = '2026-08-21T10:35:01';
      const expectedUtcValue = new Date(localValue).toISOString().replace(/\.\d{3}Z$/, 'Z');

      expect(toUtcIsoDateTime(localValue)).toBe(expectedUtcValue);
      expect(toUtcIsoDateTime(localValue)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
      expect(toDateTimeLocalInput(expectedUtcValue)).toBe(toDateTimeLocalInput(localValue));
    });
  });

  describe('mapPlanningSeriesToOptions & mapShotsToDisparoOptions', () => {
    it('should map planning series and fallback', () => {
      const series = [{ id: 's-1', name: 'Calentamiento' }];
      expect(mapPlanningSeriesToOptions(series)).toEqual([{ value: 's-1', label: 'Calentamiento' }]);
      expect(mapPlanningSeriesToOptions(null, [{ value: 'fb', label: 'FB' }])).toEqual([{ value: 'fb', label: 'FB' }]);
    });

    it('should map shots and fallback', () => {
      const shots = [{ shotId: 'sh-1' }, { shotId: 'sh-2' }];
      expect(mapShotsToDisparoOptions(shots)).toEqual([
        { value: 'sh-1', label: 'Disparo 1' },
        { value: 'sh-2', label: 'Disparo 2' },
      ]);
      expect(mapShotsToDisparoOptions(null, [{ value: 'fb', label: 'FB' }])).toEqual([{ value: 'fb', label: 'FB' }]);
    });

    it('should use planning globalNumber matched by shot ID for progress shots', () => {
      const progressShots = [{ shotId: 'shot-b' }, { shotId: 'shot-a' }, { shotId: 'shot-legacy' }];
      const planningShots = [
        { id: 'shot-a', globalNumber: 12 },
        { id: 'shot-b', globalNumber: 4 },
      ];

      expect(mapShotsToDisparoOptions(progressShots, [], planningShots)).toEqual([
        { value: 'shot-b', label: 'Disparo 4' },
        { value: 'shot-a', label: 'Disparo 12' },
        { value: 'shot-legacy', label: 'Disparo 3' },
      ]);
    });
  });

  describe('mapRemoteToMunitionState', () => {
    it('should return empty objects if response has no components', () => {
      const res: ShotMunitionResponse = { munitionData: [] };
      expect(mapRemoteToMunitionState(res)).toEqual({
        identificacion: {},
        weight: {},
        weightDataByBalance: {},
        acondicionamiento: {},
      });
      expect(mapRemoteToMunitionState(null)).toEqual({
        identificacion: {},
        weight: {},
        weightDataByBalance: {},
        acondicionamiento: {},
      });
    });

    it('should preserve climatic chamber IDs from the server as select values', () => {
      const res: ShotMunitionResponse = {
        munitionData: [{ componentId: 'comp-1', conditioningData: { climaticChamberId: 21045 } }],
      };

      expect(mapRemoteToMunitionState(res).acondicionamiento.camara).toBe('21045');
    });

    it('should map a single-balance weightData array to weightDataByBalance', () => {
      const res: ShotMunitionResponse = {
        munitionData: [
          {
            componentId: 'comp-1',
            identificationData: {
              denominationId: 'den-1',
              batch: 'LOT-1',
              clientNumber: 'CL-1',
              fuseWorkingModeId: 'fwm-1',
              fuseGraduation: 5.5,
              loadingZone: 'Z2',
              observations: 'Ident OK',
            },
            weightData: [
              {
                balanceId: 101,
                weight: 120.5,
                weightAdded: 10,
                weightRemoved: 2,
                weighingDateTime: '2026-08-27T10:00:00Z',
                weighingRange: '0-500',
                observations: 'Weight OK',
              },
            ],
            conditioningData: {
              climaticChamberId: 202,
              chamberEntryDateTime: '2026-08-27T08:00:00Z',
              chamberExitDateTime: '2026-08-27T10:00:00Z',
              temperature: 20,
              temperatureUnit: 'CELSIUS',
              temperatureReadOnly: true,
              programmedTemperature: 21,
              chamberTime: '02:00:00',
              observations: 'Chamber OK',
            },
          },
        ],
      };

      const mapped = mapRemoteToMunitionState(res);

      expect(mapped.identificacion).toEqual({
        componente: 'comp-1',
        denominacion: 'den-1',
        lote: 'LOT-1',
        numeroCliente: 'CL-1',
        modoFuncionamiento: 'fwm-1',
        graduacionEspoleta: 5.5,
        loadingZone: 'Z2',
        cantidad: null,
        observaciones: 'Ident OK',
      });

      // weightDataByBalance: key is '101' (unknown balanceId → kept as string)
      expect(mapped.weightDataByBalance['101']).toEqual({
        componente: 'comp-1',
        balance: '101',
        weight: 120.5,
        weightAdded: 10,
        weightRemoved: 2,
        weighingDateTime: '2026-08-27T10:00:00Z',
        weighingRange: '0-500',
        observations: 'Weight OK',
      });

      // Active weight = first entry
      expect(mapped.weight).toEqual(mapped.weightDataByBalance['101']);

      expect(mapped.acondicionamiento).toMatchObject({
        camara: '202',
        componente: 'comp-1',
        temperatura: 20,
        temperaturaUnit: 'CELSIUS',
        temperaturaReadOnly: true,
        temperaturaCorregida: 21,
        observaciones: 'Chamber OK',
      });
      const localEntry = mapped.acondicionamiento.fechaHoraEntrada;
      const localExit = mapped.acondicionamiento.fechaHoraSalida;
      if (!localEntry || !localExit) throw new Error('Mapped conditioning dates are missing');
      expect(new Date(localEntry).toISOString()).toBe('2026-08-27T08:00:00.000Z');
      expect(new Date(localExit).toISOString()).toBe('2026-08-27T10:00:00.000Z');
    });

    it('should map known balanceIds to frontend keys (bal-01, bal-02)', () => {
      const res: ShotMunitionResponse = {
        munitionData: [
          {
            componentId: 'comp-1',
            weightData: [
              { balanceId: 21031, weight: 40 },
              { balanceId: 21032, weight: 41 },
            ],
          },
        ],
      };

      const mapped = mapRemoteToMunitionState(res);

      expect(Object.keys(mapped.weightDataByBalance)).toEqual(['bal-01', 'bal-02']);
      expect(mapped.weightDataByBalance['bal-01'].weight).toBe(40);
      expect(mapped.weightDataByBalance['bal-02'].weight).toBe(41);
      // Active weight = first balance (bal-01)
      expect(mapped.weight.balance).toBe('bal-01');
    });

    it('should return empty weightDataByBalance if weightData is null or empty', () => {
      const res: ShotMunitionResponse = {
        munitionData: [{ componentId: 'comp-1', weightData: null }],
      };
      const mapped = mapRemoteToMunitionState(res);
      expect(mapped.weightDataByBalance).toEqual({});
      expect(mapped.weight).toEqual({ componente: 'comp-1', balance: null });
    });

    it('should map specific component when targetComponentId is passed and reset balance', () => {
      const res: ShotMunitionResponse = {
        munitionData: [
          {
            componentId: 'granada-01',
            identificationData: { denominationId: 'den-01' },
            weightData: [{ balanceId: 21031, weight: 43.5 }],
          },
          {
            componentId: 'espoleta-01',
            identificationData: { denominationId: 'den-02' },
            weightData: [{ balanceId: 21032, weight: 520 }],
          },
        ],
      };

      const mappedGranada = mapRemoteToMunitionState(res, 'granada-01');
      expect(mappedGranada.identificacion.denominacion).toBe('den-01');
      expect(mappedGranada.weight.balance).toBe('bal-01');
      expect(mappedGranada.weight.weight).toBe(43.5);

      const mappedEspoleta = mapRemoteToMunitionState(res, 'espoleta-01');
      expect(mappedEspoleta.identificacion.denominacion).toBe('den-02');
      expect(mappedEspoleta.weight.balance).toBe('bal-02');
      expect(mappedEspoleta.weight.weight).toBe(520);
    });
  });

  describe('mapMunitionStateToRequest', () => {
    it('sends denomination UUID and batch value unchanged', () => {
      const denominationId = '550e8400-e29b-41d4-a716-446655440212';
      const preservedDenominationId = '550e8400-e29b-41d4-a716-446655440213';
      const batch = 'LOT-HE-2026-01';

      const request = mapMunitionStateToRequest({
        componentId: 'comp-1',
        identificacion: { denominacion: denominationId, lote: batch },
        weightDataByBalance: {},
        acondicionamiento: {},
        existingComponents: [
          {
            componentId: 'comp-2',
            identificationData: { denominationId: preservedDenominationId, batch: 'LOT-HE-2026-02' },
          },
        ],
      });

      expect(request.components[0]?.identificationData).toMatchObject({ denominationId, batch });
      expect(request.components[1]?.identificationData).toMatchObject({
        denominationId: preservedDenominationId,
        batch: 'LOT-HE-2026-02',
      });
    });

    it('preserves remote runtime data when saving identification only', () => {
      const request = mapMunitionStateToRequest({
        componentId: 'comp-1',
        identificacion: { denominacion: '42', observaciones: 'Prepared identification' },
        weightDataByBalance: {},
        acondicionamiento: { fechaHoraEntrada: 'new-local-date' },
        identificationOnly: true,
        existingComponents: [
          {
            componentId: 'comp-1',
            identificationData: { modules: 6 },
            weightData: [{ balanceId: 21031, weight: 43.567891, weighingDateTime: '2026-08-21T10:34:12Z' }],
            conditioningData: {
              climaticChamberId: 21045,
              chamberEntryDateTime: '2026-08-21T08:00:32Z',
              chamberExitDateTime: null,
              observations: 'Remote conditioning',
            },
          },
        ],
      });
      expect(request.components[0]?.identificationData?.observations).toBe('Prepared identification');
      expect(request.components[0]?.identificationData?.modules).toBe(6);
      expect(request.components[0]?.weightData).toEqual([
        { balanceId: 21031, weight: 43.567891, weighingDateTime: '2026-08-21T10:34:12Z' },
      ]);
      expect(request.components[0]?.conditioningData).toEqual({
        climaticChamberId: 21045,
        chamberEntryDateTime: '2026-08-21T08:00:32Z',
        chamberExitDateTime: null,
        observations: 'Remote conditioning',
      });
    });

    it('does not create runtime data for new identification-only components', () => {
      const request = mapMunitionStateToRequest({
        componentId: 'comp-1',
        identificacion: { denominacion: '42' },
        weightDataByBalance: {},
        acondicionamiento: { camara: '21045' },
        identificationOnly: true,
      });
      expect(request.components[0]?.weightData).toBeNull();
      expect(request.components[0]?.conditioningData).toBeNull();
    });

    it('should build weightData array from weightDataByBalance', () => {
      const req = mapMunitionStateToRequest({
        componentId: 'comp-1',
        identificacion: {
          denominacion: '1',
          lote: 'LOT-1',
          numeroCliente: 'CL-1',
          modoFuncionamiento: 'fwm-1',
          graduacionEspoleta: 5.5,
          observaciones: 'Ident obs',
        },
        weightDataByBalance: {
          'bal-01': {
            componente: 'comp-1',
            balance: 'bal-01',
            weight: 40,
            weightAdded: null,
            weightRemoved: null,
            weighingDateTime: '2026-08-27T10:00:00Z',
            weighingRange: '0-500',
            observations: 'Weight bal-01',
          },
          'bal-02': {
            componente: 'comp-1',
            balance: 'bal-02',
            weight: 41,
            weightAdded: null,
            weightRemoved: null,
            weighingDateTime: '2026-08-27T10:05:00Z',
            weighingRange: '0-2000',
            observations: 'Weight bal-02',
          },
        },
        acondicionamiento: {
          camara: 'camara-01',
          fechaHoraEntrada: '2026-08-27T08:00:00Z',
          fechaHoraSalida: '2026-08-27T10:00:00Z',
          observaciones: 'Conditioning obs',
        },
      });

      expect(req.components).toHaveLength(1);
      const comp = req.components[0];
      expect(comp.componentId).toBe('comp-1');
      expect(comp.identificationData?.denominationId).toBe('1');

      // weightData is now an array
      expect(Array.isArray(comp.weightData)).toBe(true);
      expect(comp.weightData).toHaveLength(2);

      const bal01Entry = comp.weightData?.find((e) => e.balanceId === 21031);
      expect(bal01Entry?.weight).toBe(40);

      const bal02Entry = comp.weightData?.find((e) => e.balanceId === 21032);
      expect(bal02Entry?.weight).toBe(41);

      expect(comp.conditioningData?.climaticChamberId).toBe(21045);
    });

    it('serializes conditioning entry and exit timestamps as UTC ISO strings with seconds', () => {
      const entryDate = '2026-08-21T10:35:01';
      const exitDate = '2026-08-21T11:35:02';
      const request = mapMunitionStateToRequest({
        componentId: 'comp-1',
        identificacion: {},
        weightDataByBalance: {},
        acondicionamiento: {
          fechaHoraEntrada: entryDate,
          fechaHoraSalida: exitDate,
        },
      });
      const conditioningData = request.components[0]?.conditioningData;

      expect(conditioningData?.chamberEntryDateTime).toBe(new Date(entryDate).toISOString().replace(/\.\d{3}Z$/, 'Z'));
      expect(conditioningData?.chamberExitDateTime).toBe(new Date(exitDate).toISOString().replace(/\.\d{3}Z$/, 'Z'));
      expect(conditioningData?.chamberEntryDateTime).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
      expect(conditioningData?.chamberExitDateTime).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    });

    it('sends conditioning temperature only when execution GET marks it writable', () => {
      const readOnlyRequest = mapMunitionStateToRequest({
        componentId: 'comp-readonly',
        identificacion: {},
        weightDataByBalance: {},
        acondicionamiento: {
          temperatura: 20,
          temperaturaUnit: TemperatureUnitEnum.CELSIUS,
          temperaturaReadOnly: true,
        },
      });
      const writableRequest = mapMunitionStateToRequest({
        componentId: 'comp-writable',
        identificacion: {},
        weightDataByBalance: {},
        acondicionamiento: {
          temperatura: -5,
          temperaturaUnit: TemperatureUnitEnum.CELSIUS,
          temperaturaReadOnly: false,
        },
      });

      expect(readOnlyRequest.components[0]?.conditioningData).not.toHaveProperty('temperature');
      expect(writableRequest.components[0]?.conditioningData).toMatchObject({
        temperature: -5,
        temperatureUnit: TemperatureUnitEnum.CELSIUS,
      });
    });

    it('should serialize entered weight data without a selected balance', () => {
      const weighingDateTime = '2026-08-21T10:35:01';
      const request = mapMunitionStateToRequest({
        componentId: 'comp-1',
        identificacion: {},
        weightDataByBalance: {
          __unassigned__: {
            componente: 'comp-1',
            balance: null,
            weight: 42.5,
            weightAdded: null,
            weightRemoved: null,
            weighingDateTime,
            weighingRange: null,
            observations: null,
          },
        },
        acondicionamiento: {},
      });

      expect(request.components[0]?.weightData).toEqual([
        expect.objectContaining({
          balanceId: null,
          weight: 42.5,
          weighingDateTime: toUtcIsoDateTime(weighingDateTime),
        }),
      ]);
    });

    it('should set weightData to null if weightDataByBalance is empty', () => {
      const req = mapMunitionStateToRequest({
        componentId: 'comp-1',
        identificacion: {},
        weightDataByBalance: {},
        acondicionamiento: {},
      });
      expect(req.components[0].weightData).toBeNull();
    });

    it('should preserve other components in mapMunitionStateToRequest', () => {
      const req = mapMunitionStateToRequest({
        componentId: 'granada-01',
        identificacion: { denominacion: '1' },
        weightDataByBalance: {
          'bal-01': {
            componente: 'granada-01',
            balance: 'bal-01',
            weight: 45,
            weightAdded: null,
            weightRemoved: null,
            weighingDateTime: null,
            weighingRange: null,
            observations: null,
          },
        },
        acondicionamiento: {},
        existingComponents: [
          {
            componentId: 'granada-01',
            identificationData: { denominationId: '1' },
          },
          {
            componentId: 'espoleta-01',
            identificationData: { denominationId: '2' },
            weightData: [{ balanceId: 21032, weight: 520 }],
          },
        ],
      });

      expect(req.components).toHaveLength(2);
      expect(req.components[0].componentId).toBe('granada-01');
      expect(req.components[0].identificationData?.denominationId).toBe('1');
      expect(req.components[1].componentId).toBe('espoleta-01');
      expect(req.components[1].identificationData?.denominationId).toBe('2');
      expect(req.components[1].weightData?.[0].weight).toBe(520);
    });

    it('keeps supplement quantity from Planning out of the execution API payload', () => {
      const res: ShotMunitionResponse = {
        munitionData: [
          {
            componentId: 'comp-suppl',
            identificationData: { denominationId: 'den-s1' },
          },
        ],
      };
      const state = mapRemoteToMunitionState(res);
      expect(state.identificacion.cantidad).toBeNull();

      const req = mapMunitionStateToRequest({
        componentId: 'comp-suppl',
        identificacion: {
          denominacion: 'den-s1',
          cantidad: 8,
        },
        weightDataByBalance: {},
        acondicionamiento: {},
      });
      expect(req.components[0]?.identificationData).not.toHaveProperty('quantity');
    });
  });

  describe('planning component ID mapping', () => {
    const options = [
      { value: 'type-fuze', componentId: 'comp-7' },
      { value: 'type-grenade', componentId: 'cfg-main' },
      { value: 'legacy-type' },
    ];

    it('resolves a component type ID to its planning component instance ID', () => {
      const requestComponentId = resolveMunitionRequestComponentId('type-fuze', options);
      expect(requestComponentId).toBe('comp-7');
      expect(resolveMunitionRequestComponentId('type-grenade', options)).toBe('cfg-main');
      expect(resolveMunitionRequestComponentId('legacy-type', options)).toBe('legacy-type');

      const request = mapMunitionStateToRequest({
        componentId: requestComponentId,
        identificacion: {},
        weightDataByBalance: {},
        acondicionamiento: {},
      });
      expect(request.components[0]?.componentId).toBe('comp-7');
    });

    it('maps execution response component IDs back to local type IDs', () => {
      const response: ShotMunitionResponse = {
        munitionData: [
          { componentId: 'comp-7', identificationData: { batch: 'LOT-1' } },
          { componentId: 'cfg-main', identificationData: { batch: 'LOT-3' } },
          { componentId: 'legacy-type-id', identificationData: { batch: 'LOT-2' } },
        ],
      };

      expect(mapShotMunitionResponseToLocalComponentIds(response, options).munitionData).toEqual([
        { componentId: 'type-fuze', identificationData: { batch: 'LOT-1' } },
        { componentId: 'type-grenade', identificationData: { batch: 'LOT-3' } },
        { componentId: 'legacy-type-id', identificationData: { batch: 'LOT-2' } },
      ]);
    });
  });
});
