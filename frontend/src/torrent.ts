import type { FileInfo } from './rpc';

type Value = number | Uint8Array | Value[] | Map<string, Value>;

export function torrentFiles(data: Uint8Array): FileInfo[] {
    const invalid = () => new Error('Invalid torrent metadata');
    const decoder = new TextDecoder();
    let offset = 0;
    let nodes = 0;
    function number(end: number) {
        const start = offset;
        while (offset < data.length && data[offset] !== end) {
            if (offset - start > 16) throw invalid();
            offset++;
        }
        const digits = decoder.decode(data.subarray(start, offset++));
        if (offset > data.length || !/^-?\d+$/.test(digits) || !Number.isSafeInteger(+digits)) throw invalid();
        return +digits;
    }
    function string() {
        const size = number(58);
        if (size < 0 || size > data.length - offset) throw invalid();
        const start = offset;
        offset += size;
        return data.subarray(start, offset);
    }
    function parse(depth = 0): Value {
        if (depth > 64 || ++nodes > 250000 || offset >= data.length) throw invalid();
        const tag = data[offset];
        if (tag >= 48 && tag <= 57) return string();
        offset++;
        if (tag === 105) return number(101);
        if (tag === 108) {
            const list: Value[] = [];
            while (data[offset] !== 101) list.push(parse(depth + 1));
            offset++;
            return list;
        }
        if (tag !== 100) throw invalid();
        const dict = new Map<string, Value>();
        while (data[offset] !== 101) {
            const key = decoder.decode(string());
            dict.set(key, parse(depth + 1));
        }
        offset++;
        return dict;
    }
    function text(value?: Value) {
        if (!(value instanceof Uint8Array) || !value.length) throw invalid();
        return decoder.decode(value);
    }
    const root = parse();
    if (!(root instanceof Map) || offset !== data.length) throw invalid();
    const info = root.get('info');
    if (!(info instanceof Map)) throw invalid();
    const files = info.get('files') ?? [info];
    if (!Array.isArray(files) || !files.length) throw invalid();
    return files.map((file, i) => {
        if (!(file instanceof Map)) throw invalid();
        const length = file.get('length');
        const path = file === info ? [info.get('name.utf-8') ?? info.get('name')] : file.get('path.utf-8') ?? file.get('path');
        if (!Array.isArray(path) || !path.length || typeof length !== 'number' || length < 0) throw invalid();
        return { index: String(i + 1), length: String(length), path: path.map(text).join('/'), uris: [], selected: 'true', completedLength: '0' };
    });
}
