import { useContext } from 'react';
import { SubscriptionContext, SubscriptionContextValue } from '../providers/SubscriptionProvider';

const useSubscription = (): SubscriptionContextValue => {
  const context = useContext(SubscriptionContext);
  if (!context) {
    throw new Error('useSubscription must be used within a SubscriptionProvider');
  }
  return context;
};

export default useSubscription;
