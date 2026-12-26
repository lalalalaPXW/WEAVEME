"""One short mono PCM utterance, entirely offline."""
from pathlib import Path
import sys, json, os
sys.path.insert(0,str(Path(__file__).resolve().parent/'lib'))
os.environ['HF_HUB_OFFLINE']='1'
import numpy as np
from faster_whisper import WhisperModel

if __name__=='__main__':
    pcm=np.frombuffer(sys.stdin.buffer.read(),dtype='<i2').astype('float32')/32768
    words=''
    if np.abs(pcm).max()>0.008:
        model=WhisperModel('small',device='cpu',compute_type='int8',cpu_threads=4,local_files_only=True)
        # Forcing a language can turn foreign colour names into incorrect instructions.
        segments,_=model.transcribe(pcm,language=None,beam_size=5,vad_filter=True,
                                    condition_on_previous_text=False)
        words=''.join(s.text for s in segments if s.no_speech_prob<0.65).strip()
    print(json.dumps({'text':words[:1600]}))
