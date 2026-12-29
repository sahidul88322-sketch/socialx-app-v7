export type TwoFactorMethod =
  | 'none'
  | 'auth_app'
  | 'sms_whatsapp'
  | 'security_key'
  | 'additional';

export type IdentityIdType =
  | ''
  | 'driving_licence'
  | 'passport'
  | 'pan_card'
  | 'voter_id';

export type VerificationStatus = 'not_started' | 'in_progress' | 'confirmed';

export interface SecurityStatusRecord {
  uid: string;
  twoFactorEnabled: boolean;
  twoFactorMethod: TwoFactorMethod;
  twoFactorTargetMasked: string;
  country: string;
  idType: IdentityIdType;
  idLast4: string;
  addressCompleted: boolean;
  verificationStatus: VerificationStatus;
  submittedAt?: unknown;
  updatedAt?: unknown;
}

export interface PostalAddressDraft {
  street1: string;
  street2: string;
  city: string;
  state: string;
  pinCode: string;
}

export interface CountryOption {
  code: string;
  name: string;
  dialCode: string;
}

export const SECURITY_COUNTRIES: CountryOption[] = [
  { code: 'IN', name: 'India', dialCode: '+91' },
  { code: 'BD', name: 'Bangladesh', dialCode: '+880' },
  { code: 'US', name: 'United States', dialCode: '+1' },
  { code: 'GB', name: 'United Kingdom', dialCode: '+44' },
  { code: 'CA', name: 'Canada', dialCode: '+1' },
  { code: 'AU', name: 'Australia', dialCode: '+61' },
  { code: 'AE', name: 'United Arab Emirates', dialCode: '+971' },
  { code: 'SA', name: 'Saudi Arabia', dialCode: '+966' },
  { code: 'SG', name: 'Singapore', dialCode: '+65' },
  { code: 'MY', name: 'Malaysia', dialCode: '+60' },
  { code: 'PK', name: 'Pakistan', dialCode: '+92' },
  { code: 'NP', name: 'Nepal', dialCode: '+977' },
  { code: 'LK', name: 'Sri Lanka', dialCode: '+94' },
  { code: 'DE', name: 'Germany', dialCode: '+49' },
  { code: 'FR', name: 'France', dialCode: '+33' },
  { code: 'JP', name: 'Japan', dialCode: '+81' },
  { code: 'KR', name: 'South Korea', dialCode: '+82' },
  { code: 'ID', name: 'Indonesia', dialCode: '+62' },
  { code: 'PH', name: 'Philippines', dialCode: '+63' },
  { code: 'NG', name: 'Nigeria', dialCode: '+234' },
  { code: 'ZA', name: 'South Africa', dialCode: '+27' },
  { code: 'BR', name: 'Brazil', dialCode: '+55' },
  { code: 'IT', name: 'Italy', dialCode: '+39' },
  { code: 'ES', name: 'Spain', dialCode: '+34' },
];

export const ID_TYPE_LABELS: Record<Exclude<IdentityIdType, ''>, string> = {
  driving_licence: 'Driving licence',
  passport: 'Passport',
  pan_card: 'PAN card',
  voter_id: 'Voter ID',
};

export const TWO_FACTOR_METHOD_LABELS: Record<TwoFactorMethod, string> = {
  none: 'Not set up',
  auth_app: 'Authentication app',
  sms_whatsapp: 'SMS / WhatsApp',
  security_key: 'Security key',
  additional: 'Additional methods',
};

export function createDefaultSecurityStatus(uid: string): SecurityStatusRecord {
  return {
    uid,
    twoFactorEnabled: false,
    twoFactorMethod: 'none',
    twoFactorTargetMasked: '',
    country: '',
    idType: '',
    idLast4: '',
    addressCompleted: false,
    verificationStatus: 'not_started',
  };
}
