import type { Routes } from '@angular/router';

import { EventLogListComponent } from './components/list/event-log-list.component';

export const routes: Routes = [
  {
    path: '**',
    component: EventLogListComponent,
  },
];
