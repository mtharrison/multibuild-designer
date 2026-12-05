# Spec Delta

## Purpose

Defines importing user-created `.STL` and `.3MF` 3D models (such as Fusion 360 exports) into a persistent local parts library, normalizing their scale, orientation, and MU wall-mount alignment, and placing reusable instances on the board.

## ADDED Requirements

### Requirement: Import `.STL` and `.3MF` files into a local parts library
The system SHALL allow the user to upload or drag-and-drop binary or ASCII `.STL` and `.3MF` files into a persistent local "My Parts" library, displaying the parsed 3D mesh preview and overall millimeter dimensions.

#### Scenario: Import an STL exported from Fusion 360
- **WHEN** the user drops a valid `.stl` or `.3mf` file into the import panel
- **THEN** the system parses the mesh locally in the browser, displays a 3D preview with computed bounding dimensions, and opens the alignment configuration controls

#### Scenario: Handle invalid or corrupt mesh files
- **WHEN** the user selects an unsupported file format or a corrupted `.stl`/`.3mf` file
- **THEN** the system displays an actionable error message and leaves the existing parts library and wall scene unchanged

### Requirement: Unit scaling, orientation, and wall-mount anchor setup
The system SHALL allow the user to configure an imported mesh's source units (`mm`, `cm`, `in`), rotate it in 90-degree increments around the X, Y, and Z axes (to correct Z-up or flat-on-print-bed exports), snap its back mounting face flush to the tile plane, and set its 25 mm MU mount anchor offset and display name.

#### Scenario: Re-orient a flat-exported Fusion 360 bracket to mount on the wall
- **WHEN** the user imports a part exported lying flat on the build plate, clicks a 90-degree X-axis rotation control, and applies back-face flush alignment
- **THEN** the system updates the preview so the mounting face lies on `Z = 0` facing the wall and the part protrudes forward along `+Z`

#### Scenario: Adjust unit scale for a unitless STL
- **WHEN** the user imports an `.stl` modeled in inches and switches the import unit selector from `mm` to `in`
- **THEN** the system scales the mesh by `25.4` and updates the displayed millimeter bounding dimensions accordingly

### Requirement: Place and reuse custom library parts on the board
The system SHALL persist configured custom parts in local browser storage so they can be stamped multiple times onto the 25 mm MU grid, colored with filament swatches, assigned to layers and build statuses, checked for 3D collisions, and counted in the Bill of Materials.

#### Scenario: Stamp multiple instances of a saved custom part
- **WHEN** the user selects a saved custom part from "My Parts" and places two instances on the wall
- **THEN** both instances render using the shared mesh geometry, snap to the 25 mm MU grid, accept independent filament colors/layers/statuses, and aggregate accurately in the Bill of Materials

#### Scenario: Delete a custom part from the library
- **WHEN** the user deletes a custom part from "My Parts" that currently has placed instances on the wall
- **THEN** the system asks for confirmation and, if confirmed, removes the library asset and its placed instances cleanly (or prevents accidental orphaned references)
