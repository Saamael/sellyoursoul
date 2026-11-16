// isHostingNetwork, cfOf and the two settings of the free-key checks (src/keys/network-kind.ts).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cfOf, deviceMarkRule, deviceMarkWanted, hostingBlockOn, HOSTING_ASNS, isHostingNetwork } from './network-kind.ts';

describe('isHostingNetwork', () => {
  it('is true for a listed AS number, whatever the name', () => {
    for (const asn of [16509, 14061, 24940, 9009, 136787]) assert.equal(isHostingNetwork(asn, null), true, String(asn));
    assert.equal(isHostingNetwork(16509, 'Some Home ISP'), true);
  });

  it('keeps out Apple Private Relay partners Akamai 36183 and Fastly 54113, and AS8100 (now a home ISP)', () => {
    for (const asn of [36183, 54113, 13335, 8100]) assert.equal(HOSTING_ASNS.has(asn), false, String(asn));
  });

  it('is true for an organisation name with a hosting or VPN word', () => {
    for (const org of ['Example Hosting Ltd', 'Cheap VPS Inc', 'Big Datacenter GmbH', 'North Data Center LLC', 'Data-Centre Ltd', 'Acme Colocation',
      'FastVPN Networks', 'Fast VPN Networks', 'Proxy Services SA', 'Dedicated Server Co', 'hosting', 'Example Webhosting BV']) {
      assert.equal(isHostingNetwork(64512, org), true, org);
    }
  });

  it('is false for home and mobile networks, for words that only contain a keyword, and for unknown', () => {
    for (const org of ['Comcast Cable Communications', 'Deutsche Telekom AG', 'T-Mobile USA', 'Verizon Wireless', 'Proxymus Telecom', 'Hostingtonshire Water']) {
      assert.equal(isHostingNetwork(7922, org), false, org);
    }
    assert.equal(isHostingNetwork(null, null), false);
    assert.equal(isHostingNetwork(null, ''), false);
  });
});

describe('cfOf', () => {
  const req = (cf: unknown) => Object.assign(new Request('https://example.test/'), { cf }) as Request;
  it('reads asn, organisation, country and the EU flag', () => {
    assert.deepEqual(cfOf(req({ asn: 16509, asOrganization: 'Amazon.com', country: 'us', isEUCountry: '0' })), { asn: 16509, org: 'Amazon.com', country: 'US', isEU: false });
    assert.deepEqual(cfOf(req({ asn: 3320, country: 'DE', isEUCountry: '1' })), { asn: 3320, org: null, country: 'DE', isEU: true });
  });
  it('treats a missing or odd cf as unknown', () => {
    assert.deepEqual(cfOf(new Request('https://example.test/')), { asn: null, org: null, country: null, isEU: false });
    assert.deepEqual(cfOf(req({ asn: -1, asOrganization: 7, country: 'USA' })), { asn: null, org: null, country: null, isEU: false });
    assert.deepEqual(cfOf(req('nonsense')), { asn: null, org: null, country: null, isEU: false });
  });
});

describe('settings', () => {
  const at = (country: string | null, isEU = false) => ({ asn: null, org: null, country, isEU });
  it('DEVICE_MARK non_eu (the default) asks everyone but the EU, EEA, UK and Switzerland', () => {
    for (const mode of [undefined, 'non_eu', 'nonsense']) {
      assert.equal(deviceMarkWanted({ DEVICE_MARK: mode }, at('US')), true, String(mode));
      assert.equal(deviceMarkWanted({ DEVICE_MARK: mode }, at(null)), true, String(mode));
      assert.equal(deviceMarkWanted({ DEVICE_MARK: mode }, at('FR', true)), false, String(mode));
      for (const c of ['GB', 'CH', 'NO', 'IS', 'LI']) assert.equal(deviceMarkWanted({ DEVICE_MARK: mode }, at(c)), false, c);
    }
  });
  it('DEVICE_MARK off and all', () => {
    assert.equal(deviceMarkWanted({ DEVICE_MARK: 'off' }, at('US')), false);
    assert.equal(deviceMarkWanted({ DEVICE_MARK: 'all' }, at('FR', true)), true);
  });
  it('deviceMarkRule for each DEVICE_MARK value, inside and outside the consent countries', () => {
    const inside = [at('FR', true), at('DE', true), ...['GB', 'CH', 'NO', 'IS', 'LI'].map((c) => at(c))];
    const outside = [at('US'), at(null), at('BR')];
    const want: Array<[string | undefined, 'read' | 'ask' | 'off', 'read' | 'ask' | 'off']> = [
      // [DEVICE_MARK, outside, inside]
      ['ask_eu', 'read', 'ask'],
      [' ASK_EU ', 'read', 'ask'],
      ['non_eu', 'read', 'off'],
      [undefined, 'read', 'off'],
      ['nonsense', 'read', 'off'],
      ['off', 'off', 'off'],
      ['all', 'read', 'read'],
    ];
    for (const [mode, out, ins] of want) {
      for (const n of outside) {
        assert.equal(deviceMarkRule({ DEVICE_MARK: mode }, n), out, `${mode} ${n.country}`);
        assert.equal(deviceMarkWanted({ DEVICE_MARK: mode }, n), out === 'read', `${mode} ${n.country}`);
      }
      for (const n of inside) {
        assert.equal(deviceMarkRule({ DEVICE_MARK: mode }, n), ins, `${mode} ${n.country}`);
        assert.equal(deviceMarkWanted({ DEVICE_MARK: mode }, n), ins === 'read', `${mode} ${n.country}`);
      }
    }
  });
  it('CANDLE_HOSTING_BLOCK is on unless it says off', () => {
    assert.equal(hostingBlockOn({}), true);
    assert.equal(hostingBlockOn({ CANDLE_HOSTING_BLOCK: 'on' }), true);
    assert.equal(hostingBlockOn({ CANDLE_HOSTING_BLOCK: 'OFF ' }), false);
  });
});
