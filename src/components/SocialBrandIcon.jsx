const brandMarks = {
  instagram: <>
    <rect x="3.25" y="3.25" width="17.5" height="17.5" rx="5.25" />
    <circle cx="12" cy="12" r="4.1" />
    <circle className="social-brand-icon-dot" cx="17.65" cy="6.65" r="1.15" />
  </>,
  facebook: <path d="M13.62 21v-8.2h2.76l.41-3.2h-3.17V7.56c0-.93.26-1.56 1.59-1.56h1.7V3.14A22.7 22.7 0 0 0 14.43 3c-2.46 0-4.14 1.5-4.14 4.25V9.6H7.5v3.2h2.79V21h3.33Z" />,
  youtube: <>
    <path className="social-brand-icon-youtube-frame" d="M23.5 7.05a3 3 0 0 0-2.11-2.12C19.53 4.42 12 4.42 12 4.42s-7.53 0-9.39.51A3 3 0 0 0 .5 7.05 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 4.95 3 3 0 0 0 2.11 2.12c1.86.51 9.39.51 9.39.51s7.53 0 9.39-.51a3 3 0 0 0 2.11-2.12A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-4.95Z" />
    <path className="social-brand-icon-youtube-play" d="m9.6 15.43 6.25-3.61L9.6 8.21v7.22Z" />
  </>,
  linkedin: <path d="M20.45 3H3.55C3.25 3 3 3.24 3 3.54v16.92c0 .3.25.54.55.54h16.9c.3 0 .55-.24.55-.54V3.54c0-.3-.25-.54-.55-.54ZM8.34 18.29H5.42V9.71h2.92v8.58ZM6.88 8.54a1.69 1.69 0 1 1 0-3.38 1.69 1.69 0 0 1 0 3.38Zm11.41 9.75h-2.91v-4.17c0-.99-.02-2.27-1.38-2.27-1.38 0-1.59 1.08-1.59 2.2v4.24H9.5V9.71h2.79v1.17h.04c.39-.74 1.34-1.52 2.76-1.52 2.95 0 3.5 1.94 3.5 4.46v4.47Z" />,
}

export function SocialBrandIcon({ platform, size = 15 }) {
  return (
    <svg
      aria-hidden="true"
      className={`social-brand-icon social-brand-icon-${platform}`}
      fill="currentColor"
      height={size}
      viewBox="0 0 24 24"
      width={size}
    >
      {brandMarks[platform]}
    </svg>
  )
}
