import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Intl.NumberFormat은 생성 비용이 있어 (locale, options) 조합별로 캐시한다.
// 테이블 셀마다 새 포매터를 생성하던 비용 제거 — 출력은 동일.
const numberFormatCache = new Map<string, Intl.NumberFormat>();

function getNumberFormat(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = locale + JSON.stringify(options);
  let fmt = numberFormatCache.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, options);
    numberFormatCache.set(key, fmt);
  }
  return fmt;
}

export function formatCurrencyInt(value: number | null | undefined, currency: 'USD' | 'KRW' = 'USD'): string {
  if (value === null || value === undefined || isNaN(value)) {
    return currency === 'USD' ? '$0' : '₩0';
  }
  return getNumberFormat(currency === 'USD' ? 'en-US' : 'ko-KR', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatCurrency(value: number | null | undefined, currency: 'USD' | 'KRW' = 'USD'): string {
  // null/undefined 안전 처리
  if (value === null || value === undefined || isNaN(value)) {
    return currency === 'USD' ? '$0.00' : '₩0';
  }

  if (currency === 'USD') {
    return getNumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } else {
    return getNumberFormat('ko-KR', {
      style: 'currency',
      currency: 'KRW',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  }
}

export function formatPercent(value: number | null | undefined, decimals = 2): string {
  // null/undefined 안전 처리
  if (value === null || value === undefined || isNaN(value)) {
    return '0.00%';
  }
  return `${value >= 0 ? '+' : ''}${value.toFixed(decimals)}%`;
}

export function formatNumber(value: number | null | undefined, decimals = 2): string {
  // null/undefined 안전 처리
  if (value === null || value === undefined || isNaN(value)) {
    return '0';
  }
  return getNumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatDate(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

export function formatDateTime(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}








