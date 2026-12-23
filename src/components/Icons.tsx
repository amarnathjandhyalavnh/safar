import {
  Bookmark,
  Calendar,
  CheckSquare,
  Clock,
  Compass,
  FileText,
  Flame,
  Inbox,
  Layers,
  Moon,
  Sun,
  Target,
} from 'lucide-react';
import { CalloutTone, CoverPreset, PageIconName } from '../types';

export const PAGE_ICON_OPTIONS: { name: PageIconName; label: string }[] = [
  { name: 'sun', label: 'Sun' },
  { name: 'moon', label: 'Moon' },
  { name: 'calendar', label: 'Calendar' },
  { name: 'check-square', label: 'Tasks' },
  { name: 'layers', label: 'Stack' },
  { name: 'target', label: 'Focus' },
  { name: 'inbox', label: 'Inbox' },
  { name: 'bookmark', label: 'Bookmark' },
  { name: 'compass', label: 'Compass' },
  { name: 'flame', label: 'Priority' },
  { name: 'clock', label: 'Schedule' },
  { name: 'file-text', label: 'Page' },
];

export function PageIcon({
  name,
  className = 'w-4 h-4',
}: {
  name?: PageIconName | null;
  className?: string;
}) {
  switch (name) {
    case 'sun':
      return <Sun className={className} />;
    case 'moon':
      return <Moon className={className} />;
    case 'calendar':
      return <Calendar className={className} />;
    case 'check-square':
      return <CheckSquare className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'target':
      return <Target className={className} />;
    case 'inbox':
      return <Inbox className={className} />;
    case 'bookmark':
      return <Bookmark className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'clock':
      return <Clock className={className} />;
    default:
      return <FileText className={className} />;
  }
}

export const COVER_PRESETS: { id: CoverPreset; label: string; className: string }[] = [
  { id: 'obsidian', label: 'Obsidian', className: 'cover-obsidian' },
  { id: 'slate', label: 'Vibranium', className: 'cover-slate' },
  { id: 'graphite', label: 'Grid', className: 'cover-graphite' },
  { id: 'dusk', label: 'Royal', className: 'cover-dusk' },
  { id: 'pine', label: 'Noir', className: 'cover-pine' },
  { id: 'amber', label: 'Eclipse', className: 'cover-amber' },
];

export function getCoverClass(cover?: CoverPreset | null): string {
  const found = COVER_PRESETS.find((c) => c.id === cover);
  return found ? found.className : 'cover-obsidian';
}

export const CALLOUT_TONES: {
  id: CalloutTone;
  label: string;
  surface: string;
  border: string;
  swatch: string;
  iconColor: string;
}[] = [
  {
    id: 'neutral',
    label: 'Obsidian',
    surface: 'bg-[#F0EEF4] dark:bg-[#110E18]',
    border: 'border-black/[0.08] dark:border-[#6D28D9]/22',
    swatch: 'bg-[#5A526A]',
    iconColor: 'text-[#564D69] dark:text-[#9C94AD]',
  },
  {
    id: 'blue',
    label: 'Royal',
    surface: 'bg-[#EDE9F5] dark:bg-[#160E26]',
    border: 'border-[#4C1D95]/22 dark:border-[#6D28D9]/38',
    swatch: 'bg-[#5B21B6]',
    iconColor: 'text-[#4C1D95] dark:text-[#8E66D4]',
  },
  {
    id: 'amber',
    label: 'Amber',
    surface: 'bg-[#F6EFE6] dark:bg-[#1B1410]',
    border: 'border-[#9A5512]/22 dark:border-[#B47832]/30',
    swatch: 'bg-[#B47832]',
    iconColor: 'text-[#9A5512] dark:text-[#C98E46]',
  },
  {
    id: 'green',
    label: 'Green',
    surface: 'bg-[#E9F3EE] dark:bg-[#0D1A16]',
    border: 'border-[#176A45]/22 dark:border-[#2C7A58]/32',
    swatch: 'bg-[#2C7A58]',
    iconColor: 'text-[#176A45] dark:text-[#4FA87D]',
  },
  {
    id: 'red',
    label: 'Crimson',
    surface: 'bg-[#F6EBED] dark:bg-[#1D0F14]',
    border: 'border-[#A32E3A]/22 dark:border-[#A8404B]/32',
    swatch: 'bg-[#A8404B]',
    iconColor: 'text-[#A32E3A] dark:text-[#D46C77]',
  },
];

export function getCalloutToneStyle(tone?: CalloutTone) {
  return CALLOUT_TONES.find((t) => t.id === tone) || CALLOUT_TONES[0];
}
