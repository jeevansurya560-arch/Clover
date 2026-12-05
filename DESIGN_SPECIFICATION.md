# RoomSync (Clover) — Architectural Editorial Brutalism Design Specification

## 1. Workflow & Discovery Note
- Inspected workspace and installed skills (`frontend-design`, `animate`, `unslop`, `ponytail`, `ux-design-principles`).
- Custom slash workflows (`/REA`, `/Agent-reach`, `/SD`, `/DESIGN`, `/DEV`, `/JUDGE`, `/DESTROY`, `/HUMANIZE`) are not installed as separate commands; only `/browser` (`browser` subagent) is active for live visual QA.
- Inspected all **7** reference assets present in `design/references/`:
  - `01-brutalist-visual-language.jpg`
  - `02-bento-dashboard.jpg`
  - `03-architectural-editorial.jpg`
  - `04-editorial-data-layout.jpg`
  - `05-financial-tables.jpg`
  - `06-halftone-texture.jpg`
  - `07-paper-texture.jpg`
  - *(Note: `08` is not present in `design/references/`; motion guidelines are synthesized from Section 6 requirements and the `animate` skill standards.)*

---

## 2. Reference Image Analysis & RoomSync Adaptation

| Ref | Visual Analysis (Composition, Type, Color, Grid, Surface, Interaction) | Adaptation to RoomSync |
|---|---|---|
| **01 — Brutalist Visual Language** | High-contrast ultramarine field framed by hairline dark rules, top meta-bar (`01 X 03` index), oversized overlapping display heading, vertical/rotated typographic stamp, bold circular vermilion CTA button, crisp cell dividers. | Adopt hairline dark frames (`2px solid #28201C`), index markers (`01 / DASHBOARD`, `02 / EXPENSES`), monumental Space Grotesk page mastheads, and solid Terracotta (`#D65B3E`) focal CTAs. |
| **02 — Bento Dashboard Composition** | Asymmetric multi-proportion bento grid on warm paper canvas (`2px` borders, `0–4px` sharp corners, crisp `4px 4px 0` hard offset shadows), bold colored header strip (`MAIN BALANCE`), asymmetric module mix (tall 2-row hero + stacked KPI tiles + area trend + quote/goal module + gauge + crisp vertical feed + dark action bar footer). | Drive Dashboard and module grids with unequal bento spans (`col-span-5`, `col-span-7`, `col-span-4`, `col-span-8`), crisp hard offset shadows (`4px 4px 0 #28201C`), colored module header strips, and solid `#28201C` footer action bars. |
| **03 — Architectural Editorial Layouts** | Crisp planar paper sheet anchored with generous asymmetric margins, micro uppercase section kicker (`ABOUT` / `LEDGER`), wide crisp geometric display lead paired with structured two-column body copy and subtle `↗` action links. | Apply to Auth hero panel, Household Onboarding sheet, and Settings/Dashboard editorial lead blocks with crisp margins and structured two-column guidance. |
| **04 — Editorial Numerical Presentation** | Warm Sand (`#E8D8BC`) framed summary band with top rule + tiny mark + condensed title + right index numeral (`09`); four monumental tabular figures separated by full-height `1px` vertical dividers and concise captions. | Implement `<EditorialMetricBand>` across Dashboard, Settlements, Bills, and Analytics using `IBM Plex Mono` `tabular-nums`, vertical hairline dividers, and section index markers. |
| **05 — Financial Table Presentation** | Pure white surface with dotted grid mark, large editorial heading + subtitle, compact uppercase sortable headers (`↑`), monospaced ID pill badges, right-aligned tabular figures with directional variance arrows, and subtle full-row semantic tint with thick `3px` left status bar (`-` Terracotta / `+` Ultramarine). Zero texture behind data rows. | Build `<FinancialTable>` on pure `#FFFFFF` / `#FAF7F0` paper surface with zero noise behind cells, mono pill IDs, sortable column headers, `3px` left variance bars, and tabular numeric alignment. |
| **06 — Halftone & Printed Graphic Texture** | Ultramarine field intersected by bold Terracotta geometric circle/triangle shapes and organic halftone dot-matrix rasters (pale blue & cream dots). | Build lightweight inline SVG/CSS halftone pattern overlays (`bg-halftone-ultramarine`, `bg-halftone-terracotta`, `bg-halftone-corner`) strictly on hero accent strips, sidebar header/banners, and empty-state/modal graphics—never behind tables or dense numbers. |
| **07 — Paper Grain & Surface Texture** | Subtle fibrous off-white paper grain with delicate print texture. | Apply subtle SVG noise + warm paper gradient (`#FAF7F0` + `#E8D8BC` tint) on the outer canvas (`bg-editorial-canvas`) at 3–4% opacity while keeping financial cards and ledger tables crisp and unobstructed. |

