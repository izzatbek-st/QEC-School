import { createContext, useContext } from 'react';

export const BRANCH_STORAGE_KEY = 'qec_admin_branch_id';

export const BranchContext = createContext({
  branches: [],
  selectedBranchId: '',
  setSelectedBranchId: () => {},
  refreshBranches: async () => [],
  loadingBranches: false,
});

export function useBranch() {
  return useContext(BranchContext);
}
