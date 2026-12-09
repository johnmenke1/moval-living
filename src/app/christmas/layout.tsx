import type { Metadata } from 'next'
import { Mountains_of_Christmas } from 'next/font/google'

const festive = Mountains_of_Christmas({ subsets: ['latin'], weight: ['400', '700'], variable: '--font-christmas' })

export const metadata: Metadata = {
  title: 'MoVal Christmas Lights - Christmas Home Decorating Contest',
  description:
    "Moreno Valley's Christmas home decorating contest, presented by American Legion Post 574. Add your house to the map in under a minute, then tour the best light displays and vote.",
  alternates: { canonical: 'https://www.moval.living/christmas' },
  openGraph: {
    title: 'MoVal Christmas Lights - Christmas Home Decorating Contest',
    description:
      "Explore Moreno Valley's best Christmas light displays and vote for your favorite. Presented by American Legion Post 574. Add your own house in under a minute.",
    url: 'https://www.moval.living/christmas',
    type: 'website',
  },
}

export default function ChristmasLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div
      className={`${festive.variable} min-h-screen text-[#14342a]`}
      style={{
        backgroundColor: '#fffdf6',
        backgroundImage:
          'radial-gradient(820px 380px at 8% -6%, #fde6e0 0%, rgba(253,230,224,0) 62%), radial-gradient(880px 420px at 92% -8%, #dff2e6 0%, rgba(223,242,230,0) 64%), linear-gradient(180deg, #fffdf7 0%, #fffbf0 55%, #fdf6e9 100%)',
      }}
    >
      <style>{`.font-christmas{font-family:var(--font-christmas),Georgia,serif;letter-spacing:.02em}
        /* A string of little coloured bulbs along the top of the page. */
        .xmas-garland{height:16px;background-image:
          radial-gradient(circle at 10px 8px, #e0483f 4.6px, rgba(224,72,63,0) 5px),
          radial-gradient(circle at 34px 8px, #e3a92b 4.6px, rgba(227,169,43,0) 5px),
          radial-gradient(circle at 58px 8px, #2f9e63 4.6px, rgba(47,158,99,0) 5px),
          radial-gradient(circle at 82px 8px, #3f7fd0 4.6px, rgba(63,127,208,0) 5px);
          background-size:96px 16px;background-repeat:repeat-x;opacity:.85}`}</style>
      <div className="xmas-garland w-full" aria-hidden />
      {children}
    </div>
  )
}
