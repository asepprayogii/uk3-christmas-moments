export const NAME_MAX = 20;
export function cleanName(value) {
  const name = String(value ?? '').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim();
  return name.length >= 2 && name.length <= NAME_MAX ? name : '';
}
export const REASONS = ['Tidak pantas', 'Ada orang di foto yang keberatan', 'Nama atau isi menghina', 'Lainnya'];
