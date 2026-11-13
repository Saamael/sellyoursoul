// The 70/30 split. Integer micro-USD only. `seller + house = price` for every price.
// house = floor(3p / 10), seller = p - house, so seller = ceil(7p / 10).
// At 50,000 (5¢) that is 35,000 to the soul and 15,000 to the house.

export interface Split {
  seller: number;
  house: number;
}

export function split(priceMicro: number): Split {
  if (!Number.isSafeInteger(priceMicro) || priceMicro < 0) throw new RangeError('price must be a non-negative integer');
  // Integer arithmetic only: 3p stays below 2^53 for every price we allow.
  const house = Math.floor((3 * priceMicro) / 10);
  return { seller: priceMicro - house, house };
}
