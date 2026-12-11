# Indian Pro Basketball — 3D Stadium Seat View & MERN Ticketing Platform

An interactive full-stack **MERN (MongoDB, Express.js, React, Node.js)** + **Three.js** sports ticketing application that solves a real fan pain point: buying arena tickets blind from flat 2D dot maps. Fans explore **8 iconic Indian indoor basketball arenas** in real-time enclosed 3D, filter by seating tier, fly smoothly into any section, preview the true eye-level sightline from an individual seat toward the hardwood court and center-hung jumbotron, and issue or manage match passes with persistent MongoDB storage.

---

## Core Features & User Workflows

1. **Enclosed 3D Indian Indoor Arena Overview**:
   - Full-scale enclosed procedural 3D stadium dome featuring a lacquered maple hardwood court with custom team center crests, pro basketball hoops with digital 24-second shot clocks, baseline LED boards, scorer's table, padded team benches, warmup ball rack, center-hung 4-sided jumbotron with score ticker collar, Upper Level & Club Suite glass safety railings, illuminated column pilasters, vaulted steel roof trusses, and **2,240 individual 3-material instanced 3D seats** across **36 sections**.
   - Camera orbit controls stay cleanly bounded inside the enclosed stadium dome.
2. **Smooth Section Zoom & In-Section Seat Hover**:
   - Clicking any section in the 3D bowl (or quick-jump tier/section buttons in the bottom dock) smoothly flies the camera into that section across four tiers: **Courtside**, **Lower Bowl**, **Club Suites**, and **Upper Level**, guided by 3D section wayfinding plaques along each fascia.
   - Seat hover highlights, subtle tactile seat elevation, and floating pricing/availability tooltips activate only inside the zoomed-in active section (`Shift+Click` quick-adds/removes seats with floating diamond beacons, while Overview keeps hover clean).
   - Bottom-anchored **Back** navigation (plus `Escape` key shortcut) returns smoothly to the arena overview or parent section.
3. **First-Person Seat POV Sightline Preview**:
   - Clicking an available seat smoothly transitions the camera to eye level above that exact seat—framing the row ahead, baskets, court markings, and live jumbotron—with 360-degree drag look-around, scroll-wheel FOV zoom, and arrow-key / button stepping across adjacent seats and rows.
