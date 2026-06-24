# HOUBARA SANCTUARY ERP — ROLE WALKTHROUGH & TEST GUIDE

> A scripted "one normal day" for **every role**, using the demo dataset.
> Each step says *what to click*, *what to type*, and *what you should see*.

---

## 0 · SETUP (once)

```bash
# Postgres must be running on :5433, then load the demo data:
npx tsx scripts/seed-demo.ts
# App (dev):
npm run dev          # → http://localhost:3000
```

**Accounts** (all share the dev passphrase `houbara-dev-2024`):

| Username | Role | Sees |
|---|---|---|
| `admin` | ADMIN | Everything |
| `breeding` | BREEDING | Saisie · Breeding · Lineage |
| `incubation` | INCUBATION | Saisie · Incubation · Lineage |
| `vet` | VET | Saisie · Breeding · Incubation · Lineage |

**Demo data lives in Block `B1`.** Key fixtures:

| Fixture | Where | Purpose |
|---|---|---|
| `DM-F1` (cage **B1F001**, blue) | Breeding B1 | Receptive female (GRADE_2) |
| `DM-DX` (B1F003, red) | Breeding B1 | DEAD bird colour |
| `DM-VX` (B1F004, amber) | Breeding B1 | VET_CARE colour |
| `DM-CIN` | Lineage | Inbred chick, F = 25% |
| `E2099-901` | Incubation | Egg awaiting Day-10 weight |
| `E2099-902` | Incubation | Egg awaiting Day-20 weight (J20) |

> Re-run `npx tsx scripts/seed-demo.ts` anytime to **reset** the demo eggs/female
> to their pristine state between test passes.

---

## 1 · LOGIN (all roles)

1. Open **http://localhost:3000** → you're redirected to `/login`.
2. Top-right: toggle **EN / AR**. On **AR** the whole panel flips to **RTL** and
   text renders in Noto Naskh Arabic. Switch back to **EN**.
3. Enter a username + `houbara-dev-2024` → **AUTHENTICATE**.
4. You land on the **Saisie** console. The top nav shows only the links your
   role may use, your name, and a colour-coded **role tag**.

✅ *Expected:* wrong password → red "Invalid operator ID or passphrase" with a
~0.6s delay (anti-enumeration). Correct → dashboard.

---

## 2 · BREEDING OPERATOR — "morning cage round"

**Login as `breeding`.** Nav shows SAISIE · BREEDING CHART · LINEAGE.

### 2.1 Read the alert feed (Saisie)
- On landing, the **LIVE ALERT FEED** shows three columns:
  - **DAY-10 TRANSFERS DUE** → `E2099-901` (age ~12d).
  - **J20 HATCHING WINDOW** → `E2099-902` (age ~22d).
- Type `DM-F1` in **QUICK ENTRY** → the tag flips to **BIRD**; type `E2099-901`
  → flips to **EGG**. Press Enter to log it to the scratch list. (Press `/`
  anywhere to jump back to the input.)

### 2.2 Open the Breeding Chart
- Click **BREEDING CHART** → defaults to a block. Click **B1** in the selector.
- The grid renders 300 female + 100 male sharp squares. Spot the colours:
  - **B1F001** = **blue** (receptive `DM-F1`)
  - **B1F003** = **red** (dead `DM-DX`), **B1F004** = **amber** (`DM-VX`)
  - occupied males **B1M001–M005** = green; everything else grey (empty).

### 2.3 Record readiness + score compatible males
1. Click **B1F001** → the dense modal opens on the **INFO** tab (ring `DM-F1`,
   status, age, rearing = IMPRINTED_KEEPER, own F).
2. Click the **READINESS** tab → click **G2 · RECEPTIVE**.
3. The **COMPATIBLE MALES** panel loads, sorted by inbreeding F %:
   | Ring | F% | Badge |
   |---|---|---|
   | DM-SB / DM-M2 | 0% | **OK** (green) |
   | **DM-M4** | 6.25% | **CAUTION** (amber) |
   | DM-M3 / DM-GP1 / DM-SC | 12.5% | **BLOCK** (red) |
   | DM-M1 / DM-SA | 25% | **BLOCK** (red) |
   *(DM-M1 = full sib, DM-SA = her father — correctly blocked.)*
4. Type a note, click **RECORD READINESS** → green "Readiness recorded".

### 2.4 Log a laying event
1. Same modal → **EGG** tab → **LOG LAYING EVENT (EGG)**.
2. ✅ Green notice with the new auto-generated code `E2026-…`. If `DM-F1` had ≥2
   inseminations in 48 h it would append "MULTIPLE PATERNITY RISK".
3. The egg appears in the modal's egg list and now flows into the Incubation
   ledger (see §3).

### 2.5 Trigger a vet referral
- READINESS tab → **⚠ TRIGGER VET REFERRAL** → bird flips to **VET_CARE**; the
  cage square turns **amber** after the grid refreshes.

