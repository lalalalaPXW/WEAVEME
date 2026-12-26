// SDF reader only, adapted from Atelier 3D src/sim/avatarLoader.ts. Apache-2.0.
export interface LoadedAvatarSdf {
  nx: number;
  ny: number;
  nz: number;
  min: [number, number, number];
  max: [number, number, number];
  dataF16: Uint16Array;
}

export function readSdf(sdfBuf: ArrayBuffer): LoadedAvatarSdf {
  const sU32 = new Uint32Array(sdfBuf, 0, 4);
  const sF32 = new Float32Array(sdfBuf, 16, 8);
  const nx = sU32[0]!;
  const ny = sU32[1]!;
  const nz = sU32[2]!;
  const min: [number, number, number] = [sF32[0]!, sF32[1]!, sF32[2]!];
  const max: [number, number, number] = [sF32[4]!, sF32[5]!, sF32[6]!];
  return {nx, ny, nz, min, max, dataF16: new Uint16Array(sdfBuf,48,nx*ny*nz)}
}
