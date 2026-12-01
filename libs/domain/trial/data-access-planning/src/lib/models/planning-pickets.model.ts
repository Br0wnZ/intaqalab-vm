export interface PlanningPicketsResponse {
  items: {
    id: number;
    denominationName: string | null;
    tag: string | null;
  }[];
}
