export interface BankDirectoryEntry {
  name: string;
  country: string;
  countryCode: string;
  flag: string;
  defaultCode: string;
  codeLabel: 'IFSC' | 'SWIFT' | 'Routing';
}

export const BANK_DIRECTORY: BankDirectoryEntry[] = [
  // India (IFSC prefixes)
  { name: 'State Bank of India (SBI)', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'SBIN0', codeLabel: 'IFSC' },
  { name: 'HDFC Bank', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'HDFC0', codeLabel: 'IFSC' },
  { name: 'ICICI Bank', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'ICIC0', codeLabel: 'IFSC' },
  { name: 'Punjab National Bank (PNB)', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'PUNB0', codeLabel: 'IFSC' },
  { name: 'Canara Bank', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'CNRB0', codeLabel: 'IFSC' },
  { name: 'Union Bank of India', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'UBIN0', codeLabel: 'IFSC' },
  { name: 'Axis Bank', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'AXIS0', codeLabel: 'IFSC' },
  { name: 'Kotak Mahindra Bank', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'KKBK0', codeLabel: 'IFSC' },
  { name: 'Bank of Baroda', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'BARB0', codeLabel: 'IFSC' },
  { name: 'Bank of India', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'BKID0', codeLabel: 'IFSC' },
  { name: 'Indian Bank', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'IDIB0', codeLabel: 'IFSC' },
  { name: 'IndusInd Bank', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'INDB0', codeLabel: 'IFSC' },
  { name: 'Central Bank of India', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'CBIN0', codeLabel: 'IFSC' },
  { name: 'Indian Overseas Bank', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'IOBA0', codeLabel: 'IFSC' },
  { name: 'UCO Bank', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'UCBA0', codeLabel: 'IFSC' },
  { name: 'Yes Bank', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'YESB0', codeLabel: 'IFSC' },
  { name: 'Federal Bank', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'FDRL0', codeLabel: 'IFSC' },
  { name: 'IDFC FIRST Bank', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'IDFB0', codeLabel: 'IFSC' },
  { name: 'Bandhan Bank', country: 'India', countryCode: 'IN', flag: '🇮🇳', defaultCode: 'BDBL0', codeLabel: 'IFSC' },

  // United States
  { name: 'JPMorgan Chase', country: 'United States', countryCode: 'US', flag: '🇺🇸', defaultCode: 'CHASUS33', codeLabel: 'SWIFT' },
  { name: 'Bank of America', country: 'United States', countryCode: 'US', flag: '🇺🇸', defaultCode: 'BOFAUS3N', codeLabel: 'SWIFT' },
  { name: 'Wells Fargo', country: 'United States', countryCode: 'US', flag: '🇺🇸', defaultCode: 'WFBIUS6S', codeLabel: 'SWIFT' },
  { name: 'Citibank', country: 'United States', countryCode: 'US', flag: '🇺🇸', defaultCode: 'CITIUS33', codeLabel: 'SWIFT' },
  { name: 'U.S. Bank', country: 'United States', countryCode: 'US', flag: '🇺🇸', defaultCode: 'USBKUS44', codeLabel: 'SWIFT' },
  { name: 'Capital One', country: 'United States', countryCode: 'US', flag: '🇺🇸', defaultCode: 'NFBKUS33', codeLabel: 'SWIFT' },

  // United Kingdom
  { name: 'HSBC UK', country: 'United Kingdom', countryCode: 'GB', flag: '🇬🇧', defaultCode: 'HBUKGB4B', codeLabel: 'SWIFT' },
  { name: 'Barclays', country: 'United Kingdom', countryCode: 'GB', flag: '🇬🇧', defaultCode: 'BARCGB22', codeLabel: 'SWIFT' },
  { name: 'Lloyds Bank', country: 'United Kingdom', countryCode: 'GB', flag: '🇬🇧', defaultCode: 'LOYDGB2L', codeLabel: 'SWIFT' },
  { name: 'NatWest', country: 'United Kingdom', countryCode: 'GB', flag: '🇬🇧', defaultCode: 'NWBKGB2L', codeLabel: 'SWIFT' },
  { name: 'Santander UK', country: 'United Kingdom', countryCode: 'GB', flag: '🇬🇧', defaultCode: 'ABBYGB2L', codeLabel: 'SWIFT' },
  { name: 'Monzo Bank', country: 'United Kingdom', countryCode: 'GB', flag: '🇬🇧', defaultCode: 'MONZGB2L', codeLabel: 'SWIFT' },

  // Bangladesh
  { name: 'Sonali Bank', country: 'Bangladesh', countryCode: 'BD', flag: '🇧🇩', defaultCode: 'BSONBDDH', codeLabel: 'SWIFT' },
  { name: 'Dutch-Bangla Bank (DBBL)', country: 'Bangladesh', countryCode: 'BD', flag: '🇧🇩', defaultCode: 'DBBLBDDH', codeLabel: 'SWIFT' },
  { name: 'Islami Bank Bangladesh', country: 'Bangladesh', countryCode: 'BD', flag: '🇧🇩', defaultCode: 'IBBLBDDH', codeLabel: 'SWIFT' },
  { name: 'BRAC Bank', country: 'Bangladesh', countryCode: 'BD', flag: '🇧🇩', defaultCode: 'BRAKBDDH', codeLabel: 'SWIFT' },
  { name: 'City Bank', country: 'Bangladesh', countryCode: 'BD', flag: '🇧🇩', defaultCode: 'CIBLBDDH', codeLabel: 'SWIFT' },
  { name: 'Eastern Bank (EBL)', country: 'Bangladesh', countryCode: 'BD', flag: '🇧🇩', defaultCode: 'EBLDBDDH', codeLabel: 'SWIFT' },

  // Canada
  { name: 'Royal Bank of Canada (RBC)', country: 'Canada', countryCode: 'CA', flag: '🇨🇦', defaultCode: 'ROYCCAT2', codeLabel: 'SWIFT' },
  { name: 'TD Canada Trust', country: 'Canada', countryCode: 'CA', flag: '🇨🇦', defaultCode: 'TDOMCATTTOR', codeLabel: 'SWIFT' },
  { name: 'Scotiabank', country: 'Canada', countryCode: 'CA', flag: '🇨🇦', defaultCode: 'NOSCCATT', codeLabel: 'SWIFT' },
  { name: 'Bank of Montreal (BMO)', country: 'Canada', countryCode: 'CA', flag: '🇨🇦', defaultCode: 'BOFMCAM2', codeLabel: 'SWIFT' },
  { name: 'CIBC', country: 'Canada', countryCode: 'CA', flag: '🇨🇦', defaultCode: 'CIBCCATT', codeLabel: 'SWIFT' },

  // Australia
  { name: 'Commonwealth Bank (CBA)', country: 'Australia', countryCode: 'AU', flag: '🇦🇺', defaultCode: 'CTBAAU2S', codeLabel: 'SWIFT' },
  { name: 'Westpac', country: 'Australia', countryCode: 'AU', flag: '🇦🇺', defaultCode: 'WPACAU2S', codeLabel: 'SWIFT' },
  { name: 'ANZ Bank', country: 'Australia', countryCode: 'AU', flag: '🇦🇺', defaultCode: 'ANZBAU3M', codeLabel: 'SWIFT' },
  { name: 'National Australia Bank (NAB)', country: 'Australia', countryCode: 'AU', flag: '🇦🇺', defaultCode: 'NATAAU3303M', codeLabel: 'SWIFT' },

  // United Arab Emirates
  { name: 'Emirates NBD', country: 'United Arab Emirates', countryCode: 'AE', flag: '🇦🇪', defaultCode: 'EBILAEAD', codeLabel: 'SWIFT' },
  { name: 'First Abu Dhabi Bank (FAB)', country: 'United Arab Emirates', countryCode: 'AE', flag: '🇦🇪', defaultCode: 'NBADAEAA', codeLabel: 'SWIFT' },
  { name: 'Abu Dhabi Commercial Bank (ADCB)', country: 'United Arab Emirates', countryCode: 'AE', flag: '🇦🇪', defaultCode: 'ADCBAEAA', codeLabel: 'SWIFT' },
  { name: 'Mashreq Bank', country: 'United Arab Emirates', countryCode: 'AE', flag: '🇦🇪', defaultCode: 'BOMLAEAD', codeLabel: 'SWIFT' },

  // Saudi Arabia
  { name: 'Al Rajhi Bank', country: 'Saudi Arabia', countryCode: 'SA', flag: '🇸🇦', defaultCode: 'RJHISARI', codeLabel: 'SWIFT' },
  { name: 'Saudi National Bank (SNB)', country: 'Saudi Arabia', countryCode: 'SA', flag: '🇸🇦', defaultCode: 'NCBKSAJE', codeLabel: 'SWIFT' },
  { name: 'Riyad Bank', country: 'Saudi Arabia', countryCode: 'SA', flag: '🇸🇦', defaultCode: 'RIBLSARI', codeLabel: 'SWIFT' },

  // Singapore
  { name: 'DBS Bank', country: 'Singapore', countryCode: 'SG', flag: '🇸🇬', defaultCode: 'DBSSSGSG', codeLabel: 'SWIFT' },
  { name: 'OCBC Bank', country: 'Singapore', countryCode: 'SG', flag: '🇸🇬', defaultCode: 'OCBCSGSG', codeLabel: 'SWIFT' },
  { name: 'United Overseas Bank (UOB)', country: 'Singapore', countryCode: 'SG', flag: '🇸🇬', defaultCode: 'UOVBSGSG', codeLabel: 'SWIFT' },

  // Malaysia
  { name: 'Maybank', country: 'Malaysia', countryCode: 'MY', flag: '🇲🇾', defaultCode: 'MBBEMYKL', codeLabel: 'SWIFT' },
  { name: 'CIMB Bank', country: 'Malaysia', countryCode: 'MY', flag: '🇲🇾', defaultCode: 'CIBBMYKL', codeLabel: 'SWIFT' },
  { name: 'Public Bank', country: 'Malaysia', countryCode: 'MY', flag: '🇲🇾', defaultCode: 'PBBEMYKL', codeLabel: 'SWIFT' },

  // Pakistan
  { name: 'Habib Bank Limited (HBL)', country: 'Pakistan', countryCode: 'PK', flag: '🇵🇰', defaultCode: 'HABBPKKA', codeLabel: 'SWIFT' },
  { name: 'National Bank of Pakistan', country: 'Pakistan', countryCode: 'PK', flag: '🇵🇰', defaultCode: 'NBPAPKKA', codeLabel: 'SWIFT' },
  { name: 'Meezan Bank', country: 'Pakistan', countryCode: 'PK', flag: '🇵🇰', defaultCode: 'MEZNPKKA', codeLabel: 'SWIFT' },
  { name: 'MCB Bank', country: 'Pakistan', countryCode: 'PK', flag: '🇵🇰', defaultCode: 'MUCBPKKK', codeLabel: 'SWIFT' },

  // Nepal
  { name: 'Nepal Investment Mega Bank', country: 'Nepal', countryCode: 'NP', flag: '🇳🇵', defaultCode: 'NIBLNPKT', codeLabel: 'SWIFT' },
  { name: 'Nabil Bank', country: 'Nepal', countryCode: 'NP', flag: '🇳🇵', defaultCode: 'NARBNPKA', codeLabel: 'SWIFT' },
  { name: 'Global IME Bank', country: 'Nepal', countryCode: 'NP', flag: '🇳🇵', defaultCode: 'GLBBNPKA', codeLabel: 'SWIFT' },

  // Sri Lanka
  { name: 'Bank of Ceylon', country: 'Sri Lanka', countryCode: 'LK', flag: '🇱🇰', defaultCode: 'BCEYLKLX', codeLabel: 'SWIFT' },
  { name: 'Commercial Bank of Ceylon', country: 'Sri Lanka', countryCode: 'LK', flag: '🇱🇰', defaultCode: 'CCEYLKLX', codeLabel: 'SWIFT' },
  { name: 'Sampath Bank', country: 'Sri Lanka', countryCode: 'LK', flag: '🇱🇰', defaultCode: 'BSAMLKLX', codeLabel: 'SWIFT' },

  // Europe
  { name: 'Deutsche Bank', country: 'Germany', countryCode: 'DE', flag: '🇩🇪', defaultCode: 'DEUTDEFF', codeLabel: 'SWIFT' },
  { name: 'Commerzbank', country: 'Germany', countryCode: 'DE', flag: '🇩🇪', defaultCode: 'COBADEFF', codeLabel: 'SWIFT' },
  { name: 'N26', country: 'Germany', countryCode: 'DE', flag: '🇩🇪', defaultCode: 'NTSBDEB1', codeLabel: 'SWIFT' },
  { name: 'BNP Paribas', country: 'France', countryCode: 'FR', flag: '🇫🇷', defaultCode: 'BNPAFRPP', codeLabel: 'SWIFT' },
  { name: 'Crédit Agricole', country: 'France', countryCode: 'FR', flag: '🇫🇷', defaultCode: 'AGRIFRPP', codeLabel: 'SWIFT' },
  { name: 'Société Générale', country: 'France', countryCode: 'FR', flag: '🇫🇷', defaultCode: 'SOGEFRPP', codeLabel: 'SWIFT' },
  { name: 'Intesa Sanpaolo', country: 'Italy', countryCode: 'IT', flag: '🇮🇹', defaultCode: 'BCITITMM', codeLabel: 'SWIFT' },
  { name: 'UniCredit', country: 'Italy', countryCode: 'IT', flag: '🇮🇹', defaultCode: 'UNCRITMM', codeLabel: 'SWIFT' },
  { name: 'Banco Santander', country: 'Spain', countryCode: 'ES', flag: '🇪🇸', defaultCode: 'BSCHESMM', codeLabel: 'SWIFT' },
  { name: 'BBVA', country: 'Spain', countryCode: 'ES', flag: '🇪🇸', defaultCode: 'BBVAESMM', codeLabel: 'SWIFT' },
  { name: 'CaixaBank', country: 'Spain', countryCode: 'ES', flag: '🇪🇸', defaultCode: 'CAIXESBB', codeLabel: 'SWIFT' },

  // Asia-Pacific
  { name: 'Mitsubishi UFJ (MUFG)', country: 'Japan', countryCode: 'JP', flag: '🇯🇵', defaultCode: 'BOTKJPJT', codeLabel: 'SWIFT' },
  { name: 'Sumitomo Mitsui (SMBC)', country: 'Japan', countryCode: 'JP', flag: '🇯🇵', defaultCode: 'SMBCJPJT', codeLabel: 'SWIFT' },
  { name: 'Mizuho Bank', country: 'Japan', countryCode: 'JP', flag: '🇯🇵', defaultCode: 'MHCBJPJT', codeLabel: 'SWIFT' },
  { name: 'KB Kookmin Bank', country: 'South Korea', countryCode: 'KR', flag: '🇰🇷', defaultCode: 'CZNBKRSE', codeLabel: 'SWIFT' },
  { name: 'Shinhan Bank', country: 'South Korea', countryCode: 'KR', flag: '🇰🇷', defaultCode: 'SHBKKRSE', codeLabel: 'SWIFT' },
  { name: 'Woori Bank', country: 'South Korea', countryCode: 'KR', flag: '🇰🇷', defaultCode: 'HVBKKRSE', codeLabel: 'SWIFT' },
  { name: 'Bank Central Asia (BCA)', country: 'Indonesia', countryCode: 'ID', flag: '🇮🇩', defaultCode: 'CENAIDJA', codeLabel: 'SWIFT' },
  { name: 'Bank Mandiri', country: 'Indonesia', countryCode: 'ID', flag: '🇮🇩', defaultCode: 'BMRIIDJA', codeLabel: 'SWIFT' },
  { name: 'Bank Rakyat Indonesia (BRI)', country: 'Indonesia', countryCode: 'ID', flag: '🇮🇩', defaultCode: 'BRINIDJA', codeLabel: 'SWIFT' },
  { name: 'BDO Unibank', country: 'Philippines', countryCode: 'PH', flag: '🇵🇭', defaultCode: 'BNORPHMM', codeLabel: 'SWIFT' },
  { name: 'Bank of the Philippine Islands', country: 'Philippines', countryCode: 'PH', flag: '🇵🇭', defaultCode: 'BOPIPHMM', codeLabel: 'SWIFT' },
  { name: 'Metrobank', country: 'Philippines', countryCode: 'PH', flag: '🇵🇭', defaultCode: 'MBTCPHMM', codeLabel: 'SWIFT' },

  // Africa & Americas
  { name: 'Access Bank', country: 'Nigeria', countryCode: 'NG', flag: '🇳🇬', defaultCode: 'ABNGNGLA', codeLabel: 'SWIFT' },
  { name: 'Guaranty Trust Bank (GTBank)', country: 'Nigeria', countryCode: 'NG', flag: '🇳🇬', defaultCode: 'GTBINGLA', codeLabel: 'SWIFT' },
  { name: 'Zenith Bank', country: 'Nigeria', countryCode: 'NG', flag: '🇳🇬', defaultCode: 'ZEIBNGLA', codeLabel: 'SWIFT' },
  { name: 'First Bank of Nigeria', country: 'Nigeria', countryCode: 'NG', flag: '🇳🇬', defaultCode: 'FBNINGLA', codeLabel: 'SWIFT' },
  { name: 'Standard Bank', country: 'South Africa', countryCode: 'ZA', flag: '🇿🇦', defaultCode: 'SBZAZAJJ', codeLabel: 'SWIFT' },
  { name: 'First National Bank (FNB)', country: 'South Africa', countryCode: 'ZA', flag: '🇿🇦', defaultCode: 'FIRNZAJJ', codeLabel: 'SWIFT' },
  { name: 'Absa Bank', country: 'South Africa', countryCode: 'ZA', flag: '🇿🇦', defaultCode: 'ABSAZAJJ', codeLabel: 'SWIFT' },
  { name: 'Banco do Brasil', country: 'Brazil', countryCode: 'BR', flag: '🇧🇷', defaultCode: 'BRASBRRJ', codeLabel: 'SWIFT' },
  { name: 'Itaú Unibanco', country: 'Brazil', countryCode: 'BR', flag: '🇧🇷', defaultCode: 'ITAUBRSP', codeLabel: 'SWIFT' },
  { name: 'Bradesco', country: 'Brazil', countryCode: 'BR', flag: '🇧🇷', defaultCode: 'BBDEBRSP', codeLabel: 'SWIFT' },
];

export function filterBankDirectory(
  query: string,
  countryFilter?: string,
  prioritizeCountry?: string
): BankDirectoryEntry[] {
  const q = query.trim().toLowerCase();
  const filterCountryLower = (countryFilter || '').trim().toLowerCase();
  const priorityLower = (prioritizeCountry || '').trim().toLowerCase();

  let list = BANK_DIRECTORY;
  if (filterCountryLower) {
    list = list.filter(
      (b) =>
        b.country.toLowerCase() === filterCountryLower ||
        b.countryCode.toLowerCase() === filterCountryLower
    );
  }

  if (q) {
    list = list.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.country.toLowerCase().includes(q) ||
        b.countryCode.toLowerCase().includes(q) ||
        b.defaultCode.toLowerCase().includes(q) ||
        b.codeLabel.toLowerCase().includes(q)
    );
  }

  if (!filterCountryLower && priorityLower) {
    return [...list].sort((a, b) => {
      const aMatch = a.country.toLowerCase() === priorityLower ? 0 : 1;
      const bMatch = b.country.toLowerCase() === priorityLower ? 0 : 1;
      return aMatch - bMatch;
    });
  }

  return list;
}
