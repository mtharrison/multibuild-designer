# Spec Delta

## Purpose

Defines organizing tiles and components into user-defined layers with visibility, lock, and ghosting controls, and tracking per-item build progress from planned to mounted.

## ADDED Requirements

### Requirement: User-defined layers with default build stages
The system SHALL initialize every new project with two default layers (`Completed` and `Planned`) and allow the user to create, rename, reorder, and delete custom layers, as well as choose the active layer for newly placed tiles and components.

#### Scenario: Place items onto the active layer
- **WHEN** the user sets the active layer to `Planned` and places a tile or component
- **THEN** the newly created item is assigned to the `Planned` layer

#### Scenario: Move an existing item to another layer
- **WHEN** the user selects one or more tiles or components and assigns them to a different layer in the inspector or layer panel
- **THEN** the items immediately inherit the target layer's visibility, lock, and ghosting state

#### Scenario: Delete a non-empty layer safely
- **WHEN** the user attempts to delete a layer that still contains items (and at least one other layer remains)
- **THEN** the system either reassigns those items to a fallback layer or prompts the user to choose between reassigning and deleting them, and prevents deleting the final remaining layer

### Requirement: Layer visibility, lock, and ghost display controls
The system SHALL provide per-layer toggles for visibility (show/hide), lock (prevent selection and modification in the viewport), and ghost rendering (translucent/wireframe-accented appearance).

#### Scenario: Toggle ghost mode on the Planned layer
- **WHEN** the user enables ghost mode on the `Planned` layer
- **THEN** all tiles and components on the `Planned` layer render translucently while items on non-ghosted layers (such as `Completed`) remain opaque

#### Scenario: Lock a completed layer against accidental edits
- **WHEN** the user locks the `Completed` layer and clicks or drags over an item on that layer in the viewport
- **THEN** the system prevents selecting, moving, or deleting that item until the layer is unlocked

### Requirement: Per-item build status tracking
The system SHALL associate every placed tile and component with a build status (`Planned`, `Printed`, or `Mounted`) that the user can update from the inspector or Bill of Materials checklist, and SHALL provide a viewport visual mode to distinguish items by build status.

#### Scenario: Mark a planned item as Printed and then Mounted
- **WHEN** the user changes a tile or component's status from `Planned` to `Printed` or `Mounted`
- **THEN** its status badge, Bill of Materials remaining-to-print filter, and status-based viewport visualization update immediately
