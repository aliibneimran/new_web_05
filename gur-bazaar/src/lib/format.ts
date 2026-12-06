/**
 * Formatting & domain helpers — BDT currency, dates, BD phone numbers.
 */

const BDT_NUMBER_FORMATTER = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** Format an amount as Bangladeshi Taka: ৳1,250 / ৳1,250.50 */
export function formatBDT(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "৳0";
  return `৳${BDT_NUMBER_FORMATTER.format(amount)}`;
}

/** Format a date in Bangla-friendly Gregorian style: ০৬ জুন ২০২৫ → we keep latin digits: 06 Jun 2025 */
export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  }).format(d);
}

/** Format date + time (Asia/Dhaka): 06 Jun 2025, 04:30 PM */
export function formatDateTime(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  }).format(d);
}

/** Normalize a Bangladeshi phone number to 11-digit format: 01XXXXXXXXX */
export function normalizeBDPhone(raw: string): string | null {
  let phone = raw.replace(/[^\d+]/g, "");
  if (phone.startsWith("+880")) phone = `0${phone.slice(4)}`;
  else if (phone.startsWith("880") && phone.length === 13) phone = `0${phone.slice(3)}`;
  else if (phone.length === 10 && phone.startsWith("1")) phone = `0${phone}`;
  if (!/^01[3-9]\d{8}$/.test(phone)) return null;
  return phone;
}

/** True if valid BD customer mobile number (operator prefixes 013–019) */
export function isValidBDPhone(raw: string): boolean {
  return normalizeBDPhone(raw) !== null;
}

/** Pretty-print phone: 01712345678 → 01712-345678 */
export function formatBDPhone(phone: string): string {
  return phone.length === 11 ? `${phone.slice(0, 5)}-${phone.slice(5)}` : phone;
}

/** Percentage discount between regular & sale price, rounded down. */
export function discountPercent(regularPrice: number, salePrice: number | null | undefined): number {
  if (!salePrice || salePrice >= regularPrice || regularPrice <= 0) return 0;
  return Math.floor(((regularPrice - salePrice) / regularPrice) * 100);
}

/** Generate order number: KB-260606-0001 */
export function generateOrderNumber(sequence: number, date = new Date()): string {
  const yy = String(date.getFullYear()).slice(2);
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `KB-${yy}${mm}${dd}-${String(sequence).padStart(4, "0")}`;
}

/** Generate a referral code from a customer name + phone suffix, e.g. KHATI-RM4821 */
export function generateReferralCode(name: string, phone: string): string {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
  const phoneSuffix = phone.slice(-4);
  const safeInitials = initials.replace(/[^A-Z0-9]/g, "") || "KB";
  return `KHATI-${safeInitials}${phoneSuffix}`;
}
