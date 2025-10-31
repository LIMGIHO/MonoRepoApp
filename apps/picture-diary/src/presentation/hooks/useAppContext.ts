import { useContext } from 'react';
import type { AppContainer } from '../../config/container';
import { AppContext } from '../providers/AppProvider';

const useAppContext = (): AppContainer => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};

export default useAppContext;
