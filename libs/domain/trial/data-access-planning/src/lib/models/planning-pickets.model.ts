export interface PlanningPicketsResponse {
  totalElements: number;
  items: {
    id: number;
    serialNumber: string | null;
    denominationId: number | null;
    denominationName: string | null;
    tag: string | null;
    modelName: string | null;
    modelId: number | null;
  }[];
}
