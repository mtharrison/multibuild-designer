# Design

## Context

This is a greenfield, client-only web application in `/Users/matt/Developer/multibuild-designer` (with Bun and Node v24 available locally). See `proposal.md` for motivation and `specs/*/spec.md` for the behavioral contracts grounded in the live `https://multibuild.io/parts` catalog (`MultiBoard`, `MultiBin`, and `Other` cross-compatibility families).

## Goals / Non-Goals

**Goals:**
- Provide a smooth, responsive unified 2D/3D browser workspace grounded in exact MultiBuild metric math (`1 MU = 25 mm`, `1 LU = 50 mm = 2 MU`).
- Cover the full visual & behavioral MultiBuild ecosystem procedurally (`Core` vs. `All Parts` catalog modes): dual hole-grid snapping (large octagonal Multiholes vs. `+12.5 mm` offset small peg holes), auto-inferred interfitted plate edge/corner roles, parent-child MultiBin composition (inserts, tops, sliding drawers with open-preview, dividers, lids, labels, vertical shell stacking), and inferred connection hardware in the BOM.
- Make importing custom Fusion 360 `.STL` and `.3MF` exports effortless via deterministic unit scaling, 90-degree axis rotation, and back-face-to-wall normalization.
- Keep geometry, behavioral attachment rules, spatial validation, and Bill of Materials logic in pure, framework-agnostic TypeScript modules so they are thoroughly unit-tested (`bun test`).
- Persist all project data and imported meshes locally in IndexedDB with zero backend dependencies, plus portable `.zip` archive export/import.

**Non-Goals:**
- No cloud backend, user authentication, or real-time multi-user collaboration.
- No bundling or redistribution of official proprietary Multiboard `.STL` files, and no generation/export of 3D-printable `.STL`/`.SCAD` files (this is a visualization, fit-check, and BOM planning tool).
- No automatic polygon bin-packing solver (plate placement is intentionally manual).
- No multi-wall room floorplan editing in v1 (though wall coordinates stay decoupled so a `walls[]` array can be added cleanly later).

## Decisions

### 1. Application Stack
- **Choice**: Vite + React 19 + TypeScript + Tailwind CSS v4 + Three.js (`@react-three/fiber`, `@react-three/drei`) + Zustand + `jszip` + `idb` + `lucide-react`, with `bun test`.
- **Rationale**: React Three Fiber integrates declaratively with Zustand state, shares one rendering pipeline for 2D and 3D views, and exposes Three.js's built-in `STLLoader` and `3MFLoader`. Pure domain modules remain outside React for fast unit testing.
- **Alternatives considered**:
  - Separate 2D SVG/Canvas2D editor + 3D Three.js viewer: rejected because maintaining two synchronized renderers for custom STL projections, ghost layers, drawer pull-out, and hit-testing adds drift and double maintenance.
  - Bundling official static STL meshes for every part size: rejected due to licensing restrictions, poor WebGL performance from high-poly internal threads (50k–150k tris per tile), and inability to resize parts parametrically.

### 2. Canonical Millimeter, MU & LU Coordinate System
- **Choice**: Store all geometry internally in millimeters and render in Three.js at `1 world unit = 1 mm`:
  - `MU_MM = 25` (MultiBoard Unit); `LU_MM = 50` (`2 MU`, Large Unit used across Square Plates, MultiBins, Trays, Drawers, Lids, Labels, Rail Plates).
  - Wall plane lies at `Z = 0`; wall body extrudes backward (`Z = -80` to `0`) so the front face is always `Z = 0`.
  - Wall polygon vertices are `(x, y)` in mm in CCW order, with `y = 0` as the bottom reference baseline.
  - Global grid maps integer `(gx, gy)` MU cells to `(gridOriginX + gx * 25, gridOriginY + gy * 25)`.
  - Dual hole grids on `Octagon Plate` tiles:
    - Large Multihole centers: `(gridOriginX + (gx + 0.5) * 25, gridOriginY + (gy + 0.5) * 25)` (25 mm pitch).
    - Small peg-hole centers: offset by `+12.5 mm` in X and Y between Multiholes (grid vertices `(gridOriginX + gx * 25, gridOriginY + gy * 25)` inside plate bounds).
  - Wall mounting offset `mountOffsetMm` is configurable to official values: `6.25` (Recommended), `12.5`, or `0` (`Flush`). Plate thickness = `6.4 mm`, so plate front face sits at `plateFrontZ = mountOffsetMm + 6.4`.
  - Board-mounted components anchor flush at `Z = plateFrontZ` and protrude forward into `+Z`.
