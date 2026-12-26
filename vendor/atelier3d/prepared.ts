// Apache-2.0, AtelierForAll/Atelier3d 3cd656d, src/pattern/triangulate.ts.
// WEAVEME supplies an existing constrained triangulation, paired seams and tacks.
// Keep the upstream rest matrices, masses, graph, hinges and shader data layout.
import type {FabricPreset,GarmentMeshData} from './types'
export function preparedMesh(
  localPoints:{x:number,y:number}[], positionValues:number[], uvValues:number[],
  panelIdValues:number[], tri:number[], stitchValues:number[], pinned:Set<number>,
  panelFabric:FabricPreset[]
):GarmentMeshData {
  const FALLBACK_FABRIC=panelFabric[0]
  const numVerts=localPoints.length
  const globalStart=0
  const faceValues: number[] = [];
  const facePanelValues: number[] = [];
  const faceDmValues: number[] = [];
  const faceAreaValues: number[] = [];
  const faceMuValues: number[] = [];
  const faceBulkValues: number[] = [];
  const faceSlopeValues: number[] = [];


  for(let k=0;k<tri.length;k+=3){
    const ia=tri[k],ib=tri[k+1],ic=tri[k+2]
    const panelIndex=panelIdValues[ia]
      const qa = localPoints[ia];
      const qb = localPoints[ib];
      const qc = localPoints[ic];
      if (!qa || !qb || !qc) continue;

      const e1x = (qb.x - qa.x) * 0.01;
      const e1y = (qb.y - qa.y) * 0.01;
      const e2x = (qc.x - qa.x) * 0.01;
      const e2y = (qc.y - qa.y) * 0.01;
      let det = e1x * e2y - e1y * e2x;
      if (Math.abs(det) <= 1e-12) throw Error("退化三角面");

      const area = 0.5 * Math.abs(det);
      if (area < 1e-12) continue;

      const inv00 = e2y / det;
      const inv10 = -e1y / det;
      const inv01 = -e2x / det;
      const inv11 = e1x / det;

      const fabric = panelFabric[panelIndex] ?? FALLBACK_FABRIC;

      faceValues.push(globalStart + ia, globalStart + ib, globalStart + ic);
      facePanelValues.push(panelIndex);
      faceDmValues.push(inv00, inv10, inv01, inv11);
      faceAreaValues.push(area);
      faceMuValues.push(fabric.triKe);
      const bulk = fabric.triKa + fabric.triKe;
      faceBulkValues.push(bulk);
      faceSlopeValues.push((bulk * (1e-10 - 1) - fabric.triKe) / 2e-10);
    }


  const numFaces = faceAreaValues.length;
  const numStitches = stitchValues.length / 2;

  /* -------- bending hinges -------- */

  interface HingeRecord {
    u: number;
    v: number;
    opp0: number;
    face0: number;
    opp1?: number;
  }

  const hingeMap = new Map<string, HingeRecord>();
  for (let f = 0; f < numFaces; f += 1) {
    const a = faceValues[f * 3];
    const b = faceValues[f * 3 + 1];
    const c = faceValues[f * 3 + 2];
    if (a === undefined || b === undefined || c === undefined) continue;

    const record = (u: number, v: number, opp: number): void => {
      const key = u < v ? `${u}:${v}` : `${v}:${u}`;
      const existing = hingeMap.get(key);
      if (!existing) {
        hingeMap.set(key, {
          u: Math.min(u, v),
          v: Math.max(u, v),
          opp0: opp,
          face0: f,
        });
      } else if (existing.opp1 === undefined) {
        existing.opp1 = opp;
      }
    };

    record(a, b, c);
    record(b, c, a);
    record(c, a, b);
  }

  const hingeValues: number[] = [];
  const hingeWeights: number[] = [];
  for (const record of hingeMap.values()) {
    if (record.opp1 === undefined) continue;
    hingeValues.push(record.opp0, record.opp1, record.u, record.v);
    const fabric = panelFabric[facePanelValues[record.face0] ?? 0] ?? FALLBACK_FABRIC;
    const ux = positionValues[record.u * 4];
    const uy = positionValues[record.u * 4 + 1];
    const uz = positionValues[record.u * 4 + 2];
    const vx = positionValues[record.v * 4];
    const vy = positionValues[record.v * 4 + 1];
    const vz = positionValues[record.v * 4 + 2];
    let restLength = 0;
    if (
      ux !== undefined &&
      uy !== undefined &&
      uz !== undefined &&
      vx !== undefined &&
      vy !== undefined &&
      vz !== undefined
    ) {
      restLength = Math.hypot(vx - ux, vy - uy, vz - uz);
    }
    hingeWeights.push(fabric.edgeKe * restLength);
  }
  const numHinges = hingeWeights.length;

  /* -------- vertex lumped areas, masses and colours -------- */

  const vertexArea = new Float64Array(numVerts);
  for (let f = 0; f < numFaces; f += 1) {
    const area = faceAreaValues[f] ?? 0;
    const third = area / 3;
    const a = faceValues[f * 3];
    const b = faceValues[f * 3 + 1];
    const c = faceValues[f * 3 + 2];
    if (a !== undefined) vertexArea[a] += third;
    if (b !== undefined) vertexArea[b] += third;
    if (c !== undefined) vertexArea[c] += third;
  }

  const vertexMass = new Float32Array(numVerts);
  const vertexColors = new Float32Array(numVerts * 4);
  for (let v = 0; v < numVerts; v += 1) {
    const pIndex = panelIdValues[v] ?? 0;
    const fabric = panelFabric[pIndex] ?? FALLBACK_FABRIC;
    vertexMass[v] = (vertexArea[v] ?? 0) * fabric.density;
    const color = fabric.color;
    vertexColors[v * 4] = color[0];
    vertexColors[v * 4 + 1] = color[1];
    vertexColors[v * 4 + 2] = color[2];
    vertexColors[v * 4 + 3] = fabric.sheen;
  }

  /* -------- CSR mesh graph (self loops + mesh + stitch edges) -------- */

  const adj: Array<Set<number>> = new Array(numVerts);
  for (let v = 0; v < numVerts; v += 1) adj[v] = new Set<number>([v]);

  const addAdj = (u: number, v: number): void => {
    if (u < 0 || v < 0 || u >= numVerts || v >= numVerts) return;
    adj[u]?.add(v);
    adj[v]?.add(u);
  };

  for (let f = 0; f < numFaces; f += 1) {
    const a = faceValues[f * 3];
    const b = faceValues[f * 3 + 1];
    const c = faceValues[f * 3 + 2];
    if (a === undefined || b === undefined || c === undefined) continue;
    addAdj(a, b);
    addAdj(b, c);
    addAdj(c, a);
  }
  for (let h = 0; h < numHinges; h += 1) {
    const u = hingeValues[h * 4 + 2];
    const v = hingeValues[h * 4 + 3];
    if (u !== undefined && v !== undefined) addAdj(u, v);
  }
  for (let s = 0; s < numStitches; s += 1) {
    const a = stitchValues[s * 2];
    const b = stitchValues[s * 2 + 1];
    if (a !== undefined && b !== undefined) addAdj(a, b);
  }

  const rowPtr = new Uint32Array(numVerts + 1);
  for (let v = 0; v < numVerts; v += 1) {
    rowPtr[v + 1] = (rowPtr[v] ?? 0) + (adj[v]?.size ?? 0);
  }
  const neighbors = new Uint32Array(rowPtr[numVerts] ?? 0);
  for (let v = 0; v < numVerts; v += 1) {
    const sorted = Array.from(adj[v] ?? []).sort((a, b) => a - b);
    let cursor = rowPtr[v] ?? 0;
    for (const neighbor of sorted) {
      neighbors[cursor] = neighbor;
      cursor += 1;
    }
  }

  /* -------- combined face + hinge + stitch element CSR -------- */

  const faceSlotBase = 0;
  const hingeSlotBase = numFaces * 3;
  const stitchSlotBase = hingeSlotBase + numHinges * 4;
  const slotCount = stitchSlotBase + numStitches * 2;

  const elemCounts = new Uint32Array(numVerts);
  for (let f = 0; f < numFaces; f += 1) {
    for (let c = 0; c < 3; c += 1) {
      const v = faceValues[f * 3 + c];
      if (v !== undefined) elemCounts[v] = (elemCounts[v] ?? 0) + 1;
    }
  }
  for (let h = 0; h < numHinges; h += 1) {
    for (let c = 0; c < 4; c += 1) {
      const v = hingeValues[h * 4 + c];
      if (v !== undefined) elemCounts[v] = (elemCounts[v] ?? 0) + 1;
    }
  }
  for (let s = 0; s < numStitches; s += 1) {
    for (let c = 0; c < 2; c += 1) {
      const v = stitchValues[s * 2 + c];
      if (v !== undefined) elemCounts[v] = (elemCounts[v] ?? 0) + 1;
    }
  }

  const vertElemPtr = new Uint32Array(numVerts + 1);
  for (let v = 0; v < numVerts; v += 1) {
    vertElemPtr[v + 1] = (vertElemPtr[v] ?? 0) + (elemCounts[v] ?? 0);
  }
  const vertElemSlots = new Uint32Array(slotCount);
  const elemCursor = new Uint32Array(numVerts);
  for (let v = 0; v < numVerts; v += 1) elemCursor[v] = vertElemPtr[v] ?? 0;

  const writeSlot = (v: number | undefined, slot: number): void => {
    if (v === undefined || v >= numVerts) return;
    const cursor = elemCursor[v] ?? 0;
    if (cursor >= vertElemSlots.length) return;
    vertElemSlots[cursor] = slot;
    elemCursor[v] = cursor + 1;
  };

  for (let f = 0; f < numFaces; f += 1) {
    for (let c = 0; c < 3; c += 1) {
      writeSlot(faceValues[f * 3 + c], faceSlotBase + f * 3 + c);
    }
  }
  for (let h = 0; h < numHinges; h += 1) {
    for (let c = 0; c < 4; c += 1) {
      writeSlot(hingeValues[h * 4 + c], hingeSlotBase + h * 4 + c);
    }
  }
  for (let s = 0; s < numStitches; s += 1) {
    for (let c = 0; c < 2; c += 1) {
      writeSlot(stitchValues[s * 2 + c], stitchSlotBase + s * 2 + c);
    }
  }

  /* -------- packed typed arrays -------- */

  const positions = new Float32Array(numVerts * 4);
  for (let v = 0; v < numVerts; v += 1) {
    positions[v * 4] = positionValues[v * 4] ?? 0;
    positions[v * 4 + 1] = positionValues[v * 4 + 1] ?? 0;
    positions[v * 4 + 2] = positionValues[v * 4 + 2] ?? 0;
    positions[v * 4 + 3] = 1;
  }

  const pinTargets = new Float32Array(numVerts * 4);
  for (const v of pinned) {
    if (v < 0 || v >= numVerts) continue;
    pinTargets[v * 4] = positions[v * 4] ?? 0;
    pinTargets[v * 4 + 1] = positions[v * 4 + 1] ?? 0;
    pinTargets[v * 4 + 2] = positions[v * 4 + 2] ?? 0;
    pinTargets[v * 4 + 3] = 1;
  }

  const uvs = new Float32Array(numVerts * 2);
  for (let v = 0; v < numVerts * 2; v += 1) uvs[v] = uvValues[v] ?? 0;

  const panelIds = new Uint32Array(numVerts);
  for (let v = 0; v < numVerts; v += 1) panelIds[v] = panelIdValues[v] ?? 0;

  const facesU32 = new Uint32Array(numFaces * 4);
  const indexBuffer = new Uint32Array(numFaces * 3);
  for (let f = 0; f < numFaces; f += 1) {
    const a = faceValues[f * 3] ?? 0;
    const b = faceValues[f * 3 + 1] ?? 0;
    const c = faceValues[f * 3 + 2] ?? 0;
    facesU32[f * 4] = a;
    facesU32[f * 4 + 1] = b;
    facesU32[f * 4 + 2] = c;
    facesU32[f * 4 + 3] = 0;
    indexBuffer[f * 3] = a;
    indexBuffer[f * 3 + 1] = b;
    indexBuffer[f * 3 + 2] = c;
  }

  const dmInv = new Float32Array(numFaces * 4);
  for (let i = 0; i < numFaces * 4; i += 1) dmInv[i] = faceDmValues[i] ?? 0;

  const faceArea = new Float32Array(numFaces);
  const faceMu = new Float32Array(numFaces);
  const faceBulk = new Float32Array(numFaces);
  const faceSlope = new Float32Array(numFaces);
  for (let f = 0; f < numFaces; f += 1) {
    faceArea[f] = faceAreaValues[f] ?? 0;
    faceMu[f] = faceMuValues[f] ?? FALLBACK_FABRIC.triKe;
    faceBulk[f] = faceBulkValues[f] ?? FALLBACK_FABRIC.triKa + FALLBACK_FABRIC.triKe;
    faceSlope[f] = faceSlopeValues[f] ?? 0;
  }

  const hingesU32 = new Uint32Array(Math.max(numHinges, 1) * 4);
  for (let i = 0; i < numHinges * 4; i += 1) hingesU32[i] = hingeValues[i] ?? 0;
  const hingeWeightF32 = new Float32Array(Math.max(numHinges, 1));
  for (let h = 0; h < numHinges; h += 1) hingeWeightF32[h] = hingeWeights[h] ?? 0;

  const stitchesU32 = new Uint32Array(Math.max(numStitches, 1) * 2);
  for (let i = 0; i < numStitches * 2; i += 1) stitchesU32[i] = stitchValues[i] ?? 0;

  return {
    numVerts,
    numFaces,
    numHinges,
    numStitches,
    positions,
    velocities: new Float32Array(numVerts * 4),
    pinTargets,
    uvs,
    panelIds,
    facesU32,
    indexBuffer,
    dmInv,
    faceArea,
    vertexMass,
    hingesU32,
    hingeWeightF32,
    rowPtr,
    neighbors,
    vertElemPtr,
    vertElemSlots,
    stitchesU32,
    faceMu,
    faceBulk,
    faceSlope,
    vertexColors,
  };
}
