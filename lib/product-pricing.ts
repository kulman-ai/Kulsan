type ProductPricing = {
  price?: number | null
  hourlyRate?: number | null
  paymentType?: string | null
  isFree?: boolean | null
}

export function isFreeProduct(product: ProductPricing): boolean {
  if (product.paymentType === "custom") return false
  return product.isFree === true || (
    product.price === 0 &&
    (product.paymentType == null || product.paymentType === "one_time") &&
    (product.hourlyRate ?? 0) <= 0
  )
}

export function productUnitPrice(product: ProductPricing): number {
  return isFreeProduct(product) ? 0 : (product.price ?? 0)
}

export type PricingMode = "fixed" | "free" | "custom"

export function getPricingMode(product: ProductPricing): PricingMode {
  if (product.paymentType === "custom") return "custom"
  return isFreeProduct(product) ? "free" : "fixed"
}

export function getQuoteContactUrl(value: unknown): string | null {
  if (typeof value !== "string") return null
  const url = value.trim()
  if (/\s|[\\\u0000-\u001f\u007f]/.test(url)) return null
  if (url.startsWith("/") && !url.startsWith("//")) return url
  if (!/^https?:\/\//i.test(url)) return null

  try {
    const target = new URL(url)
    return target.hostname && !target.username && !target.password ? url : null
  } catch {
    return null
  }
}