- **Rationale**: `1 unit = 1 mm` matches Fusion 360 `.STL`/`.3MF` exports at `scale = 1` and keeps MU/LU/offset math exact. Camera `near = 2`, `far = 50000` and dynamic shadow frustums fitted to the wall bounds keep depth precision sharp.

### 3. Unified 2D Orthographic & 3D Orbit Viewport
- **Choice**: Single R3F `<Canvas>` toggling between `2d` (`<OrthographicCamera>` locked along `+Z -> 0`, pan + zoom, polygon handles + MU/LU grid overlay) and `3d` (`<PerspectiveCamera>` with `<OrbitControls>`, studio lighting, soft shadows, standoff mounting pillars, and 3D reference furniture).
- **Rationale**: Instant toggling preserves selection, hover snap previews, ghosted layers, drawer slide state, filament colors, and custom 3D meshes with zero renderer sync drift.

### 4. Catalog Taxonomy & Behavioral Interaction Model (`src/domain/catalog.ts`)
- **Choice**: Define every MultiBuild part family as declarative metadata + behavioral rules in a typed catalog registry supporting `tier: 'core' | 'all'`, `subsystem: 'multiboard' | 'multibin' | 'cross-compat' | 'custom'`, and `attachmentMode`:
  - `multihole`: Snaps to 25 mm MU Multihole centers (`Bolt-Locked` / `Snap` / `Fix Point` / `Rail` / `Shelf` / `Bracket` / `Tray` / `Beam` / `Bar` / `MultiBin Shell` / `MultiBin Grid` / `Cross-Compatibility`).
  - `peghole`: Snaps to the `+12.5 mm` offset small peg-hole grid (`Peg Click` hooks, pegs, swivel hooks, pegboard rails).
  - `shell-child`: Attaches to a compatible parent `MultiBin Shell` via `parentId` + typed slot:
    - `interior` (`MultiBin Insert`, `Simple Drawer`, `MultiBin Drawer`, `Bin Divider`) — inherits shell XY/Z origin; drawers add `+openRatio * usableDepthMm` along `+Z`.
    - `top` (`MultiBin Top`, `Drop-In Lid`, `Stacking Plate`, or stacked `Click-In Extension` shell) — aligns to `parentShell.topY`.
    - `front` (`Label Holder`) — snaps flush to the shell's front lip at `Z = shellFrontZ`.
- **Parent-Child Lifecycle**:
  - Moving a parent shell moves all descendant children automatically (children store relative slot/local offsets rather than duplicating world coordinates).
  - Re-layering or deleting a parent shell cascades to its children (or unparents if explicitly detached), while children retain independent `colorHex` and `buildStatus` (`Planned`/`Printed`/`Mounted`) so you can print shells in charcoal and drawers/labels in accent colors on different days.

### 5. Procedural MultiBuild Geometry & Caching
- **Choice**:
  - **Plates (`src/geometry/tileGeometry.ts`)**: Memoize extruded `THREE.Shape` geometry by `${style}:${widthMu}x${heightMu}`:
    - `Octagon Plate`: outer chamfered/interfitted border with 25 mm octagonal Multihole cutouts plus small circular peg-hole cutouts at the `+12.5 mm` interstitial positions (falling back to flat plate + lightweight instanced hole decals above 256 holes / `16×16 MU`).
    - `Square Plate`: 50 mm (`1 LU`) grid of rounded-square openings with corner bosses.
  - **Components (`src/geometry/partGeometry.ts`)**: Deterministic, visually recognizable Three.js builders parameterized by real MU/LU specs (MultiBin shells with rail rims, ribbed/divided inserts, drawers with front pulls & label slots, holder tops with circular/rectangular tool cutouts, bolt-locked shelves with side gussets/lips, L/I/X/T beams with hole markings, rails & rail sliders, hooks/pegs, Gridfinity/HSW/KLIPPT adapter plates, and labeled placeholder boxes). Each builder returns geometry specs + exact local 3D bounding box `boundsMm`.
  - **Wall Mounts**: Render lightweight procedural mounting pillars/offset snaps behind plate corners at `Z = 0..mountOffsetMm` when `mountOffsetMm > 0` so 3D side views look authentic.

