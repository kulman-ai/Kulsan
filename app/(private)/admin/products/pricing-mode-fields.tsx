import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { PricingMode } from "@/lib/product-pricing"

export function PricingModeFields({ mode, contactUrl, onModeChange, onContactUrlChange }: {
  mode: PricingMode
  contactUrl: string
  onModeChange: (mode: PricingMode) => void
  onContactUrlChange: (url: string) => void
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="pricing-mode">Pricing Mode</Label>
        <Select value={mode} onValueChange={(value: PricingMode) => onModeChange(value)}>
          <SelectTrigger id="pricing-mode"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="fixed">Fixed Price</SelectItem>
            <SelectItem value="free">Free</SelectItem>
            <SelectItem value="custom">Custom Pricing</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {mode === "custom" && (
        <div className="space-y-2">
          <Label htmlFor="quote-contact-url">Contact URL</Label>
          <Input id="quote-contact-url" value={contactUrl} required placeholder="/contact or https://example.com/contact"
            onChange={(event) => onContactUrlChange(event.target.value)} />
        </div>
      )}
    </div>
  )
}
