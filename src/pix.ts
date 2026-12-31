// Checkout Pix + Cartão (Checkout Pro) blindado para WebViews em COFRE ZERO

import { getVaultOffer } from './meta/offers.ts';

const PENDING_KEY = 'cofre_zero_pending_pix';
const API_BASE =
  typeof window !== 'undefined' && window.location.hostname.endsWith('.pages.dev')
    ? ''
    : 'https://cofre-zero.pages.dev';

async function copyReliably(text: string): Promise<boolean> {
  if (!text) return false;
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch { /* fallback */ }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'true');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0.01';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export async function checkPendingRecovery(): Promise<{ offerId: string; paymentId: string } | null> {
  // 1. Retorno do Checkout Pro (Cartão / Saldo MP)
  try {
    const params = new URLSearchParams(window.location.search);
    const mpId = params.get('payment_id') || params.get('collection_id');
    if (mpId && /^\d+$/.test(mpId)) {
      const r = await fetch(`${API_BASE}/api/pix/status?id=${encodeURIComponent(mpId)}`);
      if (r.ok) {
        const d = (await r.json()) as { status?: string; offerId?: string };
        if (d.status === 'approved' && d.offerId) {
          window.history.replaceState({}, '', window.location.pathname);
          localStorage.removeItem(PENDING_KEY);
          return { offerId: d.offerId, paymentId: mpId };
        }
      }
    }
  } catch { /* continua */ }

  // 2. Retorno do app do banco (Pix)
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as { paymentId: string; offerId: string; createdAtMs: number };
    if (!p.paymentId || Date.now() - p.createdAtMs > 35 * 60_000) {
      localStorage.removeItem(PENDING_KEY);
      return null;
    }
    const r = await fetch(`${API_BASE}/api/pix/status?id=${encodeURIComponent(p.paymentId)}`);
    if (!r.ok) return null;
    const d = (await r.json()) as { status?: string };
    if (d.status === 'approved') {
      localStorage.removeItem(PENDING_KEY);
      return { offerId: p.offerId, paymentId: p.paymentId };
    }
    if (d.status === 'rejected' || d.status === 'cancelled') localStorage.removeItem(PENDING_KEY);
  } catch { return null; }
  return null;
}

export async function restoreByPaymentId(pid: string): Promise<{ ok: boolean; offerId?: string; message: string }> {
  const clean = pid.replace(/\D/g, '');
  if (!clean) return { ok: false, message: 'Digite o nº da transação do Mercado Pago.' };
  try {
    const r = await fetch(`${API_BASE}/api/pix/status?id=${encodeURIComponent(clean)}`);
    if (!r.ok) return { ok: false, message: 'Transação não encontrada.' };
    const d = (await r.json()) as { status?: string; offerId?: string };
    if (d.status === 'approved' && d.offerId) return { ok: true, offerId: d.offerId, message: 'Compra restaurada!' };
    return { ok: false, message: `Status: ${d.status ?? 'pendente'}` };
  } catch { return { ok: false, message: 'Erro de conexão.' }; }
}

