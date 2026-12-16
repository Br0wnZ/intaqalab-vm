import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, type CanMatchFn } from '@angular/router';
import { FeatureFlagService } from '@intaqalab/config';
import { canMatchRole } from '@intaqalab/core';

import { appRoutes } from './app.routes';

describe('Event Log route feature flag', () => {
  it.each([true, false])('should match direct access only when Event Log is enabled (%s)', (enabled) => {
    TestBed.configureTestingModule({
      providers: [{ provide: FeatureFlagService, useValue: { eventLogEnabled: () => enabled } }],
    });
    const route = appRoutes.find((entry) => entry.path === 'event-log');
    const guard = route?.canMatch?.find(
      (candidate): candidate is CanMatchFn => typeof candidate === 'function' && candidate !== canMatchRole,
    );
    if (!route || !guard) throw new Error('Event Log feature guard is missing');

    const result = TestBed.runInInjectionContext(() => guard(route, [], new ActivatedRouteSnapshot()));

    expect(result).toBe(enabled);
    expect(route.canMatch).toContain(canMatchRole);
  });
});
