// Cloudflare Pages Function — cria Pix real Mercado Pago para COFRE ZERO (Qyxel)

interface Env { MP_ACCESS_TOKEN?: string; }

const PRICES: Record<string, { title: string; amount: number }> = {
  cofre_shield_290: { title: 'COFRE ZERO - Kit Escudo Relâmpago (3 Escudos + 2 Scanners)', amount: 2.9 },
  cofre_pro_990: { title: 'COFRE ZERO - Mestre do Cofre (12 Escudos + 8 Scanners)', amount: 9.9 },
  cofre_vip_1990: { title: 'COFRE ZERO - Cofre Imperial VIP (30 Escudos + 20 Scanners)', amount: 19.9 },
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS_HEADERS },
  });

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  const token = context.env.MP_ACCESS_TOKEN;
  if (!token) return json({ error: 'Mercado Pago não configurado', code: 'MP_NOT_CONFIGURED' }, 503);

  let body: { offerId?: string };
  try { body = (await context.request.json()) as { offerId?: string }; } catch { return json({ error: 'JSON inválido' }, 400); }

  const offerId = body.offerId ?? '';
  const offer = PRICES[offerId];
  if (!offer) return json({ error: 'Oferta inválida' }, 400);

  const mpRes = await fetch('https://api.mercadopago.com/v1/payments', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': `cofre_${offerId}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    },
    body: JSON.stringify({
      transaction_amount: offer.amount,
      description: offer.title,
      payment_method_id: 'pix',
      external_reference: offerId,
      payer: { email: 'jogador@cofrezero.qyxel.com.br' },
    }),
  });

  const data = (await mpRes.json()) as {
    id?: number; status?: string; message?: string;
    point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string; ticket_url?: string } };
  };
  if (!mpRes.ok || !data.id) return json({ error: data.message ?? 'Erro Mercado Pago' }, 502);

  const tx = data.point_of_interaction?.transaction_data;
  return json({
    paymentId: String(data.id),
    status: data.status ?? 'pending',
    offerId,
    amountBrl: offer.amount,
    qrCode: tx?.qr_code ?? '',
    qrCodeBase64: tx?.qr_code_base64 ?? '',
    ticketUrl: tx?.ticket_url ?? '',
  });
}
