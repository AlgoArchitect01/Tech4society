import React, { createContext, useContext, useState, useEffect } from 'react';
import { en } from './locales/en';
import { hi } from './locales/hi';
import { pa } from './locales/pa';
import { mr } from './locales/mr';
import { or } from './locales/or';
import { te } from './locales/te';
import { bn } from './locales/bn';

export type SupportedLanguage = 'en' | 'hi' | 'pa' | 'mr' | 'or' | 'te' | 'bn';

export interface LanguageOption {
  code: SupportedLanguage;
  label: string;
  nativeLabel: string;
  speechLang: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', speechLang: 'en-IN' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', speechLang: 'hi-IN' },
  { code: 'pa', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ', speechLang: 'pa-IN' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी', speechLang: 'mr-IN' },
  { code: 'or', label: 'Odia', nativeLabel: 'ଓଡ଼ିଆ', speechLang: 'or-IN' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', speechLang: 'te-IN' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', speechLang: 'bn-IN' },
];

const translations: Record<SupportedLanguage, typeof en> = {
  en,
  hi,
  pa,
  mr,
  or,
  te,
  bn,
};

interface LanguageContextType {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  t: (key: keyof typeof en) => string;
  currentOption: LanguageOption;
  isEasyMode: boolean;
  setIsEasyMode: (val: boolean) => void;
  isLargeText: boolean;
  setIsLargeText: (val: boolean) => void;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode; defaultLang?: SupportedLanguage }> = ({
  children,
  defaultLang = 'en',
}) => {
  const [language, setLanguageState] = useState<SupportedLanguage>(() => {
    try {
      const saved = localStorage.getItem('flowcare_patient_lang') as SupportedLanguage;
      return saved && translations[saved] ? saved : defaultLang;
    } catch {
      return defaultLang;
    }
  });

  const [isEasyMode, setIsEasyMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('flowcare_easy_mode') === 'true';
    } catch {
      return false;
    }
  });

  const [isLargeText, setIsLargeText] = useState<boolean>(() => {
    try {
      return localStorage.getItem('flowcare_large_text') === 'true';
    } catch {
      return false;
    }
  });

  const setLanguage = (lang: SupportedLanguage) => {
    setLanguageState(lang);
    localStorage.setItem('flowcare_patient_lang', lang);
  };

  useEffect(() => {
    localStorage.setItem('flowcare_easy_mode', String(isEasyMode));
  }, [isEasyMode]);

  useEffect(() => {
    localStorage.setItem('flowcare_large_text', String(isLargeText));
  }, [isLargeText]);

  const t = (key: keyof typeof en): string => {
    const dict = translations[language] || translations.en;
    return dict[key] || translations.en[key] || String(key);
  };

  const currentOption = LANGUAGE_OPTIONS.find((o) => o.code === language) || LANGUAGE_OPTIONS[0];

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        t,
        currentOption,
        isEasyMode,
        setIsEasyMode,
        isLargeText,
        setIsLargeText,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