---

## 3. Design System Tokens

### Palette (`@theme` / `:root` CSS Variables)
- `--rs-terracotta: #D65B3E` (Primary focal CTA, owed/negative variance, urgent overdue highlights)
- `--rs-ultramarine: #2446C8` (Active navigation, positive/receivable indicators, structural authority)
- `--rs-sand: #E8D8BC` (Editorial summary bands, secondary surface panels, drawer rails)
- `--rs-paper: #FAF7F0` (Primary canvas & card surface)
- `--rs-white: #FFFFFF` (Pure clean ledger & financial table rows)
- `--rs-ink: #28201C` (Dark Brown — primary text, `2px` borders, `4px 4px 0` hard offset shadows)
- `--rs-pale-blue: #A9D5E8` (Polls, chart series, informational accents, subtle halftone dots)
- `--rs-muted-terracotta: #F0C5B7` (Soft debit/negative row wash, alert surface)
- `--rs-muted-blue: #D9E2FA` (Soft credit/positive row wash, active tab tint)
- `--rs-warm-grey: #D8D1C7` (Hairline internal dividers, disabled surfaces, muted borders)

### Typography
- **Display / Headings:** `'Space Grotesk', sans-serif` — Tight tracking (`-0.03em`), line-height `1.05–1.15`, bold architectural authority (`600`–`700`).
- **Body / UI Controls:** `'Manrope', sans-serif` — Clear legibility (`14px`–`15px`, line-height `1.5`), structured hierarchy (`500`–`700`).
- **Financial Figures / IDs / Meta / Code:** `'IBM Plex Mono', monospace` — Enforced `font-variant-numeric: tabular-nums`, crisp uppercase kickers (`0.6875rem`, `0.08em` tracking).

### Borders, Radii & Elevation
- Structural border: `2px solid #28201C`
- Hairline internal rule: `1px solid #28201C` or `1px solid #D8D1C7`
- Corner geometry: Sharp editorial brutalism (`2px` cards/tables/buttons, `0px` framed editorial bands, `9999px` only on pill status badges or circular brutalist stamps).
- Hard offset shadows:
  - `--shadow-sm: 2px 2px 0 #28201C`
  - `--shadow-md: 4px 4px 0 #28201C`
  - `--shadow-lg: 6px 6px 0 #28201C`

---

## 4. Layered Background Environment
1. **Layer 0 (Canvas Base):** `#FAF7F0` Paper background with subtle vertical architectural column guide hairlines (`bg-editorial-grid`) at `rgba(40, 32, 28, 0.04)`.
2. **Layer 1 (Paper Grain):** Lightweight inline SVG `feTurbulence` noise overlay (`opacity: 0.035`) layered across the page backdrop so surfaces read like archival stock without hurting text contrast.
3. **Layer 2 (Halftone & Geometric Print Bands):** Reusable CSS classes `.bg-halftone-blue`, `.bg-halftone-terracotta`, `.bg-halftone-pale`, `.bg-arch-stripes` using pure CSS `radial-gradient` / `repeating-linear-gradient` dot rasters (2px dots at 8–10px pitch) applied **exclusively** to section banner corners, hero cover insets, and decorative empty-state badges.
4. **Layer 3 (Clean Financial Surfaces):** `.ledger-surface` forces pure `#FFFFFF` or `#FAF7F0` with zero texture/pattern underneath financial numbers, tables, form inputs, and charts.

