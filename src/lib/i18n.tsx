"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "hi" | "en";

interface I18nContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (hi: string, en: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "hi",
  setLang: () => {},
  t: (hi) => hi,
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("hi");

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      try {
        const saved = window.localStorage.getItem("medical_app_lang");
        if (saved === "hi" || saved === "en") setLangState(saved);
      } catch {
        // ignore storage errors on restricted browsers
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const setLang = (next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem("medical_app_lang", next);
    } catch {
      // ignore
    }
  };

  const t = (hi: string, en: string) => (lang === "hi" ? hi : en);

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
