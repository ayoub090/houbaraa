# Houbara Sanctuary ERP & LIMS — Directory Tree (Air-Gapped Next.js App Router)

> Offline-first. No CDNs, no external fonts, no cloud auth. Postgres + Prisma.
> Fonts (JetBrains Mono) are **bundled locally** under `src/assets/fonts/`.

```
houbara/
├─ prisma/
│  ├─ schema.prisma                 # ✅ Phase 1 — full data model
│  ├─ seed.ts                       # blocks A1/B2…, 300F+100M cages, demo users
│  └─ migrations/                   # generated, committed (air-gapped deploys)
│
├─ scripts/
│  ├─ import-chart2024.ts           # parse CHART2024.xlsx cage×date matrix → events
│  └─ import-incub2024.ts           # parse INCUB 2024.xlsx DATA sheet → Egg/Chick rows
│
├─ src/
│  ├─ app/                          # Next.js App Router
│  │  ├─ layout.tsx                 # <html dir> swap (RTL), local font, theme
│  │  ├─ globals.css                # Obsidian HUD tokens, zero-radius, mono
│  │  ├─ page.tsx                   # redirect → /saisie
│  │  │
│  │  ├─ (auth)/
│  │  │  └─ login/page.tsx          # local username + argon2id, JWT cookie
│  │  │
│  │  ├─ saisie/                    # 1) Saisie HUD — operative landing console
│  │  │  ├─ page.tsx                #    fast keyboard entry + live alert feed
│  │  │  └─ _components/
│  │  │     ├─ QuickEntryBar.tsx
│  │  │     └─ LiveAlertFeed.tsx    #    Day-10 / weight / J20 counts
│  │  │
│  │  ├─ chart/                     # 2) Interactive Breeding Chart (CHART2024)
│  │  │  ├─ page.tsx                #    block selector
│  │  │  └─ [blockId]/
│  │  │     ├─ page.tsx             #    scroll grid of cage badges
│  │  │     └─ _components/
│  │  │        ├─ CageGrid.tsx      #    sharp indicator squares
│  │  │        ├─ CageModal.tsx     #    dense readiness/INS/EGG modal
│  │  │        └─ CompatibleMales.tsx  # inbreeding-filtered male picker
│  │  │
│  │  ├─ incubation/                # 3) Incubation Ledger (INCUB2024 matrix)
│  │  │  ├─ page.tsx                #    dense table, inline D10/D20 edit
│  │  │  └─ _components/
│  │  │     ├─ LedgerTable.tsx
│  │  │     └─ WeightLossBadge.tsx  #    Dry/Humid/Optimal live badge
│  │  │
│  │  ├─ lineage/                   # 4) Lineage search & Pedigree tree
│  │  │  ├─ page.tsx                #    ring-ID search
│  │  │  └─ _components/
│  │  │     └─ PedigreeTree.tsx     #    recursive ancestry + F coefficient
│  │  │
│  │  └─ api/                       # Route handlers (server-only)
│  │     ├─ auth/[...]/route.ts     #    login / logout / session
│  │     ├─ readiness/route.ts
│  │     ├─ ejaculate/route.ts      #    runs Lake 7.1 dilution on write
│  │     ├─ insemination/route.ts   #    runs LMP on write
│  │     ├─ egg/route.ts            #    weight-loss diagnostics on update
│  │     ├─ alerts/route.ts         #    aggregated HUD feed counts
│  │     └─ lineage/[ringId]/route.ts
│  │
│  ├─ lib/
│  │  ├─ biology/
│  │  │  ├─ calculations.ts         # ✅ Phase 1 — dilution / weight / LMP
│  │  │  └─ pedigree.ts             #    recursive inbreeding coefficient F
│  │  ├─ db/
│  │  │  └─ prisma.ts               #    singleton PrismaClient
│  │  ├─ auth/
│  │  │  ├─ session.ts              #    stateless JWT cookie, Postgres-backed
│  │  │  └─ password.ts             #    argon2id hash/verify
│  │  ├─ codes/
│  │  │  ├─ egg-code.ts             #    "E2024-042" from laying_date + cage
│  │  │  └─ cage-code.ts            #    "A1F001" parse/build
│  │  └─ alerts/
│  │     └─ feed.ts                 #    Day-10 / weight / J20 selectors
│  │
│  ├─ i18n/
│  │  ├─ config.ts                  #    locales: en, ar · dir map
│  │  ├─ I18nProvider.tsx           #    hot-swap from header, no reload
│  │  ├─ en.json                    #    scientific / management nomenclature
│  │  └─ ar.json                    #    operational / keeper nomenclature (RTL)
│  │
│  ├─ components/
│  │  ├─ Badge.tsx                  #    grey/green/amber/blue/red sharp square
│  │  ├─ HudPanel.tsx               #    bordered dense panel
│  │  ├─ DataTable.tsx              #    monospace scan-table
│  │  └─ LangSwitch.tsx             #    EN ⇄ AR header toggle
│  │
│  ├─ assets/
│  │  └─ fonts/                     #    JetBrains Mono .woff2 (bundled, local)
│  │
│  └─ middleware.ts                 #    auth gate, locale/dir negotiation
│
├─ public/                         #    no external assets
├─ tests/
│  └─ biology/calculations.test.ts  #    dilution / weight / LMP unit tests
├─ .env                            #    DATABASE_URL, AUTH_SECRET (local only)
├─ docker-compose.yml              #    local Postgres for the LAN node
├─ next.config.mjs                 #    output: 'standalone', no remote images
├─ tailwind.config.ts             #    Obsidian palette, radius cap 4px, mono
├─ tsconfig.json
└─ package.json
```

## Color/badge token contract (HUD)

| Token  | Meaning                              | Where                          |
|--------|--------------------------------------|--------------------------------|
| GREY   | Unassigned / Inactive                | empty cage, INACTIVE bird      |
| GREEN  | Healthy / Active                     | ACTIVE bird, OPTIMAL weight    |
| AMBER  | Vet care / Warning deviation         | VET_CARE, out-of-band weight   |
| BLUE   | Receptive / Insemination active      | GRADE_2, INS event             |
| RED    | Contaminated / Dead                  | contaminated semen, DEAD bird  |

## Source-sheet → model mapping

| Sheet cell token | Model written                         |
|------------------|---------------------------------------|
| `LOOKED`         | `FemaleReadinessLog` (grade from note)|
| `FINS` / `INS`   | `InseminationEvent`                   |
| `W` / `w`        | readiness recheck (WAIT)              |
| `FEGG` / `EGG`   | `Egg` row                             |
| INCUB `DATA` row | `Egg` (+ `ChickRearingLog` on hatch)  |
| INCUB `I` / `F`  | `candlingStatus` INFERTILE / FERTILE  |
