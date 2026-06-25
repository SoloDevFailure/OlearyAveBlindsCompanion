export const DEFAULT_LEVELS = [
  { small: 25, big: 50 },
  { small: 50, big: 100 },
  { small: 75, big: 150 },
  { small: 100, big: 200 },
  { small: 150, big: 300 },
  { small: 200, big: 400 },
  { small: 300, big: 600 },
  { small: 400, big: 800 },
  { small: 500, big: 1000 },
  { small: 700, big: 1400 },
  { small: 1000, big: 2000 },
  { small: 1500, big: 3000 },
  { small: 2000, big: 4000 },
  { small: 3000, big: 6000 }
];

export function normalizeLevels(levels) {
  const clean = (Array.isArray(levels) ? levels : [])
    .map((level) => ({
      small: Math.max(0, Number(level.small) || 0),
      big: Math.max(0, Number(level.big) || 0),
      breakMinutes: Math.max(0, Number(level.breakMinutes) || 0)
    }))
    .filter((level) => level.small > 0 && level.big > 0);

  return clean.length ? clean : DEFAULT_LEVELS;
}

export function formatBlinds(level) {
  if (!level) return "- / -";
  return `${formatNumber(level.small)} / ${formatNumber(level.big)}`;
}

export function formatNumber(value) {
  return new Intl.NumberFormat("en-AU", { maximumFractionDigits: 0 }).format(Number(value) || 0);
}

export function levelsToText(levels) {
  return normalizeLevels(levels)
    .map((level) => {
      const breakText = level.breakMinutes ? `, break ${level.breakMinutes}` : "";
      return `${level.small}, ${level.big}${breakText}`;
    })
    .join("\n");
}

export function textToLevels(text) {
  const levels = String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [small, big, maybeBreak] = line.split(/[,\s/]+/).filter(Boolean);
      const breakMatch = line.match(/break\s+(\d+)/i);
      return {
        small: Number(small),
        big: Number(big),
        breakMinutes: breakMatch ? Number(breakMatch[1]) : Number(maybeBreak) || 0
      };
    });

  return normalizeLevels(levels);
}
