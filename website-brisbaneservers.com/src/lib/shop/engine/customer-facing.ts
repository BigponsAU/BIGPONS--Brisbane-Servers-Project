const COST_FIELD = /cost|dealer|margin|grossprofit|netafter|labour|supplierstockcode|stockavailable|cardfeeaud|tradeex|listex|vendors?stock/i;

export function assertNoCostFields(value: unknown, path = '$'): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoCostFields(item, `${path}[${index}]`));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (COST_FIELD.test(key)) {
        throw new Error(`Customer-facing output cannot include field ${key} at ${path}`);
      }
      assertNoCostFields(child, `${path}.${key}`);
    }
  }
}

export function stripCostFields<T>(value: T): T {
  assertNoCostFields(value);
  return value;
}
