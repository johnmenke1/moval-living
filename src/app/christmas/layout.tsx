import type { Metadata } from 'next'
import { Mountains_of_Christmas } from 'next/font/google'

const festive = Mountains_of_Christmas({ subsets: ['latin'], weight: ['400', '700'], variable: '--font-christmas' })

export const metadata: Metadata = {
  title: 'MoVal Christmas Lights - Christmas Home Decorating Contest',
  description:
    "Moreno Valley's Christmas home decorating contest. Add your house to the map in under a minute, then explore the best light displays in town and vote for your favorite.",
  alternates: { canonical: 'https://www.moval.living/christmas' },
  openGraph: {
    title: 'MoVal Christmas Lights - Christmas Home Decorating Contest',
    description: "Explore Moreno Valley's best Christmas light displays on the map and vote for your favorite. Add your own house in under a minute.",
    url: 'https://www.moval.living/christmas',
    type: 'website',
  },
}

export default function ChristmasLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div
      className={`${festive.variable} min-h-screen text-white`}
      style={{
        background:
          'radial-gradient(1100px 520px at 50% -10%, #123f2c 0%, #0a2418 45%, #06140d 100%)',
      }}
    >
      <style>{`.font-christmas{font-family:var(--font-christmas),Georgia,serif;letter-spacing:.02em}`}</style>
      {children}
    </div>
  )
}
