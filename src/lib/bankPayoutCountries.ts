export interface BankCountryOption {
  code: string;
  flag: string;
  name: string;
  currency: string;
}

export const BANK_PAYOUT_COUNTRIES: BankCountryOption[] = [
  { code: 'IN', flag: '🇮🇳', name: 'India', currency: 'INR' },
  { code: 'US', flag: '🇺🇸', name: 'United States', currency: 'USD' },
  { code: 'GB', flag: '🇬🇧', name: 'United Kingdom', currency: 'GBP' },
  { code: 'BD', flag: '🇧🇩', name: 'Bangladesh', currency: 'BDT' },
  { code: 'CA', flag: '🇨🇦', name: 'Canada', currency: 'CAD' },
  { code: 'AU', flag: '🇦🇺', name: 'Australia', currency: 'AUD' },
  { code: 'AE', flag: '🇦🇪', name: 'United Arab Emirates', currency: 'AED' },
  { code: 'SA', flag: '🇸🇦', name: 'Saudi Arabia', currency: 'SAR' },
  { code: 'SG', flag: '🇸🇬', name: 'Singapore', currency: 'SGD' },
  { code: 'MY', flag: '🇲🇾', name: 'Malaysia', currency: 'MYR' },
  { code: 'PK', flag: '🇵🇰', name: 'Pakistan', currency: 'PKR' },
  { code: 'NP', flag: '🇳🇵', name: 'Nepal', currency: 'NPR' },
  { code: 'LK', flag: '🇱🇰', name: 'Sri Lanka', currency: 'LKR' },
  { code: 'DE', flag: '🇩🇪', name: 'Germany', currency: 'EUR' },
  { code: 'FR', flag: '🇫🇷', name: 'France', currency: 'EUR' },
  { code: 'IT', flag: '🇮🇹', name: 'Italy', currency: 'EUR' },
  { code: 'ES', flag: '🇪🇸', name: 'Spain', currency: 'EUR' },
  { code: 'JP', flag: '🇯🇵', name: 'Japan', currency: 'JPY' },
  { code: 'KR', flag: '🇰🇷', name: 'South Korea', currency: 'KRW' },
  { code: 'ID', flag: '🇮🇩', name: 'Indonesia', currency: 'IDR' },
  { code: 'PH', flag: '🇵🇭', name: 'Philippines', currency: 'PHP' },
  { code: 'NG', flag: '🇳🇬', name: 'Nigeria', currency: 'NGN' },
  { code: 'ZA', flag: '🇿🇦', name: 'South Africa', currency: 'ZAR' },
  { code: 'BR', flag: '🇧🇷', name: 'Brazil', currency: 'BRL' },
];

export function getSettlementCurrencyForCountry(countryName?: string | null): string {
  const clean = (countryName || '').trim().toLowerCase();
  if (!clean) return '';
  const match = BANK_PAYOUT_COUNTRIES.find(
    (c) => c.name.toLowerCase() === clean || c.code.toLowerCase() === clean
  );
  return match?.currency || '';
}
