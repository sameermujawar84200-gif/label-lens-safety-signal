import { useCallback, useEffect, useState } from 'react';

const LARGE_TEXT_KEY = 'labelsense_a11y_large_text';
const HIGH_CONTRAST_KEY = 'labelsense_a11y_high_contrast';

export function useAccessibility() {
  const [largeText, setLargeText] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(LARGE_TEXT_KEY) === '1';
  });

  const [highContrast, setHighContrast] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(HIGH_CONTRAST_KEY) === '1';
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('a11y-large-text', largeText);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LARGE_TEXT_KEY, largeText ? '1' : '0');
    }
  }, [largeText]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('a11y-high-contrast', highContrast);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(HIGH_CONTRAST_KEY, highContrast ? '1' : '0');
    }
  }, [highContrast]);

  const toggleLargeText = useCallback(() => {
    setLargeText((prev) => !prev);
  }, []);

  const toggleHighContrast = useCallback(() => {
    setHighContrast((prev) => !prev);
  }, []);

  return {
    largeText,
    highContrast,
    setLargeText,
    setHighContrast,
    toggleLargeText,
    toggleHighContrast,
  };
}
