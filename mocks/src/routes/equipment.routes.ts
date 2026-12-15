import { Router } from 'express';

import {
  getEquipmentDenominationsDispatcher,
  getEquipmentItemsDispatcher,
} from '../fixtures/equipment/equipment-dispatcher';

export const equipmentRouter = Router({ mergeParams: true });

equipmentRouter.get('/equipment/denominations', (req, res) => {
  const data = getEquipmentDenominationsDispatcher(req);
  res.status(200).json(data);
});

equipmentRouter.get('/equipment/items', (req, res) => {
  const data = getEquipmentItemsDispatcher(req);
  res.status(200).json(data);
});

equipmentRouter.get('/equipment/items/:itemId/sensors', (req, res) => {
  const itemId = Number(req.params['itemId']);
  const sensorsByItemId: Record<number, Array<{ id: number; name: string; channelNum: number }>> = {
    21805: [
      { id: 21806, name: '97-L1003 MN5 21ºC', channelNum: 1 },
      { id: 21807, name: '177-L1003 MN5 20ºC', channelNum: 2 },
      { id: 21808, name: '226-L 0721-N91 21ºC', channelNum: 3 },
    ],
    21811: [{ id: 21813, name: 'Manometer curve 21813', channelNum: 1 }],
  };
  const items = sensorsByItemId[itemId] ?? [];
  res.status(200).json({ totalElements: items.length, items });
});
