import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { formatEuro } from '@/src/lib/analytics';

interface PrivacyContextValue {
  privacyMode: boolean;
  togglePrivacyMode: () => void;
  maskEuro: (amount: number) => string;
  maskCurrencyText: (text: string) => string;
}

const PrivacyContext = createContext<PrivacyContextValue | null>(null);

const STORAGE_KEY = 'larseguro_privacy';

export const PrivacyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [privacyMode, setPrivacyMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(STORAGE_KEY) === 'true';
  });

  const togglePrivacyMode = useCallback(() => {
    setPrivacyMode((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, String(next));
      }
      return next;
    });
  }, []);

  const maskEuro = useCallback(
    (amount: number): string => {
      if (privacyMode) return '•••• €';
      return formatEuro(amount);
    },
    [privacyMode]
  );

  const maskCurrencyText = useCallback(
    (text: string): string => {
      if (!privacyMode || !text) return text;
      return text
        .replace(/[+-]?\s?\d[\d\s.\u00A0]*,\d{2}[\s\u00A0]*€/g, '•••• €')
        .replace(/[+-]?\s?€[\s\u00A0]*\d[\d\s.,\u00A0]*/g, '•••• €');
    },
    [privacyMode]
  );

  const value = useMemo(
    () => ({
      privacyMode,
      togglePrivacyMode,
      maskEuro,
      maskCurrencyText,
    }),
    [privacyMode, togglePrivacyMode, maskEuro, maskCurrencyText]
  );

  return <PrivacyContext.Provider value={value}>{children}</PrivacyContext.Provider>;
};

export function usePrivacy(): PrivacyContextValue {
  const ctx = useContext(PrivacyContext);
  if (!ctx) {
    throw new Error('usePrivacy deve ser usado dentro de PrivacyProvider');
  }
  return ctx;
}
