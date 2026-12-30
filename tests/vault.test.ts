import { describe, expect, it } from 'vitest';
import {
  acceptBust,
  cashOutVault,
  computeMultiplier,
  createVault,
  defuseAlarmWithShield,
  openCell,
  scanSafeCells,
} from '../src/sim/vault.ts';

describe('COFRE ZERO engine', () => {
  it('multiplicador cresce exponencialmente com risco e portas seguras abertas', () => {
    expect(computeMultiplier(0, 5)).toBe(1.0);
    expect(computeMultiplier(5, 7)).toBeGreaterThan(computeMultiplier(5, 3));
  });

  it('permite escanear portas seguras, desarmar alarme com escudo e sacar pontos', () => {
    const v = createVault(123, 1, 5);
    const scanned = scanSafeCells(v, 3);
    expect(scanned.length).toBe(3);

    const safeIdx = scanned[0]!;
    const rSafe = openCell(v, safeIdx);
    expect(rSafe.outcome === 'safe' || rSafe.outcome === 'gem').toBe(true);
    expect(v.multiplier).toBeGreaterThan(1);

    const alarmCell = v.cells.find((c) => c.content === 'alarm')!;
    const rAlarm = openCell(v, alarmCell.index);
    expect(rAlarm.outcome).toBe('alarm');
    expect(v.status).toBe('alarm_triggered');

    expect(defuseAlarmWithShield(v)).toBe(true);
    expect(v.status).toBe('playing');

    const cashed = cashOutVault(v);
    expect(cashed).toBeGreaterThan(100);
    expect(v.status).toBe('cashed_out');
  });

  it('zera pontuação ao recusar escudo (acceptBust)', () => {
    const v = createVault(99, 1, 7);
    const alarmCell = v.cells.find((c) => c.content === 'alarm')!;
    openCell(v, alarmCell.index);
    acceptBust(v);
    expect(v.status).toBe('busted');
    expect(v.potentialPoints).toBe(0);
  });
});
