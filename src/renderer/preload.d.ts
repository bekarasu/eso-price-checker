import { PricesApi } from '../shared/types';

declare global {
  // eslint-disable-next-line no-unused-vars
  interface Window {
    prices: PricesApi;
  }
}

export {};
