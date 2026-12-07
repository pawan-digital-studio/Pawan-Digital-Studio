import { socialLinks } from '../data/socialLinks.js'
import { SocialBrandIcon } from './SocialBrandIcon.jsx'

export function SocialLinks({ className = '' }) {
  return (
    <ul className={`social-links ${className}`.trim()}>
      {socialLinks.map(({ id, platform, url, enabled }) => {
        return (
          <li key={id}>
            {enabled && url ? (
              <a href={url} target="_blank" rel="noopener noreferrer">
                <SocialBrandIcon platform={id} />
                <span>{platform}</span>
              </a>
            ) : (
              <span className="social-link-coming-soon" aria-label={`${platform}, coming soon`}>
                <SocialBrandIcon platform={id} />
                <span>{platform}</span>
                <small>Coming Soon</small>
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
