import json
import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from tempfile import TemporaryDirectory
from unittest.mock import patch
from live_token import LiveTokens, MODEL, SECONDS


class TestLiveToken(unittest.TestCase):
    origin = 'https://demo.example.org'
    body = b'{"consent":"decart-video-and-garment"}'

    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        env = patch.dict(os.environ, WEAVEME_LIVE_DB=os.path.join(temp.name, 'live.sqlite'),
                         WEAVEME_ENABLE_DECART='1', DECART_API_KEY='private', WEAVEME_LIVE_LIMIT='2')
        env.start()
        self.addCleanup(env.stop)

    @patch('live_token.http.client.HTTPSConnection')
    def test_disabled_or_unconsented(self, http):
        with patch.dict(os.environ, {'WEAVEME_ENABLE_DECART': '0'}):
            self.assertEqual(LiveTokens(self.origin).issue(self.body)[0], 503)
        with patch.dict(os.environ, {'WEAVEME_ENABLE_DECART': '1', 'DECART_API_KEY': 'private'}):
            self.assertEqual(LiveTokens(self.origin).issue(b'{}')[0], 403)
        http.assert_not_called()

    @patch.dict(os.environ, {'WEAVEME_ENABLE_DECART': '1', 'DECART_API_KEY': 'private'})
    @patch('live_token.http.client.HTTPSConnection')
    def test_limits_and_response(self, http):
        response = http.return_value.getresponse.return_value
        response.status = 201
        data = {'apiKey':'temporary','permissions':{'models':[MODEL],'origins':[self.origin]},
                'constraints':{'realtime':{'maxSessionDuration':SECONDS}},'unused':'private'}
        response.read.return_value = json.dumps(data).encode()
        site = LiveTokens(self.origin)
        info, cookie = site.status('')
        self.assertEqual(info['state'], 'ready')
        self.assertIn('HttpOnly; SameSite=Strict; Secure', cookie)
        self.assertEqual(site.issue(self.body)[0],403)
        http.assert_not_called()
        status, encoded = site.issue(self.body, cookie)
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(encoded), {'apiKey':'temporary','seconds':30})
        method,url,body,headers = http.return_value.request.call_args.args
        self.assertEqual((method,url), ('POST','/v1/client/tokens'))
        self.assertEqual(headers['X-API-KEY'], 'private')
        self.assertEqual(json.loads(body)['allowedModels'], [MODEL])
        self.assertEqual(json.loads(body)['allowedOrigins'], [self.origin])
        self.assertEqual(json.loads(body)['constraints']['realtime']['maxSessionDuration'],30)
        self.assertEqual(site.issue(self.body, cookie)[0], 429)
        self.assertEqual(LiveTokens(self.origin).status(cookie)[0]['state'], 'used')
        self.assertEqual(http.call_count, 1)
        for fields in ({'apiKey':'private'}, {'permissions':None}, {'constraints':{}}, {'apiKey':''}):
            response.read.return_value = json.dumps({**data,**fields}).encode()
            self.assertEqual(site._mint()[0], 503)

    @patch('live_token.time.time')
    def test_limits_expire_and_survive_restart(self, clock):
        clock.return_value = 100000
        site = LiveTokens(self.origin)
        a, b, c = (site.status('')[1] for _ in range(3))
        with patch.object(site, '_mint', return_value=(200,b'test')) as mint:
            self.assertEqual(site.issue(self.body,a)[0],200)
            self.assertEqual(site.status(b)[0]['state'],'busy')
            clock.return_value += 11
            self.assertEqual(site.issue(self.body,b)[0],200)
            self.assertEqual(LiveTokens(self.origin).status(c)[0]['state'],'full')
            self.assertEqual(site.issue(self.body,c)[0],429)
            clock.return_value += 86400
            self.assertEqual(site.status(a)[0]['state'],'ready')
            self.assertEqual(site.issue(self.body,a)[0],200)
            self.assertEqual(mint.call_count,3)

    def test_provider_failure_does_not_spend_trial(self):
        site = LiveTokens(self.origin)
        cookie = site.status('')[1]
        with patch.object(site,'_mint',return_value=(503,b'')):
            self.assertEqual(site.issue(self.body,cookie)[0],503)
            self.assertEqual(site.status(cookie)[0]['state'],'ready')

    def test_same_browser_only_mints_once(self):
        site = LiveTokens(self.origin)
        cookie = site.status('')[1]
        with patch.object(LiveTokens,'_mint',return_value=(200,b'test')) as mint:
            with ThreadPoolExecutor(4) as pool:
                results = list(pool.map(lambda i:LiveTokens(self.origin).issue(self.body,cookie)[0],range(4)))
            self.assertEqual(sorted(results),[200,429,429,429])
            self.assertEqual(mint.call_count,1)
