"""Optional lossless packing for the original scan and the refinement buffers.

Normal builds and the browser do not need this tool. The packing step uses
NumPy and the system liblz4. The inverse needs NumPy alone. Both representations
are valid inputs to the runtime and to the Python mesh utilities.
"""
from pathlib import Path
import argparse
import base64
import json
import numpy as np


ROOT = Path(__file__).resolve().parents[1]


def compress(raw):
    import ctypes as ct
    from ctypes.util import find_library
    lib = ct.CDLL(find_library('lz4') or 'liblz4.so.1')
    encode = lib.LZ4_compress_HC
    encode.argtypes = [ct.c_char_p, ct.c_void_p, ct.c_int, ct.c_int, ct.c_int]
    dst = ct.create_string_buffer(lib.LZ4_compressBound(len(raw)))
    size = encode(raw, dst, len(raw), len(dst), 10)
    if size <= 0:
        raise ValueError('LZ4 compression failed')
    return dst.raw[:size]


def expand(block, length):
    """Read a raw LZ4 block. Match sources can overlap the destination."""
    src = memoryview(block)
    dst = bytearray()
    cursor = 0

    def count(n):
        nonlocal cursor
        if n == 15:
            more = 255
            while more == 255:
                more = src[cursor]
                cursor += 1
                n += more
        return n

    while cursor < len(src):
        token = src[cursor]
        cursor += 1
        n = count(token >> 4)
        dst.extend(src[cursor:cursor+n])
        cursor += n
        if cursor >= len(src):
            break
        offset = src[cursor] | (src[cursor+1] << 8)
        cursor += 2
        n = count(token & 15) + 4
        if offset == 0 or offset > len(dst) or len(dst) + n > length:
            raise ValueError('Invalid mesh match')
        start = len(dst) - offset
        if n <= offset:
            dst.extend(dst[start:start+n])
        else:
            dst.extend((dst[start:] * ((n+offset-1)//offset))[:n])
    if cursor != len(src) or len(dst) != length:
        raise ValueError('Unexpected mesh block size')
    return dst


def unpack(field):
    if isinstance(field, str):
        return base64.b64decode(field, validate=True)
    if field.get('codec') != 'lz4-delta8':
        raise ValueError('Unrecognised mesh data')
    result = bytearray()
    for length, stride, encoded in field['blocks']:
        payload = expand(base64.b64decode(encoded, validate=True), length)
        columns = np.frombuffer(payload, np.uint8).reshape(stride, -1)
        result.extend(np.cumsum(columns, axis=1, dtype=np.uint8).T.tobytes())
    return bytes(result)


def pack(raw, layout):
    blocks, cursor = [], 0
    for length, stride in layout:
        rows = np.frombuffer(raw, np.uint8, length, cursor).reshape(-1, stride)
        # Byte lanes of neighbouring vertices are correlated. Difference
        # modulo 256 preserves all IEEE-754 bits, including signed zero.
        delta = np.diff(rows, axis=0, prepend=np.zeros_like(rows[:1]))
        payload = compress(delta.T.tobytes())
        blocks.append([length, stride, base64.b64encode(payload).decode('ascii')])
        cursor += length
    assert cursor == len(raw)
    field = dict(codec='lz4-delta8', blocks=blocks)
    if unpack(field) != raw:
        raise ValueError('Round trip failed')
    return field


def rewrite(path, dest, plain):
    text = path.read_text(encoding='utf-8')
    prefix, suffix = text[:text.index('{')], text[text.rindex('}')+1:]
    data = json.loads(text[len(prefix):len(text)-len(suffix)])
    if 'geometry' in data:
        n = data['n']
        layout = {'geometry': [(32*n, 32), (n, 1), (2*data['indices'], 2)]}
    else:
        layout = {'add':32, 'regions':1, 'tri':4, 'omit':4}
        for part in ('hand', 'foot'):
            key = part+'Data'
            layout[key] = len(unpack(data[key])) // data[part+'Count']
    for key, spec in layout.items():
        raw = unpack(data[key])
        if plain:
            data[key] = base64.b64encode(raw).decode('ascii')
        else:
            data[key] = pack(raw, [(len(raw), spec)] if isinstance(spec, int) else spec)
    body = prefix + json.dumps(data, separators=(',', ':'), ensure_ascii=False) + suffix
    target = dest / path.name
    target.write_text(body, encoding='utf-8')
    print(target.name, len(text), '->', len(body))


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--source', type=Path, default=ROOT)
    cli.add_argument('--out', type=Path, default=ROOT)
    cli.add_argument('--plain', action='store_true', help='restore original base64 arrays')
    args = cli.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    for name in ('rigdata.js', 'refinements.js'):
        rewrite(args.source / name, args.out, args.plain)
