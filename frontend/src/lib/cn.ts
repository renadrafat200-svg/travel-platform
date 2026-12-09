/** Joins class names, skipping false / undefined: cn('a', isActive && 'b') */
export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}
