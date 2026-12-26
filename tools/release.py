import argparse
import json
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / 'build'
GECKO_ID = 'aria2-explorer@sitiyou'
LISTING = 'https://addons.mozilla.org/api/v5/addons/addon/aria2-explorer%40sitiyou/'


def version_parts(version):
    if not re.fullmatch(r'(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){0,3}', version):
        raise SystemExit(f'Invalid version: {version}')
    parts = tuple(map(int, version.split('.')))
    return parts + (0,) * (4 - len(parts))


def validate_tag(tag):
    version = json.loads((ROOT / 'manifest.json').read_text())['version']
    parts = version_parts(version)
    if version.count('.') != 2 or not any(parts) or max(parts) > 65535:
        raise SystemExit('Use three numeric components up to 65535, with at least one nonzero component.')
    if tag != f'firefox-v{version}':
        raise SystemExit(f'Expected firefox-v{version}, got {tag}')
    firefox = json.loads((BUILD / 'firefox/manifest.json').read_text())
    if firefox['version'] != version or firefox['browser_specific_settings']['gecko']['id'] != GECKO_ID:
        raise SystemExit('Firefox package version or Gecko ID does not match the release.')
    return version


def prepare_notes(version):
    text = (ROOT / 'CHANGELOG.md').read_text(encoding='utf-8')
    sections = re.split(r'^## (.+)$', text, flags=re.MULTILINE)
    versions = sections[1::2]
    if versions[:1] != [version] or versions.count(version) != 1:
        raise SystemExit(f'Expected one leading changelog section for {version}.')
    if len(versions) > 1 and version_parts(version) <= version_parts(versions[1]):
        raise SystemExit('The new version must exceed the previous changelog version.')
    notes = sections[2].strip()
    translations = re.split(r'^### (.+)$', notes, flags=re.MULTILINE)
    if translations[1::2] != ['English', '简体中文'] or not all(s.strip() for s in translations[2::2]):
        raise SystemExit('Provide English and 简体中文 notes for the release.')
    metadata = {'version': {
        'release_notes': {'en-US': translations[2].strip(), 'zh-CN': translations[4].strip()},
        'approval_notes': 'Built from Svelte and TypeScript sources with npm and Python. '
                          'See docs/amo-source-submission.md in the attached source ZIP for build instructions.'
    }}
    (BUILD / 'release-notes.md').write_text(notes + '\n', encoding='utf-8')
    (BUILD / 'amo-metadata.json').write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def check_listing(version):
    with urllib.request.urlopen(LISTING, timeout=30) as response:
        listing = json.load(response)
    current = listing['current_version']['version']
    if listing['guid'] != GECKO_ID:
        raise SystemExit('Unexpected AMO add-on ID.')
    if version_parts(version) <= version_parts(current):
        raise SystemExit(f'Version {version} must exceed the public AMO version {current}.')
    print(f'AMO listing verified: {GECKO_ID} {current} -> {version}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('tag')
    parser.add_argument('--check-amo', action='store_true', help='Check the public listing without submitting.')
    args = parser.parse_args()
    release = validate_tag(args.tag)
    if args.check_amo:
        check_listing(release)
    else:
        prepare_notes(release)