### 6. Custom `.STL` / `.3MF` Import & Normalization Pipeline
- **Choice**:
  - Parse uploads in-browser using Three.js `STLLoader` and `3MFLoader` (flattening multi-mesh 3MF `Group` hierarchies into a single merged `BufferGeometry` with child world transforms baked in).
  - Store the raw binary `ArrayBuffer` once in IndexedDB (`meshAssets` store) keyed by `assetId`, alongside normalization metadata (`name`, `format`, `unitScale`, `rotationDeg: [rx, ry, rz]`, `alignBackFace: boolean`, `anchorOffsetMm: [ax, ay]`, `boundsMm`, `triangleCount`).
  - Normalization order: `scale(unitScale)` -> `rotateXYZ(rotationDeg)` -> center X/Y and shift `minZ` to `0` (when `alignBackFace` is true) -> translate by `anchorOffsetMm`.
  - Share one memoized normalized `BufferGeometry` per `assetId` across all placed instances; warn above 250,000 triangles.

### 7. State Management & Undo/Redo Split
- **Choice**: Separate Zustand state into:
  - **Document state (`ProjectDocument`)**: `wallPolygon`, `displayUnit`, `printerBedMm`, `mountConfig` (`mountType`, `tileConnection`, `offsetMm`), `gridOriginMm`, `obstacles`, `referenceObjects`, `layers`, `plates`, `components`, `customAssetRefs`. Wrapped in an immutable undo/redo history stack (`past`, `present`, `future`, max 100 snapshots) with batched drag commits (single snapshot on pointer-up).
  - **Ephemeral UI state**: `activeTool`, `viewMode` (`2d` | `3d`), `catalogMode` (`core` | `all`), `statusVisualization` (`byLayer` | `byStatus`), `selectedIds`, `activeLayerId`, `activePlatePreset`, `activeComponentPreset`, `activeColorHex`, `rulerPoints`, `importModalState`.

### 8. Pure Domain Engines (`src/domain/`)
- **`src/domain/polygon.ts`**: Simple-polygon validation (segment-segment intersection detection), CCW winding normalization, area calculation, point-in-polygon, and axis-aligned rectangle containment inside the wall polygon.
- **`src/domain/plateRoles.ts`**: Given all placed `Interfitted` plates, computes each plate's effective grid position (`Center`, `Top/Right/Bottom/Left Edge`, `Top-Left/Top-Right/Bottom-Left/Bottom-Right Corner`) from 4-neighbor adjacency when its role is `Auto`, and computes shared plate corner junctions (`Single`, `Dual`, `Quad`).
- **`src/domain/validation.ts`**: Computes a `ValidationMap` (issues keyed by entity ID) covering:
  - Plate MU overlap, plate outside wall polygon, plate intersecting keep-out obstacle, plate exceeding `printerBedMm`.
  - Component 3D AABB collision (including open drawer extensions!) against non-parent/non-child components and 3D reference furniture, component overhanging a wall keep-out obstacle, and board-mounted component lacking underlying plate support.
