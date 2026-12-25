"""Targeted QA deployment using the project's existing Hostinger API connection.

Prepare backs up only application files, never configuration or customer data.
Publish checks for concurrent remote edits, uploads the reviewed files through TUS,
and verifies the exact remote content. Credentials stay in memory.
"""
import argparse
import hashlib
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOMAIN = 'kitsbyelbaa.nl'
FILES = ['css/footer.css', 'css/pages-shared.css', 'css/shop.css',
         'js/home.js', 'js/shop-core.js', 'product.php', 'shop.html',
         'account.php', 'index.html', 'css/product.css']
API = 'https://developers.hostinger.com/api/hosting/v1'


_open = urllib.request.urlopen


def urlopen(request, timeout=45):
    # Hostinger begrenst het aantal verzoeken (429): wachten en opnieuw proberen.
    for attempt in range(8):
        try:
            return _open(request, timeout=timeout)
        except urllib.error.HTTPError as error:
            if error.code != 429 or attempt == 7:
                raise
            wait = int(error.headers.get('Retry-After') or 0) or min(120, 10 * 2 ** attempt)
            print(f'  429: {wait}s wachten', flush=True)
            time.sleep(wait)


def digest(content):
    return hashlib.sha256(content).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['prepare', 'publish'])
    parser.add_argument('--backup', required=True)
    parser.add_argument('--files', help='Komma-gescheiden lijst; standaard de vaste FILES-lijst')
    args = parser.parse_args()
    files = [f.strip() for f in args.files.split(',') if f.strip()] if args.files else FILES
    backup = Path(args.backup).resolve()
    if not backup.is_relative_to(ROOT / '.impeccable'):
        raise SystemExit('Backup must be inside the project .impeccable directory.')
    config = json.loads((ROOT / '.cursor/mcp.json').read_text(encoding='utf-8'))
    token = config['mcpServers']['hostinger-mcp']['env']['API_TOKEN']

    def api(path, body=None):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(API + path, data=data, headers={
            'Authorization': 'Bearer ' + token, 'Accept': 'application/json',
            'User-Agent': 'Mozilla/5.0 KitsByElbaa-Deployment/1.0',
            'Content-Type': 'application/json'})
        with urlopen(req, timeout=45) as response:
            value = json.load(response)
            return value.get('data', value)

    sites = api('/websites')
    site = next(s for s in sites if s['domain'] == DOMAIN)
    username = site['username']

    def live_bytes(path):
        # Het content-endpoint weigert sommige typen (bv. SVG, HTTP 422): dan de publieke URL lezen
        try:
            return remote(path)
        except urllib.error.HTTPError as error:
            if error.code != 422:
                raise
            url = f'https://{DOMAIN}/' + urllib.parse.quote(path) + '?nc=' + datetime.now(timezone.utc).strftime('%H%M%S%f')
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 KitsByElbaa-Deployment/1.0', 'Cache-Control': 'no-cache'})
            try:
                with urlopen(req, timeout=45) as response:
                    return response.read()
            except urllib.error.HTTPError as public_error:
                if public_error.code == 404:
                    raise urllib.error.HTTPError(url, 404, 'missing', None, None)
                raise

    def remote_or_none(path):
        # Nieuw bestand (bestaat live nog niet): None i.p.v. een fout
        try:
            return live_bytes(path)
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
            raise

    def remote(path):
        query = urllib.parse.urlencode({'path': path, 'max_lines': 5000})
        value = api(f'/accounts/{username}/domains/{DOMAIN}/files/content?{query}')
        content = value['content'].encode('utf-8')
        # The line-based endpoint trims trailing blank lines. Restore only LF
        # bytes whose number is confirmed by BOTH the byte and total-line counts.
        missing = value['size_bytes'] - len(content)
        if missing > 0 and b'\r' not in content and missing == value['total_lines'] - content.count(b'\n'):
            content += b'\n' * missing
        if len(content) != value['size_bytes']:
            raise RuntimeError(f'Incomplete or transformed backup for {path}; refusing publication.')
        return content

    if args.action == 'prepare':
        if (backup / 'manifest.json').exists():
            raise RuntimeError('Backup already exists; select a fresh backup directory.')
        backup.mkdir(parents=True, exist_ok=True)
        manifest = {'domain': DOMAIN, 'username': username,
                    'prepared_at': datetime.now(timezone.utc).isoformat(), 'files': []}
        for path in files:
            content = remote_or_none(path)
            if content is not None:
                target = backup / 'before' / path
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(content)
            local = (ROOT / path).read_bytes()
            entry = {'path': path, 'before_sha256': digest(content) if content is not None else None,
                     'after_sha256': digest(local), 'changed': content != local}
            manifest['files'].append(entry)
            print(('NEW    ' if content is None else 'UPDATE ' if entry['changed'] else 'SAME   ') + path, flush=True)
        (backup / 'manifest.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
        print('PREPARED', sum(f['changed'] for f in manifest['files']), 'files; backup:', backup)
        return

    manifest = json.loads((backup / 'manifest.json').read_text(encoding='utf-8'))
    if manifest['domain'] != DOMAIN or manifest['username'] != username:
        raise RuntimeError('Hosting account does not match the prepared deployment.')
    changes = [f for f in manifest['files'] if f['changed']]
    for item in changes:
        path = item['path']
        live = remote_or_none(path)
        if (digest(live) if live is not None else None) != item['before_sha256']:
            raise RuntimeError(f'Concurrent live edit detected: {path}. No files uploaded yet.')
        if digest((ROOT / path).read_bytes()) != item['after_sha256']:
            raise RuntimeError(f'Local file changed after review: {path}.')

    upload = api('/files/upload-urls', {'username': username, 'domain': DOMAIN})
    parsed = urllib.parse.urlparse(upload['url'])
    if parsed.scheme != 'https' or not (parsed.hostname or '').endswith('.hstgr.io'):
        raise RuntimeError('Upload destination is not the official Hostinger file service.')
    headers = {'X-Auth': upload['auth_key'], 'X-Auth-Rest': upload['rest_auth_key'],
               'User-Agent': 'Mozilla/5.0 KitsByElbaa-Deployment/1.0',
               'Tus-Resumable': '1.0.0', 'Upload-Offset': '0'}
    for item in changes:
        path = item['path']
        content = (ROOT / path).read_bytes()
        url = upload['url'].rstrip('/') + '/' + urllib.parse.quote(path, safe='/') + '?override=true'
        create = urllib.request.Request(url, data=b'', method='POST', headers={
            **headers, 'Upload-Length': str(len(content))})
        with urlopen(create, timeout=45) as response:
            if response.status != 201:
                raise RuntimeError(f'TUS create failed for {path}.')
        patch = urllib.request.Request(url, data=content, method='PATCH', headers={
            **headers, 'Content-Type': 'application/offset+octet-stream'})
        with urlopen(patch, timeout=45) as response:
            if response.status != 204 or int(response.headers.get('Upload-Offset', -1)) != len(content):
                raise RuntimeError(f'TUS incomplete upload for {path}.')
        if digest(live_bytes(path)) != item['after_sha256']:
            raise RuntimeError(f'Remote verification failed for {path}.')
        item['verified'] = True
        (backup / 'publication.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
        print('UPLOADED AND VERIFIED', path, flush=True)
    print('PUBLISHED', len(changes), 'files to', DOMAIN, flush=True)


if __name__ == '__main__':
    try:
        main()
    except urllib.error.HTTPError as error:
        raise SystemExit(f'Hostinger HTTP {error.code}; credentials omitted.')
