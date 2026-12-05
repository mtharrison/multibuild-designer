import { describe, expect, test } from 'bun:test';
import {
  filterCatalog,
  getCatalogItem,
  getComponentAttachmentMode,
  isDrawerKind,
  isShellParentKind,
  MULTIBUILD_CATALOG,
} from './catalog';
import { FILAMENT_PALETTE, getFilamentName } from './filamentPalette';

describe('MultiBuild catalog registry', () => {
  test('Core vs All Parts filtering returns expected subsets', () => {
    const core = filterCatalog({ tier: 'core' });
    const all = filterCatalog({ tier: 'all' });
    expect(core.length).toBeGreaterThanOrEqual(9);
    expect(all.length).toBe(MULTIBUILD_CATALOG.length);
    expect(all.length).toBeGreaterThan(core.length);

    // Core includes hooks, shelves, trays, rails, placeholder, multibin shell/insert/drawers/label
    const coreKinds = new Set(core.map((c) => c.kind));
    expect(coreKinds.has('hook')).toBe(true);
    expect(coreKinds.has('bolt-locked-shelf')).toBe(true);
    expect(coreKinds.has('multibin-shell')).toBe(true);
    expect(coreKinds.has('simple-drawer')).toBe(true);
    expect(coreKinds.has('label-holder')).toBe(true);
    expect(coreKinds.has('gridfinity-adapter')).toBe(false);

    // All includes specialized tops, beams, and cross-compat adapters
    const crossCompat = filterCatalog({ tier: 'all', subsystem: 'cross-compat' });
    expect(crossCompat.map((c) => c.kind)).toEqual([
      'gridfinity-adapter',
      'hsw-adapter',
      'klippt-adapter',
    ]);
  });

  test('attachment modes differentiate peghole, multihole, and shell-child', () => {
    expect(getComponentAttachmentMode('hook')).toBe('peghole');
    expect(getComponentAttachmentMode('peg')).toBe('peghole');
    expect(getComponentAttachmentMode('swivel-hook')).toBe('peghole');
    expect(getComponentAttachmentMode('bolt-locked-shelf')).toBe('multihole');
    expect(getComponentAttachmentMode('multibin-shell')).toBe('multihole');
    expect(getComponentAttachmentMode('multibin-insert')).toBe('shell-child');
    expect(getComponentAttachmentMode('simple-drawer')).toBe('shell-child');
    expect(getComponentAttachmentMode('label-holder')).toBe('shell-child');
    expect(getComponentAttachmentMode('custom-mesh', 'peghole')).toBe('peghole');
  });

  test('shell parent, drawer, dimensions, and hardware rules are accurate', () => {
    expect(isShellParentKind('multibin-shell')).toBe(true);
    expect(isShellParentKind('multibin-extension')).toBe(true);
    expect(isShellParentKind('hook')).toBe(false);
    expect(isDrawerKind('simple-drawer')).toBe(true);
    expect(isDrawerKind('multibin-drawer')).toBe(true);
    expect(isDrawerKind('multibin-insert')).toBe(false);

    const shell = getCatalogItem('multibin-shell')!;
    expect(shell.computeDimensionsMm({ widthLu: 2, depthLu: 1, heightLu: 1.5 })).toEqual([
      100, 75, 50,
    ]);
    expect(shell.hardwareKind).toBe('fix-point');
    expect(shell.hardwareCount({ widthLu: 2 })).toBe(4);
  });

  test('filament palette resolves known and custom colors', () => {
    expect(FILAMENT_PALETTE.length).toBeGreaterThanOrEqual(12);
    expect(getFilamentName('#2b303a')).toBe('Matte Charcoal');
    expect(getFilamentName('#123456')).toBe('#123456');
  });
});
