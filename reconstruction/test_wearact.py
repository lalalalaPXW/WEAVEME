"""No camera, network or model required."""
import base64
import io
import unittest
from pathlib import Path
from unittest.mock import AsyncMock,MagicMock
from PIL import Image
from wearact_site import command,framing,ready
from wearact_worker import command as worker_command


def sample(fmt):
    out=io.BytesIO()
    Image.new('RGB',(480,832),'blue').save(out,fmt)
    return out.getvalue()


class WearActTest(unittest.IsolatedAsyncioTestCase):
    def test_frames_and_reference(self):
        self.assertEqual(framing(sample('JPEG')),(480,832))
        obj=dict(type='start',width=480,height=832,consent='wearact-video-and-garment',
                 ref_image='data:image/png;base64,'+base64.b64encode(sample('PNG')).decode(),
                 use_pe=True,source='file',output_codec='h264')
        data,size=command(obj,None)
        self.assertEqual(data['output_codec'],'mjpeg')
        self.assertFalse(data['use_pe'])
        self.assertNotIn('source',data)
        for invalid in [dict(width=1),dict(consent=''),dict(ref_image='url'),dict(type='stop')]:
            with self.assertRaises(ValueError):command({**obj,**invalid},None)
        change={**obj,'type':'change_garment'}
        self.assertEqual(command(change,size)[0]['type'],'change_garment')
        with self.assertRaises(ValueError):command(change,(832,480))

    async def test_only_ready_nonrecording_service(self):
        client=MagicMock()
        response=client.get.return_value.__aenter__.return_value
        response.status=200
        response.json=AsyncMock(return_value=dict(backend='wan',runtime_loaded=True))
        for record,pe,ok in [('true','false',False),('false','true',False),('false','false',True)]:
            config='{"record_enabled":'+record+',"use_pe":'+pe+',"width":480,"height":832}'
            response.text=AsyncMock(return_value='window.WEARACT_SERVER_DEFAULTS = '+config+';')
            self.assertEqual(await ready(client),ok)
        response.json=AsyncMock(return_value=dict(backend='wan',runtime_loaded=False))
        self.assertFalse(await ready(client))

    def test_launch(self):
        args=worker_command(Path('repo'),Path('weights'))
        self.assertNotIn('--record-dir',args)
        self.assertIn('--no-use-pe',args)
        self.assertEqual(args[args.index('--host')+1],'127.0.0.1')
