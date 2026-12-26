import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const version = '3.0.0';
const tag = 'firefox-v' + version;

function fixture(t) {
    const root = mkdtempSync(join(tmpdir(), 'aria2e-release-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    mkdirSync(join(root, 'tools'));
    mkdirSync(join(root, 'build/firefox'), { recursive: true });
    copyFileSync(new URL('../tools/release.py', import.meta.url), join(root, 'tools/release.py'));
    const write = (file, value) => writeFileSync(join(root, file), value);
    write('manifest.json', JSON.stringify({ version }));
    write('build/firefox/manifest.json', JSON.stringify({ version,
        browser_specific_settings: { gecko: { id: 'aria2-explorer@sitiyou' } } }));
    write('CHANGELOG.md', '## 3.0.0\n### English\nNew\n### 简体中文\n新增\n## 2.8.3.1\nOld');
    return { root, write, run: (value = tag) => spawnSync('python3', ['tools/release.py', value],
        { cwd: root, encoding: 'utf8' }) };
}

test('release notes are extracted once for GitHub and localized AMO metadata', t => {
    const { root, run } = fixture(t);
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    const notes = readFileSync(join(root, 'build/release-notes.md'), 'utf8');
    assert.equal(notes, '### English\nNew\n### 简体中文\n新增\n');
    const metadata = JSON.parse(readFileSync(join(root, 'build/amo-metadata.json'), 'utf8'));
    assert.deepEqual(metadata.version.release_notes, { 'en-US': 'New', 'zh-CN': '新增' });
    assert.match(metadata.version.approval_notes, /docs\/amo-source-submission.md/);
});

test('release checks reject upstream tags, invalid versions and a changed Gecko ID', t => {
    const { write, run } = fixture(t);
    for (const wrong of ['v3.0.0', 'firefox-v3.0.1', 'firefox-v3.0.0-extra']) {
        assert.match(run(wrong).stderr, /Expected firefox-v3\.0\.0/);
    }
    write('build/firefox/manifest.json', JSON.stringify({ version, browser_specific_settings: { gecko: { id: 'other' } } }));
    assert.match(run().stderr, /Gecko ID/);
    for (const invalid of ['0.0.0', '3.0', '3.0.0.0', '3.0.0.1', '3.0.01', '3.0.65536', '3.0.0-beta']) {
        write('manifest.json', JSON.stringify({ version: invalid }));
        assert.match(run('firefox-v' + invalid).stderr, /Invalid version|three numeric/);
    }
});

test('missing translations and non-increasing versions fail release preparation', t => {
    const { write, run } = fixture(t);
    write('CHANGELOG.md', '## 3.0.0\n### English\nUpdate');
    assert.match(run().stderr, /Provide English/);
    write('CHANGELOG.md', '## 3.0.0\n## 3.0.1\n');
    assert.match(run().stderr, /must exceed/);
});

test('AMO version checks compare numbers and reject an unrelated store listing offline', t => {
    const { root } = fixture(t);
    execFileSync('python3', ['-c', `
from io import BytesIO
from unittest.mock import patch
import json
from tools.release import check_listing, GECKO_ID

for version, current, guid, allowed in [
    ('2.8.3.10', '2.8.3.9', GECKO_ID, True),
    ('3.0.0', '2.8.3.1', GECKO_ID, True),
    ('3.0.0', '3.0.0', GECKO_ID, False),
    ('3.0.0', '3.0.0.1', GECKO_ID, False),
    ('3.0.0', '2.8.3.1', 'other', False),
]:
    data = json.dumps({'guid': guid, 'current_version': {'version': current}})
    with patch('urllib.request.urlopen', return_value=BytesIO(data.encode())):
        try:
            check_listing(version)
        except SystemExit:
            assert not allowed
        else:
            assert allowed
`], { cwd: root });
});
