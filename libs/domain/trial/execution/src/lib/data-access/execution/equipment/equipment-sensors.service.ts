import { httpResource } from '@angular/common/http';
import { Injector, Service, inject, signal } from '@angular/core';
import { injectPlanningEndpoint } from '@intaqalab/config';

import type { EquipmentSensor, EquipmentSensorListResponse } from '../../../execution/models';
import { planningUrl } from '../shared/execution-endpoints';
import { awaitResourceValue } from '../shared/resource-await';

interface EquipmentSensorsParams {
  itemId: number;
}

@Service()
export class EquipmentSensorsService {
  readonly #planningUrl = injectPlanningEndpoint();
  readonly #injector = inject(Injector);
  readonly #params = signal<EquipmentSensorsParams | null>(null);

  readonly #sensorsResource = httpResource<EquipmentSensorListResponse>(() => {
    const params = this.#params();
    if (!params) return undefined;

    return {
      url: planningUrl(this.#planningUrl, 'equipment', 'items', params.itemId, 'sensors'),
      method: 'GET',
    };
  });

  async loadSensors(itemId: number): Promise<EquipmentSensor[]> {
    if (!Number.isInteger(itemId) || itemId <= 0) return [];

    this.#params.set({ itemId });
    const response = await awaitResourceValue(this.#sensorsResource, this.#injector);
    return response.items ?? [];
  }
}
