/** The first number in a price text ("1.2", "126", "5.02 per tab"), or null. Safe for the browser. */
export const priceNumber = (price: string): number | null => {
  const m = price.match(/[0-9]+(?:\.[0-9]+)?/);
  return m ? Number(m[0]) : null;
};
