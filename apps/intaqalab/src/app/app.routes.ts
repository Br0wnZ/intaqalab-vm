import { inject } from '@angular/core';
import type { CanMatchFn, Route } from '@angular/router';
import { FeatureFlagService } from '@intaqalab/config';
import {
  ALL_ROLES_EXCEPT_VIEWER,
  MENU_EVENT_LOG_ROLES,
  MENU_EXECUTION_ROLES,
  MENU_STOCK_MUNITION_ROLES,
  MENU_TRIAL_LIST_ROLES,
  MENU_WAREHOUSE_ROLES,
  canMatchRole,
} from '@intaqalab/core';

import { resolveLazyModule } from './lazy-utils';

const canMatchExecutionEnabled: CanMatchFn = () => inject(FeatureFlagService).executionEnabled();
const canMatchEventLogEnabled: CanMatchFn = () => inject(FeatureFlagService).eventLogEnabled();

export const appRoutes: Route[] = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'calendar-trials',
  },
  {
    path: 'demos',
    loadChildren: () => resolveLazyModule(import('@intaqalab/demos')),
    data: { breadcrumb: 'BREADCRUMB.DEMOS' },
  },
  {
    path: 'planning',
    loadChildren: () => resolveLazyModule(import('@intaqalab/planning')),
    data: {
      breadcrumb: 'BREADCRUMB.PLANNING',
      roles: [...ALL_ROLES_EXCEPT_VIEWER],
    },
    canMatch: [canMatchRole],
  },
  {
    // Calendario: todos excepto Viewer
    path: 'calendar-trials',
    loadChildren: () => resolveLazyModule(import('@intaqalab/calendar-trials')),
    data: {
      breadcrumb: 'BREADCRUMB.CALENDAR',
      roles: [...ALL_ROLES_EXCEPT_VIEWER],
    },
    canMatch: [canMatchRole],
  },
  {
    // Nueva prueba/Listado: roles administrativos o consulta
    path: 'trial',
    loadChildren: () => resolveLazyModule(import('@intaqalab/trial-management')),
    data: {
      breadcrumb: 'BREADCRUMB.TRIALS',
      roles: [...MENU_TRIAL_LIST_ROLES],
    },
    canMatch: [canMatchRole],
  },
  {
    // Maestros de almacén: solo Admin + Municiones
    path: 'master-data',
    loadChildren: () => resolveLazyModule(import('@intaqalab/master-data')),
    data: {
      breadcrumb: 'BREADCRUMB.CATALOG',
      roles: [...MENU_WAREHOUSE_ROLES],
    },
    canMatch: [canMatchRole],
  },
  {
    // Alta de de munición / Stock: solo Admin + Municiones, y Stock para roles en MENU_STOCK_MUNITION_ROLES
    path: 'warehouse-management',
    loadChildren: () => resolveLazyModule(import('@intaqalab/warehouse-management')),
    data: {
      breadcrumb: 'BREADCRUMB.WAREHOUSE',
      roles: [...MENU_STOCK_MUNITION_ROLES],
    },
    canMatch: [canMatchRole],
  },
  {
    // Event log: todos excepto Viewer y Municiones
    path: 'event-log',
    loadChildren: () => resolveLazyModule(import('@intaqalab/event-log')),
    data: {
      breadcrumb: 'BREADCRUMB.EVENT_LOG',
      roles: [...MENU_EVENT_LOG_ROLES],
    },
    canMatch: [canMatchRole, canMatchEventLogEnabled],
  },
  {
    // Ejecución: todos los roles incluido Viewer
    path: 'execution',
    loadChildren: () => resolveLazyModule(import('@intaqalab/execution')),
    data: {
      breadcrumb: 'BREADCRUMB.EXECUTION',
      roles: [...MENU_EXECUTION_ROLES],
    },
    canMatch: [canMatchRole, canMatchExecutionEnabled],
  },
  {
    path: '**',
    redirectTo: 'planning',
  },
];
