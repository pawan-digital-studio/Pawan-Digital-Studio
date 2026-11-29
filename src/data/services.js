import {
  BriefcaseBusiness,
  PanelsTopLeft,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react'

export const services = [
  {
    id: 'business-website-development',
    number: '01',
    icon: PanelsTopLeft,
    title: 'Business Website Development',
    description:
      'A considered, responsive website that communicates what you do and makes it easy for visitors to get in touch.',
    deliverables: [
      'Responsive page design',
      'Service and business information',
      'Contact and enquiry pathways',
    ],
  },
  {
    id: 'ecommerce-product-catalogue',
    number: '02',
    icon: ShoppingBag,
    title: 'E-commerce & Product Catalogue',
    description:
      'A clear online home for your products, with considered catalogue layouts and simple product discovery.',
    deliverables: [
      'Product and collection layouts',
      'Category-based browsing',
      'Product enquiry or purchase pathways',
    ],
  },
  {
    id: 'portfolio-personal-website',
    number: '03',
    icon: BriefcaseBusiness,
    title: 'Portfolio & Personal Website',
    description:
      'A distinctive way to introduce yourself, share selected work, and help the right people reach you.',
    deliverables: [
      'Personal or studio introduction',
      'Selected work presentation',
      'About and contact sections',
    ],
  },
  {
    id: 'website-redesign-maintenance',
    number: '04',
    icon: RefreshCw,
    title: 'Website Redesign & Maintenance',
    description:
      'Refresh an existing website and support its upkeep with considered updates, improvements, and fixes.',
    deliverables: [
      'Existing-site review',
      'Visual and content refresh',
      'Website updates and fixes',
    ],
  },
]
