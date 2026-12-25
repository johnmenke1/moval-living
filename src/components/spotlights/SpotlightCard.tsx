import Link from 'next/link'
import { Play } from 'lucide-react'
import { spotlightPath, youtubeThumbnailUrl, youtubeWatchUrl, type LinkedSpotlight } from '@/lib/spotlights'

/**
 * A Business Spotlight as a card: video thumbnail (or the article's image), title, a line of the
 * story, a Watch link when it has a video and a link to the full article.
 */
export function SpotlightCard({
  spotlight,
  heading = 'Spotlight',
}: {
  spotlight: Pick<LinkedSpotlight, 'slug' | 'title' | 'excerpt' | 'heroImageUrl' | 'youtubeVideoId'>
  heading?: string
}) {
  const thumb = youtubeThumbnailUrl(spotlight.youtubeVideoId) ?? spotlight.heroImageUrl
  const watch = youtubeWatchUrl(spotlight.youtubeVideoId)
  const page = spotlightPath(spotlight.slug)

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="grid gap-0 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {thumb && (
          <Link href={page} className="relative block aspect-video bg-slate-100 sm:aspect-auto sm:min-h-[10rem]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thumb} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
            {watch && (
              <span className="absolute inset-0 flex items-center justify-center bg-black/20" aria-hidden>
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-primary shadow">
                  <Play className="h-5 w-5 fill-current" />
                </span>
              </span>
            )}
          </Link>
        )}
        <div className="flex flex-col p-5">
          <p className="text-xs font-bold uppercase tracking-wide text-primary">{heading}</p>
          <h3 className="mt-1 text-lg font-bold leading-snug text-text">
            <Link href={page} className="hover:text-primary">{spotlight.title}</Link>
          </h3>
          <p className="mt-2 line-clamp-3 text-sm text-text-secondary">{spotlight.excerpt}</p>
          <div className="mt-auto flex flex-wrap gap-3 pt-4 text-sm font-semibold">
            {watch && (
              <a href={watch} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                Watch the video
              </a>
            )}
            <Link href={page} className="text-primary hover:underline">Read the story</Link>
          </div>
        </div>
      </div>
    </article>
  )
}
