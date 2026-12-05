# Spec Delta

## Purpose

Defines how users sketch, edit, and inspect a single wall's 2D polygon boundary, wall keep-out obstacles, 3D reference objects, and measurement display units.

## ADDED Requirements

### Requirement: Custom 2D polygon wall boundary
The system SHALL allow the user to define and edit the wall surface as an arbitrary simple 2D polygon (including rectangular presets, L-shapes, notched cutouts, and sloped edges) with dimensions stored internally in millimeters.

#### Scenario: Create a rectangular wall from dimensions
- **WHEN** the user starts a new project or enters width and height dimensions for a rectangular wall preset
- **THEN** the system generates a four-vertex closed polygon matching those dimensions and renders the extruded wall surface with edge length labels

#### Scenario: Edit polygon vertices interactively
- **WHEN** the user drags an existing vertex, inserts a new vertex along an edge, or deletes a vertex (while keeping at least 3 vertices) in wall edit mode
- **THEN** the system updates the wall polygon geometry and live edge dimension labels in real time

#### Scenario: Prevent invalid self-intersecting wall polygons
- **WHEN** the user attempts to move or place a vertex such that polygon edges cross or collapse to zero area
- **THEN** the system rejects or warns about the self-intersecting state and prevents committing an invalid wall boundary

### Requirement: Display unit switching
The system SHALL allow the user to switch displayed dimensions and numeric inputs between millimeters (`mm`), centimeters (`cm`), and inches (`in`) without altering underlying millimeter geometry or grid alignment.

#### Scenario: Switch units from millimeters to inches
- **WHEN** the user selects `in` as the display unit
- **THEN** wall edge dimensions, inspector measurements, and ruler readouts display converted inch values while preserving exact underlying millimeter positions

### Requirement: Wall keep-out obstacles
The system SHALL allow the user to place, resize, reposition, label, and delete keep-out obstacles on the wall surface (such as power outlets, light switches, windows, or vents), including an optional forward protrusion depth from the wall plane.

#### Scenario: Place an outlet keep-out zone on the wall
- **WHEN** the user adds an obstacle with width, height, X/Y position, label, and optional depth
- **THEN** the system renders the keep-out region visually distinct on the wall in both 2D and 3D views so tiles and components can be checked against it

### Requirement: 3D reference furniture and context objects
The system SHALL allow the user to place, resize, reposition, and delete 3D reference objects relative to the wall (such as a desk surface, monitor, or workbench) to evaluate real-world clearances in 3D view.

#### Scenario: Add a desk surface below the wall for clearance checking
- **WHEN** the user adds a desk reference object with width, depth, thickness, and height offset from the wall bottom
- **THEN** the system renders the 3D reference object in front of the wall plane without including it in the MultiBuild Bill of Materials
