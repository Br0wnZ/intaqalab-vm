import { httpResource } from '@angular/common/http';
import { Service, signal } from '@angular/core';
import { injectPlanningEndpoint } from '@intaqalab/config';

import type { PlanningPicketsResponse } from '../models/planning-pickets.model';

@Service()
export class PlanningPicketsService {
  readonly #planningUrl = injectPlanningEndpoint();
  readonly #requested = signal(false);
  readonly resource = httpResource<PlanningPicketsResponse>(() =>
    this.#requested()
      ? { url: `${this.#planningUrl}/equipment/items`, params: { categoryId: 'PICKET', status: 'IN_USE' } }
      : undefined,
  );

  load(): void {
    this.#requested.set(true);
  }
}
