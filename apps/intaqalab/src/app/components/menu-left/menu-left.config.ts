import type { AppFeatures } from '@intaqalab/config';
import {
  ALL_ROLES_EXCEPT_VIEWER,
  CAN_ACCESS_PLANNING_UNDER_REVIEW_ROLES,
  MENU_EVENT_LOG_ROLES,
  MENU_EXECUTION_ROLES,
  MENU_NEW_TRIAL_ROLES,
  MENU_STOCK_MUNITION_ROLES,
  MENU_TRIAL_LIST_ROLES,
  MENU_WAREHOUSE_ROLES,
  Role,
} from '@intaqalab/core';
import type { IntaIconName } from '@intaqalab/ui';

export type MenuAction =
  | 'TRIAL_NEW'
  | 'TRIAL_LIST'
  | 'CALENDAR_TRIALS'
  | 'PLANNING'
  | 'BLANK_2'
  | 'DEMO'
  | 'MASTER_DATA_TRIAL_TYPE'
  | 'MASTER_DATA_DOCUMENT_TYPE'
  | 'MASTER_DATA_TARGET_TYPE'
  | 'MASTER_DATA_MATERIAL'
  | 'MASTER_DATA_DIMENSION'
  | 'MASTER_DATA_FUZE_TYPE'
  | 'MASTER_DATA_LOADING_ZONE'
  | 'MASTER_DATA_STANAG'
  | 'MASTER_DATA_MEASUREMENTS_AND_RECORDS'
  | 'WHAREHOUSE_MUNITION_NEW'
  | 'WHAREHOUSE_MUNITION_STOCK'
  | 'WHAREHOUSE_MUNITIONS_DUMPS'
  | 'WHAREHOUSE_DENOMINATIONS'
  | 'WHAREHOUSE_MUNITIONS_COMPONENTS'
  | 'EVENT_LOG'
  | 'EXECUTION';

export interface MenuNode {
  name: string;
  children?: MenuNode[];
  id?: MenuAction;
  icon?: string;
  iconName?: IntaIconName;
  roles?: Role[];
  feature?: keyof AppFeatures;
}

export const ACTION_ROUTES: Partial<Record<MenuAction, string>> = {
  PLANNING: '/trial/list?planning=true',
  DEMO: '/demos',
  MASTER_DATA_TRIAL_TYPE: '/master-data/trial-type',
  MASTER_DATA_DOCUMENT_TYPE: '/master-data/document-type',
  MASTER_DATA_TARGET_TYPE: '/master-data/target-type',
  MASTER_DATA_MATERIAL: '/master-data/material',
  MASTER_DATA_DIMENSION: '/master-data/dimension',
  MASTER_DATA_FUZE_TYPE: '/master-data/fuze-type',
  MASTER_DATA_LOADING_ZONE: '/master-data/loading-zone',
  MASTER_DATA_STANAG: '/master-data/stanag',
  MASTER_DATA_MEASUREMENTS_AND_RECORDS: '/master-data/measures',
  WHAREHOUSE_MUNITION_NEW: '/warehouse-management/munitions',
  WHAREHOUSE_MUNITION_STOCK: '/warehouse-management/stock',
  WHAREHOUSE_MUNITIONS_DUMPS: '/warehouse-management/munitions-dumps',
  WHAREHOUSE_DENOMINATIONS: '/warehouse-management/denominations',
  WHAREHOUSE_MUNITIONS_COMPONENTS: '/warehouse-management/munition-components',
  EVENT_LOG: '/event-log',
  EXECUTION: '/execution',
};

