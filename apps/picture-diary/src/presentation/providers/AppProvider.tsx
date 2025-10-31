import React, { createContext, useMemo } from 'react';
import createDefaultContainer, { AppContainer } from '../../config/container';

export const AppContext = createContext<AppContainer | null>(null);

type Props = {
  children: React.ReactNode;
};

const AppProvider: React.FC<Props> = ({ children }) => {
  const container = useMemo(() => createDefaultContainer(), []);
  return <AppContext.Provider value={container}>{children}</AppContext.Provider>;
};

export default AppProvider;
