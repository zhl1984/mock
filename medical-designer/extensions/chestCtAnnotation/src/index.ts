import { id } from './id';
import getPanelModule from './getPanelModule';
import getCommandsModule from './getCommandsModule';

export default {
  id,
  getPanelModule,
  getCommandsModule,
};

export { installAutoBindOnMeasurementAdded } from './utils/installAutoBind';
export { installMaskAutoSync } from './utils/installMaskAutoSync';
export { clearAllShells } from './utils/activeNoduleStore';