✅ *RBAC check:* manually visit `http://localhost:3000/dashboard/incubation` →
you're bounced to the stark **ACCESS DENIED · 403** panel.

---

## 3 · INCUBATION TECHNICIAN — "weighing station"

**Login as `incubation`.** Nav shows SAISIE · INCUBATION LEDGER · LINEAGE.

### 3.1 Open the ledger
- Click **INCUBATION LEDGER** → dense table of every active egg
  (your demo eggs + the 1,869 imported ones). Columns: Egg Code · Assumed Sire ·
  Laid · Status · Initial/D10/D20 weights + live loss badges.

### 3.2 Day-10 weight entry (watch the live badge)
Find **E2099-901** (Initial = 100). In the **D10 g** input:
- Type `96` → loss **4%** → input border + badge turn **AMBER → DRY** (under-loss
  ⇒ move to dry area).
- Change to `90` → loss **10%** → **BLUE → HUMID** (over-loss ⇒ humid area).
- Change to `93` → loss **7%** → **GREEN → OPTIMAL**.
- Press **Enter** (or click **SAVE**). Button shows **OK**; the **Status**
  column updates to `HUMID_AREA_TRANSFER` / `DRY_AREA_TRANSFER` / back to
  `INCUBATING` according to the value you saved.

### 3.3 Day-20 weight entry (vet isolation)
Find **E2099-902** (Initial = 100, D10 = 92 already). In **D20 g**:
- Type `86` → cumulative loss **14%** → **GREEN OPTIMAL** (inside 12–16%).
- Type `80` → loss **20%** → **RED · VET ISO** (outside band → veterinary
  isolation flag). Save → audit event `egg.diagnostic.vet_isolation` is written.

> The badge you see *while typing* is computed by the exact same code the server
> persists — no surprises on save.

✅ *RBAC check:* visit `/dashboard/breeding` → **403** panel.

---

## 4 · VETERINARIAN — "rounds across both wings"

**Login as `vet`.** Nav shows all four areas (VET has cross-cutting access).

1. **Breeding B1** → open **B1F004** (`DM-VX`, amber): review the bird's status
   and readiness history on the INFO tab.
2. Open **B1F001** → READINESS → if a female is stuck you'd see the auto vet
   referral; you can also **RECORD READINESS** as G0 three times to watch the
   3rd consecutive G0 auto-fire **VET REFERRAL TRIGGERED**.
3. **Incubation** → locate any **RED · VET ISO** egg from §3.3 and confirm the
   status; these are your isolation candidates.
4. Both wings are editable for VET — useful for a vet doing direct corrections.

---

## 5 · ADMIN — "oversight"

**Login as `admin`.** Full nav.

1. Walk every area above (admin can do all breeding + incubation actions).
2. **Lineage** → see §6.
3. Admin is the only role that would manage users (user CRUD UI is a future
   page; the role + route policy are already enforced by middleware).

---

## 6 · LINEAGE & PEDIGREE (admin / breeding / incubation / vet)

1. Click **LINEAGE**.
2. Search the inbred chick: type `DM-CIN` → **TRACE**.
3. ✅ Tree renders:
   - **PROBAND** `DM-CIN` with **F = 25%** (parents are full sibs).
   - **SIRE** `DM-M1` (blue accent ♂), **DAM** `DM-F1` (rose accent ♀).
   - Grandparents `DM-SA` / `DM-DA` appear on **both** sides (the shared
     ancestry that produces the 25%).
   - Status squares colour each node (active = green, dead = red, etc.).
4. Search a real imported bird: `34008` → its tree shows the bird with **unknown
   ancestors** (CHART import has no parent linkage) and **F = 0%**.

---

## 7 · LANGUAGE / RTL (any role)

- In the top nav, click **AR**. The page re-renders **right-to-left**, labels
  switch to Arabic (keeper nomenclature), and quantitative columns stay in
  monospace tabular numerals for scanning. Click **EN** to return.

---

## 8 · QUICK RBAC MATRIX (what to expect)

| Visit ↓ / Role → | ADMIN | BREEDING | INCUBATION | VET |
|---|:---:|:---:|:---:|:---:|
| `/dashboard/saisie` | ✅ | ✅ | ✅ | ✅ |
| `/dashboard/breeding` | ✅ | ✅ | **403** | ✅ |
| `/dashboard/incubation` | ✅ | **403** | ✅ | ✅ |
| `/dashboard/lineage` | ✅ | ✅ | ✅ | ✅ |

---

## RESET BETWEEN TEST PASSES

```bash
npx tsx scripts/seed-demo.ts     # restores DM-F1 receptivity + pristine demo eggs
```

To wipe everything and start fully fresh:

```bash
npx prisma migrate reset --force   # drops + re-migrates (DEV cluster only!)
npx tsx prisma/seed.ts             # users + canonical blocks/cages
npx tsx scripts/seed-demo.ts       # demo walkthrough fixtures
```
