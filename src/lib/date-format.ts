// Date/time text without seconds (F-19). Pure and locale-independent (Hermes Intl differs across builds).
/** "2026. 11. 30. 오후 7:04" in the device's local time. */
export function logTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const h = d.getHours(); const half = h < 12 ? '오전' : '오후'; const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}. ${half} ${h12}:${String(d.getMinutes()).padStart(2, '0')}`;
}
