"""Assemble only the browser build, bundled service, notices and upstream sources."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import os
root=Path(__file__).resolve().parents[1]
dest=root/'deliverables/WEAVEME-网页工作室-内部验收.zip'
staging=dest.with_suffix(f'.{os.getpid()}.tmp')
with ZipFile(staging,'x',compression=ZIP_DEFLATED,compresslevel=5) as z:
    for path in ('server/start.mjs','server/workspace.mjs','server/PREVIEW.md','build-server/archive.mjs'):
        z.write(root/path,path)
    for path in sorted((root/'dist').rglob('*')):
        if path.is_file():z.write(path,path.relative_to(root))
    for path in [*root.glob('deliverables/*-LICENSE.txt'),*root.glob('vendor/*.txt'),
                 root/'deliverables/Jewelry-3D-configurator-source.zip']:
        z.write(path,'notices/'+path.name)
    for path in [root/'src/modules/surface/constraints.ts',*root.glob('vendor/bridges/**/*'),*root.glob('vendor/webarkit/**/*'),*root.glob('vendor/lilivy/**/*'),*root.glob('vendor/exo/**/*'),root/'vendor/fashioncraft/apparelDxf.ts',root/'vendor/qwen/hybrid.ts',root/'src/studio/StoneMap.tsx',*root.glob('vendor/jewelcraft/**/*'),*root.glob('vendor/atelier3d/**/*'),
                 root/'src/studio/gemLibrary.ts',root/'src/studio/gemReport.ts',root/'src/studio/GemLibraryPicker.tsx',root/'scripts/jewelcraft-gems.py',root/'src/studio/atelierWeave.ts',root/'src/studio/RingBand.tsx',root/'src/studio/Setting.tsx',root/'src/studio/AssemblyStl.tsx',root/'src/studio/MaterialFactory.ts',root/'src/studio/JewelryLibrary.ts',root/'src/studio/modelProjection.ts',root/'src/studio/ModelBench.tsx',root/'src/contracts/groupForm.ts',root/'src/contracts/gemCut.ts',root/'src/studio/Facets.ts',root/'src/studio/goldsmith.ts',root/'src/studio/GemBench.tsx',root/'src/studio/gemRow.ts',root/'src/studio/RowBench.tsx',root/'src/studio/rowCommands.ts',root/'src/studio/GemOptics.ts',root/'src/contracts/ringSeats.ts',root/'src/contracts/wireSection.ts',root/'src/studio/WireSection.tsx',root/'src/studio/ProfileTool.tsx',root/'src/studio/jewelInspection.ts',root/'src/studio/railSweep.ts',root/'src/studio/loft.ts',root/'src/studio/railConnections.ts',root/'src/studio/railEdit.ts',root/'src/studio/rails.ts',root/'src/studio/RailBench.tsx',root/'src/studio/contour.ts',root/'src/studio/ContourBench.tsx',root/'src/studio/shapeCommands.ts',root/'src/studio/RingDesigner.tsx',root/'src/studio/Jewel.tsx']:
        if path.is_file() and '__pycache__' not in path.parts and path.suffix not in ('.pyc','.pyo'):
            z.write(path,'notices/source/'+path.relative_to(root).as_posix())
with ZipFile(staging) as z:
    if z.testzip() or 'dist/index.html' not in z.namelist():raise ValueError('package integrity')
staging.replace(dest)
print(dest.name,dest.stat().st_size)
