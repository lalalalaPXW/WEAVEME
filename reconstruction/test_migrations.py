import json,unittest
from unittest.mock import patch
from service import draft_pattern,track_video
from pattern_worker import valid

class Migrations(unittest.TestCase):
    def test_fixed_inputs(self):
        p=dict(body='A',style='shirt',sleeve=30,neck='v',length=120,width=105,flare=100,trim='lapel',left=0)
        self.assertTrue(valid(p))
        with patch('service.subprocess.run') as run:
            for change in [dict(left=True),dict(trim='file'),dict(width=50),dict(path='x'),dict(body='../../'),dict(sleeve=4),dict(style='eval')]:
                self.assertEqual(draft_pattern(json.dumps(p|change).encode())[0],400)
            run.assert_not_called()
    def test_video_bounds_and_positive_support(self):
        f='data:image/jpeg;base64,/9j/'
        dto=dict(points=[[0,.5,.3,1]],frames=[f]*2,user_consent_upload=True)
        with patch('service.subprocess.run') as run:
            for change in [dict(frames=[f]),dict(frames=[f]*25),dict(points=[[0,float('nan'),.5,1]]),
                    dict(points=[[2,.5,.5,1]]),dict(points=[[0,.5,.5,1],[1,.5,.5,0]]),dict(points=[[True,.5,.5,1]]),
                    dict(points=[[0,0,0,1]]*33),dict(url='x')]:
                self.assertEqual(track_video(json.dumps(dto|change).encode())[0],400)
            self.assertEqual(track_video(json.dumps(dto|dict(user_consent_upload=False)).encode())[0],403)
            run.assert_not_called()