---

## 5. Distinct 12-Column Asymmetric Bento Blueprint (All 10 Modules)
Desktop grid: `grid-template-columns: repeat(12, minmax(0, 1fr))` with `gap: 20px`. Responsive breakdown: `768px–1024px` adapts to 6 columns; `<768px` stacks cleanly to 1 column with zero horizontal overflow.

1. **01 / Dashboard (`DashboardView`)** — *Command Editorial Spread*:
   - Row 1 (`12 cols` -> `4 cols + 8 cols`): Ultramarine/Terracotta **Primary Net Balance Monument** (tall dark-framed card with footer action bar) + **Editorial Metric Strip** (Ref 04 style: 4 vertical-divided KPI blocks: Household Spend, You Paid, Pending Bills, Open Chores).
   - Row 2 (`7 cols + 5 cols`): **Recent Ledger Table** (clean Ref 05 rows with mono IDs & category bars) + **Roommate Settlement Standing** (avatars + net bar + quick settle CTA).
   - Row 3 (`4 cols + 4 cols + 4 cols`): **Upcoming Bills Due**, **Chore Rotation Snapshot**, **Active Polls & Cart Pulse**.
2. **02 / Expenses (`ExpensesView`)** — *Precision Ledger & Receipt Split*:
   - Top **Editorial Summary Strip** (`12 cols`, Sand `#E8D8BC`): Total Filtered Spend | Entry Count | Split Integrity | Active Window.
   - Asymmetric Split (`8 cols + 4 cols`): Filterable/Sortable **Financial Expense Table** (Ref 05 design: `3px` left status bar, mono ID badge `#EX-01`, tabular INR amount, edit/inspect triggers) paired with **Category Share & Split Inspector Rail** (`4 cols`, sticky breakdown + quick-add CTA).
3. **03 / Settlements (`SettlementsView`)** — *Minimal Transfer Clearinghouse*:
   - Hero Split (`5 cols + 7 cols`): **Minimum-Transfer Graph Plan** (Ultramarine header strip, visual `From -> To` clear paths with one-click Settle) + **Editorial Balance Standing** (4-column Sand strip + member matrix).
   - Bottom (`12 cols` -> `7 cols + 5 cols`): **Verified Settlement History Table** (Ref 05 clean tabular rows with audit timestamps) + **Custom Transfer Recording Panel** (inline React Hook Form + Zod panel).
4. **04 / Bills (`BillsView`)** — *Cycle Cadence & Due Matrix*:
   - Top Asymmetric (`4 cols + 8 cols`): **Monthly Fixed Commitment Monument** (next due countdown + Terracotta alert) + **Due Cycle Timeline & Upcoming Schedule Table** (Overdue / Due Soon / Paid rows with `3px` status bars).
   - Bottom (`12 cols`): Variable-width recurring bill ledger cards grouped by cadence (`MONTHLY`, `WEEKLY`, `CUSTOM`) with instant Record Payment modal trigger.
5. **05 / Shopping (`ShoppingView`)** — *Multi-List Pantry & Cart-to-Ledger*:
   - Asymmetric Split (`3 cols + 9 cols`): **Lists & Quick-Add Rail** (`3 cols`, list tabs, new list drawer, live completion bar) + **2-Zone Shopping Workspace** (`9 cols`: Pending Items interactive checklist grid on crisp Paper, plus Purchased Items staging deck with direct **Convert to Expense** flow).
6. **06 / Chores (`ChoresView`)** — *Fairness Leaderboard & Rotation Board*:
   - Top Asymmetric (`5 cols + 7 cols`): **Podium / Fairness Equity Matrix** (sorted roommate points + SVG halftone corner emblem) + **Active Rotation Queue** (due dates, difficulty/points badges, Mark Done trigger).
   - Bottom (`12 cols`): **Completed Chore Audit Trail** (compact monospace chronological table).
