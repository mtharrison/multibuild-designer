# Spec Delta

## Purpose

Defines unified 2D/3D viewport navigation and measurement, a live filterable Bill of Materials (including inferred mounting and rail connection hardware) with export, undo/redo history, local browser persistence, and portable project bundle export/import.

## ADDED Requirements

### Requirement: Unified 2D Orthographic and 3D Orbit viewport
The system SHALL provide an interactive canvas that switches seamlessly between a `2D Front (Orthographic)` drafting view (for wall polygon editing and precise grid alignment) and a `3D Orbit (Perspective)` view (for orbiting, panning, zooming, and inspecting depth, drawer pull-out, shadows, and clearances).

#### Scenario: Switch between 2D Front and 3D Orbit views
- **WHEN** the user toggles the viewport mode from `2D Front` to `3D Orbit`
- **THEN** the camera transitions cleanly to a perspective view of the same wall, plates, components, and reference objects without losing current selection or edits

### Requirement: Point-to-point clearance measurement ruler
The system SHALL provide a measurement tool allowing the user to pick two points in the viewport and view the exact distance between them (including horizontal, vertical, and depth deltas) in the currently selected display units (`mm`, `cm`, or `in`).

#### Scenario: Measure clearance between a bin and a desk
- **WHEN** the user activates the Ruler tool and clicks two points in the viewport
- **THEN** the system draws a measurement line with the formatted total distance and axis deltas in the active display unit

### Requirement: Live filterable Bill of Materials and export
The system SHALL maintain a live Bill of Materials aggregating placed plates (by style, effective interfitted role, MU size, and color), procedural components and MultiBin children (by family, parameters, and color), and custom `.STL`/`.3MF` parts (by asset name and color), with filters by build status (`All`, `Remaining to Print`, `Printed`, `Mounted`) and layer, plus CSV and Markdown export.

#### Scenario: Filter Bill of Materials to remaining items to print
- **WHEN** the user selects the `Remaining to Print` (`Planned`) filter in the BOM panel
- **THEN** the BOM lists only items whose build status is `Planned` (plus inferred hardware for those planned items), excluding `Printed` and `Mounted` items

#### Scenario: Export Bill of Materials as CSV or Markdown
- **WHEN** the user clicks `Export CSV` or `Export Markdown` in the BOM panel
- **THEN** the system downloads a formatted file matching the currently active BOM filter and grouping

### Requirement: Automatic MultiBuild attachment and mounting hardware inference
The system SHALL infer required wall-mounting hardware (`Single`/`Dual`/`Quad` mounts matching the active mount type, tile connection, and offset distance) from placed plate junctions, plus component attachment hardware (`Fix Points`, `Weight-Bearing Snaps`, `Bolt-Lock Inserts`, and `Bin-to-Bin Clicking Rails` between adjoining MultiBin shells), and include them in the Bill of Materials.

#### Scenario: Infer Bin-to-Bin Clicking Rails and Fix Points for adjacent MultiBin Shells
- **WHEN** the user places two `MultiBin Shells` side-by-side on placed plates
- **THEN** the BOM automatically includes the required `Fix Points` / mounting snaps behind each shell and the `Bin-to-Bin Clicking Rail` connecting their shared side rail

### Requirement: Undo and redo history
The system SHALL support multi-step undo (`Cmd/Ctrl+Z`) and redo (`Cmd/Ctrl+Shift+Z` or `Cmd/Ctrl+Y`) across wall polygon edits, obstacle/reference edits, plate placement/modifications, component placement/composition/modifications, color changes, and layer/status updates.

#### Scenario: Undo and redo a plate placement
- **WHEN** the user places a plate and triggers Undo, then triggers Redo
- **THEN** Undo removes the plate and restores the previous BOM counts, and Redo restores the plate with its original position, color, layer, and status

### Requirement: Local auto-persistence and portable project archive export/import
The system SHALL automatically persist the active project (wall, grid, mounting settings, plates, components, parent-child attachments, layers, statuses, settings) and local custom mesh assets in browser IndexedDB across page reloads, and SHALL allow exporting and importing a self-contained `.zip` project bundle containing the project JSON and all referenced `.STL`/`.3MF` files.

#### Scenario: Reload the browser without losing work
- **WHEN** the user edits the wall, imports a custom STL, places plates and components, and reloads the browser tab
- **THEN** the system restores the complete project state and custom meshes automatically from local storage

#### Scenario: Export and re-import a portable project bundle
- **WHEN** the user exports the project bundle and imports that `.zip` file in a clean browser session
- **THEN** the system restores the wall polygon, obstacles, plates, parametric components, parent-child MultiBin compositions, custom STL/3MF assets, layers, colors, and build statuses intact
