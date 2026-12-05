import {
  LU_MM,
  MU_MM,
  type AttachmentMode,
  type CatalogSubsystem,
  type CatalogTier,
  type ComponentKind,
  type ComponentParams,
  type HardwareKind,
  type ShellChildSlot,
} from './types';

export interface CatalogItemDef {
  kind: ComponentKind;
  name: string;
  shortName: string;
  description: string;
  tier: CatalogTier;
  subsystem: CatalogSubsystem;
  attachmentMode: AttachmentMode;
  childSlot?: ShellChildSlot;
  isShellParent?: boolean;
  isDrawer?: boolean;
  defaultParams: ComponentParams;
  hardwareKind: HardwareKind;
  /** Number of hardware connectors needed given component params */
  hardwareCount: (params: ComponentParams) => number;
  /** Human-readable parameter summary for BOM grouping */
  formatParamSummary: (params: ComponentParams) => string;
  /** Exact local millimeter dimensions [width, height, depth] before rotation */
  computeDimensionsMm: (params: ComponentParams) => [number, number, number];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const MULTIBUILD_CATALOG: CatalogItemDef[] = [
  // ===================== MULTIBOARD CORE =====================
  {
    kind: 'hook',
    name: 'Peg Click Hook',
    shortName: 'Hook',
    description: 'Small peg-hole curved hook for keys, cables, and light tools (+12.5 mm offset grid).',
    tier: 'core',
    subsystem: 'multiboard',
    attachmentMode: 'peghole',
    defaultParams: { widthMu: 1, heightMu: 1, hookLengthMm: 45 },
    hardwareKind: 'peg-click',
    hardwareCount: () => 1,
    formatParamSummary: (p) => `${p.hookLengthMm ?? 45} mm Peg Click`,
    computeDimensionsMm: (p) => [MU_MM * 0.9, MU_MM * 1.1, clamp(p.hookLengthMm ?? 45, 20, 120)],
  },
  {
    kind: 'peg',
    name: 'Peg Click Tool Peg',
    shortName: 'Peg',
    description: 'Straight cylindrical peg snapping into +12.5 mm small peg holes.',
    tier: 'core',
    subsystem: 'multiboard',
    attachmentMode: 'peghole',
    defaultParams: { widthMu: 1, heightMu: 1, hookLengthMm: 50 },
    hardwareKind: 'peg-click',
    hardwareCount: () => 1,
    formatParamSummary: (p) => `${p.hookLengthMm ?? 50} mm Straight Peg`,
    computeDimensionsMm: (p) => [MU_MM * 0.85, MU_MM * 0.85, clamp(p.hookLengthMm ?? 50, 20, 140)],
  },
  {
    kind: 'bolt-locked-shelf',
    name: 'Bolt-Locked Shelf',
    shortName: 'Shelf',
    description: 'Heavy-duty lipped shelf locked into 25 mm Multiholes with side gussets.',
    tier: 'core',
    subsystem: 'multiboard',
    attachmentMode: 'multihole',
    defaultParams: { widthMu: 6, heightMu: 2, depthMm: 100 },
    hardwareKind: 'bolt-lock',
    hardwareCount: (p) => Math.max(2, Math.ceil((p.widthMu ?? 6) / 2)),
    formatParamSummary: (p) => `${p.widthMu ?? 6}×${p.heightMu ?? 2} MU, ${p.depthMm ?? 100} mm deep`,
    computeDimensionsMm: (p) => [
      clamp(p.widthMu ?? 6, 2, 16) * MU_MM,
      clamp(p.heightMu ?? 2, 1, 6) * MU_MM,
      clamp(p.depthMm ?? 100, 35, 250),
    ],
  },
  {
    kind: 'tray',
    name: 'MultiBoard Tray',
    shortName: 'Tray',
    description: 'Open shallow tray sized in LU (50 mm) increments for parts and hardware.',
    tier: 'core',
    subsystem: 'multiboard',
    attachmentMode: 'multihole',
    defaultParams: { widthLu: 2, depthLu: 1, heightLu: 0.5 },
    hardwareKind: 'weight-bearing-snap',
    hardwareCount: (p) => Math.max(2, Math.ceil((p.widthLu ?? 2) * 2)),
    formatParamSummary: (p) => `${p.widthLu ?? 2}×${p.depthLu ?? 1}×${p.heightLu ?? 0.5} LU`,
    computeDimensionsMm: (p) => [
      clamp(p.widthLu ?? 2, 1, 6) * LU_MM,
      clamp(p.heightLu ?? 0.5, 0.25, 2) * LU_MM,
      clamp(p.depthLu ?? 1, 0.5, 4) * LU_MM,
    ],
  },
  {
    kind: 'rail',
    name: 'MultiBoard Rail',
    shortName: 'Rail',
    description: 'Horizontal mounting rail using Fix Points to carry rail sliders and hanging bins.',
    tier: 'core',
    subsystem: 'multiboard',
    attachmentMode: 'multihole',
    defaultParams: { widthMu: 6, heightMu: 1, depthMm: 18 },
    hardwareKind: 'fix-point',
    hardwareCount: (p) => Math.max(2, Math.ceil((p.widthMu ?? 6) / 2)),
    formatParamSummary: (p) => `${p.widthMu ?? 6} MU Rail`,
    computeDimensionsMm: (p) => [
      clamp(p.widthMu ?? 6, 2, 16) * MU_MM,
      clamp(p.heightMu ?? 1, 1, 2) * MU_MM,
      clamp(p.depthMm ?? 18, 12, 40),
    ],
  },
  {
    kind: 'placeholder',
    name: 'Placeholder Block',
    shortName: 'Placeholder',
    description: 'Custom W×H×D millimeter block for clearance checks and unmodeled tools.',
    tier: 'core',
    subsystem: 'multiboard',
    attachmentMode: 'multihole',
    defaultParams: { widthMu: 4, heightMu: 3, depthMm: 75, labelText: 'Custom Box' },
    hardwareKind: 'none',
    hardwareCount: () => 0,
    formatParamSummary: (p) =>
      `${(p.widthMu ?? 4) * MU_MM}×${(p.heightMu ?? 3) * MU_MM}×${p.depthMm ?? 75} mm`,
    computeDimensionsMm: (p) => [
      clamp(p.widthMu ?? 4, 1, 16) * MU_MM,
      clamp(p.heightMu ?? 3, 1, 16) * MU_MM,
      clamp(p.depthMm ?? 75, 10, 400),
    ],
  },

  // ===================== MULTIBOARD ALL PARTS =====================
  {
    kind: 'swivel-hook',
    name: 'Swivel Hook',
    shortName: 'Swivel Hook',
    description: 'Articulated double-arm swivel peg hook on +12.5 mm small peg holes.',
    tier: 'all',
    subsystem: 'multiboard',
    attachmentMode: 'peghole',
    defaultParams: { widthMu: 1, heightMu: 1, hookLengthMm: 60 },
    hardwareKind: 'peg-click',
    hardwareCount: () => 1,
    formatParamSummary: (p) => `${p.hookLengthMm ?? 60} mm Swivel`,
    computeDimensionsMm: (p) => [MU_MM * 1.1, MU_MM * 1.1, clamp(p.hookLengthMm ?? 60, 25, 120)],
  },
  {
    kind: 'modular-shelf',
    name: 'Modular Shelf',
    shortName: 'Mod Shelf',
    description: 'Expandable ribbed modular shelf with Multihole top perforations.',
    tier: 'all',
    subsystem: 'multiboard',
    attachmentMode: 'multihole',
    defaultParams: { widthMu: 8, heightMu: 2, depthMm: 125 },
    hardwareKind: 'bolt-lock',
    hardwareCount: (p) => Math.max(2, Math.ceil((p.widthMu ?? 8) / 2)),
    formatParamSummary: (p) => `${p.widthMu ?? 8}×${p.heightMu ?? 2} MU Modular, ${p.depthMm ?? 125} mm`,
    computeDimensionsMm: (p) => [
      clamp(p.widthMu ?? 8, 2, 16) * MU_MM,
      clamp(p.heightMu ?? 2, 1, 6) * MU_MM,
      clamp(p.depthMm ?? 125, 50, 250),
    ],
  },
  {
    kind: 'bracket',
    name: 'Support Bracket',
    shortName: 'Bracket',
    description: 'Triangulated wall bracket for heavy shelves, spools, or power strips.',
    tier: 'all',
    subsystem: 'multiboard',
    attachmentMode: 'multihole',
    defaultParams: { widthMu: 1, heightMu: 4, depthMm: 120 },
    hardwareKind: 'bolt-lock',
    hardwareCount: (p) => Math.max(2, Math.ceil((p.heightMu ?? 4) / 2)),
    formatParamSummary: (p) => `${p.heightMu ?? 4} MU × ${p.depthMm ?? 120} mm`,
    computeDimensionsMm: (p) => [
      clamp(p.widthMu ?? 1, 1, 3) * MU_MM,
      clamp(p.heightMu ?? 4, 2, 8) * MU_MM,
      clamp(p.depthMm ?? 120, 40, 250),
    ],
  },
  {
    kind: 'rail-slider',
    name: 'Rail Slider',
    shortName: 'Slider',
    description: 'Slide-on carriage mount for MultiBoard rails.',
    tier: 'all',
    subsystem: 'multiboard',
    attachmentMode: 'multihole',
    defaultParams: { widthMu: 2, heightMu: 1, depthMm: 28 },
    hardwareKind: 'fix-point',
    hardwareCount: () => 1,
    formatParamSummary: (p) => `${p.widthMu ?? 2} MU Slider`,
    computeDimensionsMm: (p) => [
      clamp(p.widthMu ?? 2, 1, 6) * MU_MM,
      MU_MM * 1.1,
      clamp(p.depthMm ?? 28, 18, 60),
    ],
  },
  {
    kind: 'rail-plate',
    name: 'Rail Plate',
    shortName: 'Rail Plate',
    description: 'LU-sized vertical plate with integrated horizontal rail track.',
    tier: 'all',
    subsystem: 'multiboard',
    attachmentMode: 'multihole',
    defaultParams: { widthLu: 2, heightLu: 1, depthMm: 16 },
    hardwareKind: 'fix-point',
    hardwareCount: (p) => Math.max(2, (p.widthLu ?? 2) * 2),
    formatParamSummary: (p) => `${p.widthLu ?? 2}×${p.heightLu ?? 1} LU`,
    computeDimensionsMm: (p) => [
      clamp(p.widthLu ?? 2, 1, 6) * LU_MM,
      clamp(p.heightLu ?? 1, 1, 4) * LU_MM,
      clamp(p.depthMm ?? 16, 12, 30),
    ],
  },
  {
    kind: 'beam',
    name: 'Structural Beam',
    shortName: 'Beam',
    description: 'L / I / X / T structural Multihole beam for framing and standoffs.',
    tier: 'all',
    subsystem: 'multiboard',
    attachmentMode: 'multihole',
    defaultParams: { widthMu: 6, heightMu: 1, depthMm: 25, beamShape: 'L' },
    hardwareKind: 'bolt-lock',
    hardwareCount: (p) => Math.max(2, Math.ceil((p.widthMu ?? 6) / 3)),
    formatParamSummary: (p) => `${p.beamShape ?? 'L'}-Beam ${p.widthMu ?? 6} MU`,
    computeDimensionsMm: (p) => [
      clamp(p.widthMu ?? 6, 2, 16) * MU_MM,
      clamp(p.heightMu ?? 1, 1, 4) * MU_MM,
      clamp(p.depthMm ?? 25, 15, 75),
    ],
  },
  {
    kind: 'bar',
    name: 'Tool Bar',
    shortName: 'Tool Bar',
    description: 'Elevated cylindrical/hex horizontal bar for hanging clips and calipers.',
    tier: 'all',
    subsystem: 'multiboard',
    attachmentMode: 'multihole',
    defaultParams: { widthMu: 8, heightMu: 1, depthMm: 45 },
    hardwareKind: 'weight-bearing-snap',
    hardwareCount: () => 2,
    formatParamSummary: (p) => `${p.widthMu ?? 8} MU Bar (${p.depthMm ?? 45} mm standoff)`,
    computeDimensionsMm: (p) => [
      clamp(p.widthMu ?? 8, 2, 16) * MU_MM,
      MU_MM,
      clamp(p.depthMm ?? 45, 25, 100),
    ],
  },
  {
    kind: 'snap-mount',
    name: 'Fix Point / Snap Mount',
    shortName: 'Fix Point',
    description: 'Standalone Weight-Bearing Snap / Fix Point mount block.',
    tier: 'all',
    subsystem: 'multiboard',
    attachmentMode: 'multihole',
    defaultParams: { widthMu: 1, heightMu: 1, depthMm: 14 },
    hardwareKind: 'fix-point',
    hardwareCount: () => 1,
    formatParamSummary: () => '1 MU Fix Point',
    computeDimensionsMm: () => [MU_MM, MU_MM, 14],
  },

  // ===================== MULTIBIN CORE =====================
  {
    kind: 'multibin-shell',
    name: 'MultiBin Shell',
    shortName: 'Bin Shell',
    description: 'Modular LU container shell (Topped Rail / Topless Rail / Simple) that accepts inserts, drawers, tops, lids & labels.',
    tier: 'core',
    subsystem: 'multibin',
    attachmentMode: 'multihole',
    isShellParent: true,
    defaultParams: { widthLu: 2, depthLu: 1, heightLu: 1.5, shellWallStyle: 'topped-rail' },
    hardwareKind: 'fix-point',
    hardwareCount: (p) => Math.max(2, Math.ceil((p.widthLu ?? 2) * 2)),
    formatParamSummary: (p) =>
      `${p.widthLu ?? 2}×${p.depthLu ?? 1}×${p.heightLu ?? 1.5} LU (${p.shellWallStyle ?? 'topped-rail'})`,
    computeDimensionsMm: (p) => [
      clamp(p.widthLu ?? 2, 1, 4) * LU_MM,
      clamp(p.heightLu ?? 1.5, 0.25, 4) * LU_MM,
      clamp(p.depthLu ?? 1, 1, 4) * LU_MM,
    ],
  },
  {
    kind: 'multibin-insert',
    name: 'MultiBin Insert',
    shortName: 'Bin Insert',
    description: 'Drop-in interior insert (Bin, Bowl, Divided, Tool/Card) snapping inside a MultiBin Shell.',
    tier: 'core',
    subsystem: 'multibin',
    attachmentMode: 'shell-child',
    childSlot: 'interior',
    defaultParams: { widthLu: 2, depthLu: 1, heightLu: 1, insertStyle: 'bin', dividerCount: 2 },
    hardwareKind: 'none',
    hardwareCount: () => 0,
    formatParamSummary: (p) =>
      `${p.widthLu ?? 2}×${p.depthLu ?? 1}×${p.heightLu ?? 1} LU (${p.insertStyle ?? 'bin'})`,
    computeDimensionsMm: (p) => [
      clamp(p.widthLu ?? 2, 1, 4) * LU_MM - 6,
      clamp(p.heightLu ?? 1, 0.25, 4) * LU_MM - 4,
      clamp(p.depthLu ?? 1, 1, 4) * LU_MM - 6,
    ],
  },
  {
    kind: 'simple-drawer',
    name: 'Simple Drawer',
    shortName: 'Simple Drawer',
    description: 'Sliding drawer inside a MultiBin Shell with interactive Open % pull-out preview.',
    tier: 'core',
    subsystem: 'multibin',
    attachmentMode: 'shell-child',
    childSlot: 'interior',
    isDrawer: true,
    defaultParams: { widthLu: 2, depthLu: 1, heightLu: 1 },
    hardwareKind: 'none',
    hardwareCount: () => 0,
    formatParamSummary: (p) => `${p.widthLu ?? 2}×${p.depthLu ?? 1}×${p.heightLu ?? 1} LU Simple`,
    computeDimensionsMm: (p) => [
      clamp(p.widthLu ?? 2, 1, 4) * LU_MM - 6,
      clamp(p.heightLu ?? 1, 0.5, 4) * LU_MM - 6,
      clamp(p.depthLu ?? 1, 1, 4) * LU_MM - 4,
    ],
  },
  {
    kind: 'multibin-drawer',
    name: 'Modular MultiBin Drawer',
    shortName: 'Mod Drawer',
    description: 'Divided modular drawer with integrated pull handle, label bay, and Open % travel preview.',
    tier: 'core',
    subsystem: 'multibin',
    attachmentMode: 'shell-child',
    childSlot: 'interior',
    isDrawer: true,
    defaultParams: { widthLu: 2, depthLu: 2, heightLu: 1, dividerCount: 2 },
    hardwareKind: 'none',
    hardwareCount: () => 0,
    formatParamSummary: (p) =>
      `${p.widthLu ?? 2}×${p.depthLu ?? 2}×${p.heightLu ?? 1} LU Modular`,
    computeDimensionsMm: (p) => [
      clamp(p.widthLu ?? 2, 1, 4) * LU_MM - 6,
      clamp(p.heightLu ?? 1, 0.5, 4) * LU_MM - 6,
      clamp(p.depthLu ?? 2, 1, 4) * LU_MM - 4,
    ],
  },
  {
    kind: 'label-holder',
    name: 'MultiBin Label Holder',
    shortName: 'Label Holder',
    description: 'Clip-on front label holder snapping flush to a MultiBin Shell front lip.',
    tier: 'core',
    subsystem: 'multibin',
    attachmentMode: 'shell-child',
    childSlot: 'front',
    defaultParams: { widthLu: 2, labelText: 'M3 Screws' },
    hardwareKind: 'none',
    hardwareCount: () => 0,
    formatParamSummary: (p) => `${p.widthLu ?? 2} LU${p.labelText ? ` ("${p.labelText}")` : ''}`,
    computeDimensionsMm: (p) => [clamp(p.widthLu ?? 2, 1, 4) * LU_MM * 0.8, 18, 6],
  },

  // ===================== MULTIBIN ALL PARTS =====================
  {
    kind: 'multibin-extension',
    name: 'Click-In Shell Extension',
    shortName: 'Shell Ext.',
    description: 'Stackable vertical shell extension clicking onto the top rim of a MultiBin Shell.',
    tier: 'all',
    subsystem: 'multibin',
    attachmentMode: 'shell-child',
    childSlot: 'top',
    isShellParent: true,
    defaultParams: { widthLu: 2, depthLu: 1, heightLu: 1, shellWallStyle: 'topped-rail' },
    hardwareKind: 'none',
    hardwareCount: () => 0,
    formatParamSummary: (p) => `${p.widthLu ?? 2}×${p.depthLu ?? 1}×${p.heightLu ?? 1} LU Click-In`,
    computeDimensionsMm: (p) => [
      clamp(p.widthLu ?? 2, 1, 4) * LU_MM,
      clamp(p.heightLu ?? 1, 0.25, 4) * LU_MM,
      clamp(p.depthLu ?? 1, 1, 4) * LU_MM,
    ],
  },
  {
    kind: 'multibin-top',
    name: 'MultiBin Organizer Top',
    shortName: 'Bin Top',
    description: 'Specialized organizer top (Markers, USB/SD, Drivers, Dremel, Breadboard) snapping onto a Shell top.',
    tier: 'all',
    subsystem: 'multibin',
    attachmentMode: 'shell-child',
    childSlot: 'top',
    defaultParams: { widthLu: 2, depthLu: 1, topStyle: 'marker' },
    hardwareKind: 'none',
    hardwareCount: () => 0,
    formatParamSummary: (p) => `${p.widthLu ?? 2}×${p.depthLu ?? 1} LU (${p.topStyle ?? 'marker'})`,
    computeDimensionsMm: (p) => [
      clamp(p.widthLu ?? 2, 1, 4) * LU_MM,
      10,
      clamp(p.depthLu ?? 1, 1, 4) * LU_MM,
    ],
  },
  {
    kind: 'bin-divider',
    name: 'Bin Divider',
    shortName: 'Divider',
    description: 'Slotted internal partition snapping inside a MultiBin Shell or Drawer.',
    tier: 'all',
    subsystem: 'multibin',
    attachmentMode: 'shell-child',
    childSlot: 'interior',
    defaultParams: { widthLu: 2, depthLu: 1, heightLu: 1, dividerCount: 2 },
    hardwareKind: 'none',
    hardwareCount: () => 0,
    formatParamSummary: (p) => `${p.dividerCount ?? 2}-Bay Divider (${p.heightLu ?? 1} LU)`,
    computeDimensionsMm: (p) => [
      clamp(p.widthLu ?? 2, 1, 4) * LU_MM - 8,
      clamp(p.heightLu ?? 1, 0.25, 4) * LU_MM - 8,
      clamp(p.depthLu ?? 1, 1, 4) * LU_MM - 8,
    ],
  },
  {
    kind: 'drop-in-lid',
    name: 'Drop-In Lid',
    shortName: 'Lid',
    description: 'Flush dust-cover lid seating cleanly in the top lip of a MultiBin Shell.',
    tier: 'all',
    subsystem: 'multibin',
    attachmentMode: 'shell-child',
    childSlot: 'top',
    defaultParams: { widthLu: 2, depthLu: 1 },
    hardwareKind: 'none',
    hardwareCount: () => 0,
    formatParamSummary: (p) => `${p.widthLu ?? 2}×${p.depthLu ?? 1} LU Lid`,
    computeDimensionsMm: (p) => [
      clamp(p.widthLu ?? 2, 1, 4) * LU_MM - 2,
      6,
      clamp(p.depthLu ?? 1, 1, 4) * LU_MM - 2,
    ],
  },
  {
    kind: 'stacking-plate',
    name: 'Stacking Plate',
    shortName: 'Stack Plate',
    description: 'Interlocking top adapter plate for stacking smaller bins on top of a MultiBin Shell.',
    tier: 'all',
    subsystem: 'multibin',
    attachmentMode: 'shell-child',
    childSlot: 'top',
    isShellParent: true,
    defaultParams: { widthLu: 2, depthLu: 1 },
    hardwareKind: 'none',
    hardwareCount: () => 0,
    formatParamSummary: (p) => `${p.widthLu ?? 2}×${p.depthLu ?? 1} LU Stacking Plate`,
    computeDimensionsMm: (p) => [
      clamp(p.widthLu ?? 2, 1, 4) * LU_MM,
      8,
      clamp(p.depthLu ?? 1, 1, 4) * LU_MM,
    ],
  },
  {
    kind: 'multibin-grid',
    name: 'MultiBin Baseplate Grid',
    shortName: 'Bin Grid',
    description: 'LU-grid wall or shelf baseplate (1–6 LU) for snapping MultiBin Shells.',
    tier: 'all',
    subsystem: 'multibin',
    attachmentMode: 'multihole',
    defaultParams: { widthLu: 3, heightLu: 2, depthMm: 10 },
    hardwareKind: 'fix-point',
    hardwareCount: (p) => Math.max(4, (p.widthLu ?? 3) * (p.heightLu ?? 2)),
    formatParamSummary: (p) => `${p.widthLu ?? 3}×${p.heightLu ?? 2} LU Grid`,
    computeDimensionsMm: (p) => [
      clamp(p.widthLu ?? 3, 1, 6) * LU_MM,
      clamp(p.heightLu ?? 2, 1, 6) * LU_MM,
      clamp(p.depthMm ?? 10, 6, 20),
    ],
  },

  // ===================== CROSS-COMPATIBILITY ALL PARTS =====================
  {
    kind: 'gridfinity-adapter',
    name: 'Gridfinity Adapter Plate',
    shortName: 'Gridfinity',
    description: 'MultiBoard-to-Gridfinity (42 mm pitch) horizontal shelf adapter.',
    tier: 'all',
    subsystem: 'cross-compat',
    attachmentMode: 'multihole',
    defaultParams: { widthMu: 6, heightMu: 1, depthMm: 90 },
    hardwareKind: 'bolt-lock',
    hardwareCount: () => 2,
    formatParamSummary: (p) => `${p.widthMu ?? 6} MU × ${p.depthMm ?? 90} mm Gridfinity`,
    computeDimensionsMm: (p) => [
      clamp(p.widthMu ?? 6, 2, 12) * MU_MM,
      clamp(p.heightMu ?? 1, 1, 3) * MU_MM,
      clamp(p.depthMm ?? 90, 46, 220),
    ],
  },
  {
    kind: 'hsw-adapter',
    name: 'HSW Hex Adapter',
    shortName: 'HSW Adapter',
    description: 'Hexagonal Storage Wall socket adapter mounted onto 25 mm Multiholes.',
    tier: 'all',
    subsystem: 'cross-compat',
    attachmentMode: 'multihole',
    defaultParams: { widthMu: 2, heightMu: 2, depthMm: 16 },
    hardwareKind: 'weight-bearing-snap',
    hardwareCount: () => 2,
    formatParamSummary: (p) => `${p.widthMu ?? 2}×${p.heightMu ?? 2} MU HSW`,
    computeDimensionsMm: (p) => [
      clamp(p.widthMu ?? 2, 1, 6) * MU_MM,
      clamp(p.heightMu ?? 2, 1, 6) * MU_MM,
      clamp(p.depthMm ?? 16, 10, 30),
    ],
  },
  {
    kind: 'klippt-adapter',
    name: 'KLIPPT / Skådis Adapter',
    shortName: 'KLIPPT',
    description: 'Adapter strip enabling IKEA Skådis / KLIPPT hooks on MultiBoard plates.',
    tier: 'all',
    subsystem: 'cross-compat',
    attachmentMode: 'multihole',
    defaultParams: { widthMu: 4, heightMu: 2, depthMm: 14 },
    hardwareKind: 'weight-bearing-snap',
    hardwareCount: () => 2,
    formatParamSummary: (p) => `${p.widthMu ?? 4}×${p.heightMu ?? 2} MU KLIPPT`,
    computeDimensionsMm: (p) => [
      clamp(p.widthMu ?? 4, 2, 12) * MU_MM,
      clamp(p.heightMu ?? 2, 1, 6) * MU_MM,
      clamp(p.depthMm ?? 14, 10, 28),
    ],
  },
];

const CATALOG_MAP = new Map<ComponentKind, CatalogItemDef>(
  MULTIBUILD_CATALOG.map((item) => [item.kind, item])
);

export function getCatalogItem(kind: ComponentKind): CatalogItemDef | undefined {
  return CATALOG_MAP.get(kind);
}

export function filterCatalog(options: {
  tier?: CatalogTier;
  subsystem?: CatalogSubsystem | 'all';
  query?: string;
}): CatalogItemDef[] {
  const { tier = 'all', subsystem = 'all', query = '' } = options;
  const q = query.trim().toLowerCase();
  return MULTIBUILD_CATALOG.filter((item) => {
    if (tier === 'core' && item.tier !== 'core') return false;
    if (subsystem !== 'all' && item.subsystem !== subsystem) return false;
    if (q) {
      const haystack = `${item.name} ${item.shortName} ${item.description} ${item.kind}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function isShellParentKind(kind: ComponentKind): boolean {
  return Boolean(CATALOG_MAP.get(kind)?.isShellParent);
}

export function isDrawerKind(kind: ComponentKind): boolean {
  return Boolean(CATALOG_MAP.get(kind)?.isDrawer);
}

export function getComponentAttachmentMode(
  kind: ComponentKind,
  customMode?: 'multihole' | 'peghole'
): AttachmentMode {
  if (kind === 'custom-mesh') return customMode ?? 'multihole';
  return CATALOG_MAP.get(kind)?.attachmentMode ?? 'multihole';
}
