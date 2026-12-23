import { createContext, useContext } from 'react';

export const SnowContext = createContext({
  snowEnabled: true,
  setSnowEnabled: () => {},
  toggleSnow: () => {},
});

export function useSnow() {
  return useContext(SnowContext);
}
