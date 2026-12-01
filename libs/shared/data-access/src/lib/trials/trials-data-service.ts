import { HttpContext, HttpParams, httpResource } from '@angular/common/http';
import { Service, signal } from '@angular/core';
import { TOAST_FEEDBACK, injectFireTrialsEndpoint } from '@intaqalab/config';
import type { FireTrial, PaginatedApiResponse, TrialSearchFilters, UpsertFireTrial } from '@intaqalab/models';

/** Extends TrialSearchFilters with API-level sort param (array of "field;asc|desc") */
type TrialSearchRequest = Partial<TrialSearchFilters> & { sort?: string[] };

@Service()
export class TrialsDataService {
  readonly #REQUEST_TIMESTAMP = () => Date.now();

  readonly #searchFilters = signal<TrialSearchRequest | null>(null);

  readonly #url = injectFireTrialsEndpoint();

  readonly #createTrialParams = signal<UpsertFireTrial | null>(null);

  readonly createTrialResource = httpResource<FireTrial>(() => {
    const body = this.#createTrialParams();
    if (!body) return undefined;
    return {
      url: this.#url,
      method: 'POST',
      body,
      context: new HttpContext().set(TOAST_FEEDBACK, { message: 'TRIAL_CREATE_MODIFY_FORM.CREATE_SUCCESS' }),
    };
  });

  createTrial(data: UpsertFireTrial) {
    this.#createTrialParams.set(data);
  }

  resetCreateTrial() {
    this.#createTrialParams.set(null);
  }

  readonly #updateTrialParams = signal<{ trialId: string; payload: UpsertFireTrial } | null>(null);
  readonly updateTrialResource = httpResource<FireTrial>(() => {
    const data = this.#updateTrialParams();
    if (!data) return undefined;
    const { payload, trialId } = data;
    return {
      url: `${this.#url}/${trialId}`,
      method: 'PUT',
      body: payload,
    };
  });

  updateTrial(trialId: string, payload: UpsertFireTrial) {
    this.#updateTrialParams.set({ trialId, payload });
  }

  resetUpdateTrial() {
    this.#updateTrialParams.set(null);
  }

  // ── FIRE TRIAL BY ID ──────────────────────────────────────────────────────

  readonly #byIdTrigger = signal<{ id: string; _t: number } | null>(null);

  readonly byIdResource = httpResource<FireTrial>(() => {
    const trigger = this.#byIdTrigger();
    if (!trigger) return undefined;
    return { url: `${this.#url}/${trigger.id}` };
  });

  loadById(id: string): void {
    this.#byIdTrigger.set({ id, _t: this.#REQUEST_TIMESTAMP() });
  }

  readonly source = httpResource<PaginatedApiResponse<FireTrial>>(() => {
    const filters = this.#searchFilters();
    const params = this.#getSearchParams(filters);
    if (!params) return undefined;
    return {
      url: this.#url,
      params,
    };
  });

  search(filters: TrialSearchRequest) {
    this.#searchFilters.set(filters);
  }

  resetSearch(): void {
    this.source.set(undefined);
    this.#searchFilters.set(null);
  }

  #getSearchParams(filters: TrialSearchRequest | null): HttpParams | undefined {
    if (filters === null) return undefined;
    let params = new HttpParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') return;
      if (Array.isArray(value)) {
        value.forEach((item) => {
          params = params.append(key, String(item));
        });
      } else {
        params = params.set(key, String(value));
      }
    });
    return params;
  }
}
