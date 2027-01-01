import { formatItemLocation, getAllItems } from './parser.js';
import type { AccountSnapshot, ItemQualityName, ParsedItem } from './types.js';

export interface SearchFilter {
  query?: string;
  owner?: string;
  quality?: ItemQualityName;
  ethereal?: boolean;
  minSockets?: number;
  openSockets?: number;
  runeword?: boolean;
}

export interface SearchHit {
  item: ParsedItem;
  location: string;
}

export function searchItems(account: AccountSnapshot, filter: SearchFilter): SearchHit[] {
  const q = filter.query?.trim().toLowerCase();
  const ownerLower = filter.owner?.trim().toLowerCase();

  return getAllItems(account)
    .filter((it) => {
      if (ownerLower && !it.owner.toLowerCase().includes(ownerLower)) return false;
      if (filter.quality && it.quality !== filter.quality) return false;
      if (filter.ethereal !== undefined && it.ethereal !== filter.ethereal) return false;
      if (filter.runeword !== undefined && it.runeword !== filter.runeword) return false;
      if (filter.minSockets !== undefined && it.totalSockets < filter.minSockets) return false;
      if (filter.openSockets !== undefined && it.openSockets !== filter.openSockets) return false;
      if (q) {
        const hay = [
          it.name,
          it.baseName,
          it.code,
          it.type,
          it.owner,
          ...it.mods,
          ...it.socketedItems,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .map((item) => ({ item, location: formatItemLocation(item) }));
}
