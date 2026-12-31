export const StorageKeys = {
  KEY_ENVELOPE: 'nuvora_key_envelope',
  DELETION_PENDING: 'nuvora_deletion_pending',
  WRAPPED_DEK: 'nuvora_wrapped_dek',
  KDF_SALT: 'nuvora_kdf_salt',
  DEK_NONCE: 'nuvora_dek_nonce',
  DEK_TAG: 'nuvora_dek_tag',
  BIOMETRIC_ENABLED: 'nuvora_biometric_enabled',
  BIOMETRIC_DEK: 'nuvora_biometric_dek',
  LANGUAGE: 'nuvora_language',
  IS_INITIALIZED: 'nuvora_is_initialized',
  LAST_PASSWORD_AUTH_TIME: 'nuvora_last_password_auth_time',
} as const;

export type StorageKey = (typeof StorageKeys)[keyof typeof StorageKeys];
