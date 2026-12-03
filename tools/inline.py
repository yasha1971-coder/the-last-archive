#!/usr/bin/env python3
"""template + wasm js + data blobs + game bundle -> one self-contained HTML.
Binary data is embedded as raw bytes, not base64: the page is declared windows-1252 (one byte = one character), and only
four bytes are escaped - 00 (the parser replaces it), 0D (newline normalisation), 3C ('<', could end the script) and 01
(the escape byte itself) - as 01 followed by byte+0x40. Every other byte of the page is ASCII: non-ASCII characters are
written as \\uXXXX in scripts and &#x...; in HTML, so the declared charset cannot change them.
  inline.py tpl wasm data game out [--chr1 file] [--route file] [--site 1]"""
import sys, os, html, re
a = sys.argv[1:]; opt = {}
while len(a) > 5 and a[-2].startswith('--'): opt[a[-2]] = a[-1]; a = a[:-2]
tpl, wasm, data, game, out = a
def raw(p):
    d = open(p, 'rb').read() if p else b''
    return d.replace(b'\x01', b'\x01\x41').replace(b'\x00', b'\x01\x40').replace(b'\x0d', b'\x01\x4d').replace(b'\x3c', b'\x01\x7c')
def js_ascii(s):   # every non-ASCII char as \uXXXX (UTF-16 units): valid in JS strings, templates, regexes, identifiers, comments
    return re.sub(r'[^\x00-\x7f]', lambda m: ''.join(f'\\u{u:04x}' for u in __import__('struct').unpack('<' + 'H' * (len(m.group().encode('utf-16-le')) // 2), m.group().encode('utf-16-le'))), s)
def html_ascii(s): return re.sub(r'[^\x00-\x7f]', lambda m: f'&#x{ord(m.group()):x};', s)
esc = lambda s: s.replace('</script', '<\\/script')
h = open(tpl, encoding='utf-8').read().replace('charset="utf-8"', 'charset="windows-1252"', 1)
lic = [('ACEAPEX', os.path.expanduser('~/pubrepo/LICENSE')), ('three.js', 'node_modules/three/LICENSE'),
       ('Zstandard', os.path.expanduser('~/pubrepo/.wk/zstd-1.5.7/LICENSE')), ('LZ4 library', 'lz4-1.10.0/lib/LICENSE')]
h = h.replace('/*__LICENSES__*/', html.escape('\n\n'.join(f'== {n} ==\n' + open(p, encoding='utf-8').read() for n, p in lic)), 1)
parts = {'/*__WASM__*/': js_ascii(esc(open(wasm, encoding='utf-8').read())).encode(), '/*__GAME__*/': js_ascii(esc(open(game, encoding='utf-8').read())).encode(),
         '/*__DATA__*/': raw(data), '/*__CHR1__*/': raw(opt.get('--chr1')), '/*__ROUTE__*/': raw(opt.get('--route'))}
if opt.get('--site'):   # site build: no embedded data, the page fetches data/*.bin|aet|zst next to it
    for k in ('/*__DATA__*/', '/*__CHR1__*/', '/*__ROUTE__*/'): parts[k] = b''
# split the template at the markers; HTML text -> ASCII, parts inserted as bytes
pat = re.compile('|'.join(re.escape(k) for k in parts)); o = bytearray(); pos = 0
for m in pat.finditer(h): o += html_ascii(h[pos:m.start()]).encode('ascii'); o += parts[m.group()]; pos = m.end()
o += html_ascii(h[pos:]).encode('ascii')
open(out, 'wb').write(o); print(f'{out}: {len(o)/1e6:.1f} MB')
