// COFRE ZERO — Push-Your-Luck de alta tensão, 300 níveis, 30 temas, Escudo/Scanner e Pix+Cartão

import './styles.css';
import { VaultAudio } from './audio.ts';
import { VAULT_OFFERS, VAULT_THEMES, getVaultOffer } from './meta/offers.ts';
import { checkPendingRecovery, restoreByPaymentId, runVaultCheckout } from './pix.ts';
import {
  MAX_VAULT_LEVEL,
  acceptBust,
  cashOutVault,
  createVault,
  defuseAlarmWithShield,
  getLevelTarget,
  openCell,
  scanSafeCells,
  type RiskMode,
  type VaultState,
} from './sim/vault.ts';

interface SaveData {
  totalPoints: number;
  bestMultiplier: number;
  level: number;
  gems: number;
  shields: number;
  scanners: number;
  riskAlarms: RiskMode;
  ownedThemes: string[];
  activeTheme: string;
  restoredIds: string[];
}

const SAVE_KEY = 'cofre_zero_v1';

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SaveData>;
      return {
        totalPoints: p.totalPoints ?? 0,
        bestMultiplier: p.bestMultiplier ?? 1.0,
        level: Math.max(1, Math.min(MAX_VAULT_LEVEL, p.level ?? 1)),
        gems: p.gems ?? 30,
        shields: p.shields ?? 1, // 1 Escudo grátis para sentir o alívio de salvar o cofre!
        scanners: p.scanners ?? 1,
        riskAlarms: p.riskAlarms ?? 5,
        ownedThemes: Array.isArray(p.ownedThemes) ? p.ownedThemes : ['theme_0'],
        activeTheme: p.activeTheme ?? 'theme_0',
        restoredIds: Array.isArray(p.restoredIds) ? p.restoredIds : [],
      };
    }
  } catch { /* */ }
  return {
    totalPoints: 0,
    bestMultiplier: 1.0,
    level: 1,
    gems: 30,
    shields: 1,
    scanners: 1,
    riskAlarms: 5,
    ownedThemes: ['theme_0'],
    activeTheme: 'theme_0',
    restoredIds: [],
  };
}

function persist(s: SaveData): void {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* */ }
}

const app = document.getElementById('app')!;
const audio = new VaultAudio();
let save = loadSave();
let vault: VaultState = createVault(Date.now(), save.level, save.riskAlarms);

function showToast(msg: string): void {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  window.setTimeout(() => el.remove(), 2500);
}

function applyThemeCss(): void {
  const theme = VAULT_THEMES.find((t) => t.id === save.activeTheme) ?? VAULT_THEMES[0]!;
  document.documentElement.style.setProperty('--accent', theme.accent);
}

function applyOffer(offerId: string, paymentId?: string): void {
  const offer = getVaultOffer(offerId);
  if (!offer) return;
  if (paymentId && save.restoredIds.includes(paymentId)) return;
  save.shields += offer.shields;
  save.scanners += offer.scanners;
  save.gems += offer.gems;
  if (paymentId) save.restoredIds.push(paymentId);
  persist(save);
  render();
}

function startNextVault(): void {
  vault = createVault(Date.now(), save.level, save.riskAlarms);
  render();
}

