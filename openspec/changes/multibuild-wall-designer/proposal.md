# Proposal

## Why

Existing Multiboard / MultiBuild planning tools calculate rectangular tile counts and flat parts lists, but makers have no dedicated web app to sketch an irregular wall space with real-world obstacles, manually place plates on the 25 mm grid, visualize how the full MultiBuild ecosystem (`MultiBoard` + `MultiBin` + cross-compatibility parts) connects and behaves in 3D, test custom Fusion 360 `.STL`/`.3MF` models alongside standard parts, assign filament colors, and track incremental printing progress from planned to mounted. Building a local-first 3D wall designer solves both spatial fit-checking (depth, clearances, drawer pull-out, collisions) and staged print management in one browser workspace.

## What Changes

- Introduce a client-side 3D web application (`multibuild-designer`) grounded in MultiBuild's official metric unit hierarchy (`1 MU = 25 mm` high-density octagonal grid; `1 LU = 50 mm = 2 MU` low-density square/MultiBin grid).
- Add a 2D polygon wall editor with support for irregular wall shapes, wall keep-out obstacles (outlets, switches, windows), and 3D reference objects (desks, monitors) with switchable `mm`/`cm`/`in` display units.
- Add manual plate placement on a global 25 mm MU grid with configurable grid origin offset, `Octagon Plate` (MU) and `Square Plate` (LU) styles, `Regular` and `Interfitted` edge/corner roles (auto-inferred from neighboring plates or manually overridden), official wall mounting offsets (`6.25 mm`, `12.5 mm`, `Flush`), custom `W×H` MU sizing (`1–16 MU`), printer-bed size warnings, dual visible hole grids (25 mm large Multiholes + `+12.5 mm` offset small peg holes), and per-tile filament color assignment.
- Add a hybrid component system combining a comprehensive, behavior-aware procedural MultiBuild catalog (`Core` / `All Parts` catalog mode covering MultiBoard hooks/pegs, bolt-locked & modular shelves, brackets, rails/Fix Points/rail sliders, trays, structural beams/bars, cross-compatibility adapters, and the composable MultiBin subsystem of shells, stackable extensions, drop-in inserts, tops, simple/modular drawers with slide-open clearance preview, dividers, lids, labels, and grids) with a local custom `.STL`/`.3MF` parts library featuring Fusion 360-friendly unit scaling, 90-degree orientation, back-face alignment, and MU mount-anchor setup.
- Add user-defined layers (defaulting to `Completed` and `Planned`) with show/hide, lock, and ghost/translucent display toggles, alongside per-item build status tracking (`Planned`, `Printed`, `Mounted`).
- Add a unified viewport switching between 2D Front (Orthographic) and 3D Orbit (Perspective) views, point-to-point distance measurement, collision/overhang/support highlighting, undo/redo history, a filterable Bill of Materials (including inferred tile-junction mounts, snaps/Fix Points, and Bin-to-Bin rail connectors) with CSV/Markdown export, local IndexedDB auto-persistence, and portable `.zip` project bundle export/import.

## Capabilities

### New Capabilities

- `wall-space-editor`: Sketch and edit a single wall's 2D polygon boundary, wall keep-out obstacles, 3D reference furniture, and measurement display units.
- `tile-grid-layout`: Align the global 25 mm MU grid on the wall, manually place/move/resize/delete `Octagon` and `Square` MultiBoard plates with official mounting offsets, interfitted edge/corner roles, dual hole grids, printer-bed warnings, and per-tile filament colors.
- `component-placement`: Place, snap (hole-type-aware to 25 mm Multiholes or `+12.5 mm` small peg holes), compose (parent-child MultiBin shells with inserts, tops, sliding drawers, dividers, lids, and labels, plus vertical shell stacking), configure, color, and spatially validate the procedural MultiBuild part catalog with collision, drawer-clearance, and support warnings.
- `custom-mesh-import`: Import `.STL` and `.3MF` files into a persistent local parts library with unit, orientation, back-face wall alignment, and 25 mm MU anchor configuration, then place reusable instances on the board.
- `layers-and-build-tracking`: Manage user-defined layers (visibility, lock, ghost/translucent display) and per-item build status (`Planned`, `Printed`, `Mounted`) across tiles and components.
- `viewport-bom-and-persistence`: Switch between 2D orthographic and 3D orbit views, measure clearances, inspect and export a filterable Bill of Materials (covering plates, inferred wall mounts, snaps/Fix Points, Bin-to-Bin rail connectors, parametric parts, and custom meshes), undo/redo edits, auto-save to IndexedDB, and export/import portable project `.zip` archives.

### Modified Capabilities

<!-- None: greenfield repository with no existing specs. -->

## Impact

- **New application codebase**: Scaffolds a browser-only Vite + React + TypeScript + Tailwind CSS + Three.js (`@react-three/fiber`, `@react-three/drei`) + Zustand application in `/Users/matt/Developer/multibuild-designer`.
- **Client-side storage & dependencies**: Uses browser IndexedDB for project state and imported mesh binaries, plus `jszip` for portable project bundles and Three.js `STLLoader`/`3MFLoader` for mesh parsing. No backend server or external APIs required.