export const URL_ACTION_MAP: ReadonlyArray<{ startsWith: string; action: MenuAction }> = [
  { startsWith: '/demos', action: 'DEMO' },
  { startsWith: '/calendar-trials', action: 'CALENDAR_TRIALS' },
  { startsWith: '/planning', action: 'PLANNING' },
  { startsWith: '/master-data/trial-type', action: 'MASTER_DATA_TRIAL_TYPE' },
  { startsWith: '/master-data/document-type', action: 'MASTER_DATA_DOCUMENT_TYPE' },
  { startsWith: '/master-data/target-type', action: 'MASTER_DATA_TARGET_TYPE' },
  { startsWith: '/master-data/material', action: 'MASTER_DATA_MATERIAL' },
  { startsWith: '/master-data/dimension', action: 'MASTER_DATA_DIMENSION' },
  { startsWith: '/master-data/fuze-type', action: 'MASTER_DATA_FUZE_TYPE' },
  { startsWith: '/master-data/loading-zone', action: 'MASTER_DATA_LOADING_ZONE' },
  { startsWith: '/master-data/stanag', action: 'MASTER_DATA_STANAG' },
  { startsWith: '/master-data/measures', action: 'MASTER_DATA_MEASUREMENTS_AND_RECORDS' },
  { startsWith: '/event-log', action: 'EVENT_LOG' },
  { startsWith: '/execution', action: 'EXECUTION' },
];

const TRIAL_CHILD_SVG = 'rocket';

