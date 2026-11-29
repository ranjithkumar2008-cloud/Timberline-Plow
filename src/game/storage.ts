import { UPGRADE_DEFS } from './levels';
import { DEFAULT_UPGRADES } from './simulation';
import { UpgradeKey, UpgradeLevels } from './types';

export interface CareerSave {
  bestScore: number;
  highestDistrict: number;
  snowBucks: number;
  blocksCleared: number;
  upgrades: UpgradeLevels;
}

const CAREER_STORAGE_KEY = 'timberline_plow_career_v1';
const LEGACY_BEST_KEY = 'timberline_plow_best_score';

export function sanitizeCareerSave(raw: Partial<CareerSave> | null | undefined): CareerSave {
  const upgrades: UpgradeLevels = { ...DEFAULT_UPGRADES };
  if (raw && raw.upgrades) {
    for (const def of UPGRADE_DEFS) {
      const val = Number((raw.upgrades as Record<UpgradeKey, unknown>)[def.key]);
      if (Number.isFinite(val)) {
        upgrades[def.key] = Math.max(0, Math.min(def.maxLevel, Math.floor(val)));
      }
    }
  }

  return {
    bestScore: Math.max(0, Math.round(Number(raw?.bestScore) || 0)),
    highestDistrict: Math.max(1, Math.min(50, Math.floor(Number(raw?.highestDistrict) || 1))),
    snowBucks: Math.max(0, Math.round(Number(raw?.snowBucks) || 0)),
    blocksCleared: Math.max(0, Math.floor(Number(raw?.blocksCleared) || 0)),
    upgrades,
  };
}

export function loadCareerSave(): CareerSave {
  try {
    const rawJson = localStorage.getItem(CAREER_STORAGE_KEY);
    if (rawJson) {
      const parsed = JSON.parse(rawJson) as Partial<CareerSave>;
      return sanitizeCareerSave(parsed);
    }
    const legacyBest = Number(localStorage.getItem(LEGACY_BEST_KEY) || 0);
    return sanitizeCareerSave({ bestScore: legacyBest });
  } catch {
    return sanitizeCareerSave(null);
  }
}

export function writeCareerSave(save: CareerSave): void {
  try {
    const clean = sanitizeCareerSave(save);
    localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(clean));
    localStorage.setItem(LEGACY_BEST_KEY, String(clean.bestScore));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function resetCareerSave(keepBestScore = true): CareerSave {
  const existing = loadCareerSave();
  const next = sanitizeCareerSave({
    bestScore: keepBestScore ? existing.bestScore : 0,
    highestDistrict: 1,
    snowBucks: 0,
    blocksCleared: 0,
    upgrades: { ...DEFAULT_UPGRADES },
  });
  writeCareerSave(next);
  return next;
}
