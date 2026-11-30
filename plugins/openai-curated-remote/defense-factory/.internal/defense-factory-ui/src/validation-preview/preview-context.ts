import { createContext, useContext } from "react";

export const ProposedUIContext = createContext(false);

export function useProposedUI() {
  return useContext(ProposedUIContext);
}
