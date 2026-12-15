/** Lightweight durable prefs (localStorage). IndexedDB is for larger datasets. */

const BASKET_KEY = "wms.lastBasketBarcode";
const DEFAULT_BASKET = "BASKET-01";

function canUseStorage(): boolean {
  return typeof localStorage !== "undefined";
}

export function getLastBasketBarcode(): string {
  if (!canUseStorage()) return DEFAULT_BASKET;
  try {
    return localStorage.getItem(BASKET_KEY)?.trim() || DEFAULT_BASKET;
  } catch {
    return DEFAULT_BASKET;
  }
}

export function setLastBasketBarcode(barcode: string): void {
  if (!canUseStorage()) return;
  const value = barcode.trim();
  if (!value) return;
  try {
    localStorage.setItem(BASKET_KEY, value);
  } catch {
    /* quota / private mode */
  }
}
