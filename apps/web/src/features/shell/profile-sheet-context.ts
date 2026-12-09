import { createContext, useContext } from 'react';

export interface ProfileSheetState {
  open: boolean;
  /** Elemento que recebe o foco de volta quando o painel fecha. */
  setOpen: (open: boolean, opener?: HTMLElement | null) => void;
  opener: HTMLElement | null;
}

export const ProfileSheetContext = createContext<ProfileSheetState>({ open: false, setOpen: () => {}, opener: null });

export function useProfileSheet() {
  return useContext(ProfileSheetContext);
}
