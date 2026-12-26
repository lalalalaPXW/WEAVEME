"""IDM-VTON configuration + Imaginairy FP16 conversion, CC BY-NC-SA 4.0. No pickle or Python modules."""
import argparse
from pathlib import Path
from fetch_ootd import install_files

ROOT = Path(__file__).resolve().parent / 'idm-models'
FILES = {'image_encoder/config.json': ('https://huggingface.co/yisol/IDM-VTON/resolve/585a32e74aee241cbc0d0cc3ab21392ca58c916a/image_encoder/config.json',
                               560,
                               '9c841dd0314e27141ed01a24df1734e407a95c4a'),
 'image_encoder/model.fp16.safetensors': ('https://huggingface.co/imaginairy/idm-vton-safetensors/resolve/eb64df8201d60099a4b99fba82cf3acae1ebd27a/image_encoder/model.fp16.safetensors',
                                          1264219400,
                                          '6914c90a48f1fa3c2c415ccf3361a38bfcbd9cbd0c15f39f1dbbafb3b4da598d'),
 'scheduler/scheduler_config.json': ('https://huggingface.co/yisol/IDM-VTON/resolve/585a32e74aee241cbc0d0cc3ab21392ca58c916a/scheduler/scheduler_config.json',
                                     504,
                                     'e0b7d830ad16d20f9c47c2e8b2932b55a4df1ce4'),
 'text_encoder/config.json': ('https://huggingface.co/yisol/IDM-VTON/resolve/585a32e74aee241cbc0d0cc3ab21392ca58c916a/text_encoder/config.json',
                              746,
                              'a34c80dc728ab0a61bc5f7e849fad01723f94a01'),
 'text_encoder/model.fp16.safetensors': ('https://huggingface.co/imaginairy/idm-vton-safetensors/resolve/eb64df8201d60099a4b99fba82cf3acae1ebd27a/text_encoder/model.fp16.safetensors',
                                         246144864,
                                         '77795e2023adcf39bc29a884661950380bd093cf0750a966d473d1718dc9ef4e'),
 'text_encoder_2/config.json': ('https://huggingface.co/yisol/IDM-VTON/resolve/585a32e74aee241cbc0d0cc3ab21392ca58c916a/text_encoder_2/config.json',
                                758,
                                '8f0f26a6056dd0aae0437184a1871eed6006e170'),
 'text_encoder_2/model.fp16.safetensors': ('https://huggingface.co/imaginairy/idm-vton-safetensors/resolve/eb64df8201d60099a4b99fba82cf3acae1ebd27a/text_encoder_2/model.fp16.safetensors',
                                           1389382880,
                                           '700c27a8fdb65b900b4de34af9ae1a1a8b36d17f9e3237d68d2be6a1e31108de'),
 'tokenizer/merges.txt': ('https://huggingface.co/yisol/IDM-VTON/resolve/585a32e74aee241cbc0d0cc3ab21392ca58c916a/tokenizer/merges.txt',
                          524619,
                          '76e821f1b6f0a9709293c3b6b51ed90980b3166b'),
 'tokenizer/special_tokens_map.json': ('https://huggingface.co/yisol/IDM-VTON/resolve/585a32e74aee241cbc0d0cc3ab21392ca58c916a/tokenizer/special_tokens_map.json',
                                       472,
                                       '2c2130b544c0c5a72d5d00da071ba130a9800fb2'),
 'tokenizer/tokenizer_config.json': ('https://huggingface.co/yisol/IDM-VTON/resolve/585a32e74aee241cbc0d0cc3ab21392ca58c916a/tokenizer/tokenizer_config.json',
                                     737,
                                     '2e8612a429492973fe60635b3f44a28b065cfac0'),
 'tokenizer/vocab.json': ('https://huggingface.co/yisol/IDM-VTON/resolve/585a32e74aee241cbc0d0cc3ab21392ca58c916a/tokenizer/vocab.json',
                          1059962,
                          '469be27c5c010538f845f518c4f5e8574c78f7c8'),
 'tokenizer_2/merges.txt': ('https://huggingface.co/yisol/IDM-VTON/resolve/585a32e74aee241cbc0d0cc3ab21392ca58c916a/tokenizer_2/merges.txt',
                            524619,
                            '76e821f1b6f0a9709293c3b6b51ed90980b3166b'),
 'tokenizer_2/special_tokens_map.json': ('https://huggingface.co/yisol/IDM-VTON/resolve/585a32e74aee241cbc0d0cc3ab21392ca58c916a/tokenizer_2/special_tokens_map.json',
                                         460,
                                         'ae0c5be6f35217e51c4c000fd325d8de0294e99c'),
 'tokenizer_2/tokenizer_config.json': ('https://huggingface.co/yisol/IDM-VTON/resolve/585a32e74aee241cbc0d0cc3ab21392ca58c916a/tokenizer_2/tokenizer_config.json',
                                       725,
                                       'a8438e020c4497a429240d6b89e0bf9a6e2ffa92'),
 'tokenizer_2/vocab.json': ('https://huggingface.co/yisol/IDM-VTON/resolve/585a32e74aee241cbc0d0cc3ab21392ca58c916a/tokenizer_2/vocab.json',
                            1059962,
                            '469be27c5c010538f845f518c4f5e8574c78f7c8'),
 'unet/config.json': ('https://huggingface.co/yisol/IDM-VTON/resolve/585a32e74aee241cbc0d0cc3ab21392ca58c916a/unet/config.json',
                      1939,
                      '2c2083a6fc3fa5ecac1b7ac07c2783f7bb643eec'),
 'unet/diffusion_pytorch_model.fp16.safetensors': ('https://huggingface.co/imaginairy/idm-vton-safetensors/resolve/eb64df8201d60099a4b99fba82cf3acae1ebd27a/unet/diffusion_pytorch_model.fp16.safetensors',
                                                   5982726688,
                                                   'ea19117d9471b08fb015ec7ee54e560bc1e03ff30d0249a5883c0c8a7a3c3168'),
 'unet_encoder/config.json': ('https://huggingface.co/yisol/IDM-VTON/resolve/585a32e74aee241cbc0d0cc3ab21392ca58c916a/unet_encoder/config.json',
                              1642,
                              '11aec2bdb7468a5d49122ec46db4a28303ae0d90'),
 'unet_encoder/diffusion_pytorch_model.fp16.safetensors': ('https://huggingface.co/imaginairy/idm-vton-safetensors/resolve/eb64df8201d60099a4b99fba82cf3acae1ebd27a/unet_encoder/diffusion_pytorch_model.fp16.safetensors',
                                                           5135149760,
                                                           '83e012a805b84c7ca28e5646747c90a243c65c8ba4f070e2d7ddc9d74661e139'),
 'vae/config.json': ('https://huggingface.co/yisol/IDM-VTON/resolve/585a32e74aee241cbc0d0cc3ab21392ca58c916a/vae/config.json',
                     659,
                     '4a3bb2e796869bdfa617fd28162f4087c4f771e3'),
 'vae/diffusion_pytorch_model.fp16.safetensors': ('https://huggingface.co/imaginairy/idm-vton-safetensors/resolve/eb64df8201d60099a4b99fba82cf3acae1ebd27a/vae/diffusion_pytorch_model.fp16.safetensors',
                                                  167335342,
                                                  '6353737672c94b96174cb590f711eac6edf2fcce5b6e91aa9d73c5adc589ee48')}


def install(workers=6):
    from fetch_fabric import valid
    import shutil
    for name, (_, size, digest) in FILES.items():
        shared=ROOT.parent/'magic-models'/name
        target=ROOT/name
        if not target.exists() and valid(shared,(size,digest)):
            target.parent.mkdir(parents=True,exist_ok=True)
            temp=target.with_name(target.name+'.shared')
            shutil.copyfile(shared,temp)
            if not valid(temp,(size,digest)):raise ValueError('Bad shared data')
            temp.replace(target)
    install_files(ROOT, FILES, workers)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--workers', type=int, choices=range(1,9), default=6)
    install(cli.parse_args().workers)
