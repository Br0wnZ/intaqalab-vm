# event-log

This library was generated with [Nx](https://nx.dev).

Routes load `EventLogListComponent` directly. The library contains the active event list,
filters, trial lookup and XLSX export; legacy tabbed sections and their exclusive data access
have been removed.

`EventLogMapperService` maps list filters to HTTP query parameters, shared by list and XLSX requests.

`EventLogListComponent` renders paginated API entries with server-side sorting, actor/entity references,
trial/context references and before/after changes. Expand each row's details to inspect event metadata
and attributes. Display labels take precedence over raw change values; raw audit values retain their
original precision. Loading, error and empty states are supported, and previous rows remain visible
while another page loads.

`EventLogFiltersComponent` emits `filtersData` when searching or clearing the form. The list resets
to the first page and retains the submitted criteria for pagination, sorting and XLSX export.
Empty strings are omitted from HTTP parameters.
The trial-number input queries the shared fire-trials endpoint with `trialNumber` after 300 ms
and displays matching numbers in a Material autocomplete. Selecting a result submits its ID as
`fireTrialId`; the typed number is never sent as an event filter. Editing a selected number clears
its ID, and a nonempty number must be selected from the results before submitting. Clearing the
filters also cancels pending trial lookups. Lookup loading, empty and error states are shown inline.
Excel export first opens a column picker with all exportable columns checked. A single Context
checkbox controls every context type, and a single Attributes checkbox controls every attribute key.
Selected groups expand into individual backend columns, deduplicated from the current page only.
Event IDs are not supported by the export API. Accept requires at least
one column and sends the selected keys as repeated `columns` query parameters in display order.
Cancel or dismiss does not export. Filters and sorting are retained, but pagination is excluded.
The mapper serializes `occurredAtFrom` and `occurredAtTo` as UTC ISO 8601 instants for both list and
XLSX requests. Values from `datetime-local` are interpreted in the browser's local timezone;
timestamps already carrying an offset retain the same instant.

## Running unit tests

Run `npx nx test event-log` to execute the unit tests.
