# Pawan Digital Studio

A responsive agency website built with React and Vite. It includes the studio landing page, service and project sections, contact form, and three project concept previews.

## Run locally

Use a Node.js version supported by Vite 8, then install dependencies and start the development server:

```sh
npm install
npm run dev
```

Other useful commands:

```sh
npm run lint
npm run build
npm run preview
```

## Project previews

Project details and preview content are maintained in `src/data/projects.js`. Each entry includes `id`, `slug`, `title`, `tagline`, `description`, `category`, `industry`, `projectType`, `technologies`, `domain`, `accentColor`, `thumbnail`, `gallery`, `liveDemoUrl`, `caseStudyUrl`, `problem`, `approach`, `solution`, `features`, `role`, `status`, `featured`, and `year`; case studies can also include an `objective`. Use `{ src, alt }` for `thumbnail` and each gallery entry so every image has descriptive alternative text. Vite public assets use root paths such as `/ProjectsImages/cover.png` (not `/public/ProjectsImages/cover.png`).

Add a project by copying an entry and changing its data. Use `null` for unknown domains, years, and unavailable live demo URLs; unavailable demos render as disabled buttons. The case study route is `/projects/<slug>` (the existing `/?case-study=<slug>` link remains supported), and `/?demo=<slug>` opens an interactive concept preview when one exists. Clearly label concept work as `Concept Demo`; do not present it as a commissioned client project.

## Contact form

The form collects a full name, email address, phone number, business name, website type, project budget, and project details, then opens a prefilled email draft. It does not send or store enquiries directly; there is no contact API configured. The contact email is maintained in `src/data/contact.js`.

## Social links

Platform URLs are maintained in `src/data/socialLinks.js`. Instagram links to the studio profile, and WhatsApp opens a conversation at `https://wa.me/919334294779`. Leave a platform's `url` as `null` until its real profile is ready; the social component will show a non-clickable “Coming Soon” state. Adding a real URL makes it an active external link automatically.

## Pawan AI Assistant

The floating assistant answers common questions locally and links visitors to WhatsApp and the contact form. To connect a backend, set `VITE_AI_ASSISTANT_ENDPOINT` to a server endpoint that accepts a JSON `POST` body containing `message` and `history`, and returns JSON with a non-empty `reply` string. The endpoint must handle any model credentials server-side; never put API keys in `VITE_` variables or frontend code.

## Deployment

Run `npm run build` and publish the generated `dist/` directory to a static host. The site and project-preview links assume the app is hosted at the domain root. Hosting under a path prefix requires configuring Vite's `base` and adjusting the corresponding root-relative links.
