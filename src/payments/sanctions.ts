// Sanctions screen for payout addresses (PAYMENTS.md, "Sanctions"). The list is OFAC's SDN digital-currency
// addresses for ETH (they hold for every EVM chain, Base included), as published in machine-readable form by
// github.com/0xB10C/ofac-sanctioned-digital-currency-addresses. The payout script downloads it fresh on every run.
// This is a floor, not the whole job: the Coinbase facilitator also screens payers (KYT/OFAC) on every x402 payment; PayAI documents no such screening.

export const OFAC_ETH_LIST_URL =
  'https://raw.githubusercontent.com/0xB10C/ofac-sanctioned-digital-currency-addresses/lists/sanctioned_addresses_ETH.txt';

/** Lower-case set of the 0x addresses in a list file. Blank lines, comments and junk are skipped. */
export function parseList(text: string): Set<string> {
  const out = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (/^0x[0-9a-fA-F]{40}$/.test(t)) out.add(t.toLowerCase());
  }
  return out;
}

/** The addresses that are on the list. Case does not matter. */
export function screen(addresses: readonly string[], list: ReadonlySet<string>): string[] {
  return addresses.filter((a) => list.has(a.trim().toLowerCase()));
}

/** A list this short is a failed download, not a list: the run must stop rather than pay unscreened. */
export const MIN_LIST_SIZE = 50;
