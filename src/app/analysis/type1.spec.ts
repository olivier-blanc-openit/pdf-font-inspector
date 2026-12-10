import { describe, expect, it } from 'vitest';
import { ascii } from '../../../test/helpers/font-builders';
import { cleartextPart, isType1, parseType1 } from './type1';

const CLEARTEXT = `%!PS-AdobeFont-1.0: NimbusSans-Regular 1.00
/FontInfo 10 dict dup begin
/Notice (Copyright \\(URW\\)++,Copyright 1999 by \\(URW\\)++ Design & Development) readonly def
/Copyright (Copyright \\050c\\051 2020 Example) readonly def
/FullName (Nimbus Sans Regular) readonly def
/FamilyName (Nimbus Sans) readonly def
/FSType 4 def
end readonly def
/FontName /NimbusSans-Regular def
currentfile eexec
`;

describe('parseType1', () => {
  const bytes = Uint8Array.from([...ascii(CLEARTEXT), 0xde, 0xad, 0xbe, 0xef]);

  it('reads the cleartext FontInfo entries', () => {
    expect(isType1(bytes)).toBe(true);
    const info = parseType1(bytes, CLEARTEXT.length);
    expect(info).toMatchObject({
      fontName: 'NimbusSans-Regular',
      notice: 'Copyright (URW)++,Copyright 1999 by (URW)++ Design & Development',
      copyright: 'Copyright (c) 2020 Example',
      fullName: 'Nimbus Sans Regular',
      familyName: 'Nimbus Sans',
    });
    expect(info.fsType?.usage).toBe('preview-print');
  });

  it('finds the cleartext part without Length1', () => {
    expect(cleartextPart(bytes).length).toBe(CLEARTEXT.length - 1);
  });

  it('strips a PFB segment header', () => {
    const size = CLEARTEXT.length;
    const pfb = Uint8Array.from([0x80, 0x01, size & 0xff, size >> 8, 0, 0, ...ascii(CLEARTEXT)]);
    expect(isType1(pfb)).toBe(true);
    expect(parseType1(pfb).fontName).toBe('NimbusSans-Regular');
  });

  it('returns nothing for missing keys', () => {
    const info = parseType1(Uint8Array.from(ascii('%!FontType1\n/FontName /X def\n')));
    expect(info).toEqual({
      fontName: 'X',
      notice: undefined,
      copyright: undefined,
      fullName: undefined,
      familyName: undefined,
      fsType: null,
    });
  });
});
