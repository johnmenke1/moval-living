import { describe, expect, it } from 'vitest'
import { cleanPriceText, eventOffers, parsePriceText } from './event-price'

describe('parsePriceText', () => {
  it('reads a single dollar amount', () => {
    expect(parsePriceText('$15')).toEqual({ price: '15' })
    expect(parsePriceText('$15 at the door')).toEqual({ price: '15' })
    expect(parsePriceText('Tickets $12.50')).toEqual({ price: '12.5' })
    expect(parsePriceText('$1,200 per table')).toEqual({ price: '1200' })
  })

  it('uses the lowest amount of a range or tiered fee', () => {
    expect(parsePriceText('$10-$20')).toEqual({ price: '10' })
    expect(parsePriceText('$25 adults, $10 kids')).toEqual({ price: '10' })
  })

  it('reads free text as price 0', () => {
    expect(parsePriceText('Free')).toEqual({ price: '0' })
    expect(parsePriceText('Free, donations welcome')).toEqual({ price: '0' })
  })

  it('returns null when there is nothing to read', () => {
    expect(parsePriceText('Donation suggested')).toBeNull()
    expect(parsePriceText('')).toBeNull()
    expect(parsePriceText('   ')).toBeNull()
    expect(parsePriceText(null)).toBeNull()
    expect(parsePriceText(undefined)).toBeNull()
  })
})

describe('cleanPriceText', () => {
  it('trims, collapses spaces and limits the length', () => {
    expect(cleanPriceText('  $15   at the door ')).toBe('$15 at the door')
    expect(cleanPriceText('')).toBeNull()
    expect(cleanPriceText('x'.repeat(300))?.length).toBe(120)
  })
})

describe('eventOffers', () => {
  it('builds the offer from the fee text, keeping the text as the description', () => {
    expect(eventOffers({ priceText: '$15 at the door', isFree: false, ticketUrl: 'https://t.example/e' })).toEqual({
      price: '15',
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
      url: 'https://t.example/e',
      description: '$15 at the door',
    })
  })

  it('fee text wins over the free flag and the old paid-event fallback', () => {
    expect(eventOffers({ priceText: '$20', isFree: true })?.price).toBe('20')
    expect(eventOffers({ priceText: '$20', isFree: false, ticketUrl: 'https://t.example' })?.price).toBe('20')
  })

  it('keeps the previous behavior when there is no fee text', () => {
    expect(eventOffers({ isFree: true })).toEqual({ price: '0', priceCurrency: 'USD', availability: 'https://schema.org/InStock' })
    expect(eventOffers({ isFree: false, ticketUrl: 'https://t.example' })?.url).toBe('https://t.example')
    expect(eventOffers({ isFree: false })).toBeUndefined()
  })

  it('falls back to the old behavior when the fee text has no number', () => {
    expect(eventOffers({ priceText: 'Donation suggested', isFree: true })?.price).toBe('0')
    expect(eventOffers({ priceText: 'Donation suggested', isFree: false })).toBeUndefined()
  })
})
