export interface EquipmentSensor {
  id: number;
  name: string;
  channelNum: number;
}

export interface EquipmentSensorListResponse {
  totalElements: number;
  items: EquipmentSensor[];
}
