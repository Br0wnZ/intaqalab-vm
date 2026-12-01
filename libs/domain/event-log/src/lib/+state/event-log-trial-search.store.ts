import { computed, inject } from '@angular/core';
import { TrialsDataService } from '@intaqalab/data-access';
import { signalStore, withComputed, withMethods, withProps } from '@ngrx/signals';

import type { EventLogTrialOption } from '../utils-models/event-log-list.model';

export const EventLogTrialSearchStore = signalStore(
  withProps(() => ({ _trials: inject(TrialsDataService) })),
  withComputed(({ _trials }) => ({
    items: computed<EventLogTrialOption[]>(() =>
      _trials.source.hasValue() ? _trials.source.value().items.map(({ id, trialNumber }) => ({ id, trialNumber })) : [],
    ),
    isLoading: computed(() => _trials.source.isLoading()),
    hasLoaded: computed(() => _trials.source.hasValue()),
    error: computed(() => _trials.source.error()),
  })),
  withMethods(({ _trials }) => ({
    search(trialNumber: string): void {
      const query = trialNumber.trim();
      if (query) _trials.search({ trialNumber: query });
      else _trials.resetSearch();
    },
  })),
);
