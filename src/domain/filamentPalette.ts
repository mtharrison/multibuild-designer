import type { FilamentSwatch } from './types';

export const FILAMENT_PALETTE: FilamentSwatch[] = [
  { id: 'matte-charcoal', name: 'Matte Charcoal', hex: '#2B303A', finish: 'matte' },
  { id: 'slate-grey', name: 'Slate Grey', hex: '#5C677D', finish: 'matte' },
  { id: 'silver-pla', name: 'Silk Silver', hex: '#AEB6BF', finish: 'metallic' },
  { id: 'arctic-white', name: 'Arctic White', hex: '#EEF2F6', finish: 'matte' },
  { id: 'prusa-orange', name: 'Safety Orange', hex: '#F97316', finish: 'gloss' },
  { id: 'signal-red', name: 'Signal Red', hex: '#DC2626', finish: 'gloss' },
  { id: 'mustard-yellow', name: 'Mustard Yellow', hex: '#EAB308', finish: 'matte' },
  { id: 'forest-green', name: 'Forest Green', hex: '#15803D', finish: 'matte' },
  { id: 'sage-green', name: 'Matte Sage', hex: '#65A383', finish: 'matte' },
  { id: 'teal-petg', name: 'Workshop Teal', hex: '#0D9488', finish: 'gloss' },
  { id: 'cobalt-blue', name: 'Cobalt Blue', hex: '#2563EB', finish: 'gloss' },
  { id: 'navy-blue', name: 'Deep Navy', hex: '#1E3A5F', finish: 'matte' },
  { id: 'royal-purple', name: 'Plum Purple', hex: '#7C3AED', finish: 'matte' },
  { id: 'terracotta', name: 'Terracotta', hex: '#C25E44', finish: 'matte' },
  { id: 'sand-beige', name: 'Warm Sand', hex: '#D6C7B2', finish: 'matte' },
  { id: 'obsidian', name: 'Jet Black', hex: '#15181E', finish: 'gloss' },
];

export const DEFAULT_PLATE_COLOR = '#2B303A';
export const DEFAULT_COMPONENT_COLOR = '#F97316';
export const DEFAULT_SHELL_COLOR = '#5C677D';

export function getFilamentName(hex: string): string {
  const normalized = hex.trim().toLowerCase();
  const match = FILAMENT_PALETTE.find((s) => s.hex.toLowerCase() === normalized);
  return match ? match.name : hex.toUpperCase();
}
