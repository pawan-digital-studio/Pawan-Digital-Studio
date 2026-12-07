# Pawan Digital Studio

A responsive studio website for Pawan Digital Studio, an independent web design and development practice. The site introduces the studio, presents its services and selected concept work, and gives prospective clients ways to get in touch.

## Features

- Responsive Home, About, Services, Projects, Process, Why Choose Us, Testimonials, FAQ, Contact, and Footer sections.
- Data-driven project cards and case studies with responsive image galleries.
- Optional interactive concept previews that retain each concept's visual identity.
- Service links that can preselect the requested service in the contact form.
- Contact enquiries with email OTP verification and MongoDB persistence.
- Private customer-to-admin support chat with persistent message history.
- Customer accounts, protected admin tools, and persisted appearance settings.
- WhatsApp and configured social links; unavailable social profiles remain non-clickable placeholders.
- FAQ accordion, reduced-motion-aware animations, and a multilingual business consultant with a clearly labeled local fallback.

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

The backend is a separate Node.js application in `server/`. Start it for local
API and real-time support development with:

```sh
npm install --prefix server
npm run dev --prefix server
```

Set the backend's required configuration in the server's environment settings;
do not place database credentials or session secrets in frontend variables.
Run its automated tests with `npm test --prefix server`.

The production build is written to `dist/`. `vercel.json` rewrites frontend paths
to `index.html`, so project case studies also work when opened directly or refreshed.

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

Contact submissions are verified by email OTP and saved to MongoDB. The contact email is maintained in `src/data/contact.js`.

Social URLs are maintained in `src/data/socialLinks.js`. Only configure a URL when the corresponding profile is available; `null` displays a “Coming Soon” placeholder.

The assistant sends requests to the same-origin `/api/assistant` endpoint. Vercel serves it as a function, and the local Express API mounts the same handler for Vite's `/api` proxy. Configure `AI_API_KEY` and `AI_MODEL` as server-side environment variables in Vercel or the backend environment. The handler uses the OpenAI-compatible chat-completions format; optionally set `AI_API_URL` to a compatible provider's HTTPS endpoint (the default is OpenAI's chat-completions endpoint). Do not use `VITE_` variables for credentials.

For an existing compatible backend, `VITE_AI_ASSISTANT_ENDPOINT` can override `/api/assistant`; it must accept JSON `POST` requests with `message`, `history`, and `language`, and return a non-empty `reply` plus optional `suggestions`. Without configured provider credentials or when the AI service is unavailable, the assistant shows a clearly labeled local response that is not represented as AI-generated.

### Google Analytics and Search Console

#### Configure GA4

1. In Google Analytics, create an Analytics account/property, add a **Web** data stream for the deployed site, and copy its Measurement ID (`G-...`).
2. Set `VITE_GA4_MEASUREMENT_ID` to that real ID in the frontend's Vercel project settings. The root `.env.example` lists the variable for local setup; copy it to `.env.local` and fill in the ID when developing locally. This ID is public browser configuration, not a credential.
3. Redeploy after setting the Vercel variable. On first visit, a visitor must allow analytics before the Google tag is loaded. Their choice can be changed later using **Privacy settings**.
4. In GA4 Realtime, confirm page views and events. `generate_lead` is sent only after a verified enquiry succeeds; mark it as a key event in GA4 if desired. Other explicit events record WhatsApp clicks, project-demo clicks, and main CTA clicks. No form values or account details are sent. Google signals and ad personalization are disabled in the tag configuration; disable any Enhanced Measurement collection you do not need in the Web data stream settings.

Without a valid `VITE_GA4_MEASUREMENT_ID`, the tag, tracking calls, and consent UI remain inactive.

#### Verify with Search Console

1. Add the deployed site in Google Search Console. A **Domain** property verified with the DNS TXT record Google provides covers the site's subdomains and protocols. Alternatively, use a **URL-prefix** property and choose HTML tag verification.
2. For HTML verification, copy the exact meta tag supplied by Search Console into the `<head>` of `index.html`, then build and deploy. No verification token is included in this repository. For DNS verification, add Google's TXT record at the domain's DNS provider instead.
3. After the production deployment is live, open the matching verified property in Search Console and submit `https://<production-host>/sitemap.xml`. Vercel production builds generate the sitemap and its `robots.txt` directive from Vercel's `VERCEL_PROJECT_PRODUCTION_URL`.

## Deployment

Build the site with `npm run build` and publish the generated `dist/` directory to a static host. The site and project-preview links assume the app is hosted at the domain root. Hosting under a path prefix requires configuring Vite's `base` and adjusting the corresponding root-relative links.

On Vercel production builds, `sitemap.xml` and the sitemap directive in
`robots.txt` are generated from Vercel's `VERCEL_PROJECT_PRODUCTION_URL`.
Builds without a configured production host omit the generated sitemap rather
than publishing URLs for an unverified domain.

The API and Socket.IO support chat require the persistent Node.js backend and a
MongoDB connection; Socket.IO is not hosted by the static Vercel frontend
rewrites. Deploy the backend to a persistent Node.js host, set its client-origin
configuration for the frontend domain, and set `VITE_API_BASE_URL` to the
backend origin in the frontend build environment.

Audio calls use WebRTC for media and the authenticated Socket.IO connection for
signaling. The backend supplies a public STUN server by default, but STUN-only
calls can fail behind restrictive NATs or firewalls and are not guaranteed to
work across all networks. For reliable connectivity, operate a TURN service
(such as coturn) reachable by your users over the required UDP/TCP or TLS
transports, and configure the backend's `TURN_URLS` (comma-separated `turn:`
or `turns:` URLs) and `TURN_SHARED_SECRET` environment settings with the
service's shared secret. The backend generates short-lived TURN credentials;
the static shared secret is never sent to browsers. Both settings must be
configured together. Use HTTPS for deployed frontend pages because browsers
require a secure context to access the microphone. The application does not
provide or assume that its web host supplies TURN relaying.

## Developer

Designed and developed by **Pawan Yadav** for **Pawan Digital Studio**.

- WhatsApp: [+91 93342 94779](https://wa.me/919334294779)
- Instagram: [@pawan.yadav_9](https://www.instagram.com/pawan.yadav_9/)