export const MENU_TREE: MenuNode[] = [
  // ─── Gestión de Pruebas ─────────────────────────────────────────────────────
  {
    name: 'MENU_LEFT.GESTION_TRIALS',
    iconName: 'file',
    // Visible si el usuario tiene acceso a al menos uno de los submenús
    roles: [...MENU_TRIAL_LIST_ROLES],
    children: [
      {
        // Nueva Prueba: solo 5 roles administrativos
        name: 'MENU_LEFT.GESTION_TRIALS_NEW',
        iconName: TRIAL_CHILD_SVG,
        id: 'TRIAL_NEW',
        roles: [...MENU_NEW_TRIAL_ROLES],
      },
      {
        // Pruebas de fuego: todos (incl. Viewer — verá solo sus pruebas)
        name: 'MENU_LEFT.GESTION_TRIALS_LIST',
        iconName: TRIAL_CHILD_SVG,
        id: 'TRIAL_LIST',
        roles: [...MENU_TRIAL_LIST_ROLES],
      },
    ],
  },

  // ─── Calendario ─────────────────────────────────────────────────────────────
  {
    // Todos excepto Viewer
    name: 'MENU_LEFT.CALENDAR_TRIALS',
    id: 'CALENDAR_TRIALS',
    iconName: 'calendar',
    roles: [...ALL_ROLES_EXCEPT_VIEWER],
  },

  // ─── Planificación ─────────────────────────────────────────────────────────
  {
    // Mismos roles que la pestaña de planificación en estado En estudio
    name: 'MENU_LEFT.PLANNING',
    id: 'PLANNING',
    iconName: 'edit',
    roles: [...CAN_ACCESS_PLANNING_UNDER_REVIEW_ROLES],
  },

  // ─── Ejecución ──────────────────────────────────────────────────────────────
  {
    // Todos los roles incluido Viewer
    name: 'MENU_LEFT.EXECUTION',
    id: 'EXECUTION',
    iconName: 'execution',
    feature: 'enableExecution',
    roles: [...MENU_EXECUTION_ROLES],
  },

  // ─── Event Log ──────────────────────────────────────────────────────────────
  {
    // Todos excepto Viewer y Municiones
    name: 'MENU_LEFT.EVENT_LOG',
    id: 'EVENT_LOG',
    iconName: 'eventLog',
    feature: 'enableEventLog',
    roles: [...MENU_EVENT_LOG_ROLES],
  },

  // ─── Maestros de Almacén ────────────────────────────────────────────────────
  {
    name: 'MENU_LEFT.CATALOG.TITLE',
    iconName: 'catalog',
    roles: [Role.INTAQALAB_ADMIN, Role.INTAQALAB_MUNITIONS_UNIT_HEAD, Role.INTAQALAB_MUNITIONS_UNIT_TECHNICIAN],
    children: [
      { name: 'MENU_LEFT.CATALOG.OPTIONS.TRIAL_TYPE', iconName: TRIAL_CHILD_SVG, id: 'MASTER_DATA_TRIAL_TYPE' },
      { name: 'MENU_LEFT.CATALOG.OPTIONS.DOCUMENT_TYPE', iconName: TRIAL_CHILD_SVG, id: 'MASTER_DATA_DOCUMENT_TYPE' },
      { name: 'MENU_LEFT.CATALOG.OPTIONS.TARGET_TYPE', iconName: TRIAL_CHILD_SVG, id: 'MASTER_DATA_TARGET_TYPE' },
      { name: 'MENU_LEFT.CATALOG.OPTIONS.MATERIAL', iconName: TRIAL_CHILD_SVG, id: 'MASTER_DATA_MATERIAL' },
      { name: 'MENU_LEFT.CATALOG.OPTIONS.DIMENSION', iconName: TRIAL_CHILD_SVG, id: 'MASTER_DATA_DIMENSION' },
      { name: 'MENU_LEFT.CATALOG.OPTIONS.FUZE_TYPE', iconName: TRIAL_CHILD_SVG, id: 'MASTER_DATA_FUZE_TYPE' },
      { name: 'MENU_LEFT.CATALOG.OPTIONS.LOADING_ZONE', iconName: TRIAL_CHILD_SVG, id: 'MASTER_DATA_LOADING_ZONE' },
      { name: 'MENU_LEFT.CATALOG.OPTIONS.STANAG', iconName: TRIAL_CHILD_SVG, id: 'MASTER_DATA_STANAG' },
      {
        name: 'MENU_LEFT.CATALOG.OPTIONS.MEASUREMENTS_AND_RECORDS',
        iconName: TRIAL_CHILD_SVG,
        id: 'MASTER_DATA_MEASUREMENTS_AND_RECORDS',
      },
    ],
  },

  // ─── Almacén de Municiones ──────────────────────────────────────────────────
  {
    // Solo Admin + Municiones (Head + Tech), y Stock para roles en MENU_STOCK_MUNITION_ROLES
    name: 'MENU_LEFT.WHAREHOUSE.TITLE',
    iconName: 'truck',
    roles: [...MENU_STOCK_MUNITION_ROLES],
    children: [
      {
        name: 'MENU_LEFT.WHAREHOUSE.OPTIONS.MUNITION_NEW',
        iconName: TRIAL_CHILD_SVG,
        id: 'WHAREHOUSE_MUNITION_NEW',
        roles: [...MENU_WAREHOUSE_ROLES],
      },
      {
        name: 'MENU_LEFT.WHAREHOUSE.OPTIONS.MUNITION_STOCK',
        iconName: TRIAL_CHILD_SVG,
        id: 'WHAREHOUSE_MUNITION_STOCK',
        roles: [...MENU_STOCK_MUNITION_ROLES],
      },
      {
        name: 'MENU_LEFT.WHAREHOUSE.OPTIONS.MUNITIONS_DUMPS',
        iconName: TRIAL_CHILD_SVG,
        id: 'WHAREHOUSE_MUNITIONS_DUMPS',
        roles: [...MENU_WAREHOUSE_ROLES],
      },
      {
        name: 'MENU_LEFT.WHAREHOUSE.OPTIONS.DENOMINATIONS',
        iconName: TRIAL_CHILD_SVG,
        id: 'WHAREHOUSE_DENOMINATIONS',
        roles: [...MENU_WAREHOUSE_ROLES],
      },
      {
        name: 'MENU_LEFT.WHAREHOUSE.OPTIONS.MUNITIONS_COMPONENTS',
        iconName: TRIAL_CHILD_SVG,
        id: 'WHAREHOUSE_MUNITIONS_COMPONENTS',
        roles: [...MENU_WAREHOUSE_ROLES],
      },
    ],
  },
];
