# Spec Delta

## Purpose

Defines manual placement, alignment, configuration, validation, and filament coloring of MultiBoard plates (`Octagon` and `Square`) on a global 25 mm Multi Unit (MU) wall grid with official mounting offsets and interfitted plate roles.

## ADDED Requirements

### Requirement: Global 25 mm Multi Unit grid and origin offset
The system SHALL project a global 25 mm (1 MU) coordinate grid across the wall surface (with 50 mm / 1 LU major gridlines) and allow the user to shift the grid's X and Y origin offset (in millimeters) to center plates or align with wall features.

#### Scenario: Nudge grid origin offset
- **WHEN** the user adjusts the grid X or Y origin offset
- **THEN** the visible 25 mm MU / 50 mm LU grid overlay and all grid-snapped plates and plate-mounted components shift together by the updated offset while staying aligned to each other

### Requirement: Manual MultiBoard plate placement, dual hole grids, and interfitted roles
The system SHALL allow the user to manually place, move, resize, duplicate, and delete individual MultiBoard plates snapped to integer MU coordinates (`1–16 MU` width/height), choosing plate surface style (`Octagon Plate` on 25 mm MU pitch with visible large octagonal Multiholes and `+12.5 mm` offset small peg holes, or `Square Plate` on 50 mm / 1 LU square openings), outer shape (`Regular` or `Interfitted`), and grid position role (`Auto`, `Center`, `Top/Right/Bottom/Left Edge`, or `Corner`).

#### Scenario: Stamp an Octagon Plate onto the wall
- **WHEN** the user selects the Plate tool, sets style to `Octagon Plate` and size to `8×8 MU` (`200×200 mm`), and clicks a valid position on the wall
- **THEN** the system places the plate snapped to the nearest integer MU grid cell on the active layer and renders both its 25 mm octagonal Multiholes and `+12.5 mm` offset small peg holes in 2D and 3D

#### Scenario: Auto-infer interfitted edge and corner roles from adjacent plates
- **WHEN** the user places multiple adjacent `Interfitted` plates with role set to `Auto`
- **THEN** the system computes each plate's effective grid position (`Center`, `Top/Right/Bottom/Left Edge`, or `Corner`) based on neighboring plates and reflects those roles in the Bill of Materials

#### Scenario: Move or resize an existing plate
- **WHEN** the user drags a placed plate to a new grid coordinate or edits its `widthMu`/`heightMu` in the inspector
- **THEN** the plate snaps to integer MU coordinates (or even MU multiples for `Square Plate` LU grids) and updates its rendered geometry immediately

### Requirement: Wall mounting system and surface offset configuration
The system SHALL allow the user to configure the board's wall mounting system (`Screw-on`, `Adhesive Command Strip`, `VHB Tape`, `Cleat`, or `Free Standing`), tile connection type (`Mounting Pillar`, `DS Snaps`, `Regular Snaps`, or `Bolt-Locked`), and surface offset distance (`6.25 mm`, `12.5 mm`, or `0 mm Flush`), reflecting the chosen standoff depth in 3D view and Bill of Materials hardware counts.

#### Scenario: Change wall mounting offset from 6.25 mm to 12.5 mm
- **WHEN** the user selects `12.5 mm Offset` in the mounting configuration
- **THEN** all mounted plates and their attached components shift forward to `Z = 12.5 mm` in 3D view, mounting pillars/standoffs render at that depth, and the Bill of Materials updates mount labels to `12.5 mm`

### Requirement: Plate boundary, overlap, and printer-bed validation
The system SHALL detect and visually highlight plates that overlap another plate, extend outside the wall polygon, cover a wall keep-out obstacle, or exceed the user's configured maximum printer bed dimensions.

#### Scenario: Plate exceeds configured printer bed limit
- **WHEN** the user configures a printer bed limit of `220×220 mm` and configures or places a `10×10 MU` (`250×250 mm`) plate
- **THEN** the system displays a non-blocking printer-bed warning indicator on that plate and in the inspector

#### Scenario: Plate overlaps another plate or keep-out obstacle
- **WHEN** a placed plate intersects another plate's MU footprint or a keep-out obstacle
- **THEN** the system visually flags the conflict in the viewport so the user can reposition or resize the plate

### Requirement: Per-plate filament color assignment
The system SHALL allow the user to assign a filament color to any plate (individually or across a multi-selection) using either a preset filament swatch palette or a custom color picker, and reflect that color in the viewport and Bill of Materials.

#### Scenario: Recolor selected plates
- **WHEN** the user selects one or more plates and picks a filament color swatch or custom hex color
- **THEN** the selected plates immediately render in that color and their Bill of Materials grouping reflects the chosen color
