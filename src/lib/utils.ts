import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export type { ClassValue } from "clsx";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export type ThemeMode = 'light' | 'dark' | 'system';

export function resolveThemeMode(
  theme: ThemeMode | string | undefined,
  systemTheme: 'light' | 'dark' = 'dark'
): 'light' | 'dark' {
  if (theme === 'light' || theme === 'dark') {
    return theme;
  }
  return systemTheme;
}

export function getNextTheme(
  theme: ThemeMode | string | undefined,
  systemTheme: 'light' | 'dark' = 'dark'
): 'light' | 'dark' {
  const current = resolveThemeMode(theme, systemTheme);
  return current === 'dark' ? 'light' : 'dark';
}
