# MultiBuild Wall Designer

A local-first 2D/3D web application for designing custom **MultiBuild** (`MultiBoard` + `MultiBin`) wall layouts on the official `25 mm` MU / `50 mm` LU grid, fit-checking custom Fusion 360 `.STL`/`.3MF` models, tracking staged printing progress, and generating a live Bill of Materials.

## Features

- **Custom 2D Wall Polygon Editor**: Sketch rectangular, L-shaped, sloped, or arbitrary polygon walls with keep-out obstacles (outlets, switches, windows, vents) and 3D reference furniture (desks, monitors, workbenches) in `mm`, `cm`, or `in`.
- **Manual MultiBoard Plate Layout**: Place `Octagon` (`25 mm` MU dual hole grid) and `Square` (`50 mm` LU) plates (`1–16 MU`) with configurable grid origin offset, auto-inferred `Interfitted` edge/corner roles, official mounting offsets (`6.25 mm`, `12.5 mm`, `Flush`), printer-bed warnings, and per-plate filament colors.
- **Procedural MultiBuild & MultiBin Catalog**: `Core` and `All Parts` catalog modes with hole-aware snapping (`25 mm` Multiholes vs. `+12.5 mm` small peg holes), parent-child MultiBin composition (Shells, Inserts, Tops, sliding Drawers with interactive `Open %` 3D clearance preview, Dividers, Lids, Label Holders, and vertical Extensions), and cross-compatibility adapters.
- **Custom `.STL` / `.3MF` Parts Library**: Import, unit-scale, rotate in 90° increments, align back-face to `Z = 0`, persist locally in IndexedDB, and stamp reusable instances.
- **Layers, Build Status & Live BOM**: User-defined layers (`Completed` / `Planned` defaults) with show/hide, lock, and ghost translucency; per-item build status (`Planned`, `Printed`, `Mounted`); 3D clearance ruler; filterable BOM with auto-inferred wall mounts, Fix Points, and Bin-to-Bin Clicking Rails; CSV/Markdown export; and portable `.mbdesign.zip` bundle export/import.

## Development

```bash
bun install
bun run dev
bun test
bun run build
```
