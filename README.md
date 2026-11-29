# Pawan Digital Studio

A responsive studio website for Pawan Digital Studio, an independent web design and development practice. The site introduces the studio, presents its services and selected concept work, and gives prospective clients ways to get in touch.

## Features

- Responsive Home, About, Services, Projects, Process, Why Choose Us, Testimonials, FAQ, Contact, and Footer sections.
- Data-driven project cards and case studies with responsive image galleries.
- Optional interactive concept previews that retain each concept's visual identity.
- Service links that can preselect the requested service in the contact form.
- Contact form validation and a prefilled email draft. The site does not send or store enquiries.
- WhatsApp and configured social links; unavailable social profiles remain non-clickable placeholders.
- FAQ accordion, reduced-motion-aware animations, and a floating assistant with local responses.

Project concepts are speculative demonstrations, not commissioned client work. Testimonials are sample placeholders and should be replaced with approved, genuine feedback before publication.

## Tech stack

- React 19 and JavaScript
- Vite 8
- CSS, with the Tailwind CSS Vite plugin
- Framer Motion
- Lucide React

## Getting started

Use a Node.js release supported by Vite 8. From the project directory, install dependencies and start the development server:

```sh
npm install
npm run dev
```

Available project checks and preview commands:

```sh
npm run lint
npm run build
npm run preview
```

The production build is written to `dist/`.

## Project structure

```text
public/                 Static assets, favicon, robots.txt, and project images
src/components/         Page sections and reusable UI components
src/data/               Project, service, contact, and social-link data
src/utils/              Shared utilities
src/App.jsx             Page and project route selection
src/App.css             Site and page styles
```

### Adding a project

Add a project entry to `src/data/projects.js`. Provide a unique `id` and `slug`, project copy, technologies, and image objects with descriptive `alt` text. Put local images in `public/` and reference them from the site root, for example `/ProjectsImages/cover.png`—not `/public/ProjectsImages/cover.png`.

Set `liveDemoUrl` to `null` when no real demo is available; the site will show a disabled demo action rather than an invented URL. Add a `demo` object only when an interactive concept preview exists. Case studies use `/projects/<slug>`. Clearly identify speculative work as `Concept Demo`.

## Contact and integrations

The contact form validates its fields and opens a prefilled email draft. Visitors must review and send the draft themselves; there is no contact backend configured. The contact email is maintained in `src/data/contact.js`.

Social URLs are maintained in `src/data/socialLinks.js`. Only configure a URL when the corresponding profile is available; `null` displays a “Coming Soon” placeholder.

The floating assistant works with local responses when no API endpoint is configured. To connect a backend, set `VITE_AI_ASSISTANT_ENDPOINT` to a server endpoint that accepts a JSON `POST` body containing `message` and `history`, and returns JSON with a non-empty `reply` string. Keep model credentials on the server—never put secrets in `VITE_` variables or frontend code.

## Deployment

Build the site with `npm run build` and publish the generated `dist/` directory to a static host. The site and project-preview links assume the app is hosted at the domain root. Hosting under a path prefix requires configuring Vite's `base` and adjusting the corresponding root-relative links.

## Developer

Designed and developed by **Pawan Yadav** for **Pawan Digital Studio**.

- WhatsApp: [+91 93342 94779](https://wa.me/919334294779)
- Instagram: [@pawan.yadav_9](https://www.instagram.com/pawan.yadav_9/)
