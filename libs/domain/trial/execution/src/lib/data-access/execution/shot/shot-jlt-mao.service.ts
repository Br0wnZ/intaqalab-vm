import { HttpClient, httpResource } from '@angular/common/http';
import { Injector, Service, computed, inject, signal } from '@angular/core';
import { injectExecutionEndpoint } from '@intaqalab/config';
import { PlanningPicketsService } from '@intaqalab/data-access-planning';
import type { FireTrial } from '@intaqalab/models';
import { firstValueFrom } from 'rxjs';

import type {
  JltMaoBulkConfigurationRequest,
  JltMaoBulkConfigurationResponse,
  ShotJltMaoRequest,
  ShotJltMaoResponse,
} from '../../../execution/models';
import { executionTrialUrl } from '../shared/execution-endpoints';
import { skipConflictErrorToastOptions } from '../shared/execution-http-context';
import { awaitResourceValue } from '../shared/resource-await';

interface ShotJltMaoParams {
  fireTrialId: FireTrial['id'];
  seriesId: string;
  shotId: string;
}

interface ShotJltMaoUpdateParams extends ShotJltMaoParams {
  body: ShotJltMaoRequest;
}

@Service()
export class ShotJltMaoService {
  readonly #http = inject(HttpClient);
  readonly #injector = inject(Injector);
  readonly #executionUrl = injectExecutionEndpoint();
  readonly #pickets = inject(PlanningPicketsService);
  readonly picketsResource = this.#pickets.resource;

  loadPickets(): void {
    this.#pickets.load();
  }

  readonly #getShotJltMaoParams = signal<ShotJltMaoParams | null>(null);

  readonly shotJltMaoResource = httpResource<ShotJltMaoResponse>(() => {
    const params = this.#getShotJltMaoParams();
    if (!params) return undefined;
    return {
      url: executionTrialUrl(
        this.#executionUrl,
        params.fireTrialId,
        'jlt-mao',
        'series',
        params.seriesId,
        'shots',
        params.shotId,
      ),
      method: 'GET',
    };
  });

  getShotJltMao(fireTrialId: FireTrial['id'], seriesId: string, shotId: string): void {
    this.#getShotJltMaoParams.set({ fireTrialId, seriesId, shotId });
  }

  readonly #fetchShotJltMaoParams = signal<ShotJltMaoParams | null>(null);

  readonly #fetchShotJltMaoResource = httpResource<ShotJltMaoResponse>(() => {
    const p = this.#fetchShotJltMaoParams();
    if (!p) return undefined;
    return {
      url: executionTrialUrl(this.#executionUrl, p.fireTrialId, 'jlt-mao', 'series', p.seriesId, 'shots', p.shotId),
      method: 'GET',
    };
  });

  async fetchShotJltMao(fireTrialId: FireTrial['id'], seriesId: string, shotId: string): Promise<ShotJltMaoResponse> {
    this.#fetchShotJltMaoParams.set({ fireTrialId, seriesId, shotId });
    return awaitResourceValue(this.#fetchShotJltMaoResource, this.#injector);
  }

  readonly #bulkShotParams = signal<ShotJltMaoParams | null>(null);
  readonly #bulkShotResource = httpResource<ShotJltMaoResponse>(() => {
    const params = this.#bulkShotParams();
    return params
      ? executionTrialUrl(
          this.#executionUrl,
          params.fireTrialId,
          'jlt-mao',
          'series',
          params.seriesId,
          'shots',
          params.shotId,
        )
      : undefined;
  });

  async fetchBulkShotJltMao(
    fireTrialId: FireTrial['id'],
    seriesId: string,
    shotId: string,
  ): Promise<ShotJltMaoResponse> {
    this.#bulkShotParams.set({ fireTrialId, seriesId, shotId });
    return awaitResourceValue(this.#bulkShotResource, this.#injector);
  }

  readonly #updateShotJltMaoParams = signal<ShotJltMaoUpdateParams | null>(null);

  readonly updateShotJltMaoResource = httpResource<ShotJltMaoResponse>(() => {
    const params = this.#updateShotJltMaoParams();
    if (!params) return undefined;
    return {
      url: executionTrialUrl(
        this.#executionUrl,
        params.fireTrialId,
        'jlt-mao',
        'series',
        params.seriesId,
        'shots',
        params.shotId,
      ),
      method: 'PUT',
      body: params.body,
    };
  });

  readonly #pendingWrites = signal(0);
  readonly isSaving = computed(() => this.#pendingWrites() > 0 || this.updateShotJltMaoResource.isLoading());

  setShotJltMao(fireTrialId: FireTrial['id'], seriesId: string, shotId: string, body: ShotJltMaoRequest): void {
    this.#updateShotJltMaoParams.set({ fireTrialId, seriesId, shotId, body });
  }

  async updateShotJltMao(
    fireTrialId: FireTrial['id'],
    seriesId: string,
    shotId: string,
    body: ShotJltMaoRequest,
  ): Promise<ShotJltMaoResponse> {
    this.#pendingWrites.update((count) => count + 1);
    try {
      return await firstValueFrom(
        this.#http.put<ShotJltMaoResponse>(
          executionTrialUrl(this.#executionUrl, fireTrialId, 'jlt-mao', 'series', seriesId, 'shots', shotId),
          body,
          skipConflictErrorToastOptions(),
        ),
      );
    } finally {
      this.#pendingWrites.update((count) => count - 1);
    }
  }

  async bulkConfigureJltMao(
    fireTrialId: FireTrial['id'],
    body: JltMaoBulkConfigurationRequest,
  ): Promise<JltMaoBulkConfigurationResponse> {
    return firstValueFrom(
      this.#http.post<JltMaoBulkConfigurationResponse>(
        executionTrialUrl(this.#executionUrl, fireTrialId, 'jlt-mao', 'bulk-configuration'),
        body,
        skipConflictErrorToastOptions(),
      ),
    );
  }
}
