## Voya — Travel Planning & Booking Platform

Full-stack NestJS 12 + MongoDB Atlas backend (`src/`) and Next.js 16 + Tailwind CSS v4 frontend (`frontend/`).

### Environment Setup
1. Copy root `.env.example` to `.env` (set `MONGO_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `PORT=3001`, `FRONTEND_URL=http://localhost:3000`, and `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET` for Stripe test mode).
2. Copy `frontend/.env.example` to `frontend/.env.local` (set `BACKEND_URL=http://localhost:3001` and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`).
3. Keep `ALLOW_DIAGNOSTIC_GUEST_BOOKING=false` outside local diagnostics (`NODE_ENV=production` requires HTTPS for secure auth cookies).

### Running Locally
```bash
# Install workspace dependencies
pnpm install
pnpm --dir frontend install

# Backend API & Swagger (http://localhost:3001/api)
pnpm run start:dev

# Frontend App (http://localhost:3000)
pnpm --dir frontend run dev
```

### Evaluation data

Use a dedicated replica set with transactions enabled and Node 22.13 or later.
The API and evaluation scripts read `MONGO_URI` first, then `MONGODB_URI`.
Use only one value. Run these commands from the repository root with Stripe
test keys configured. The default date is today in Cairo. To use another
date, append the same `--date=YYYY-MM-DD` to each command.

```bash
node scripts/seed-eval-flights.mjs --require-stripe
node scripts/seed-eval-hotels.mjs --require-stripe
node scripts/seed-eval-itineraries.mjs
node scripts/seed-eval-journal-admin.mjs
```

The first two commands create Stripe test payments. Running without a valid
key and without the flag produces offline fixtures only. For the demo, use a
fresh database, leave HB2 intact, cancel HB4 as U2 and check the EGP 450 refund
against the test dashboard. Re-running the hotel seed preserves cancelled stays.
Never run reset commands against shared data.

### Verification Commands
```bash
# Backend tests, lint, and build
pnpm test
pnpm run lint
pnpm run build

# Frontend typecheck, lint, and production build
pnpm --dir frontend exec tsc --noEmit
pnpm --dir frontend run lint
pnpm --dir frontend run build
```

---

<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ pnpm install
```

## Compile and run the project

```bash
# development
$ pnpm run start

# watch mode
$ pnpm run start:dev

# production mode
$ pnpm run start:prod
```

## Run tests

```bash
# unit tests
$ pnpm run test

# e2e tests
$ pnpm run test:e2e

# test coverage
$ pnpm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ pnpm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observer](https://observer.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).

### Travel Journal (Part 5)

Open `/journal` to search published stories by title, tag, or author.
Click a story to read it, or click an author’s name to view their profile.
Signed-in travelers can write a story at `/journal/new` and manage drafts
and published stories at `/journal/my-posts`. Each story supports up to
five JPG or PNG photos, up to 5 MB each. Signed-in travelers can also
like stories, attach an itinerary, and add, edit, or delete their own comments.

---

## Live Production Deployment

- **Frontend (Vercel):** `https://voya-travel-pi.vercel.app`
- **Backend API & Swagger Docs (Railway):** `https://api-production-8283b0ea.up.railway.app/api`
- **Database:** MongoDB Atlas (shared team cluster)

### Deployment Environment Variables

See `.env.example` for the full list (never commit `.env` or secrets):
- Backend (Railway): `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `FRONTEND_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `MAILTRAP_API_TOKEN`, `MAILTRAP_INBOX_ID`.
- Frontend (Vercel): `BACKEND_URL`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`.

---

## Implemented Bonus Features

- **Email Delivery (`GEN-01-B`):** SMTP (`nodemailer` with Ethereal dev fallback) and Mailtrap Sandbox HTTPS API mirroring in-app notifications and moderator invitations.
- **Email Verification (`ACC-02`):** Single-use SHA-256 verification links (`/verify-email`) with booking gate (`403`) until verified.
- **Password Recovery (`ACC-07`):** Non-enumerating forgot-password flow (`/forgot-password` -> `/reset-password`, 30-minute single-use links).
- **Flight Seat Selection (`FLT-28`):** Cabin seat maps (`GET /api/flights/:id/seat-map`), atomic seat claiming (`PATCH /api/flight-bookings/:id/seat`), interactive cabin cutaway, and E-Ticket/PDF seat badges.
- **Change Confirmed Flight (`FLT-27`):** Same-airline/route/cabin flight changes with Stripe fare-difference checkout or multi-payment partial refund (`GET/PATCH/DELETE /api/flight-bookings/:id/change-flight`).
- **Hotel Moderator Review Replies (`HTL-26`):** `POST/PATCH/DELETE /api/reviews/:id/reply`, public hotel response display, and Hospitality Studio Reviews tab.
- **Linked Bookings in Itineraries (`ITN-27`):** Link confirmed flight & hotel bookings to itinerary days feeding live FX-converted budgets.
- **Itinerary PDF Export (`ITN-28`):** Server-side Unicode PDF export (`GET /api/itineraries/:id/pdf`) + print controls.
- **Attach Itinerary to Blog Post (`BLG-13`):** `PATCH /api/posts/:id/itinerary` and embedded itinerary cards on story pages.
- **Admin Analytics Dashboard (`BON-01`):** Cash-basis EGP provider bookings & revenue analytics (`GET /api/admin/analytics`) with charts and paginated tables at `/admin`.
- **Favourites List (`BON-02`):** Save active hotels and public itineraries (`POST/DELETE/GET /api/favourites`) and manage them at `/favourites`.
- **Cloud Deployment:** Full-stack production deployment on Vercel + Railway + MongoDB Atlas.
