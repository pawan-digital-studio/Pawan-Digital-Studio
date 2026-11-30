const morrowHouseScreenshot =
  'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=960&q=80'
const fieldNotesScreenshot =
  'https://images.unsplash.com/photo-1445116572660-236099ec97a0?auto=format&fit=crop&w=960&q=80'
const formAndFoundScreenshot =
  'https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?auto=format&fit=crop&w=960&q=80'

export const projects = [


  {
    id: 'urban-threads',
    slug: 'urban-threads',
    title: 'Urban Threads',
    tagline: 'Fashion meets digital experience',
    description:
      'A modern e-commerce storefront concept designed for a fashion boutique.',
    objective:
      'Explore how a focused, responsive storefront can help a fashion boutique present its collection and make product discovery straightforward.',
    category: 'E-commerce',
    industry: 'Fashion & Retail',
    projectType: 'Concept Demo',
    technologies: ['React', 'Vite', 'JavaScript', 'Tailwind CSS', 'Lucide React'],
    domain: null,
    accentColor: '#526b9d',
    thumbnail: {
      src: '/ProjectsImages/urban-threads-cover.png',
      alt: 'Urban Threads concept storefront cover',
    },
    gallery: [
      {
        src: '/ProjectsImages/urban-threads-home.png',
        alt: 'Urban Threads storefront homepage',
      },
      {
        src: '/ProjectsImages/urban-threads-products.png',
        alt: 'Urban Threads product catalogue',
      },
    ],
    liveDemoUrl: 'https://urban-threads-demo.vercel.app/',
    githubUrl: 'https://github.com/pawan-digital-studio/urban-threads-demo',
    caseStudyUrl: '/projects/urban-threads',
    problem:
      'Local fashion boutiques need a professional online presence to showcase their products.',
    approach:
      'Created a clean, responsive storefront concept with product discovery and easy enquiries.',
    solution:
      'A modern fashion catalogue where customers can explore products and enquire through WhatsApp.',
    features: [
      'Responsive design',
      'Product catalogue',
      'Product search',
      'Category filters',
      'WhatsApp enquiry',
      'About and contact sections',
    ],
    role: 'Independent concept by Pawan Digital Studio',
    status: 'Concept',
    featured: true,
    year: '2026',
  },

  {
    id: 'morrow-house',
    slug: 'morrow-house',
    title: 'Morrow House',
    tagline: 'Considered objects for everyday living',
    description:
      'A warm, editorial storefront concept for a considered homeware collection.',
    category: 'E-commerce & Product Catalogue',
    industry: 'Independent homeware',
    projectType: 'Concept Demo',
    technologies: ['React', 'CSS', 'Vite'],
    domain: null,
    accentColor: '#85735a',
    thumbnail: {
      src: morrowHouseScreenshot,
      alt: 'Sunlit, contemporary living room with warm neutral furniture',
    },
    gallery: [
      {
        src: morrowHouseScreenshot,
        alt: 'Sunlit, contemporary living room with warm neutral furniture',
      },
    ],
    liveDemoUrl: '/?demo=morrow-house',
    caseStudyUrl: '/projects/morrow-house',
    problem:
      'Concept brief: create an inviting storefront where tactile products and natural materials lead the experience.',
    approach:
      'An editorial layout pairs warm imagery with a restrained palette, clear product discovery, and a simple route from story to collection.',
    solution:
      'A responsive concept landing page with an editorial hero, a brand story, and three curated product-value highlights.',
    features: [
      'Responsive concept landing page',
      'Editorial brand story',
      'Three curated product-value highlights',
    ],
    role: 'Independent concept by Pawan Digital Studio',
    status: 'Concept',
    featured: true,
    year: null,
    demo: {
      brand: 'Morrow House',
      eyebrow: 'Considered objects for everyday living',
      headline: 'Make room for living.',
      intro:
        'Thoughtfully made pieces, natural materials, and small details that make a space feel like home.',
      action: 'Explore the collection',
      sectionTitle: 'A slower kind of home.',
      sectionText:
        'Discover timeless essentials chosen for the rituals, rhythms, and quiet moments of everyday life.',
      highlights: [
        {
          title: 'Natural materials',
          description: 'Organic textures and honest finishes bring a quiet warmth to every room.',
        },
        {
          title: 'Made to live with',
          description: 'Everyday essentials chosen for comfort, character, and lasting use.',
        },
        {
          title: 'Thoughtfully sourced',
          description: 'A considered collection from independent makers and responsible partners.',
        },
      ],
    },
  },
  {
    id: 'field-notes',
    slug: 'field-notes',
    title: 'Field Notes',
    tagline: 'Good coffee, close to home',
    description:
      'A welcoming digital home for an independent neighborhood coffee roaster.',
    category: 'Business Website Development',
    industry: 'Specialty coffee',
    projectType: 'Concept Demo',
    technologies: ['React', 'CSS', 'Vite'],
    domain: null,
    accentColor: '#9a5d38',
    thumbnail: {
      src: fieldNotesScreenshot,
      alt: 'Inviting independent coffee shop with a warm wood counter',
    },
    gallery: [
      {
        src: fieldNotesScreenshot,
        alt: 'Inviting independent coffee shop with a warm wood counter',
      },
    ],
    liveDemoUrl: '/?demo=field-notes',
    caseStudyUrl: '/projects/field-notes',
    problem:
      'Concept brief: shape a welcoming digital identity for a specialty coffee concept rooted in craft and community.',
    approach:
      'Warm tones, human-scale photography, and concise storytelling bring the roaster’s products, place, and everyday rituals together.',
    solution:
      'A responsive concept landing page with a roastery-led introduction, a brand story, and three sourcing and hospitality highlights.',
    features: [
      'Responsive concept landing page',
      'Roastery-led brand story',
      'Three sourcing and hospitality highlights',
    ],
    role: 'Independent concept by Pawan Digital Studio',
    status: 'Concept',
    featured: true,
    year: null,
    demo: {
      brand: 'Field Notes',
      eyebrow: 'Good coffee, close to home',
      headline: 'A little more local.',
      intro:
        'Small-batch coffee, good company, and a sunny corner to make part of your everyday.',
      action: 'Find your next cup',
      sectionTitle: 'Roasted with care. Shared with everyone.',
      sectionText:
        'We source with intention and roast in small batches, bringing out the character in every origin.',
      highlights: [
        {
          title: 'Responsibly sourced',
          description: 'We work with trusted growers to bring expressive, traceable coffees to the table.',
        },
        {
          title: 'Roasted in small batches',
          description: 'Careful roasting brings out the character and sweetness in every origin.',
        },
        {
          title: 'Always welcoming',
          description: 'Whether you stay a while or take it to go, there is always room for one more.',
        },
      ],
    },
  },
  {
    id: 'form-and-found',
    slug: 'form-and-found',
    title: 'Form & Found',
    tagline: 'Independent design practice',
    description:
      'A confident, minimal portfolio concept that gives the work room to speak.',
    category: 'Portfolio Website',
    industry: 'Independent creative studio',
    projectType: 'Concept Demo',
    technologies: ['React', 'CSS', 'Vite'],
    domain: null,
    accentColor: '#575d8b',
    thumbnail: {
      src: formAndFoundScreenshot,
      alt: 'Minimal creative workspace with objects and soft natural light',
    },
    gallery: [
      {
        src: formAndFoundScreenshot,
        alt: 'Minimal creative workspace with objects and soft natural light',
      },
    ],
    liveDemoUrl: '/?demo=form-and-found',
    caseStudyUrl: '/projects/form-and-found',
    problem:
      'Concept brief: develop a clear portfolio concept for an independent creative practice with a distinctive point of view.',
    approach:
      'A quiet visual system uses confident typography, generous spacing, and an intentional content hierarchy to foreground the work.',
    solution:
      'A responsive concept landing page with an independent-practice introduction and focused brand, digital experience, and art-direction highlights.',
    features: [
      'Responsive concept landing page',
      'Independent practice introduction',
      'Three creative-practice highlights',
    ],
    role: 'Independent concept by Pawan Digital Studio',
    status: 'Concept',
    featured: true,
    year: null,
    demo: {
      brand: 'Form & Found',
      eyebrow: 'Independent design practice',
      headline: 'Good ideas take shape.',
      intro:
        'A small creative studio making thoughtful identities and digital experiences for people with a point of view.',
      action: 'View selected work',
      sectionTitle: 'A practice built on curiosity.',
      sectionText:
        'From the first sketch to the final detail, each collaboration starts with listening and ends with work that feels unmistakably yours.',
      highlights: [
        {
          title: 'Brand identity',
          description: 'Distinctive visual systems built around the character of each business.',
        },
        {
          title: 'Digital experiences',
          description: 'Clear, expressive websites that make good work easy to explore.',
        },
        {
          title: 'Art direction',
          description: 'A thoughtful point of view, carried through every image and interaction.',
        },
      ],
    },
  },
]
