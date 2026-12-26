"""Optional pinned Kolors and Kolors ControlNet Canny data. No external Python code."""
import argparse
from pathlib import Path
from fetch_ootd import install_files

ROOT = Path(__file__).resolve().parent / 'kolors-models'
FILES = {'controlnet/config.json': ('https://huggingface.co/Kwai-Kolors/Kolors-ControlNet-Canny/resolve/6746bc5cc758d57fa9ecf87d7ba13122e42379b9/config.json',
                            1369,
                            '87618a1124907f671211d09493774b532be0eb83'),
 'controlnet/diffusion_pytorch_model.safetensors': ('https://huggingface.co/Kwai-Kolors/Kolors-ControlNet-Canny/resolve/6746bc5cc758d57fa9ecf87d7ba13122e42379b9/diffusion_pytorch_model.safetensors',
                                                    2526129624,
                                                    'ab34969b4ee57a182deb6e52e15d06c81c5285739caf4db2d8774135fd2b99e7'),
 'scheduler/scheduler_config.json': ('https://huggingface.co/Kwai-Kolors/Kolors-diffusers/resolve/7e091c75199e910a26cd1b51ed52c28de5db3711/scheduler/scheduler_config.json',
                                     606,
                                     '4cb73ebda6cfb0a97a2eefd289ef0bd27d8f712e'),
 'text_encoder/config.json': ('https://huggingface.co/Kwai-Kolors/Kolors-diffusers/resolve/7e091c75199e910a26cd1b51ed52c28de5db3711/text_encoder/config.json',
                              1446,
                              'c57530c97974eb599f303ea65c586228a69e3b32'),
 'text_encoder/model.fp16-00001-of-00003.safetensors': ('https://huggingface.co/Kwai-Kolors/Kolors-diffusers/resolve/7e091c75199e910a26cd1b51ed52c28de5db3711/text_encoder/model.fp16-00001-of-00003.safetensors',
                                                        4907626824,
                                                        '0054d03310248928fdabdeef3fdc753170218dc49a1e9eb5f98323e27683f654'),
 'text_encoder/model.fp16-00002-of-00003.safetensors': ('https://huggingface.co/Kwai-Kolors/Kolors-diffusers/resolve/7e091c75199e910a26cd1b51ed52c28de5db3711/text_encoder/model.fp16-00002-of-00003.safetensors',
                                                        4895070280,
                                                        '035167ad39a1b50cdba1758ce202e638448fd12997ea3aca576d494511a18fe0'),
 'text_encoder/model.fp16-00003-of-00003.safetensors': ('https://huggingface.co/Kwai-Kolors/Kolors-diffusers/resolve/7e091c75199e910a26cd1b51ed52c28de5db3711/text_encoder/model.fp16-00003-of-00003.safetensors',
                                                        2684495360,
                                                        '54f55eccf6b8a49799c3da81ef42452fc6f7677c4fc949f92aa8928ca0c30424'),
 'text_encoder/model.safetensors.index.fp16.json': ('https://huggingface.co/Kwai-Kolors/Kolors-diffusers/resolve/7e091c75199e910a26cd1b51ed52c28de5db3711/text_encoder/model.safetensors.index.fp16.json',
                                                    19038,
                                                    '7ec461491a9db9c8c407f0b94c799320f938b891'),
 'tokenizer/tokenizer.model': ('https://huggingface.co/Kwai-Kolors/Kolors-diffusers/resolve/7e091c75199e910a26cd1b51ed52c28de5db3711/tokenizer/tokenizer.model',
                               1018370,
                               'e7dc4c393423b76e4373e5157ddc34803a0189ba96b21ddbb40269d31468a6f2'),
 'tokenizer/tokenizer_config.json': ('https://huggingface.co/Kwai-Kolors/Kolors-diffusers/resolve/7e091c75199e910a26cd1b51ed52c28de5db3711/tokenizer/tokenizer_config.json',
                                     249,
                                     'f6f13c88707490cebd8023da86e8bf7a56fa21e3'),
 'tokenizer/vocab.txt': ('https://huggingface.co/Kwai-Kolors/Kolors-diffusers/resolve/7e091c75199e910a26cd1b51ed52c28de5db3711/tokenizer/vocab.txt',
                         1018370,
                         'e7dc4c393423b76e4373e5157ddc34803a0189ba96b21ddbb40269d31468a6f2'),
 'unet/config.json': ('https://huggingface.co/Kwai-Kolors/Kolors-diffusers/resolve/7e091c75199e910a26cd1b51ed52c28de5db3711/unet/config.json',
                      1785,
                      '52ab049bc6d1490ead84272eb3736822e1d02d63'),
 'unet/diffusion_pytorch_model.fp16.safetensors': ('https://huggingface.co/Kwai-Kolors/Kolors-diffusers/resolve/7e091c75199e910a26cd1b51ed52c28de5db3711/unet/diffusion_pytorch_model.fp16.safetensors',
                                                   5159140240,
                                                   '425ff1dcbe3a70ac13d3afdd69bd4e3176b0c3260722527c80b210f11d2d966c'),
 'vae/config.json': ('https://huggingface.co/Kwai-Kolors/Kolors-diffusers/resolve/7e091c75199e910a26cd1b51ed52c28de5db3711/vae/config.json',
                     611,
                     '6e9694046afd2a944dd17a2390b98773cacf2f7c'),
 'vae/diffusion_pytorch_model.fp16.safetensors': ('https://huggingface.co/Kwai-Kolors/Kolors-diffusers/resolve/7e091c75199e910a26cd1b51ed52c28de5db3711/vae/diffusion_pytorch_model.fp16.safetensors',
                                                  167335342,
                                                  'bcb60880a46b63dea58e9bc591abe15f8350bde47b405f9c38f4be70c6161e68')}


def install(workers=6):
    install_files(ROOT, FILES, workers)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--workers', type=int, choices=range(1,9), default=6)
    install(cli.parse_args().workers)