export async function runVaultCheckout(offerId: string): Promise<{ approved: boolean; paymentId?: string; error?: string }> {
  const offer = getVaultOffer(offerId);
  if (!offer) return { approved: false, error: 'Oferta inválida' };

  const loading = document.createElement('div');
  loading.className = 'modal';
  loading.innerHTML = `<div class="modal-box"><span class="badge">Mercado Pago</span><h3 style="margin:10px 0 4px;">Gerando Pix...</h3><div style="font-size:22px;font-weight:800;color:var(--accent);">${offer.priceDisplay}</div></div>`;
  document.body.appendChild(loading);

  try {
    const res = await fetch(`${API_BASE}/api/pix/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ offerId }),
    });
    loading.remove();
    if (!res.ok) {
      const e = (await res.json().catch(() => ({}))) as { error?: string };
      return { approved: false, error: e.error ?? 'Erro ao gerar Pix' };
    }
    const pix = (await res.json()) as { paymentId: string; qrCode: string; qrCodeBase64: string };
    try { localStorage.setItem(PENDING_KEY, JSON.stringify({ paymentId: pix.paymentId, offerId, createdAtMs: Date.now() })); } catch { /* */ }

    const approved = await new Promise<boolean>((resolve) => {
      const modal = document.createElement('div');
      modal.className = 'modal';
      let done = false;

      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        window.clearInterval(timer);
        window.removeEventListener('focus', onReturn);
        document.removeEventListener('visibilitychange', onVis);
        modal.remove();
        if (ok) try { localStorage.removeItem(PENDING_KEY); } catch { /* */ }
        resolve(ok);
      };

      const checkNow = async (manual = false) => {
        const msg = modal.querySelector('#cz-pix-msg');
        if (manual && msg) msg.textContent = 'Verificando no Mercado Pago...';
        try {
          const r = await fetch(`${API_BASE}/api/pix/status?id=${encodeURIComponent(pix.paymentId)}`);
          if (!r.ok) return;
          const d = (await r.json()) as { status?: string };
          if (d.status === 'approved') finish(true);
          else if (d.status === 'rejected' || d.status === 'cancelled') { if (msg) msg.textContent = 'Pagamento cancelado.'; }
          else if (manual && msg) msg.textContent = 'Aguardando banco (tente em 2s)...';
        } catch { /* */ }
      };

      const onReturn = () => void checkNow(true);
      const onVis = () => { if (document.visibilityState === 'visible') void checkNow(true); };
      window.addEventListener('focus', onReturn);
      document.addEventListener('visibilitychange', onVis);

      modal.innerHTML = `
        <div class="modal-box">
          <span class="badge">Pix ou Cartão · Mercado Pago</span>
          <h3 style="margin:8px 0 2px;font-family:var(--display);">${offer.title}</h3>
          <div style="font-size:24px;font-weight:800;color:var(--accent);margin-bottom:8px;">${offer.priceDisplay}</div>
          ${pix.qrCodeBase64 ? `<img src="data:image/png;base64,${pix.qrCodeBase64}" alt="QR Pix" style="width:146px;height:146px;border-radius:12px;background:#fff;padding:6px;" />` : ''}
          <input id="cz-pix-in" type="text" readonly value="${pix.qrCode.replace(/"/g, '&quot;')}" style="width:100%;background:#060912;color:#e2e8f0;border:1px solid rgba(250,204,21,0.35);border-radius:10px;padding:8px;font-size:11px;font-family:monospace;margin:8px 0;user-select:all;-webkit-user-select:all;" />
          <p id="cz-pix-msg" class="small-muted" style="margin:0 0 8px;">1. Copie · 2. Pague no banco · 3. Libera na hora!</p>
          <button id="cz-copy" class="btn btn-primary" style="margin-bottom:7px;">Copiar código Pix</button>
          <button id="cz-verify" class="btn btn-green" style="margin-bottom:7px;">Já paguei — liberar agora</button>
          <button id="cz-card" class="btn" style="width:100%;margin-bottom:7px;border-color:rgba(56,189,248,0.45);color:#38bdf8;">Pagar com Cartão / Saldo Mercado Pago</button>
          <button id="cz-close" class="btn" style="width:100%;">Fechar</button>
        </div>
      `;
      document.body.appendChild(modal);

      const input = modal.querySelector('#cz-pix-in') as HTMLInputElement | null;
      input?.addEventListener('click', () => { input.focus(); input.select(); input.setSelectionRange(0, input.value.length); });

      modal.querySelector('#cz-copy')?.addEventListener('click', async () => {
        const ok = await copyReliably(pix.qrCode);
        const btn = modal.querySelector('#cz-copy');
        if (ok && btn) btn.textContent = 'Pix copiado! Abra seu banco';
        else if (input && btn) { input.focus(); input.select(); btn.textContent = 'Segure o código acima para copiar'; }
      });

      modal.querySelector('#cz-verify')?.addEventListener('click', () => void checkNow(true));
      modal.querySelector('#cz-card')?.addEventListener('click', async () => {
        const btn = modal.querySelector('#cz-card');
        if (btn) btn.textContent = 'Abrindo Checkout Mercado Pago...';
        try {
          const r = await fetch(`${API_BASE}/api/checkout/create`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ offerId }),
          });
          if (r.ok) {
            const d = (await r.json()) as { checkoutUrl?: string };
            if (d.checkoutUrl) { window.location.href = d.checkoutUrl; return; }
          }
          if (btn) btn.textContent = 'Erro ao abrir cartão — use o Pix acima';
        } catch { if (btn) btn.textContent = 'Sem conexão — use o Pix acima'; }
      });
      modal.querySelector('#cz-close')?.addEventListener('click', () => finish(false));

      const timer = window.setInterval(() => void checkNow(false), 1500);
    });
    return { approved, paymentId: pix.paymentId };
  } catch {
    loading.remove();
    return { approved: false, error: 'Sem conexão com servidor Pix.' };
  }
}
