// The networks this site takes USDC on. One table, so a new chain is one row and its tests.
// USDC has 6 decimals, so 1 base unit = 1 micro-USD and the ledger's integers are the token's integers.
// Addresses and EIP-712 names: Circle's USDC deployments, as the x402 reference implementation uses them.

export type NetworkName = 'base' | 'base-sepolia';

export interface UsdcNetwork {
  name: NetworkName;
  /** CAIP-2 id used by x402 v2. */
  caip2: `eip155:${number}`;
  chainId: number;
  testnet: boolean;
  usdc: `0x${string}`;
  /** EIP-712 domain of the USDC contract, needed to sign `transferWithAuthorization`. */
  eip712: { name: string; version: string };
  /** A human label for pages and errors. */
  label: string;
  /** Blocks after which a plain transfer counts as final enough to credit. */
  confirmations: number;
}

export const NETWORKS: Readonly<Record<NetworkName, UsdcNetwork>> = {
  base: {
    name: 'base',
    caip2: 'eip155:8453',
    chainId: 8453,
    testnet: false,
    usdc: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    eip712: { name: 'USD Coin', version: '2' },
    label: 'Base',
    confirmations: 10,
  },
  'base-sepolia': {
    name: 'base-sepolia',
    caip2: 'eip155:84532',
    chainId: 84532,
    testnet: true,
    usdc: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
    eip712: { name: 'USDC', version: '2' },
    label: 'Base Sepolia (test USDC)',
    confirmations: 2,
  },
};

export function networkByName(name: string): UsdcNetwork | null {
  return Object.prototype.hasOwnProperty.call(NETWORKS, name) ? NETWORKS[name as NetworkName] : null;
}

export function networkByCaip2(id: string): UsdcNetwork | null {
  for (const n of Object.values(NETWORKS)) if (n.caip2 === id) return n;
  return null;
}

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

export function isAddress(v: unknown): v is `0x${string}` {
  return typeof v === 'string' && ADDRESS_RE.test(v);
}

export function sameAddress(a: string, b: string): boolean {
  return isAddress(a) && isAddress(b) && a.toLowerCase() === b.toLowerCase();
}

/** "10.004213" from 10,004,213 micro. Always 6 decimals for USDC amounts people must type exactly. */
export function usdcString(micro: number): string {
  if (!Number.isSafeInteger(micro) || micro < 0) throw new RangeError('amount must be a non-negative integer');
  const whole = Math.floor(micro / 1_000_000);
  const frac = String(micro % 1_000_000).padStart(6, '0');
  return `${whole}.${frac}`;
}

/** "$10.00" for display. */
export function usd(micro: number): string {
  return `$${(micro / 1_000_000).toFixed(2)}`;
}
