/** "181 products", "1 product", or a plain statement instead of "0 products". */
export function productCountLabel(n: number): string {
  if (n === 0) return "Nothing listed online yet";
  return `${n} ${n === 1 ? "product" : "products"}`;
}
