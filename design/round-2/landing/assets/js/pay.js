/* Pure helpers for adding credit (PAYMENTS.md flow B). No DOM, no network: tested in Node (src/site/pay.test.ts).
   - typedData(): the EIP-712 message a wallet signs for a USDC transferWithAuthorization (EIP-3009), from the
     requirement the server sent. The server checks every field again; this only shapes what the wallet shows.
   - payment(): the x402 v2 payload the server takes for that signature.
   - cents(): "$12.50" or "12.5" typed by a person, as whole cents, or null.
   - stripeUrl(): the card checkout link, only when it is on Stripe's own checkout host (PAYMENTS.md flow C). */
(() => {
  'use strict';

  const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
  const CHAINS = { 'eip155:8453': 8453, 'eip155:84532': 84532 };

  function hex(bytes) {
    return '0x' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  /** A fresh authorization for `req` from `from`: valid from a few seconds ago until the requirement's timeout. */
  function authorization(req, from, nowSec, nonceBytes) {
    if (!ADDRESS.test(from)) throw new Error('bad_address');
    if (!req || !ADDRESS.test(req.payTo) || !ADDRESS.test(req.asset) || !/^\d+$/.test(String(req.amount))) throw new Error('bad_requirement');
    const timeout = Math.min(Math.max(Number(req.maxTimeoutSeconds) || 300, 60), 600);
    return {
      from,
      to: req.payTo,
      value: String(req.amount),
      validAfter: String(nowSec - 10),
      validBefore: String(nowSec + timeout),
      nonce: hex(nonceBytes),
    };
  }

  function typedData(req, auth) {
    const chainId = CHAINS[req.network];
    if (!chainId) throw new Error('bad_network');
    const extra = req.extra || {};
    if (typeof extra.name !== 'string' || typeof extra.version !== 'string') throw new Error('bad_requirement');
    return {
      types: {
        EIP712Domain: [
          { name: 'name', type: 'string' },
          { name: 'version', type: 'string' },
          { name: 'chainId', type: 'uint256' },
          { name: 'verifyingContract', type: 'address' },
        ],
        TransferWithAuthorization: [
          { name: 'from', type: 'address' },
          { name: 'to', type: 'address' },
          { name: 'value', type: 'uint256' },
          { name: 'validAfter', type: 'uint256' },
          { name: 'validBefore', type: 'uint256' },
          { name: 'nonce', type: 'bytes32' },
        ],
      },
      primaryType: 'TransferWithAuthorization',
      domain: { name: extra.name, version: extra.version, chainId, verifyingContract: req.asset },
      message: auth,
    };
  }

  function payment(req, auth, signature) {
    if (typeof signature !== 'string' || !/^0x[0-9a-fA-F]{130,}$/.test(signature)) throw new Error('bad_signature');
    return { x402Version: 2, accepted: req, payload: { signature, authorization: auth } };
  }

  const chainHex = (network) => (CHAINS[network] ? '0x' + CHAINS[network].toString(16) : null);

  function cents(text) {
    const t = String(text ?? '').trim().replace(/^\$\s*/, '');
    if (!/^\d{1,5}(\.\d{1,2})?$/.test(t)) return null;
    const [whole, frac = ''] = t.split('.');
    return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  }

  /* The one outside page a buyer is ever sent to: Stripe's own Checkout. Anything else the server might send is
     refused, so a wrong or tampered reply can't take a buyer to a look-alike payment page. */
  function stripeUrl(url) {
    try {
      const u = new URL(String(url));
      return u.origin === 'https://checkout.stripe.com' ? u.href : null;
    } catch { return null; }
  }

  const api = { authorization, typedData, payment, chainHex, cents, hex, stripeUrl };
  if (typeof window !== 'undefined') window.SysPay = api;
  if (typeof globalThis !== 'undefined') globalThis.SysPay = api;
})();