- **`src/domain/bom.ts`**: Aggregates placed items + inferred MultiBuild hardware:
  - Plates grouped by `(style, effectiveRole, widthMu, heightMu, colorHex)`.
  - Inferred wall mounts (`Single`/`Dual`/`Quad` counts from `plateRoles.ts`, labeled with `mountConfig.offsetMm`, `mountType`, and `tileConnection`).
  - Inferred component attachment hardware (`Fix Points` / `Weight-Bearing Snaps` / `Bolt-Lock Inserts` based on each placed component's catalog attachment rule, plus `Bin-to-Bin Clicking Rails` computed from adjacent `MultiBin Shell` shared side edges).
  - Procedural components (including MultiBin child parts) grouped by `(kind, paramSummary, colorHex)` and custom imported parts grouped by `(assetId, assetName, colorHex)`.
  - Supports filtering by build status (`all` | `planned` | `printed` | `mounted`) and by layer IDs, plus CSV and Markdown export generators.

### 9. Local Persistence & `.zip` Project Bundle
- **Choice**:
  - IndexedDB (`multibuild-designer-db` via `idb`) with `projects` (debounced 400 ms auto-save) and `meshAssets` (`ArrayBuffer` + metadata).
  - Portable archive (`<project-name>.mbdesign.zip` via `jszip`) containing `manifest.json` (`schemaVersion: 1`, `project`, `assets`) and `assets/<assetId>.<stl|3mf>`.

## Module Layout

```text
src/
  domain/
    types.ts           # ProjectDocument, Plate, Component (with parentId/slot/openRatio), Layer, Asset, BOM types
    units.ts           # mm/cm/in conversion & formatting, MU (25mm) / LU (50mm) helpers
    catalog.ts         # Full MultiBuild part registry (Core/All tiers, attachmentMode, hardware rules)
    polygon.ts         # 2D polygon math, self-intersection & containment checks
    plateRoles.ts      # Interfitted plate edge/corner role inference & tile-junction mount graph
    validation.ts      # Spatial overlap, support, printer-bed, and 3D AABB (incl. open drawer) checks
    bom.ts             # BOM aggregation, inferred hardware & Bin-to-Bin rail calculator, CSV/MD export
    filamentPalette.ts # Preset filament color swatches
  geometry/
    tileGeometry.ts    # Cached procedural Octagon (dual hole grid) & Square Plate geometry + pillars
    partGeometry.ts    # Procedural builders for MultiBoard, MultiBin, and Cross-Compat part families
    meshLoader.ts      # STL/3MF parsing, 3MF flattening, normalization & AABB
  storage/
    db.ts              # IndexedDB wrapper (projects + meshAssets)
    bundle.ts          # .mbdesign.zip export/import via jszip
  store/
    useProjectStore.ts # Document state + undo/redo history + parent-child cascade + auto-save
    useUiStore.ts      # Viewport mode, catalog mode (Core/All), active tool, selection, ruler, modal
  components/
    Viewport/          # R3F Canvas, 2D/3D cameras, Wall, Grid, Plates, Mounts, Parts, Obstacles, Ruler
    Sidebar/           # Wall/Obstacles, Plates & Mounting, MultiBuild Catalog (Core/All), My Parts (STL/3MF)
    Inspector/         # Properties, Drawer Open %, Color Picker, Layers, Build Status, Warnings
    BomDrawer/         # Filterable BOM table (incl. inferred hardware), status check-off, CSV/MD export
    Modals/            # Fusion STL/3MF Import & Orient modal, Project Export/Import
```

## Risks / Trade-offs

- **Breadth of 38 MultiBuild categories vs. v1 UI clarity** → Group procedural builders cleanly into parameterized families (e.g., one flexible MultiBin Top builder supporting Sharpie/USB/SD/Driver/Dremel/Breadboard hole layouts; one Hook/Peg builder supporting Hook/Peg/Swivel × lengths) and default the sidebar to `Core` mode with a one-click `All Parts` toggle.
- **High-poly Fusion 360 `.STL`/`.3MF` meshes** → Warn users above 250,000 triangles on import, share one normalized `BufferGeometry` per `assetId` across all instances, and dispose GPU geometries on asset deletion.
- **Multi-part `.3MF` files with nested transforms** → Flatten `3MFLoader` groups into a single merged `BufferGeometry` during normalization so coloring, ghost opacity, and bounding-box collisions work uniformly.
- **Large custom plates causing slow hole extrusion** → Memoize plate geometries by `(style, widthMu, heightMu)` and fall back to a flat plate + lightweight instanced hole markers above 256 holes (`16×16 MU`).
- **3D AABB collision approximation for concave hooks or custom STLs** → Fast and predictable during interactive drag and drawer slide previews; warnings are non-blocking so users remain in full control.
