"""Optional Decart client-token broker. Never receives camera or garment bytes."""
import http.client
import json
import os
import re
import secrets
import sqlite3
from contextlib import closing
from pathlib import Path
import time

MODEL = 'lucy-vton-3.6'
SECONDS = 30
from trial_budget import TrialBudget, WINDOW
COOKIE = 'weaveme_live'
CAP = 8


def visitor_id(header):
    match = re.search(r'(?:^|;\s*)' + COOKIE + r'=([\w-]{43})(?:;|$)', header, re.ASCII)
    return match[1] if match else ''


class LiveTokens(TrialBudget):
    def __init__(self, origin):
        self.origin = origin
        self.key = os.getenv('DECART_API_KEY', '') if os.getenv('WEAVEME_ENABLE_DECART') == '1' else ''
        default = Path(__file__).resolve().parent.parent / '.workspace-data' / 'live.sqlite'
        self.db = Path(os.getenv('WEAVEME_LIVE_DB', str(default)))
        self.cap = int(os.getenv('WEAVEME_LIVE_LIMIT', str(CAP))) if self.key else 0
        if self.key and not 1 <= self.cap <= 10000:
            raise ValueError('WEAVEME_LIVE_LIMIT must be 1..10000')

    def status(self, header):
        if not self.key:
            return {'enabled':False}, None
        visitor = visitor_id(header) or secrets.token_urlsafe(32)
        try:
            state, reset = self._quota(visitor)
        except (sqlite3.Error, OSError):
            return {'enabled':False, 'state':'error'}, None
        cookie = f'{COOKIE}={visitor}; Path=/ai/; Max-Age={WINDOW}; HttpOnly; SameSite=Strict'
        if self.origin.startswith('https://'):
            cookie += '; Secure'
        return {'enabled':True, 'seconds':SECONDS, 'state':state, 'resetAt':int(reset+0.999)}, cookie

    def issue(self, data, header=''):
        if not self.key:
            return 503, b''
        if json.loads(data) != {'consent': 'decart-video-and-garment'}:
            return 403, b''
        visitor = visitor_id(header)
        if not visitor:
            return 403, b''
        try:
            state, _ = self._quota(visitor, reserve=True)
            if state != 'ready':
                return 429, b''
            status, body = self._mint()
            if status != 200:
                # A provider rejection never consumed a usable trial.
                with closing(sqlite3.connect(self.db)) as db, db:
                    db.execute('DELETE FROM trials WHERE visitor=?', (visitor,))
            return status, body
        except (sqlite3.Error, OSError):
            return 503, b''

    def _mint(self):
        constraints = {'realtime': {'maxSessionDuration': SECONDS}}
        body = {'expiresIn': 30, 'allowedModels': [MODEL], 'allowedOrigins': [self.origin],
                'constraints': constraints}
        client = http.client.HTTPSConnection('api.decart.ai', timeout=10)
        try:
            client.request('POST', '/v1/client/tokens', json.dumps(body),
                           {'X-API-KEY': self.key, 'Content-Type': 'application/json'})
            result = client.getresponse()
            if result.status not in (200, 201):
                return 503, b''
            token = json.loads(result.read(32768))
            if not isinstance(token, dict):
                return 503, b''
            ephemeral = token.get('apiKey')
            perms = token.get('permissions')
            if (not isinstance(ephemeral, str) or not ephemeral or ephemeral == self.key or
                    not isinstance(perms, dict) or perms.get('models') != [MODEL] or
                    perms.get('origins') != [self.origin] or token.get('constraints') != constraints):
                return 503, b''
            return 200, json.dumps({'apiKey': ephemeral, 'seconds': SECONDS}).encode()
        except (http.client.HTTPException, OSError, ValueError):
            return 503, b''
        finally:
            client.close()
