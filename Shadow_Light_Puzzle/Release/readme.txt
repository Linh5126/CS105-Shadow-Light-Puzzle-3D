Shadow Light Puzzle 3D - Final
==============================

Cach chay:
1. Giai nen project.
2. Mo terminal tai thu muc Release.
3. Chay lenh:
   python -m http.server 8000
4. Mo trinh duyet:
   http://localhost:8000

Neu trang chinh bi cham hoac loi CDN, mo:
   http://localhost:8000/index-jsdelivr.html

Thu muc quan trong:
- Source: source code day du.
- Release: file HTML chay demo + readme + assets.
- Release/assets/models: co san 2 model mau:
  + robot_sample.glb
  + crystal_sample.glb
- Doc: bao cao Word.

Chuc nang chinh:
- 10 man choi giai do anh sang va bong do.
- Laser phan xa qua guong, cam bien sac nang luong, cua tu mo va tu qua man.
- Camera Orbit, Walk mode, Auto Tour.
- Raycaster de chon object bang chuot.
- Transform Controls: tinh tien, quay, ti le.
- Anh sang moi truong, directional light, spotlight/point light, shadow mapping.
- Texture mapping san va texture mapping bang anh bitmap .png/.jpg/.bmp.
- Load model GLB/GLTF tu file ngoai va 2 model mau co san.
- Cac khoi hinh co ban duoc tich hop truc tiep vao gameplay: hop, cau, non, tru, banh xe, am tra la vat can/source/target/co cau chan tia trong man choi.

Model mau:
- Bam nut Robot mau de load robot_sample.glb.
- Bam nut Tinh the mau de load crystal_sample.glb.
- Model mau co the duoc chon, tinh tien, quay, ti le bang gizmo.

Luat gameplay:
- Source laser: de dung yen, chi dau phat duoc xoay ngang va nang/ha.
- Guong: khoa vi tri, chi xoay quanh truc Y.
- Target/cam bien va cua: co dinh.
- Hop/vat can vang: chi tinh tien tren mat san.
- Cong tim SCALE GATE: chi dung phep ti le.
- Khoi co ban trong gameplay: hop/cau/banh xe/am tra co the tinh tien o cac man tuong ung; cong tim dung ti le; source/guong dung phep quay.

Phim tat:
- WASD: di chuyen o Walk mode
- Q/E: xuong/len
- Z/X: xoay ngang source hoac guong
- C/V: nang/ha dau laser
- T: ap texture mau cho object dang chon
- R: reset level
- F: focus selected
- Esc: bo chon

Goi y demo nhanh:
1. Chon man 1, bam Demo: tu can laser de xem co che phan xa.
2. Chon hop vang o man 2, keo tinh tien ra khoi duong laser.
3. Chon source, dung Z/X/C/V de xoay dau phat, de dung yen.
4. Chon cong tim o man 5, dung Ti le de mo duong laser.
5. Kiem tra cac khoi tich hop: man 4 co cau, man 6 co non, man 7/10 co banh xe, man 9 co am tra.
6. Chon vat can gameplay, banh xe, am tra hoac model mau de ap texture mau/bitmap.
7. Bam Robot mau va Tinh the mau de demo load model GLB co san.
