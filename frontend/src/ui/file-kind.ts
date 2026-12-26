export type FileKind = 'archive' | 'video' | 'audio' | 'image' | 'document' | 'torrent' | 'code' | 'generic';

export interface FileClassification {
    kind: FileKind;
    ext: string;
}

const ARCHIVE_RE = /\.(7z|zip|tar|gz|tgz|bz2|xz|zst|rar|iso|img|dmg|deb|rpm|apk)$/i;
const VIDEO_RE = /\.(mp4|mkv|mov|webm|avi|m4v|flv|ts|wmv)$/i;
const AUDIO_RE = /\.(flac|mp3|ogg|opus|m4a|wav|aac|alac|ape|wma)$/i;
const IMAGE_RE = /\.(png|jpe?g|avif|gif|webp|svg|bmp|tiff?|heic)$/i;
const DOC_RE = /\.(pdf|txt|md|docx?|xlsx?|pptx?|epub|csv|rtf)$/i;
const TORRENT_RE = /\.(torrent|metalink|meta4)$/i;
const CODE_RE = /\.(json|ya?ml|toml|xml|html?|css|js|ts|py|rs|go|sh|sql)$/i;

export function classifyFile(name: string): FileClassification {
    const clean = name.trim().split(/[?#]/)[0] ?? '';
    const base = clean.split(/[/\\]/).pop() ?? clean;

    const dot = base.lastIndexOf('.');
    const ext = dot > 0 ? base.slice(dot + 1, dot + 6).toUpperCase() : '';

    if (TORRENT_RE.test(base) || /^magnet:/i.test(name.trim())) return { kind: 'torrent', ext: ext || 'BT' };
    if (ARCHIVE_RE.test(base)) return { kind: 'archive', ext: ext || 'ARC' };
    if (VIDEO_RE.test(base)) return { kind: 'video', ext: ext || 'VID' };
    if (AUDIO_RE.test(base)) return { kind: 'audio', ext: ext || 'AUD' };
    if (IMAGE_RE.test(base)) return { kind: 'image', ext: ext || 'IMG' };
    if (DOC_RE.test(base)) return { kind: 'document', ext: ext || 'DOC' };
    if (CODE_RE.test(base)) return { kind: 'code', ext: ext || 'SRC' };
    return { kind: 'generic', ext: ext || 'FILE' };
}
