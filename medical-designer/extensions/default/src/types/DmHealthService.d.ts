import type DmHealthService from '../services/DmHealthService';

declare global {
  namespace AppTypes {
    interface Services {
      dmHealthService?: DmHealthService;
    }
  }
}

export {};
