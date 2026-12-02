import { ApiError } from '../api/client';
import type { TransactionStatus, TransactionType } from '../api/types';

export const CURRENCIES = ['TRY', 'USD', 'EUR', 'GBP'];

export const TYPE_LABELS: Record<TransactionType, string> = {
  DEPOSIT: 'Para yatırma',
  WITHDRAWAL: 'Para çekme',
  TRANSFER: 'Transfer',
};

export const STATUS_TONE = { SUCCESS: 'green', FAILED: 'red', PENDING: 'amber' } as const satisfies Record<TransactionStatus, string>;

export const STATUS_LABELS: Record<TransactionStatus, string> = {
  SUCCESS: 'Başarılı',
  FAILED: 'Başarısız',
  PENDING: 'Bekliyor',
};

/** Short labels for the failure_reason codes stored on FAILED transactions. */
const FAILURE_LABELS: Record<string, string> = {
  INSUFFICIENT_BALANCE: 'Yetersiz bakiye',
  ACCOUNT_NOT_ACTIVE: 'Pasif hesap',
  CURRENCY_MISMATCH: 'Para birimi uyuşmazlığı',
  PROCESSING_ERROR: 'Teknik hata',
};

/** Unknown codes stay readable as they are; callers keep the raw code in a title attribute. */
export const failureLabel = (code: string) => FAILURE_LABELS[code] ?? code;

/** User-facing texts for the API's stable error codes. */
const ERROR_MESSAGES: Record<string, string> = {
  INSUFFICIENT_BALANCE: 'Hesap bakiyesi bu işlem için yeterli değil.',
  ACCOUNT_NOT_ACTIVE: 'Hesaplardan biri pasif durumda; pasif hesaplar para gönderemez ve alamaz.',
  CURRENCY_MISMATCH: 'Hesapların para birimleri farklı; transfer yalnızca aynı para birimi arasında yapılabilir.',
  SAME_ACCOUNT_TRANSFER: 'Kaynak ve hedef hesap aynı olamaz.',
  ACCOUNT_NOT_FOUND: 'Hesap bulunamadı. Hesap ID’sini kontrol edin.',
  CUSTOMER_NOT_FOUND: 'Müşteri bulunamadı.',
  CUSTOMER_ALREADY_EXISTS: 'Bu e-posta veya TC kimlik numarasıyla kayıtlı bir müşteri zaten var.',
  DUPLICATE_REQUEST_IN_PROGRESS: 'Aynı işlem hâlâ işleniyor, birkaç saniye sonra tekrar deneyin.',
  IDEMPOTENCY_KEY_REUSED: 'Bu istek anahtarı farklı bir işlem için kullanılmış.',
  INVALID_CREDENTIALS: 'Kullanıcı adı veya şifre hatalı.',
  TOO_MANY_REQUESTS: 'Çok fazla deneme yapıldı, lütfen biraz bekleyin.',
  VALIDATION_ERROR: 'Girilen bilgileri kontrol edin.',
  REPORT_RANGE_TOO_LARGE: 'Seçilen aralık tek rapora sığmayacak kadar çok dönem içeriyor; aralığı daraltın veya daha uzun dönem seçin.',
  UNAUTHORIZED: 'Oturumunuz sona erdi, lütfen tekrar giriş yapın.',
};

export function describeError(error: unknown): { title: string; details: string[]; code?: string } {
  if (error instanceof ApiError) {
    return {
      title: ERROR_MESSAGES[error.errorCode] ?? error.message,
      details: error.details,
      code: error.errorCode,
    };
  }
  return { title: 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.', details: [] };
}
