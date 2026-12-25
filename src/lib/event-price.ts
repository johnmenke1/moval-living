/**
 * Event fee text and the JSON-LD offer built from it.
 *
 * `Event.priceText` is free text an admin types ("$15 at the door", "$10-$20", "Free, donations welcome").
 * It is shown as written on the event page and cards. For search engines it becomes the Offer's price
 * when a dollar amount can be read from it.
 */

export type EventOffer = {
  price: string
  priceCurrency: string
  availability?: 'https://schema.org/InStock' | 'https://schema.org/OutOfStock'
  url?: string
  validFrom?: string
  description?: string
}

/** Trims and shortens admin input; empty becomes null. */
export function cleanPriceText(value: string | null | undefined): string | null {
  const t = (value ?? '').replace(/\s+/g, ' ').trim()
  return t ? t.slice(0, 120) : null
}

/**
 * Reads a price from fee text. Returns "0" for text that says free, the lowest dollar amount for
 * "$15" or "$10-$20", or null when there is no number to read (e.g. "Donation suggested").
 */
export function parsePriceText(priceText: string | null | undefined): { price: string } | null {
  const text = cleanPriceText(priceText)
  if (!text) return null
  const amounts = [...text.matchAll(/\$\s?(\d{1,5}(?:,\d{3})*(?:\.\d{1,2})?)/g)].map((m) => Number(m[1].replace(/,/g, '')))
  if (amounts.length > 0) {
    return { price: String(Math.min(...amounts)) }
  }
  if (/\bfree\b/i.test(text) && !/\bnot free\b/i.test(text)) return { price: '0' }
  return null
}

/**
 * The offers block for an event's JSON-LD.
 *  - fee text with a readable price: that price, with the text as the description;
 *  - otherwise the long-standing behavior: a ticket link on a paid event, or a free event.
 *    (A paid event with a ticket link but no fee text still reports price 0, which is wrong;
 *    giving the event a fee text fixes it.)
 */
export function eventOffers(e: {
  priceText?: string | null
  isFree?: boolean | null
  ticketUrl?: string | null
}): EventOffer | undefined {
  const parsed = parsePriceText(e.priceText)
  const availability = 'https://schema.org/InStock' as const
  if (parsed) {
    return {
      price: parsed.price,
      priceCurrency: 'USD',
      availability,
      ...(e.ticketUrl && { url: e.ticketUrl }),
      description: cleanPriceText(e.priceText) ?? undefined,
    }
  }
  if (e.ticketUrl && !e.isFree) {
    return { price: '0', priceCurrency: 'USD', url: e.ticketUrl, availability }
  }
  if (e.isFree) return { price: '0', priceCurrency: 'USD', availability }
  return undefined
}