7. **07 / Polls (`PollsView`)** — *Consensus & Decision Ballot*:
   - Top Asymmetric (`4 cols + 8 cols`): **Live Quorum Tally & Create Ballot Prompt** + **Featured Active Ballot** (large interactive option bars with live voter avatar clusters).
   - Bottom (`12 cols` -> `6 cols + 6 cols` asymmetric masonry): Remaining open polls & archived closed consensus ledger.
8. **08 / Analytics (`AnalyticsView`)** — *Editorial Telemetry & Recharts Observatory*:
   - Top **4-Column Editorial Numeric Band** (`12 cols`, Ref 04 format).
   - Middle Asymmetric (`8 cols + 4 cols`): **Daily Spend Trajectory AreaChart** (`#2446C8` stroke, `#A9D5E8` fill) + **Category Distribution Donut** (Terracotta, Ultramarine, Dark Brown, Pale Blue, Sand).
   - Bottom Asymmetric (`7 cols + 5 cols`): **Contribution vs Fair Share BarChart** + **Equity Variance Ratio Table** (Ref 05 style showing `+`/`-` variance per member).
9. **09 / Activity (`ActivityView`)** — *Chronological Audit Stream*:
   - Asymmetric Split (`4 cols + 8 cols`): **Audit Filter & Signal Summary Rail** (module filter chips: Expenses, Settlements, Chores, Bills, Polls, Household + live connection indicator) + **Chronological Editorial Timeline** (vertical hairline spine, mono timestamps, actor avatars, entity badges).
10. **10 / Settings (`HouseholdSettingsView`)** — *Household Charter & Access Control*:
    - Asymmetric Split (`5 cols + 7 cols`): **Household Identity & Join Code Monument** (Ref 03 editorial sheet + prominent copyable `DREAM2026` code card + halftone strip) + **Member Directory & Role Matrix** (Admin/Member toggles, remove actions).
    - Bottom (`12 cols` -> `6 cols + 6 cols`): **Pending Invitation Dispatch & Registry** + **Create / Join Household Switcher**.

---

## 6. Component System & Controlled Motion
- **Reusable Components:**
  - `BentoCard`: Variants (`paper`, `sand`, `ultramarine`, `terracotta`, `dark`), optional `kicker`, `indexLabel` (`01`), `headerStrip`, `footerBar`, `halftoneCorner`.
  - `EditorialMetricBand`: Ref 04 multi-column numeric strip with vertical `1px` dividers and mono captions.
  - `FinancialTable`: Ref 05 crisp white table, sortable headers, mono ID pills, `3px` left variance bar, clean empty/loading states.
  - `Button`: Hard-shadow tactile feedback (`translate(-1px,-1px)` on hover, `translate(2px,2px)` press), variants (`primary` Terracotta, `ultramarine`, `secondary` Paper, `dark`, `danger`, `ghost`).
  - `Badge`: `terracotta`, `ultramarine`, `sand`, `pale-blue`, `muted-terracotta`, `muted-blue`, `ink`, `neutral`.
  - `Modal` & `ConfirmDialog`: Crisp `2px` frame, `6px 6px 0 #28201C`, Escape/backdrop dismissal, `0.96 -> 1` scale + opacity reveal.
  - `NotificationCenter`: Slide-over / framed drawer with unread Terracotta dot, read toggles, and deep-link navigation.
- **Controlled Motion (`animate` skill + `MotionConfig reducedMotion="user"`):**
  - Easing: `[0.23, 1, 0.32, 1]` (crisp ease-out editorial settle).
  - View/Bento entrance: `opacity: 0 -> 1`, `y: 10 -> 0` (`220ms`, minimal 35ms stagger capped cleanly so fast tab switching never lags).
  - Modals: `opacity: 0 -> 1`, `scale: 0.96 -> 1` (`180ms`).
  - Zero infinite decorative loops, zero layout-thrashing animations; purely `transform` and `opacity`.
