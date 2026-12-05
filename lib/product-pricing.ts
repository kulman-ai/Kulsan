type ProductPricing = {
  price?: number | null
  hourlyRate?: number | null
  paymentType?: string | null
  isFree?: boolean | null
}

export function isFreeProduct(product: ProductPricing): boolean {
  return product.isFree === true || (
    product.price === 0 &&
    (product.paymentType == null || product.paymentType === "one_time") &&
    (product.hourlyRate ?? 0) <= 0
  )
}

export function productUnitPrice(product: ProductPricing): number {
  return isFreeProduct(product) ? 0 : (product.price ?? 0)
}
