import { BriefcaseBusiness, Camera, Globe, MessageCircle, Play } from 'lucide-react'
import { socialLinks } from '../data/socialLinks.js'

const platformIcons = {
  instagram: Camera,
  whatsapp: MessageCircle,
  facebook: Globe,
  youtube: Play,
  linkedin: BriefcaseBusiness,
}

export function SocialLinks({ className = '' }) {
  return (
    <ul className={`social-links ${className}`.trim()}>
      {socialLinks.map(({ id, platform, url }) => {
        const Icon = platformIcons[id]

        return (
          <li key={id}>
            {url ? (
              <a href={url} target="_blank" rel="noopener noreferrer">
                <Icon size={15} aria-hidden="true" />
                <span>{platform}</span>
              </a>
            ) : (
              <span className="social-link-coming-soon" aria-label={`${platform}, coming soon`}>
                <Icon size={15} aria-hidden="true" />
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
