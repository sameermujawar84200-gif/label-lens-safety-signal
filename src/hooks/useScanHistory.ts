import { useCallback, useEffect, useState } from 'react';
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { ProductAnalysis } from '../types/ingredient';
import {
  clearScansDb,
  deleteScanFromDb,
  getAllScansFromDb,
  normalizeScanRecord,
  putManyScansInDb,
  putScanInDb,
} from '../utils/indexedDbHistory';
import { loadHistory, saveHistory } from '../utils/storage';

export function useScanHistory() {
  const [history, setHistory] = useState<ProductAnalysis[]>(() =>
    loadHistory(MOCK_PRODUCTS).map(normalizeScanRecord)
  );
  const [dbReady, setDbReady] = useState(false);

  useEffect(() => {
    let active = true;
    getAllScansFromDb(MOCK_PRODUCTS)
      .then((records) => {
        if (active) {
          setHistory(records);
          saveHistory(records);
          setDbReady(true);
        }
      })
      .catch(() => {
        if (active) setDbReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const addScan = useCallback((scan: ProductAnalysis) => {
    void putScanInDb(scan).then((stored) => {
      setHistory((prev) => {
        const existing = prev.find((item) => item.id === stored.id);
        const merged: ProductAnalysis = {
          ...stored,
          isFavorite: stored.isFavorite ?? existing?.isFavorite ?? false,
        };
        const filtered = prev.filter((item) => item.id !== stored.id);
        const next = [merged, ...filtered];
        saveHistory(next);
        return next;
      });
    });
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    setHistory((prev) => {
      const target = prev.find((item) => item.id === id);
      if (!target) return prev;
      const updated = { ...target, isFavorite: !target.isFavorite };
      void putScanInDb(updated);
      const next = prev.map((item) => (item.id === id ? updated : item));
      saveHistory(next);
      return next;
    });
  }, []);

  const deleteScan = useCallback((id: string) => {
    void deleteScanFromDb(id);
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveHistory(next);
      return next;
    });
  }, []);

  const clearHistory = useCallback(() => {
    void clearScansDb();
    setHistory([]);
    saveHistory([]);
  }, []);

  const loadDemoSuite = useCallback(() => {
    const stamped = MOCK_PRODUCTS.map((item, idx) => ({
      ...item,
      scannedAt: item.scannedAt || new Date(Date.now() - idx * 3600_000).toISOString(),
    }));
    void putManyScansInDb(stamped);
    setHistory((prev) => {
      const favoriteMap = new Map(prev.map((p) => [p.id, Boolean(p.isFavorite)]));
      const customScans = prev.filter((p) => !MOCK_PRODUCTS.some((m) => m.id === p.id));
      const mergedDemos = stamped.map((d) => ({
        ...d,
        isFavorite: favoriteMap.get(d.id) ?? false,
      }));
      const next = [...mergedDemos, ...customScans];
      saveHistory(next);
      return next;
    });
  }, []);

  const updateScanImage = useCallback(
    (id: string, imageUrl: string, fallbackProduct?: ProductAnalysis) => {
      setHistory((prev) => {
        const existing = prev.find((item) => item.id === id) ?? fallbackProduct;
        if (!existing) return prev;
        const updated: ProductAnalysis = {
          ...existing,
          imageUrl,
          imageSource: 'user-upload',
        };
        void putScanInDb(updated);
        const existsInPrev = prev.some((item) => item.id === id);
        const next = existsInPrev
          ? prev.map((item) => (item.id === id ? updated : item))
          : [updated, ...prev];
        saveHistory(next);
        return next;
      });
    },
    []
  );

  const updateScanDates = useCallback(
    (
      id: string,
      dates: { mfgDate?: string; expiryDate?: string; bestBeforeText?: string },
      fallbackProduct?: ProductAnalysis
    ) => {
      setHistory((prev) => {
        const existing = prev.find((item) => item.id === id) ?? fallbackProduct;
        if (!existing) return prev;
        const updated: ProductAnalysis = {
          ...existing,
          mfgDate: dates.mfgDate,
          expiryDate: dates.expiryDate,
          bestBeforeText: dates.bestBeforeText,
        };
        void putScanInDb(updated);
        const existsInPrev = prev.some((item) => item.id === id);
        const next = existsInPrev
          ? prev.map((item) => (item.id === id ? updated : item))
          : [updated, ...prev];
        saveHistory(next);
        return next;
      });
    },
    []
  );

  return {
    history,
    dbReady,
    addScan,
    toggleFavorite,
    deleteScan,
    clearHistory,
    loadDemoSuite,
    updateScanImage,
    updateScanDates,
  };
}
