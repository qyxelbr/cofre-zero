// Catálogo de ofertas Pix/Cartão + 30 Temas de Cofre para COFRE ZERO

export interface VaultOffer {
  id: string;
  title: string;
  subtitle: string;
  priceBrl: number;
  priceDisplay: string;
  shields: number;
  scanners: number;
  gems: number;
  badge?: string;
  isBest?: boolean;
}

export const VAULT_OFFERS: readonly VaultOffer[] = [
  {
    id: 'cofre_shield_290',
    title: 'Kit Escudo Relâmpago',
    subtitle: '3 Escudos Anti-Alarme + 2 Scanners + 50 Gemas',
    priceBrl: 2.9,
    priceDisplay: 'R$ 2,90',
    shields: 3,
    scanners: 2,
    gems: 50,
    badge: 'SALVA O COFRE',
    isBest: true,
  },
  {
    id: 'cofre_pro_990',
    title: 'Mestre do Cofre',
    subtitle: '12 Escudos + 8 Scanners + 250 Gemas',
    priceBrl: 9.9,
    priceDisplay: 'R$ 9,90',
    shields: 12,
    scanners: 8,
    gems: 250,
    badge: 'MAIS VENDIDO',
  },
  {
    id: 'cofre_vip_1990',
    title: 'Cofre Imperial VIP',
    subtitle: '30 Escudos + 20 Scanners + 800 Gemas',
    priceBrl: 19.9,
    priceDisplay: 'R$ 19,90',
    shields: 30,
    scanners: 20,
    gems: 800,
    badge: 'MELHOR VALOR',
  },
];

export interface VaultTheme {
  id: string;
  name: string;
  accent: string;
  doorBg: string;
  gemCost: number;
}

const THEME_NAMES = [
  'Ouro Noir', 'Esmeralda Cyber', 'Rubi Laser', 'Safira Real', 'Ametista VIP',
  'Titânio Frio', 'Magma Cofre', 'Turquesa Neon', 'Âmbar Suíço', 'Plasma Rosa',
  'Obsidiana', 'Cobalto X', 'Lima Hacker', 'Coral Forte', 'Prata Blindada',
  'Índigo Deep', 'Fúcsia Vault', 'Bronze Antigo', 'Menta Quântica', 'Carmesim',
  'Aurora', 'Eclipse', 'Cristal Azul', 'Fogo Solar', 'Diamante',
  'Ônix Ouro', 'Ciano Zero', 'Roxo Imperial', 'Aço Escuro', 'Cofre Divino',
];

const THEME_ACCENTS = [
  '#facc15', '#22c55e', '#f43f5e', '#38bdf8', '#c084fc',
  '#94a3b8', '#f97316', '#2dd4bf', '#f59e0b', '#ec4899',
  '#60a5fa', '#818cf8', '#84cc16', '#fb7185', '#e2e8f0',
  '#6366f1', '#d946ef', '#d97706', '#34d399', '#e11d48',
  '#14b8a6', '#fde047', '#06b6d4', '#ea580c', '#bae6fd',
  '#eab308', '#22d3ee', '#a855f7', '#cbd5e1', '#fef08a',
];

export const VAULT_THEMES: readonly VaultTheme[] = THEME_NAMES.map((name, i) => ({
  id: `theme_${i}`,
  name,
  accent: THEME_ACCENTS[i]!,
  doorBg: i % 2 === 0 ? '#111827' : '#0f172a',
  gemCost: i === 0 ? 0 : 40 + i * 12,
}));

export function getVaultOffer(id: string): VaultOffer | undefined {
  return VAULT_OFFERS.find((o) => o.id === id);
}
