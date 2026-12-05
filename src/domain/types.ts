export const MU_MM = 25;
export const LU_MM = 50; // 1 LU = 2 MU = 50 mm
export const PLATE_THICKNESS_MM = 6.4;
export const WALL_THICKNESS_MM = 80;

export interface Point2D {
  x: number;
  y: number;
}

export type Vec3 = [number, number, number];

export interface AABB3D {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export type DisplayUnit = 'mm' | 'cm' | 'in';

export type BuildStatus = 'planned' | 'printed' | 'mounted';

export type PlateStyle = 'octagon' | 'square';

export type PlateOuterShape = 'regular' | 'interfitted';

export type EffectivePlateRole =
  | 'center'
  | 'top-edge'
  | 'right-edge'
  | 'bottom-edge'
  | 'left-edge'
  | 'top-left-corner'
  | 'top-right-corner'
  | 'bottom-left-corner'
  | 'bottom-right-corner';

export type PlateRole = 'auto' | EffectivePlateRole;

export type MountType =
  | 'screw-on'
  | 'command-strip'
  | 'vhb-tape'
  | 'cleat'
  | 'free-standing';

export type TileConnectionType =
  | 'mounting-pillar'
  | 'ds-snaps'
  | 'regular-snaps'
  | 'bolt-locked';

export type MountOffsetMm = 0 | 6.25 | 12.5;

export interface MountConfig {
  mountType: MountType;
  tileConnection: TileConnectionType;
  offsetMm: MountOffsetMm;
}

export interface PrinterBedConfig {
  widthMm: number;
  heightMm: number;
  label: string;
}

export type ObstacleKind = 'outlet' | 'switch' | 'window' | 'vent' | 'custom';

export interface WallObstacle {
  id: string;
  label: string;
  kind: ObstacleKind;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  depthMm: number;
}

export type ReferenceObjectKind = 'desk' | 'monitor' | 'workbench' | 'custom';

export interface ReferenceObject {
  id: string;
  label: string;
  kind: ReferenceObjectKind;
  xMm: number;
  yMm: number;
  zMm: number; // Distance in front of wall plane (Z=0) to back face of reference object
  widthMm: number;
  heightMm: number;
  depthMm: number; // Extent forward along +Z
  colorHex: string;
}

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  ghost: boolean;
  order: number;
}

export interface Plate {
  id: string;
  style: PlateStyle;
  outerShape: PlateOuterShape;
  role: PlateRole;
  gx: number; // Integer MU coordinate
  gy: number; // Integer MU coordinate
  widthMu: number; // 1..16 (even for square plates)
  heightMu: number; // 1..16 (even for square plates)
  colorHex: string;
  layerId: string;
  buildStatus: BuildStatus;
}

export type CatalogTier = 'core' | 'all';
export type CatalogSubsystem = 'multiboard' | 'multibin' | 'cross-compat' | 'custom';
export type AttachmentMode = 'multihole' | 'peghole' | 'shell-child';
export type ShellChildSlot = 'interior' | 'top' | 'front';
export type HardwareKind =
  | 'fix-point'
  | 'weight-bearing-snap'
  | 'bolt-lock'
  | 'peg-click'
  | 'none';

export type ComponentKind =
  // MultiBoard Core
  | 'hook'
  | 'peg'
  | 'bolt-locked-shelf'
  | 'tray'
  | 'rail'
  | 'placeholder'
  // MultiBoard All
  | 'swivel-hook'
  | 'modular-shelf'
  | 'bracket'
  | 'rail-slider'
  | 'rail-plate'
  | 'beam'
  | 'bar'
  | 'snap-mount'
  // MultiBin Core
  | 'multibin-shell'
  | 'multibin-insert'
  | 'simple-drawer'
  | 'multibin-drawer'
  | 'label-holder'
  // MultiBin All
  | 'multibin-extension'
  | 'multibin-top'
  | 'bin-divider'
  | 'drop-in-lid'
  | 'stacking-plate'
  | 'multibin-grid'
  // Cross-Compat All
  | 'gridfinity-adapter'
  | 'hsw-adapter'
  | 'klippt-adapter'
  // Custom imported mesh
  | 'custom-mesh';

export type ShellWallStyle = 'topped-rail' | 'topless-rail' | 'simple';
export type InsertStyle = 'bin' | 'bowl' | 'divided' | 'tool-card';
export type TopStyle = 'marker' | 'usb-sd' | 'driver' | 'dremel' | 'breadboard';
export type BeamShape = 'L' | 'I' | 'X' | 'T';

export interface ComponentParams {
  widthMu?: number;
  heightMu?: number;
  depthMm?: number;
  widthLu?: number;
  depthLu?: number;
  heightLu?: number;
  shellWallStyle?: ShellWallStyle;
  insertStyle?: InsertStyle;
  topStyle?: TopStyle;
  beamShape?: BeamShape;
  hookLengthMm?: number;
  dividerCount?: number;
  labelText?: string;
}

export interface PlacedComponent {
  id: string;
  kind: ComponentKind;
  label?: string;
  /** MU grid coordinate (integer for multihole, n+0.5 for peghole, inherited from parent when attached) */
  gx: number;
  gy: number;
  rotationDeg: 0 | 90 | 180 | 270;
  params: ComponentParams;
  parentId?: string | null;
  childSlot?: ShellChildSlot;
  /** 0..1 fraction of usable travel depth for drawers */
  openRatio?: number;
  customAssetId?: string;
  colorHex: string;
  layerId: string;
  buildStatus: BuildStatus;
}

export interface CustomMeshAssetMeta {
  id: string;
  name: string;
  format: 'stl' | '3mf';
  fileName: string;
  sourceUnit: DisplayUnit;
  unitScale: number;
  rotationDeg: [number, number, number];
  alignBackFace: boolean;
  anchorOffsetMm: [number, number];
  attachmentMode: 'multihole' | 'peghole';
  boundsMm: [number, number, number]; // [width, height, depth]
  triangleCount: number;
  createdAt: number;
}

export interface ProjectDocument {
  id: string;
  name: string;
  schemaVersion: 1;
  updatedAt: number;
  wallPolygon: Point2D[];
  displayUnit: DisplayUnit;
  printerBedMm: PrinterBedConfig;
  mountConfig: MountConfig;
  gridOriginMm: Point2D;
  obstacles: WallObstacle[];
  referenceObjects: ReferenceObject[];
  layers: Layer[];
  plates: Plate[];
  components: PlacedComponent[];
  customAssets: CustomMeshAssetMeta[];
}

export type ValidationSeverity = 'error' | 'warning';

export type ValidationCode =
  | 'plate-overlap'
  | 'plate-out-of-bounds'
  | 'plate-obstacle'
  | 'plate-printer-bed'
  | 'component-collision'
  | 'component-reference-collision'
  | 'component-obstacle'
  | 'component-unsupported'
  | 'drawer-collision';

export interface ValidationIssue {
  id: string;
  entityId: string;
  entityType: 'plate' | 'component';
  code: ValidationCode;
  severity: ValidationSeverity;
  message: string;
  relatedIds?: string[];
}

export type ValidationMap = Record<string, ValidationIssue[]>;

export interface FilamentSwatch {
  id: string;
  name: string;
  hex: string;
  finish: 'matte' | 'gloss' | 'metallic';
}

export interface BomLineItem {
  key: string;
  category: 'plate' | 'wall-mount' | 'hardware' | 'component' | 'custom';
  name: string;
  detail: string;
  colorHex: string | null;
  colorName: string | null;
  quantity: number;
  entityIds: string[];
  statuses: Record<BuildStatus, number>;
}
