# 🗺️ Legacy Land Mapper v2.0

[![CI](https://github.com/Sacasa01/legacy-land-mapper/actions/workflows/ci.yml/badge.svg)](https://github.com/Sacasa01/legacy-land-mapper/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](./LICENSE)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org/)
[![TypeScript Strict](https://img.shields.io/badge/TypeScript-5%20Strict-3178C6)](https://www.typescriptlang.org/)

**Local-First Progressive Web App (PWA)** connected to the official **Spanish Cadastre (INSPIRE WFS / OVC)** and **IGN PNOA aerial imagery**, built so rural landowners — including older family members on iPhone, iPad, Android, or Desktop — can map, measure, classify, and share their land parcels with **zero cloud database and 100% on-device privacy**.

---

## ✨ Key Features

- **100% Local-First Privacy (`IndexedDB` + `AES-256-GCM`)**: Zero user accounts, zero cloud storage. Parcels, notes, and compressed WebP field photos stay strictly inside the user's device. Share portfolios safely with family over WhatsApp or AirDrop via password-encrypted `.landmap` backups (`PBKDF2-SHA256` 210,000 iterations + `AES-256-GCM`).
- **Installable PWA on iOS & Android**: Works natively over HTTPS in Safari (**Share → Add to Home Screen**), solving iOS local `.html` JavaScript restrictions.
- **Official Spanish Geospatial Layers (HTTPS)**:
  - **PNOA Aerial Satellite** (IGN España WMTS) — high-resolution orthophotography to distinguish trees, boundaries, and stone walls.
  - **Cadastral Parcel Overlay** (D.G. del Catastro WMS) — official parcel lines with live opacity slider.
  - **IGN Topographic Base** (IGN España WMTS) — rural tracks and terrain context.
- **3 Effortless Ways to Add Parcels**:
  1. **Tap directly on the map**: Tap any plot on the satellite map to reverse-geocode its cadastral reference (`OVC RCCOOR`) and load its official polygon (`INSPIRE WFS GetParcel`) in real time.
  2. **Scan IBI Receipt / Deed with Document AI**: Upload a photo or PDF to `/api/extract-references` (Gemini 2.5 Flash Structured Output + deterministic regex validation; works in Regex fallback mode without an API key, never stores files).
  3. **Legacy Excel / CSV Bulk Import**: Backward-compatible importer for `.xlsx` / `.csv` spreadsheets (`referencia`, `nombre`, `tipo`, `notas`) with controlled concurrency, live progress bar, and failure report.
- **Rural Measurement Units**: Instant global switcher between **hectares (`ha`)**, **Galician ferrados** (with municipal presets `436 m²`, `500 m²`, `528 m²`, `629 m²` or custom `m²`), and **square meters (`m²`)**.
- **Accessible Field UX**: High-contrast crop badges, floating polygon labels on zoom, large `≥ 48px` touch targets, **"My GPS Location"** tracker for walking boundaries in the field, and direct links to the official Sede del Catastro.

---

## 🏗️ Architecture

```mermaid
flowchart LR
    subgraph Browser["Client Device (PWA · Local-First)"]
        UI["Presentation Layer\nMapLibre GL JS + Responsive Drawer"]
        Domain["Pure Domain Layer\nArea Converter · Cadastral Validator"]
        DB[("IndexedDB\nDexie.js")]
        Crypto["Web Crypto API\nAES-256-GCM (.landmap)"]
        UI --> Domain
        UI --> DB
        UI --> Crypto
    end

    subgraph Edge["Next.js 15 Route Handlers (Stateless HTTPS Proxy)"]
        ParcelAPI["GET /api/cadastre/parcel"]
        CoordsAPI["GET /api/cadastre/by-coords"]
        DocAI["POST /api/extract-references"]
    end

    subgraph External["Official Spanish Services & Optional AI"]
        WFS["Catastro INSPIRE WFS\n(HTTPS GML 3.2)"]
        OVC["Catastro OVC\n(RCCOOR / DNPRC)"]
        IGN["IGN España WMTS\n(PNOA + Topo)"]
        Gemini["Gemini 2.5 Flash\n(Optional Structured Output)"]
    end

    UI -->|Tiles HTTPS| IGN
    UI --> ParcelAPI --> WFS
    ParcelAPI --> OVC
    UI --> CoordsAPI --> OVC
    CoordsAPI --> WFS
    UI --> DocAI -.->|Optional GEMINI_API_KEY| Gemini
```

### Clean Layer Separation

```text
src/
├── domain/           # Pure business rules (0 React dependencies): types, ferrados, validators
├── infrastructure/   # External adapters: Dexie IndexedDB, Catastro INSPIRE WFS, AES-GCM, SheetJS
├── presentation/     # Accessible React UI: MapLibre PNOA canvas, crop badges, responsive drawer
└── app/              # Next.js 15 App Router pages & stateless HTTPS API routes
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** `22+`
- **pnpm** `11+`

### Local Development

```bash
git clone https://github.com/Sacasa01/legacy-land-mapper.git
cd legacy-land-mapper
pnpm install
cp .env.example .env.local # Optional: add GEMINI_API_KEY for photo receipt OCR
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

### Verification Commands

```bash
pnpm lint       # ESLint (strict TypeScript, zero any)
pnpm typecheck  # tsc --noEmit
pnpm test       # Vitest unit tests (units, XML parser, Excel IO, AES-256-GCM)
pnpm build      # Production Next.js build
```

---

## 🌐 Deployment

Deploy directly to **Vercel** (zero database setup required):

1. Import `Sacasa01/legacy-land-mapper` in Vercel.
2. *(Optional)* Add `GEMINI_API_KEY` in Environment Variables to enable photo-based IBI receipt scanning.
3. Deploy — HTTPS + PWA manifest work out of the box on iPhone, iPad, Android, and Desktop.

---

## 📜 Version History

- **`v2.1.0`**: Senior-friendly mobile-first UX redesign: GPU-clustered map layers with dynamic unit-aware bubbles (zero DOM label overlaps), Pole-of-Inaccessibility interior anchoring for narrow rural strips, 28px touch tolerance & disambiguation picker, largest-first default sorting, SVG parcel silhouettes, 1-tap GPS directions, frosted-glass panels with WCAG AAA sunlight contrast, and 8-second Undo toast on deletion.
- **`v2.0.0`**: Full rewrite to Local-First Next.js 15 PWA with MapLibre GL JS, HTTPS Catastro INSPIRE WFS + OVC reverse coordinates, IndexedDB, AES-256-GCM encrypted family backups, Galician ferrados, and optional Document AI extraction.
- **`v1.0-legacy-script`** *(archived git tag)*: Original Python + Pandas + Folium static HTML generator.

---

## 📄 License

MIT © [Santiago Castro Salt](https://github.com/Sacasa01)