4. **Match-Pass Ticket Card with 5-Minute Email OTP Verification & PDF Pass Delivery**:
   - Clicking **Book Seat** opens an editorial Warm Ivory & Matte Carbon **Official Match Pass** ticket card (`TicketBookingCard`) with live pass-holder preview, subtotal + 8% arena fee calculation in `₹`, strict email validation, and a **6-digit email OTP verification** step.
   - An HMAC-hashed 6-digit OTP is emailed over HTTPS via the **Brevo Transactional Email REST API** (compatible with Render's free tier where outbound SMTP ports are blocked; falls back to sandbox preview mode when `BREVO_API_KEY` is unconfigured) with a live **5-minute countdown timer**. If the 5-minute window expires or max attempts fail, the session locks and booking resets from the start.
   - Once verified, the server emails the same Warm Ivory & Matte Carbon **Official Match Pass** HTML + `.pdf` attachment automatically, and the confirmation screen presents **Download Ticket PDF** alongside **Back to Arena**.
   - Atomic double-booking prevention (`409 Conflict` if a seat is already reserved) and persistent booking + OTP audit storage in MongoDB.
   - **My Tickets** drawer (`BookingDrawer`) to review verified passes, download any ticket `.pdf`, jump back into booked seat POVs, or cancel reservations to release seats live.
5. **8 Iconic Indian Stadiums & 7 Indian Pro Teams**:
   - Switch between 8 fixtures across **NSCI Dome**, **Thyagaraj Stadium**, **Sree Kanteerava Indoor Stadium**, **Gachibowli Indoor Stadium**, **Jawaharlal Nehru Indoor Stadium**, **Sawai Mansingh Indoor Stadium**, **Indira Gandhi Arena**, and **Rajiv Gandhi Indoor Stadium**, featuring **Mumbai Titans**, **Chennai Heat**, **Delhi Dribblers**, **Punjab Warriors**, **Chanmari Vikings**, **Hyderabad Falcons**, and **Gujarat Stallions**—dynamically updating the 3D court, ribbons, and jumbotron.

---

## Screenshots

| Arena Overview (3D Enclosed Dome) | Section Zoom (`Section 102`) |
| --- | --- |
| ![Arena Overview](docs/screenshots/overview.png) | ![Section Zoom](docs/screenshots/section-view.png) |

| Seat POV & Match-Pass Ticket Card |
| --- |
| ![Seat POV and Ticket Booking Card](docs/screenshots/ticket-booking.png) |

---

## Technologies Used

- **MongoDB & Mongoose**: Schemas & models (`ArenaEvent`, `ArenaBooking`, `ArenaBookingOtp`) with atomic `$nin` / `$addToSet` seat locking and automatic local JSON store fallback (`server/data/arena-db.json`) when `MONGODB_URI` is omitted.
- **Express.js & Node.js + Brevo REST API**: RESTful API server (`/api/events`, `/api/events/:eventId/seats`, `/api/bookings/request-otp`, `/api/bookings/verify-otp`, `/api/bookings/:bookingId`) with HMAC-SHA256 OTP verification, 5-minute expiry enforcement, and HTTPS email + PDF pass delivery via `https://api.brevo.com/v3/smtp/email`.
- **React 19 & TypeScript**: Modular frontend components (`ArenaViewport3D`, `HudOverlay`, `TicketBookingCard`, `BookingDrawer`) with shared TypeScript contracts across client and server.
- **Three.js (WebGL)**: Multi-material `InstancedMesh` rendering for 2,240 contoured seats, `RoomEnvironment` IBL lighting, procedural `CanvasTexture` court/LED/jumbotron/shot-clock graphics, and smooth cubic-eased camera flights.
- **Tailwind CSS v4 & Motion**: Warm Ivory (`#f5f2eb`), Matte Carbon (`#12141a`), and Copper-Vermilion (`#ea580c`) editorial box-office UI with accessible dialogs and slide-over drawers.

---

## Application Architecture

```text
├── server.ts                        # Express + Vite middleware / static production server
├── server/
│   ├── config/db.ts                 # Mongoose connection manager + local JSON fallback detector
│   ├── models/
│   │   ├── Event.ts                 # Mongoose Event & bookedSeatIds schema
│   │   ├── Booking.ts               # Mongoose verified Booking & seat line-item schema
│   │   └── BookingOtp.ts            # Mongoose 5-minute OTP session hold schema
│   ├── services/
│   │   ├── emailService.ts          # Brevo HTTPS REST API email & PDF pass sender + preview fallback
│   │   ├── arenaService.ts          # Validation, OTP lifecycle, pricing, conflict checks, CRUD
│   │   └── arenaService.test.ts     # Unit tests (node:test)
│   └── routes/api.ts                # Express REST API endpoints & error handler
└── src/
    ├── types/arena.ts               # Shared TypeScript interfaces
    ├── utils/
    │   ├── arenaLayout.ts           # Deterministic 3D coordinates, 36 sections, 2,240 seats, 8 Indian venues
    │   ├── arenaLayout.test.ts      # Geometry & availability unit tests
    │   ├── proceduralTextures.ts    # Procedural hardwood court, jumbotron, LED ribbons, bump maps
    │   ├── arena3DBuilder.ts        # 3-material seats, hoops, benches, enclosed roof dome & trusses
    │   └── apiClient.ts             # Typed frontend fetch wrapper
    └── components/
        ├── ArenaViewport3D.tsx      # Three.js renderer, InstancedMesh, raycasting, bounded camera flights
        ├── HudOverlay.tsx           # Warm ivory header, in-section hover tooltip, bottom navigation dock
        ├── TicketBookingCard.tsx    # Perforated Match Pass checkout & instant confirmation modal
        └── BookingDrawer.tsx        # My Tickets slide-over drawer with POV preview & cancellation
```

---

## Setup & Installation

### Prerequisites
- **Node.js** `v20+` (tested on `v22`)
- **MongoDB** (MongoDB Atlas `mongodb+srv://...` connection string or local `mongod` on `mongodb://127.0.0.1:27017`). *If `MONGODB_URI` is not supplied, the server automatically falls back to persistent local JSON storage (`server/data/arena-db.json`) so the app runs out of the box.*

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and set your MongoDB, Brevo API, and OTP secret keys:
```bash
cp .env.example .env
# MONGODB_URI="mongodb+srv://<username>:<password>@<cluster>.mongodb.net/"
# MONGODB_DB_NAME="basketball_ticket_booking"
# BREVO_API_KEY="xkeysib-..."
# SMTP_FROM="Halden Arena <verified-sender@yourdomain.com>"
# OTP_SECRET="random-secret-key"
```

> **Render Free Tier Note**: Email delivery uses Brevo's HTTPS REST API (`https://api.brevo.com/v3/smtp/email`) over port `443` via native `fetch`, avoiding Render's blocked outbound SMTP ports (`25`, `465`, `587`). Make sure `SMTP_FROM` matches a verified sender in your Brevo account.

### 3. Run the Application
**Development mode (Express API + Vite middleware on port 3000):**
```bash
npm run dev
```

**Production build & start:**
```bash
npm run build
NODE_ENV=production npm start
```

Open `http://localhost:3000` in your browser.

---

## Testing & Known Limitations

### Running Tests
```bash
# Run deterministic layout & backend validation unit tests
npx tsx --test src/utils/arenaLayout.test.ts server/services/arenaService.test.ts

# TypeScript check & production bundle verification
npm run lint
npm run build
```

### Known Limitations
- **Payment Simulation**: Checkout validates attendee details and confirms reservations in MongoDB without integrating a live payment gateway.
- **Single-Node Concurrency in Fallback Mode**: When running in local JSON fallback mode without MongoDB, file writes are single-process; configuring `MONGODB_URI` enables atomic multi-client concurrency control via MongoDB conditional updates (`$nin`).
- **Software WebGL**: Devices without hardware GPU acceleration automatically switch to reduced pixel ratio, standard shaders, and immediate camera arrival to maintain responsive interaction.

---

## AI Development Experience (Code0 VS Code Extension)

During development, the **Code0 VS Code Extension** (`frigga.code0`) was used across four core engineering tasks:

1. **Super-Ellipse Bowl Geometry & Enclosed Dome Architecture (`src/utils/arenaLayout.ts`, `src/utils/arena3DBuilder.ts`)**:
   - *How Code0 helped*: Assisted in formulating the super-ellipse stadium perimeter curves (`n = 2.6`), splitting baseline courtside wings cleanly around the hoop stanchions, and lofting the vaulted stadium roof dome and trusses.
   - *Independent verification*: Executed unit tests (`arenaLayout.test.ts`) verifying all 2,240 seat coordinates, unique IDs, and elevated `povEye` clearances, and visually inspected overview, section, and seat POV frames in headless Chromium.
   - *Outcome*: Full 360-degree enclosed indoor arena with clear sightlines and unobstructed framing across all 36 sections.

2. **Multi-Material InstancedMesh Seat Rendering & Bounded Raycasting (`src/components/ArenaViewport3D.tsx`)**:
   - *How Code0 helped*: Helped consolidate 2,240 3-material seats (contoured upholstery, anodized steel frame, satin aluminum trim) into two `THREE.InstancedMesh` draw calls, bound `OrbitControls` inside the dome, and restrict hover tooltips strictly to seats inside the active section.
   - *Independent verification*: Verified console cleanliness, zero hover leakage from overview or adjacent sections, and smooth camera transitions in browser tests.
   - *Outcome*: Fast 2-draw-call seat rendering with clean camera ergonomics and responsive section/seat picking.

3. **Express + Mongoose Atomic Seat Reservation API (`server/services/arenaService.ts`, `server/routes/api.ts`)**:
   - *How Code0 helped*: Assisted in structuring Mongoose schemas (`EventModel`, `BookingModel`), atomic conflict checks (`$nin` / `409 Conflict`), and structured validation error responses.
   - *Independent verification*: Executed `arenaService.test.ts` against `validateBookingInput` and `calculateOrderTotals`, and tested `POST /api/bookings` and `DELETE /api/bookings/:id` workflows end-to-end against live UI state.
   - *Outcome*: Reliable double-booking protection, instant seat release on cancellation, and seamless fallback persistence when running without `MONGODB_URI`.

4. **Match-Pass Booking Card & Unified Box-Office HUD (`src/components/TicketBookingCard.tsx`, `src/components/HudOverlay.tsx`, `src/components/BookingDrawer.tsx`)**:
   - *How Code0 helped*: Helped design the perforated Match-Pass checkout card, Warm Ivory & Matte Carbon HUD bars, bottom-anchored back navigation, and slide-over ticket management drawer.
   - *Independent verification*: Inspected DOM accessibility snapshots and verified form validation, booking persistence, stadium switching across all 8 Indian venues, and pass cancellation in the browser.
   - *Outcome*: Cohesive editorial ticketing experience paired with full end-to-end MERN reservation management.
