"""Pour chaque police d'un PDF décompressé par qpdf (--qdf), lit le programme
de police embarqué (FontFile2 = TrueType) et affiche fsType (OS/2) et les
entrées name 0 (copyright), 7 (marque), 8 (fabricant), 13/14 (licence).
Pour les polices Type 3, compte les procédures de glyphes (CharProcs).
Usage : python3 -I polices_pdf.py fichier.qdf.pdf
"""
import re
import struct
import sys

data = open(sys.argv[1], "rb").read()

objs = {}
for m in re.finditer(rb"\n(\d+) 0 obj\n(.*?)\nendobj", data, re.S):
    objs[int(m.group(1))] = m.group(2)


def stream(num):
    body = objs[num]
    m = re.search(rb"stream\n(.*)\nendstream", body, re.S)
    return m.group(1) if m else b""


def ref(body, key):
    m = re.search(rb"/" + key + rb" (\d+) 0 R", body)
    return int(m.group(1)) if m else None


FSTYPE = {
    0: "installable (0)",
    2: "restricted license (2) : embarquement interdit",
    4: "preview & print (4)",
    8: "editable (8)",
}


def fstype_label(v):
    base = v & 0x000F
    txt = FSTYPE.get(base, f"valeur {v}")
    if v & 0x0100:
        txt += " + no subsetting"
    if v & 0x0200:
        txt += " + bitmap only"
    return txt


def tables(font):
    num = struct.unpack(">H", font[4:6])[0]
    out = {}
    for i in range(num):
        tag, _, off, ln = struct.unpack(">4sIII", font[12 + 16 * i : 28 + 16 * i])
        out[tag.decode("latin-1")] = font[off : off + ln]
    return out


def names(t):
    fmt, count, so = struct.unpack(">HHH", t[:6])
    res = {}
    for i in range(count):
        pid, eid, lid, nid, ln, off = struct.unpack(">6H", t[6 + 12 * i : 18 + 12 * i])
        raw = t[so + off : so + off + ln]
        if nid not in (0, 7, 8, 9, 13, 14) or nid in res:
            continue
        try:
            res[nid] = raw.decode("utf-16-be") if pid in (0, 3) else raw.decode("mac_roman")
        except Exception:
            pass
    return res


for num, body in sorted(objs.items()):
    if not re.search(rb"/Type /Font\b", body):
        continue
    base = re.search(rb"/BaseFont /(\S+)", body)
    if not base:
        fdn = ref(body, rb"FontDescriptor")
        base = re.search(rb"/FontName /(\S+)", objs[fdn]) if fdn else None
    sub = re.search(rb"/Subtype /(\w+)", body).group(1).decode()
    name = base.group(1).decode() if base else "(sans nom)"
    if sub == "Type3":
        cp = ref(body, rb"CharProcs")
        if cp:
            n = len(re.findall(rb"/\S+ \d+ 0 R", objs[cp]))
        else:
            m = re.search(rb"/CharProcs <<(.*?)>>", body, re.S)
            n = len(re.findall(rb"/\S+ \d+ 0 R", m.group(1))) if m else 0
        print(f"[{num}] {name} : Type 3, {n} glyphes dessinés en tracés (pas de programme de police)")
        continue
    if sub != "CIDFontType2" and sub != "TrueType":
        continue
    fd = ref(body, rb"FontDescriptor")
    ff = ref(objs[fd], rb"FontFile2") if fd else None
    if not ff:
        continue
    font = stream(ff)
    t = tables(font)
    info = f"[{num}] {name} : TrueType embarqué, {len(font)} octets, tables {sorted(t)}"
    print(info)
    if "OS/2" in t:
        print("    fsType :", fstype_label(struct.unpack(">H", t["OS/2"][8:10])[0]))
    else:
        print("    fsType : table OS/2 absente du sous-ensemble")
    if "name" in t:
        for k, v in sorted(names(t["name"]).items()):
            print(f"    name {k} : {v[:200]}")
    else:
        print("    table name absente du sous-ensemble")
