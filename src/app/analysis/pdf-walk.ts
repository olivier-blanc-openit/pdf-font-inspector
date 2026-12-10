import { PDFArray, PDFContext, PDFDict, PDFName, PDFObject, PDFRef, PDFStream } from '@cantoo/pdf-lib';

/** Resolves an indirect reference (once); other objects are returned as is. */
export function resolve(context: PDFContext, value: PDFObject | undefined): PDFObject | undefined {
  return value instanceof PDFRef ? context.lookup(value) : value;
}

export function dictValue(context: PDFContext, dict: PDFDict | undefined, key: string): PDFObject | undefined {
  return dict ? resolve(context, dict.get(PDFName.of(key))) : undefined;
}

export function dictOf(context: PDFContext, dict: PDFDict | undefined, key: string): PDFDict | undefined {
  const value = dictValue(context, dict, key);
  return value instanceof PDFDict ? value : undefined;
}

export function nameOf(context: PDFContext, dict: PDFDict | undefined, key: string): string | undefined {
  const value = dictValue(context, dict, key);
  return value instanceof PDFName ? value.decodeText() : undefined;
}

/** Dictionary of a stream, or the object itself if it is a dictionary. */
export function asDict(value: PDFObject | undefined): PDFDict | undefined {
  if (value instanceof PDFStream) return value.dict;
  return value instanceof PDFDict ? value : undefined;
}

export interface PageNode {
  readonly dict: PDFDict;
  /** Page resources, inherited from the page tree when the page has none. */
  readonly resources: PDFDict | undefined;
}

/** Leaves of the page tree, in reading order, with inherited resources. Protected against cycles. */
export function listPages(context: PDFContext, catalog: PDFDict): PageNode[] {
  const pages: PageNode[] = [];
  const seen = new Set<PDFObject>();
  const walk = (node: PDFDict, inherited: PDFDict | undefined, depth: number): void => {
    if (seen.has(node) || depth > 256) return;
    seen.add(node);
    const resources = dictOf(context, node, 'Resources') ?? inherited;
    const kids = dictValue(context, node, 'Kids');
    if (nameOf(context, node, 'Type') !== 'Page' && kids instanceof PDFArray) {
      for (const kid of kids.asArray()) {
        const child = resolve(context, kid);
        if (child instanceof PDFDict) walk(child, resources, depth + 1);
      }
      return;
    }
    pages.push({ dict: node, resources });
  };
  const root = dictOf(context, catalog, 'Pages');
  if (root) walk(root, undefined, 0);
  return pages;
}

/** A font dictionary reached from a page, with its identity. */
export interface ReachedFont {
  readonly id: string;
  readonly ref: PDFRef | null;
  readonly dict: PDFDict;
}

export function refId(ref: PDFRef): string {
  return `${ref.objectNumber} ${ref.generationNumber} R`;
}

/**
 * Finds the fonts declared for each page: page resources (inherited), form
 * XObjects and tiling patterns (recursively), Type 3 font resources, ExtGState
 * fonts and annotation appearance streams.
 */
export class FontUsageWalker {
  /** Font id → 0-based page indexes. */
  readonly usage = new Map<string, Set<number>>();
  /** Every font dictionary reached, by id. */
  readonly reached = new Map<string, ReachedFont>();
  private readonly inlineIds = new WeakMap<PDFDict, string>();
  private inlineCount = 0;

  constructor(private readonly context: PDFContext) {}

  walkPage(page: PageNode, pageIndex: number): void {
    const visited = new Set<PDFObject>();
    this.visitResources(page.resources, pageIndex, visited);
    const annots = dictValue(this.context, page.dict, 'Annots');
    if (!(annots instanceof PDFArray)) return;
    for (const item of annots.asArray()) {
      const annot = resolve(this.context, item);
      if (!(annot instanceof PDFDict)) continue;
      const appearances = dictOf(this.context, annot, 'AP');
      for (const key of ['N', 'R', 'D']) {
        const appearance = dictValue(this.context, appearances, key);
        if (appearance instanceof PDFStream) {
          this.visitForm(appearance, pageIndex, visited);
        } else if (appearance instanceof PDFDict) {
          // Appearance states (e.g. /On /Off of a checkbox).
          for (const [, state] of appearance.entries()) {
            const stream = resolve(this.context, state);
            if (stream instanceof PDFStream) this.visitForm(stream, pageIndex, visited);
          }
        }
      }
    }
  }

  /** Records a font found outside the page tree (e.g. AcroForm /DR). */
  recordUnattached(value: PDFObject): void {
    this.identify(value);
  }

  private identify(value: PDFObject): ReachedFont | undefined {
    const ref = value instanceof PDFRef ? value : null;
    const dict = resolve(this.context, value);
    if (!(dict instanceof PDFDict)) return undefined;
    let id: string;
    if (ref) {
      id = refId(ref);
    } else {
      id = this.inlineIds.get(dict) ?? `inline-${++this.inlineCount}`;
      this.inlineIds.set(dict, id);
    }
    const font: ReachedFont = this.reached.get(id) ?? { id, ref, dict };
    this.reached.set(id, font);
    return font;
  }

  private recordFont(value: PDFObject, pageIndex: number, visited: Set<PDFObject>): void {
    const font = this.identify(value);
    if (!font) return;
    let pages = this.usage.get(font.id);
    if (!pages) this.usage.set(font.id, (pages = new Set()));
    pages.add(pageIndex);
    if (nameOf(this.context, font.dict, 'Subtype') === 'Type3') {
      this.visitResources(dictOf(this.context, font.dict, 'Resources'), pageIndex, visited);
    }
  }

  private visitForm(stream: PDFStream, pageIndex: number, visited: Set<PDFObject>): void {
    if (visited.has(stream)) return;
    visited.add(stream);
    this.visitResources(dictOf(this.context, stream.dict, 'Resources'), pageIndex, visited);
  }

  private visitResources(resources: PDFDict | undefined, pageIndex: number, visited: Set<PDFObject>): void {
    if (!resources || visited.has(resources)) return;
    visited.add(resources);
    const context = this.context;

    const fonts = dictOf(context, resources, 'Font');
    for (const [, value] of fonts?.entries() ?? []) this.recordFont(value, pageIndex, visited);

    const xobjects = dictOf(context, resources, 'XObject');
    for (const [, value] of xobjects?.entries() ?? []) {
      const xobject = resolve(context, value);
      if (xobject instanceof PDFStream && nameOf(context, xobject.dict, 'Subtype') === 'Form') {
        this.visitForm(xobject, pageIndex, visited);
      }
    }

    const patterns = dictOf(context, resources, 'Pattern');
    for (const [, value] of patterns?.entries() ?? []) {
      const pattern = resolve(context, value);
      if (pattern instanceof PDFStream) this.visitForm(pattern, pageIndex, visited);
    }

    const states = dictOf(context, resources, 'ExtGState');
    for (const [, value] of states?.entries() ?? []) {
      const font = dictValue(context, asDict(resolve(context, value)), 'Font');
      if (font instanceof PDFArray && font.size() > 0) this.recordFont(font.get(0), pageIndex, visited);
    }
  }
}
