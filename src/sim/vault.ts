// Motor determinístico de COFRE ZERO — tabuleiro 5x5 (25 câmaras), multiplicador exponencial e 300 níveis

export const GRID_SIZE = 25;
export const MAX_VAULT_LEVEL = 300;
export type RiskMode = 3 | 5 | 7;
export type CellContent = 'safe' | 'gem' | 'alarm';

export interface VaultCell {
  index: number;
  content: CellContent;
  opened: boolean;
  scannedSafe: boolean;
  defused: boolean;
}

export interface VaultState {
  level: number;
  riskAlarms: RiskMode;
  cells: VaultCell[];
  openedSafeCount: number;
  multiplier: number;
  baseStakePoints: number;
  potentialPoints: number;
  gemsFoundInRun: number;
  status: 'playing' | 'alarm_triggered' | 'cashed_out' | 'busted';
  triggeredAlarmIndex: number | null;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Calcula o multiplicador exato (cresce com risco real — quanto mais alarmes, mais explosivo!) */
export function computeMultiplier(openedSafe: number, alarms: RiskMode): number {
  if (openedSafe <= 0) return 1.0;
  let mult = 1.0;
  for (let k = 0; k < openedSafe; k++) {
    const remaining = GRID_SIZE - k;
    const safeRemaining = remaining - alarms;
    if (safeRemaining <= 0) break;
    mult *= (remaining / safeRemaining) * 0.985;
  }
  return Math.round(mult * 100) / 100;
}

export function getLevelTarget(level: number): number {
  const safeLvl = Math.max(1, Math.min(MAX_VAULT_LEVEL, Math.floor(level)));
  return Math.round(250 + (safeLvl - 1) * 140 + Math.pow(safeLvl - 1, 1.35) * 8);
}

export function createVault(seed: number, level: number, riskAlarms: RiskMode): VaultState {
  const rng = mulberry32(seed);
  const indices = Array.from({ length: GRID_SIZE }, (_, i) => i);

  // Embaralhamento Fisher-Yates determinístico
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [indices[i], indices[j]] = [indices[j]!, indices[i]!];
  }

  const alarmSet = new Set(indices.slice(0, riskAlarms));
  const gemSet = new Set(indices.slice(riskAlarms, riskAlarms + 2)); // 2 câmaras douradas com +5 gemas!

  const cells: VaultCell[] = Array.from({ length: GRID_SIZE }, (_, index) => ({
    index,
    content: alarmSet.has(index) ? 'alarm' : gemSet.has(index) ? 'gem' : 'safe',
    opened: false,
    scannedSafe: false,
    defused: false,
  }));

  const baseStakePoints = 100 + Math.floor((Math.max(1, level) - 1) * 12);

  return {
    level: Math.max(1, Math.min(MAX_VAULT_LEVEL, level)),
    riskAlarms,
    cells,
    openedSafeCount: 0,
    multiplier: 1.0,
    baseStakePoints,
    potentialPoints: baseStakePoints,
    gemsFoundInRun: 0,
    status: 'playing',
    triggeredAlarmIndex: null,
  };
}

export function openCell(
  state: VaultState,
  index: number,
): { outcome: 'safe' | 'gem' | 'alarm' | 'ignored'; gemsGained: number } {
  if (state.status !== 'playing') return { outcome: 'ignored', gemsGained: 0 };
  const cell = state.cells[index];
  if (!cell || cell.opened) return { outcome: 'ignored', gemsGained: 0 };

  cell.opened = true;

  if (cell.content === 'alarm') {
    state.status = 'alarm_triggered';
    state.triggeredAlarmIndex = index;
    return { outcome: 'alarm', gemsGained: 0 };
  }

  state.openedSafeCount += 1;
  state.multiplier = computeMultiplier(state.openedSafeCount, state.riskAlarms);
  state.potentialPoints = Math.round(state.baseStakePoints * state.multiplier);

  const gemsGained = cell.content === 'gem' ? 5 : 0;
  state.gemsFoundInRun += gemsGained;

  // Se abriu todas as portas seguras, garante automaticamente!
  if (state.openedSafeCount >= GRID_SIZE - state.riskAlarms) {
    state.status = 'cashed_out';
  }

  return { outcome: cell.content === 'gem' ? 'gem' : 'safe', gemsGained };
}

/** Escudo Anti-Alarme: desarma o alarme disparado e mantém 100% da pontuação acumulada */
export function defuseAlarmWithShield(state: VaultState): boolean {
  if (state.status !== 'alarm_triggered' || state.triggeredAlarmIndex === null) return false;
  const cell = state.cells[state.triggeredAlarmIndex];
  if (cell) cell.defused = true;
  state.status = 'playing';
  state.triggeredAlarmIndex = null;
  return true;
}

/** Confirma perda ao recusar o escudo (zera o cofre atual) */
export function acceptBust(state: VaultState): void {
  if (state.status !== 'alarm_triggered') return;
  state.status = 'busted';
  state.potentialPoints = 0;
  // Revela todas as câmaras no fim para gerar efeito quase-acerto ("o próximo era seguro!")
  for (const c of state.cells) c.opened = true;
}

/** Garante os pontos acumulados com segurança */
export function cashOutVault(state: VaultState): number {
  if (state.status !== 'playing' || state.openedSafeCount === 0) return 0;
  state.status = 'cashed_out';
  for (const c of state.cells) c.opened = true;
  return state.potentialPoints;
}

/** Scanner Laser: marca até 3 câmaras seguras ainda fechadas */
export function scanSafeCells(state: VaultState, count = 3): number[] {
  if (state.status !== 'playing') return [];
  const candidates = state.cells.filter((c) => !c.opened && !c.scannedSafe && c.content !== 'alarm');
  const picked = candidates.slice(0, count);
  for (const c of picked) c.scannedSafe = true;
  return picked.map((c) => c.index);
}
