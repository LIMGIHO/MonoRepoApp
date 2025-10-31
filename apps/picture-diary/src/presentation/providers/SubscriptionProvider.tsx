import React, { createContext, useCallback, useMemo, useState } from 'react';

export type SubscriptionContextValue = {
  isPremium: boolean;
  activatePremium: () => void;
  deactivatePremium: () => void;
};

export const SubscriptionContext = createContext<SubscriptionContextValue | null>(null);

type Props = {
  children: React.ReactNode;
};

const SubscriptionProvider: React.FC<Props> = ({ children }) => {
  const [isPremium, setIsPremium] = useState<boolean>(false);

  const activatePremium = useCallback(() => {
    setIsPremium(true);
  }, []);

  const deactivatePremium = useCallback(() => {
    setIsPremium(false);
  }, []);

  const value = useMemo<SubscriptionContextValue>(
    () => ({
      isPremium,
      activatePremium,
      deactivatePremium,
    }),
    [isPremium, activatePremium, deactivatePremium]
  );

  return <SubscriptionContext.Provider value={value}>{children}</SubscriptionContext.Provider>;
};

export default SubscriptionProvider;
