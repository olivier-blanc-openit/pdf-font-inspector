import { describe, expect, it } from 'vitest';
import {
  ascii,
  buildCff,
  buildSfnt,
  maxpTable,
  nameTable,
  os2Table,
  u16,
  u32,
  windowsName,
} from '../../../test/helpers/font-builders';
import { isSfnt, parseSfnt } from './sfnt';

const u16Array = (values: number[]): number[] => values.flatMap(u16);

const COPYRIGHT = 'Digitized data copyright (c) 2010 Example Foundry.\nCopyright (c) 2012 Another Foundry, Inc.';

describe('parseSfnt', () => {
  it('reads fsType, name records and glyph count of a TrueType program', () => {
    const font = buildSfnt({
      'OS/2': os2Table(0),
      name: nameTable([
        windowsName(0, COPYRIGHT),
        windowsName(7, 'Example Sans is a trademark'),
        windowsName(8, 'Example Foundry'),
        windowsName(13, 'SIL Open Font License 1.1'),
        windowsName(14, 'https://openfontlicense.org'),
      ]),
      maxp: maxpTable(42),
      cmap: [0, 0],
      post: [0, 3, 0, 0],
      glyf: [],
    });
    expect(isSfnt(font)).toBe(true);
    const info = parseSfnt(font);
    expect(info.flavor).toBe('truetype');
    expect(info.fsType).toMatchObject({ raw: 0, usage: 'installable' });
    expect(info.names).toEqual({
      copyright: COPYRIGHT,
      trademark: 'Example Sans is a trademark',
      manufacturer: 'Example Foundry',
      license: 'SIL Open Font License 1.1',
      licenseUrl: 'https://openfontlicense.org',
    });
    expect(info.numGlyphs).toBe(42);
    expect(info.missingTables).toEqual([]);
    expect(info.tables).toEqual(['OS/2', 'cmap', 'glyf', 'maxp', 'name', 'post']);
    expect(info.warnings).toEqual([]);
  });

  it('counts glyphs with outlines in a subset that keeps empty slots', () => {
    const head = new Array(54).fill(0); // indexToLocFormat (offset 50) = 0: short offsets
    // loca short offsets (×2): 0, 20, 20, 20, 40 → glyphs 0 and 3 have outlines
    const info = parseSfnt(buildSfnt({ head, loca: u16Array([0, 10, 10, 10, 20]), maxp: maxpTable(4), glyf: new Array(40).fill(0) }));
    expect(info.numGlyphs).toBe(4);
    expect(info.outlinedGlyphs).toBe(2);
  });

  it('reports missing OS/2 and name tables of a stripped subset', () => {
    const info = parseSfnt(buildSfnt({ maxp: maxpTable(3), glyf: [], loca: [], head: [] }));
    expect(info.fsType).toBeNull();
    expect(info.names).toEqual({});
    expect(info.missingTables).toEqual(['OS/2', 'name', 'cmap', 'post']);
  });

  it('prefers the Windows English record over Mac and other languages', () => {
    const info = parseSfnt(
      buildSfnt({
        name: nameTable([
          { platform: 1, encoding: 0, language: 0, nameId: 0, value: 'Mac copyright' },
          { platform: 3, encoding: 1, language: 0x40c, nameId: 0, value: 'Copyright français' },
          windowsName(0, 'English copyright'),
          { platform: 1, encoding: 0, language: 0, nameId: 8, value: 'Mac only maker' },
        ]),
      }),
    );
    expect(info.names.copyright).toBe('English copyright');
    expect(info.names.manufacturer).toBe('Mac only maker');
  });

  it('decodes Mac Roman records', () => {
    const table = nameTable([{ platform: 1, encoding: 0, language: 0, nameId: 0, value: 'x' }]);
    table[table.length - 1] = 0xa9; // "©" in Mac Roman
    expect(parseSfnt(buildSfnt({ name: table })).names.copyright).toBe('©');
  });

  it('strips control characters from names', () => {
    const info = parseSfnt(buildSfnt({ name: nameTable([windowsName(0, 'A\u0000B\u202EC')]) }));
    expect(info.names.copyright).toBe('ABC');
  });

  it('turns a truncated table into a warning instead of failing', () => {
    const info = parseSfnt(buildSfnt({ 'OS/2': [0, 4, 0, 0], maxp: maxpTable(1) }));
    expect(info.fsType).toBeNull();
    expect(info.numGlyphs).toBe(1);
    expect(info.warnings[0]).toMatch(/Table 'OS\/2' is unreadable/);
  });

  it('ignores a table record that points outside the program', () => {
    const font = buildSfnt({ maxp: maxpTable(1) });
    font.set(u32(0xffff), 12 + 8); // offset of the only table
    const info = parseSfnt(font);
    expect(info.numGlyphs).toBeNull();
    expect(info.warnings[0]).toMatch(/outside/);
  });

  it('parses the CFF table of a CFF-flavored OpenType font', () => {
    const cff = buildCff({ notice: 'Notice text', copyright: 'Copyright text', glyphs: 5 });
    const info = parseSfnt(buildSfnt({ 'CFF ': cff, 'OS/2': os2Table(8), maxp: maxpTable(5) }, 0x4f54544f));
    expect(info.flavor).toBe('cff');
    expect(info.fsType?.usage).toBe('editable');
    expect(info.cff).toMatchObject({ notice: 'Notice text', copyright: 'Copyright text', numGlyphs: 5 });
  });

  it('reads the first font of a collection', () => {
    const inner = buildSfnt({ maxp: maxpTable(7) });
    // ttcf header (12 bytes + 1 offset); table offsets in a collection are absolute.
    const headerSize = 16;
    const shifted = Uint8Array.from(inner);
    const view = new DataView(shifted.buffer);
    view.setUint32(12 + 8, view.getUint32(12 + 8) + headerSize);
    const ttc = Uint8Array.from([...ascii('ttcf'), ...u16(1), ...u16(0), ...u32(1), ...u32(headerSize), ...shifted]);
    const info = parseSfnt(ttc);
    expect(info.collection).toBe(true);
    expect(info.numGlyphs).toBe(7);
  });

  it('rejects data that is not an sfnt', () => {
    expect(isSfnt(Uint8Array.from(ascii('%!PS')))).toBe(false);
    expect(() => parseSfnt(Uint8Array.from(ascii('%!PS-AdobeFont')))).toThrow(/unknown sfnt version/);
    expect(() => parseSfnt(new Uint8Array(2))).toThrow(RangeError);
  });
});