function openShopModal(): void {
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.innerHTML = `
    <div class="modal-box">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <h3 style="margin:0;font-family:var(--display);font-size:18px;">Loja · Pix ou Cartão</h3>
        <button id="sh-close" class="btn" style="padding:5px 10px;">Fechar</button>
      </div>
      ${VAULT_OFFERS.map(
        (o) => `
        <div class="offer-row ${o.isBest ? 'best' : ''}">
          <div>
            ${o.badge ? `<span class="badge gold">${o.badge}</span>` : ''}
            <div style="font-weight:700;font-size:13px;margin-top:3px;">${o.title}</div>
            <div class="small-muted">${o.subtitle}</div>
          </div>
          <button class="btn btn-primary sh-buy" data-id="${o.id}" style="width:auto;padding:8px 11px;font-size:12px;flex-shrink:0;">${o.priceDisplay}</button>
        </div>
      `,
      ).join('')}
      <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);text-align:left;">
        <div class="small-muted" style="margin-bottom:6px;">Restaurar compra pelo nº da transação Mercado Pago:</div>
        <div style="display:flex;gap:6px;">
          <input id="sh-pid" type="text" placeholder="Ex: 196829341111" style="flex:1;background:#060912;color:#fff;border:1px solid var(--border);border-radius:10px;padding:7px 9px;font-size:12px;" />
          <button id="sh-rest" class="btn" style="padding:7px 11px;">Restaurar</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  modal.querySelector('#sh-close')?.addEventListener('click', () => modal.remove());
  modal.querySelectorAll('.sh-buy').forEach((b) => {
    b.addEventListener('click', async () => {
      const id = (b as HTMLElement).dataset.id!;
      modal.remove();
      const res = await runVaultCheckout(id);
      if (res.approved) {
        applyOffer(id, res.paymentId);
        showToast('Pagamento confirmado! Escudos liberados.');
      } else if (res.error) showToast(res.error);
    });
  });
  modal.querySelector('#sh-rest')?.addEventListener('click', async () => {
    const pid = (modal.querySelector('#sh-pid') as HTMLInputElement | null)?.value.trim() ?? '';
    const r = await restoreByPaymentId(pid);
    if (r.ok && r.offerId) {
      applyOffer(r.offerId, pid.replace(/\D/g, ''));
      modal.remove();
    }
    showToast(r.message);
  });
}

function openThemesModal(): void {
  const modal = document.createElement('div');
  modal.className = 'modal';
  const draw = () => {
    modal.innerHTML = `
      <div class="modal-box">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <h3 style="margin:0;font-family:var(--display);font-size:18px;">30 Temas de Cofre</h3>
          <button id="th-close" class="btn" style="padding:5px 10px;">Fechar</button>
        </div>
        <div class="small-muted" style="margin-bottom:8px;">Saldo: <strong style="color:var(--cyan);">${save.gems} Gemas</strong></div>
        <div style="max-height:56vh;overflow-y:auto;">
          ${VAULT_THEMES.map((t) => {
            const owned = save.ownedThemes.includes(t.id);
            const active = save.activeTheme === t.id;
            return `
              <div class="offer-row ${active ? 'best' : ''}" style="padding:8px 10px;">
                <div style="display:flex;align-items:center;gap:8px;">
                  <span style="width:20px;height:20px;border-radius:6px;background:${t.accent};box-shadow:0 0 10px ${t.accent};"></span>
                  <strong style="font-size:12.5px;">${t.name}</strong>
                </div>
                ${
                  owned
                    ? `<button class="btn th-eq" data-id="${t.id}" style="padding:6px 10px;font-size:11px;">${active ? 'Ativo' : 'Usar'}</button>`
                    : `<button class="btn th-buy" data-id="${t.id}" style="padding:6px 10px;font-size:11px;">${t.gemCost}G</button>`
                }
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
    modal.querySelector('#th-close')?.addEventListener('click', () => modal.remove());
    modal.querySelectorAll('.th-eq').forEach((b) => {
      b.addEventListener('click', () => {
        save.activeTheme = (b as HTMLElement).dataset.id!;
        persist(save);
        applyThemeCss();
        draw();
      });
    });
    modal.querySelectorAll('.th-buy').forEach((b) => {
      b.addEventListener('click', () => {
        const t = VAULT_THEMES.find((x) => x.id === (b as HTMLElement).dataset.id);
        if (!t) return;
        if (save.gems < t.gemCost) {
          showToast(`Faltam ${t.gemCost - save.gems} gemas — pegue na Loja!`);
          return;
        }
        save.gems -= t.gemCost;
        save.ownedThemes.push(t.id);
        save.activeTheme = t.id;
        persist(save);
        applyThemeCss();
        render();
        draw();
      });
    });
  };
  document.body.appendChild(modal);
  draw();
}

function openAlarmRescueModal(): void {
  const modal = document.createElement('div');
  modal.className = 'modal';
  const hasShield = save.shields > 0;
  modal.innerHTML = `
    <div class="modal-box" style="border-color:rgba(244,63,94,0.65);">
      <span class="badge danger">ALARME DISPARADO!</span>
      <h2 style="margin:10px 0 4px;font-family:var(--display);font-size:28px;color:var(--danger);">VAI PERDER +${vault.potentialPoints} PTS?</h2>
      <p class="small-muted" style="margin-bottom:14px;">Multiplicador atual: <strong style="color:var(--accent);">${vault.multiplier.toFixed(2)}x</strong> (${vault.openedSafeCount} portas abertas)</p>
      ${
        hasShield
          ? `<button id="al-shield" class="btn btn-green" style="margin-bottom:8px;">USAR ESCUDO ANTI-ALARME (${save.shields} disp.)</button>`
          : `<button id="al-buy-shield" class="btn btn-primary" style="margin-bottom:8px;">SALVAR COFRE (+3 Escudos + 2 Scanners) · R$ 2,90</button>`
      }
      <button id="al-bust" class="btn" style="width:100%;">Desistir e zerar cofre</button>
    </div>
  `;
  document.body.appendChild(modal);

  modal.querySelector('#al-shield')?.addEventListener('click', () => {
    save.shields -= 1;
    defuseAlarmWithShield(vault);
    persist(save);
    audio.playCashout();
    modal.remove();
    render();
    showToast('Alarme desarmado! Continue ou garanta seus pontos!');
  });

  modal.querySelector('#al-buy-shield')?.addEventListener('click', async () => {
    const res = await runVaultCheckout('cofre_shield_290');
    if (res.approved) {
      applyOffer('cofre_shield_290', res.paymentId);
      save.shields -= 1;
      defuseAlarmWithShield(vault);
      persist(save);
      audio.playCashout();
      modal.remove();
      render();
      showToast('Cofre salvo! +2 Escudos extras no inventário!');
    } else if (res.error) showToast(res.error);
  });

  modal.querySelector('#al-bust')?.addEventListener('click', () => {
    acceptBust(vault);
    modal.remove();
    render();
  });
}

function render(): void {
  applyThemeCss();
  const target = getLevelTarget(save.level);
  const lvlPct = Math.min(100, Math.round((save.totalPoints / Math.max(1, target)) * 100));

  app.innerHTML = `
    <div>
      <div class="top-bar">
        <div>
          <h1 class="title">COFRE ZERO</h1>
          <div class="small-muted">NV.${save.level}/300 · ${save.totalPoints}/${target} pts (${lvlPct}%)</div>
        </div>
        <div class="pill-row">
          <span class="pill cyan">${save.gems}G</span>
          <button id="btn-themes" class="btn" style="padding:5px 9px;font-size:11.5px;">Temas</button>
          <button id="btn-shop" class="btn" style="padding:5px 10px;font-size:11.5px;border-color:var(--accent);color:var(--accent);">Loja</button>
        </div>
      </div>

      <div class="mult-banner" style="margin-top:8px;">
        <div>
          <div class="small-muted">MULTIPLICADOR</div>
          <div class="mult-val">${vault.multiplier.toFixed(2)}x</div>
        </div>
        <div style="text-align:right;">
          <div class="small-muted">PRÊMIO NO COFRE</div>
          <div class="pot-val">+${vault.potentialPoints}</div>
        </div>
      </div>

      <div class="risk-row" style="margin-top:6px;">
        ${([3, 5, 7] as RiskMode[])
          .map(
            (r) =>
              `<button class="btn risk-btn ${save.riskAlarms === r ? 'active' : ''}" data-r="${r}" ${vault.openedSafeCount > 0 && vault.status === 'playing' ? 'disabled' : ''}>${r} Alarmes ${r === 7 ? '(Insano)' : r === 5 ? '(Alto)' : '(Seguro)'}</button>`,
          )
          .join('')}
      </div>
    </div>

    <div class="vault-grid">
      ${vault.cells
        .map((c) => {
          let cls = 'cell';
          let label = '';
          if (c.defused) { cls += ' defused'; label = 'OK'; }
          else if (c.opened) {
            if (c.content === 'alarm') { cls += ' alarm'; label = 'X'; }
            else if (c.content === 'gem') { cls += ' gem'; label = '+5G'; }
            else { cls += ' safe'; label = '✓'; }
          } else if (c.scannedSafe) {
            cls += ' scanned';
            label = 'SAFE';
          } else {
            label = String(c.index + 1);
          }
          return `<button class="${cls}" data-i="${c.index}">${label}</button>`;
        })
        .join('')}
    </div>

    <div style="display:flex;flex-direction:column;gap:6px;">
      ${
        vault.status === 'playing'
          ? `<button id="btn-cashout" class="btn btn-green" ${vault.openedSafeCount === 0 ? 'disabled' : ''}>
              ${vault.openedSafeCount === 0 ? 'TOQUE NUMA PORTA PARA COMEÇAR' : `GARANTIR +${vault.potentialPoints} PONTOS AGORA`}
            </button>`
          : `<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
              <button id="btn-next" class="btn btn-primary">NOVO COFRE</button>
              <button id="btn-share" class="btn" style="border-color:rgba(34,197,94,0.45);color:var(--green);">Desafiar WhatsApp</button>
            </div>`
      }
      <div class="controls">
        <button id="btn-scan" class="btn">Scanner (${save.scanners})</button>
        <button id="btn-shields" class="btn">Escudos (${save.shields})</button>
        <button id="btn-record" class="btn" disabled>Máx ${save.bestMultiplier.toFixed(1)}x</button>
      </div>
      <a href="https://qyxelbr.itch.io/" target="_blank" rel="noopener noreferrer" class="small-muted" style="display:block;text-align:center;text-decoration:none;opacity:0.8;font-size:11px;">Mais jogos grátis da Qyxel →</a>
    </div>
  `;

  app.querySelector('#btn-shop')?.addEventListener('click', openShopModal);
  app.querySelector('#btn-themes')?.addEventListener('click', openThemesModal);

  app.querySelectorAll('.risk-btn').forEach((b) => {
    b.addEventListener('click', () => {
      save.riskAlarms = Number((b as HTMLElement).dataset.r) as RiskMode;
      persist(save);
      startNextVault();
    });
  });

  app.querySelectorAll('.cell').forEach((b) => {
    b.addEventListener('click', () => {
      audio.unlock();
      const idx = Number((b as HTMLElement).dataset.i);
      const res = openCell(vault, idx);
      if (res.outcome === 'ignored') return;
      if (res.gemsGained > 0) {
        save.gems += res.gemsGained;
        audio.playGem();
        showToast('+5 Gemas encontradas no cofre!');
      } else if (res.outcome === 'safe') {
        audio.playSafe(vault.openedSafeCount);
        if (navigator.vibrate) navigator.vibrate(14);
      } else if (res.outcome === 'alarm') {
        audio.playAlarm();
        if (navigator.vibrate) navigator.vibrate([40, 25, 65]);
        render();
        openAlarmRescueModal();
        return;
      }

      if (vault.multiplier > save.bestMultiplier) save.bestMultiplier = vault.multiplier;
      if (vault.status === 'cashed_out') {
        save.totalPoints += vault.potentialPoints;
        while (save.totalPoints >= getLevelTarget(save.level) && save.level < MAX_VAULT_LEVEL) {
          save.level += 1;
          save.gems += 10;
          showToast(`NÍVEL ${save.level} ALCANÇADO! +10 Gemas`);
        }
        audio.playCashout();
      }
      persist(save);
      render();
    });
  });

  app.querySelector('#btn-cashout')?.addEventListener('click', () => {
    const pts = cashOutVault(vault);
    if (pts <= 0) return;
    save.totalPoints += pts;
    while (save.totalPoints >= getLevelTarget(save.level) && save.level < MAX_VAULT_LEVEL) {
      save.level += 1;
      save.gems += 10;
      showToast(`NÍVEL ${save.level} ALCANÇADO! +10 Gemas`);
    }
    persist(save);
    audio.playCashout();
    showToast(`+${pts} pontos garantidos com segurança!`);
    render();
  });

  app.querySelector('#btn-next')?.addEventListener('click', startNextVault);

  app.querySelector('#btn-share')?.addEventListener('click', () => {
    const text = `Cheguei a ${save.bestMultiplier.toFixed(2)}x no COFRE ZERO (Nível ${save.level}/300)! Duvido você ter coragem de abrir mais portas que eu: ${window.location.origin}`;
    if (navigator.share) void navigator.share({ title: 'COFRE ZERO', text, url: window.location.origin }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  });

  app.querySelector('#btn-scan')?.addEventListener('click', async () => {
    if (vault.status !== 'playing') return;
    if (save.scanners <= 0) {
      const res = await runVaultCheckout('cofre_shield_290');
      if (res.approved) { applyOffer('cofre_shield_290', res.paymentId); showToast('+2 Scanners e +3 Escudos liberados!'); }
      else if (res.error) showToast(res.error);
      return;
    }
    const found = scanSafeCells(vault, 3);
    if (found.length === 0) return;
    save.scanners -= 1;
    persist(save);
    audio.playGem();
    render();
    showToast(`Scanner revelou ${found.length} portas seguras!`);
  });

  app.querySelector('#btn-shields')?.addEventListener('click', openShopModal);
}

void checkPendingRecovery().then((rec) => {
  if (rec) {
    applyOffer(rec.offerId, rec.paymentId);
    showToast('Pagamento confirmado! Itens creditados.');
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    void checkPendingRecovery().then((rec) => {
      if (rec) {
        applyOffer(rec.offerId, rec.paymentId);
        showToast('Pagamento confirmado! Itens creditados.');
      }
    });
  }
});

render();
