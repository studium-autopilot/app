/**
 * What a run costs, from the API's usage counts at first-party list prices (USD per million tokens, November 2026; Haiku 5.5's
 * price is for prompts up to 100K tokens, which every request here stays under). Cache writes cost 1.25× input (5-minute TTL).
 */
export interface Usage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

const PRICES: Readonly<Record<string, { input: number; output: number; cacheRead: number }>> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
};

export const MODELS = Object.keys(PRICES);

export const emptyUsage = (): Usage => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });

export function addUsage(total: Usage, more: Usage): Usage {
  return { input: total.input + more.input, output: total.output + more.output, cacheRead: total.cacheRead + more.cacheRead, cacheWrite: total.cacheWrite + more.cacheWrite };
}

/** USD for `usage` on `model`; an unknown model costs nothing here and the summary says the price is missing. */
export function costOf(model: string, usage: Usage): number {
  const price = PRICES[model];
  if (!price) return 0;
  return (usage.input * price.input + usage.output * price.output + usage.cacheRead * price.cacheRead + usage.cacheWrite * price.input * 1.25) / 1e6;
}
