# Spec Delta

## Purpose

Defines placing, hole-type-aware snapping, parent-child composition, coloring, and spatial validation for the procedural MultiBuild part catalog (`MultiBoard`, `MultiBin`, and `Cross-Compatibility` families).

## ADDED Requirements

### Requirement: Procedural MultiBoard and cross-compatibility catalog with Core and All Parts modes
The system SHALL provide a procedural catalog sized in `MU` (`25 mm`) and `LU` (`50 mm = 2 MU`) with a `Core` / `All Parts` toggle covering MultiBoard attachments (hooks, pegs, swivel hooks, simple and modular bolt-locked shelves, brackets, rails, rail sliders, rail plates, trays, snaps, Fix Points, structural beams/bars, and Gridfinity/HSW/KLIPPT cross-compatibility adapters) plus a generic `W×D×H` placeholder block.

#### Scenario: Filter catalog between Core and All Parts
- **WHEN** the user toggles the catalog between `Core` and `All Parts`
- **THEN** `Core` surfaces everyday parts (plates, shells, drawers, inserts, shelves, hooks/pegs, trays, rails, placeholder) while `All Parts` exposes the full ecosystem including specialized MultiBin tops/inserts, structural beams/bars, brackets, rail plates, and cross-compatibility adapters

### Requirement: Procedural MultiBin subsystem catalog
The system SHALL provide procedural MultiBin components sized in `LU` (`1–4 LU` width/depth, `0.25–4 LU` height, `1–6 LU` grids), covering MultiBin Shells (`Standard Base`, `Click-In Extension`, `Topped Rail`/`Topless Rail`/`Simple`), Inserts (`Bin`, `Bowl`, `Divided`, tool/card holders), Tops (marker, USB/SD, driver, Dremel, breadboard holders), Simple and Modular Drawers, Bin Dividers, Drop-In Lids, Label Holders, Stacking Plates, and MultiBin Grids/Baseplates.

#### Scenario: Configure and place a MultiBin Shell in LU units
- **WHEN** the user selects a `MultiBin Shell`, sets dimensions to `2×1×1.5 LU` (`100×50×75 mm`) and wall style `Topped Rail`, and clicks on a placed MultiBoard plate
- **THEN** the system snaps the shell to the plate's grid flush against the plate front face and renders its 3D geometry protruding forward from the wall

### Requirement: Hole-type-aware snapping, rotation, and manipulation
The system SHALL snap board-mounted components according to their attachment type—snapping large-hole attachments (`Bolt-Locked`, `Snap`, `Fix Point`, `Rail`, `MultiBin Shell`, `Shelf`) to the `25 mm` large Multihole grid and peg-hole attachments (`Peg Click` hooks, pegs, small-thread mounts) to the `+12.5 mm` offset small-hole grid—and SHALL allow dragging, 90-degree rotation around the wall normal, duplicating, and deleting components.

#### Scenario: Snap a Peg Click hook to the offset small-hole grid
- **WHEN** the user places or drags a `Peg Click` hook across an `Octagon Plate`
- **THEN** its anchor snaps to `((gx + 0.5) * 25, (gy + 0.5) * 25)` small peg-hole coordinates rather than the large Multihole centers

#### Scenario: Snap a Bolt-Locked shelf to the 25 mm Multihole grid
- **WHEN** the user places or drags a `Bolt-Locked Shelf` across tiles
- **THEN** its anchor snaps to integer `25 mm` MU Multihole coordinates and maintains flush contact with the plate front face

### Requirement: Parent-child MultiBin composition and shell stacking
The system SHALL bind MultiBin child parts (`Insert`, `Top`, `Simple/Modular Drawer`, `Bin Divider`, `Drop-In Lid`, `Label Holder`) and stacked `Click-In Extension` shells or `Stacking Plates` to their target parent `MultiBin Shell` so attached parts align to their functional slot and move, re-layer, or delete together with the parent shell.

#### Scenario: Attach an insert and label holder inside/onto a MultiBin Shell
- **WHEN** the user selects a `MultiBin Insert` (or `MultiBin Top`, `Drop-In Lid`, `Bin Divider`, or `Label Holder`) and clicks an existing `MultiBin Shell`
- **THEN** the child snaps into its exact functional slot on that shell, inherits its world offset, and moves with the shell whenever the shell is dragged

### Requirement: Interactive drawer slide-open clearance preview
The system SHALL provide an interactive `Open %` (`0%`–`100%`) slider for every placed drawer so the user can visually slide drawers forward along `+Z` in 3D and evaluate extended drawer clearances.

#### Scenario: Slide a MultiBin Drawer open to inspect clearance
- **WHEN** the user adjusts a placed drawer's `Open %` control from `0%` to `80%`
- **THEN** the drawer box translates forward along `+Z` by 80% of its usable travel depth in the 3D viewport and collision checks evaluate the extended drawer volume against desks, monitors, and nearby parts

### Requirement: Per-component filament color assignment
The system SHALL allow the user to assign a preset filament swatch or custom hex color to any placed component (including independent colors on a parent shell and its child drawer, lid, or label holder) and reflect that color in the 3D viewport and Bill of Materials.

#### Scenario: Color a MultiBin Shell and its Drawer independently
- **WHEN** the user assigns matte charcoal to a `MultiBin Shell` and orange to its child `Simple Drawer`
- **THEN** both render in their respective filament colors in 3D and appear under those colors in the Bill of Materials

### Requirement: Component collision, support, and clearance warnings
The system SHALL evaluate placed components (including open drawer extensions) against other components, underlying plate coverage, wall keep-out obstacles, and 3D reference furniture, and visually highlight spatial conflicts.

#### Scenario: Two components or an open drawer collide in 3D space
- **WHEN** a placed component's 3D bounding volume (including any open drawer travel) intersects another non-parent/non-child component or a 3D reference object (such as a desk or monitor)
- **THEN** the system highlights the conflicting objects with a clear warning indicator in the viewport and inspector

#### Scenario: Component lacks underlying plate support or overhangs a keep-out
- **WHEN** a board-mounted component is positioned where no MultiBoard plate exists behind its mounting footprint or where it overhangs a wall keep-out obstacle
- **THEN** the system displays a warning indicator notifying the user of the unsupported mount or obstacle overhang
