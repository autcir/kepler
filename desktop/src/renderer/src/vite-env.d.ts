/// <reference types="vite/client" />
import type { YojiBridge } from '../../shared/bridge';

declare global {
  interface Window {
    yoji?: YojiBridge;
  }
}

export {};
