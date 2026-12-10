import { createContext, useContext } from "react";
import { State, User } from "../services/types";
export type AppContextType = {
  state: State;
  user: User;
  refresh: () => Promise<unknown>;
  notify: (text: string) => void;
  openRisk: (id: string) => void;
  setUser: (u: User) => void;
  can: (permission: string) => boolean;
};
export const AppContext = createContext<AppContextType>(null!);
export const useApp = () => useContext(AppContext);
