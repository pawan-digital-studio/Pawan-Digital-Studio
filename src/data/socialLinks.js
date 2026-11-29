export const socialLinks = [
  {
    id: 'instagram',
    platform: 'Instagram',
    url: 'https://www.instagram.com/pawan.yadav_9/',
  },
  {
    id: 'whatsapp',
    platform: 'WhatsApp',
    url: 'https://wa.me/919334294779',
  },
  { id: 'facebook', platform: 'Facebook', url: null },
  { id: 'youtube', platform: 'YouTube', url: null },
  { id: 'linkedin', platform: 'LinkedIn', url: null },
]

export function getSocialLink(id) {
  return socialLinks.find((link) => link.id === id)
}
