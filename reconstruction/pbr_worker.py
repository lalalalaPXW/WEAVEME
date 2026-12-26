"""Local fabric map estimation. Only rectified fabric swatches reach this process."""
import sys, io, json, base64
import numpy as np
from PIL import Image
import torch


def read_tile(url):
    prefix = 'data:image/png;base64,'
    if not isinstance(url, str) or not url.startswith(prefix):
        raise ValueError('PNG tile required')
    data = base64.b64decode(url[len(prefix):], validate=True)
    with Image.open(io.BytesIO(data), formats=['PNG']) as im:
        if im.width != im.height or not 64 <= im.width <= 1024:
            raise ValueError('Expected square sample, 64..1024')
        return np.array(im.convert('RGB'))


def png(tensor):
    data = (tensor.clamp(0, 1) * 255).round().byte().cpu().numpy()
    buf = io.BytesIO()
    Image.fromarray(data).save(buf, 'PNG', compress_level=2)
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()


def invert(images, strength, device):
    # All spatial filters are periodic to maintain the input tile boundary.
    rgb = torch.from_numpy(np.stack(images)).to(device=device, dtype=torch.float32) / 255
    linear = torch.where(rgb <= .04045, rgb/12.92, ((rgb+.055)/1.055)**2.4)
    y = linear @ linear.new_tensor([.2126, .7152, .0722])
    h, w = y.shape[-2:]
    kx = 2 * torch.pi * torch.fft.rfftfreq(w, device=device)[None, :]
    ky = 2 * torch.pi * torch.fft.fftfreq(h, device=device)[:, None]
    k2 = kx**2 + ky**2

    def smooth(a, sigma):
        return torch.fft.irfft2(torch.fft.rfft2(a) * torch.exp(-.5*sigma**2*k2), s=(h,w))

    if len(images) == 4:
        # Opposing lights, equal irradiance, 45 degrees above the swatch.
        # Image axes +x right, +y down. A zero signal cannot define a slope.
        l, r, up, down = y
        nx = ((r-l)/(r+l+.002)).clamp(-.94, .94)
        ny = ((down-up)/(up+down+.002)).clamp(-.94, .94)
        inconsistency = (l+r-up-down).abs()/(l+r+up+down+.002)
        if inconsistency.mean().item() > .23:
            raise ValueError('Light pairs disagree')
        trust = (1-2*inconsistency).clamp(0,1)
        nx, ny = smooth(nx*trust,.65), smooth(ny*trust,.65)
        # Integrate the best curl-free approximation of both slopes.
        spectrum = 1j*(kx*torch.fft.rfft2(nx)+ky*torch.fft.rfft2(ny))/(k2+.0002)
        z = torch.fft.irfft2(spectrum,s=(h,w))
        normalizer = torch.sqrt(1+nx**2+ny**2)
        diffuse = linear.mean(0)*normalizer[...,None]*2**.5
        gloss = inconsistency
    else:
        log_y = torch.log(y[0]+.004)
        illumination = smooth(log_y, w*.068)
        diffuse = linear[0]*torch.exp((illumination.mean()-illumination).clamp(-.60,.60))[...,None]
        # Microcontrast gives a relative bump estimate. It cannot separate
        # dyed markings from relief, nor recover the physical height scale.
        detail = log_y - smooth(log_y, 3)
        z = smooth(detail,.52) + .36*(smooth(log_y, 2)-smooth(log_y,8))
        nx = (z.roll(1,1)-z.roll(-1,1))*.65
        ny = (z.roll(1,0)-z.roll(-1,0))*.65
        gloss = detail.clamp(0,.6)

    gain = 2*strength
    n = torch.stack([nx*gain,ny*gain,torch.ones_like(z)],dim=-1)
    n = torch.nn.functional.normalize(n,dim=-1)
    height = .5+.46*torch.tanh((z-z.mean())/(2*z.std()+.01))
    rough = (.78+.12*torch.sqrt(smooth(nx**2+ny**2,2).clamp_min(0))-.47*gloss).clamp(.23,.97)
    color = torch.where(diffuse<=.0031308,diffuse*12.92,1.055*diffuse.clamp_min(0)**(1/2.4)-.055)
    return {'baseColor':color, 'normal':n*.5+.5, 'height':height,'roughness':rough}


def main():
    request = json.load(sys.stdin)
    if request['user_consent_upload'] is not True or len(request['tiles']) not in (1,4):
        raise ValueError('Missing authorization or incomplete lighting series')
    device = 'cuda' if torch.cuda.is_available() else 'cpu'
    torch.set_num_threads(4)
    with torch.inference_mode():
        result = invert([read_tile(url) for url in request['tiles']], request['strength'], device)
        reply = {'device': device, 'maps': {key:png(a) for key,a in result.items()}}
    sys.stdout.write(json.dumps(reply, separators=(',',':')))


if __name__ == '__main__':
    main()
