# Shadow Light Puzzle 3D

> Đồ án môn **Đồ họa máy tính**: trò chơi giải đố 3D kết hợp ánh sáng, bóng đổ, phản xạ laser, texture mapping, load model và các phép biến đổi Affine.

<p align="center">
  <b>Shadow Light Puzzle 3D</b><br>
  Điều chỉnh nguồn laser, gương và vật cản để đưa tia sáng tới cảm biến đích.
</p>

<p align="center">
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-3D%20Graphics-black?logo=three.js">
  <img alt="WebGL" src="https://img.shields.io/badge/WebGL-Browser%203D-blue">
  <img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-ES%20Modules-yellow?logo=javascript">
  <img alt="Status" src="https://img.shields.io/badge/Project-Computer%20Graphics-green">
</p>

---

## Demo

- **Link demo / video minh chứng:**  
  https://drive.google.com/drive/folders/1ahYf1K3e98vnXTJeluyr43srKwF2UB9O?usp=drive_link

---

## 1. Giới thiệu đề tài

**Shadow Light Puzzle 3D** là một trò chơi giải đố trong môi trường phòng thí nghiệm 3D. Người chơi cần điều chỉnh nguồn laser, gương phản xạ, hộp/vật cản và các đối tượng tương tác để đưa tia laser tới cảm biến đích.

Điểm chính của đề tài là các kỹ thuật đồ họa máy tính không chỉ dùng để trang trí, mà trở thành một phần trực tiếp của gameplay:

- hình học 3D tạo nên không gian và vật thể;
- camera phối cảnh giúp quan sát cảnh 3D;
- phép biến đổi Affine cho phép di chuyển, quay và thay đổi tỉ lệ đối tượng;
- ánh sáng, bóng đổ và texture mapping giúp cảnh có chiều sâu;
- raycasting cho phép người chơi chọn và tương tác với vật thể;
- phản xạ laser tạo nên logic giải đố chính.

---

## 2. Chức năng nổi bật

| Nhóm chức năng | Mô tả |
|---|---|
| **Không gian 3D** | Phòng thí nghiệm, sàn, tường, cửa năng lượng, cảm biến, gương và vật cản. |
| **Khối hình cơ bản** | Hình hộp, hình cầu, hình nón, hình trụ, bánh xe và ấm trà được tích hợp vào gameplay. |
| **Camera** | PerspectiveCamera, Orbit mode, Walk mode và Auto Tour. |
| **Biến đổi Affine** | Tịnh tiến, quay, tỉ lệ bằng TransformControls. |
| **Chiếu sáng** | HemisphereLight, DirectionalLight, SpotLight, chế độ ngày/đêm. |
| **Bóng đổ** | Shadow mapping với PCFSoftShadowMap. |
| **Texture mapping** | Texture thủ tục, texture mẫu và ảnh bitmap do người dùng chọn. |
| **Raycasting** | Click chọn object trong không gian 3D. |
| **Laser reflection** | Tính đường đi laser và phản xạ qua gương bằng công thức vector. |
| **Animation** | Laser, cảm biến sạc, cửa mở, mưa/sương mù, camera tour và hiệu ứng môi trường. |
| **Level design** | 10 màn chơi có độ khó tăng dần. |
| **Load model** | Nạp model `.glb/.gltf` từ máy và 2 model mẫu có sẵn. |

---

## 3. Cấu trúc thư mục

```text
Shadow_Light_Puzzle/
├── Source/                         # Mã nguồn đầy đủ
│   ├── index.html
│   ├── index-jsdelivr.html
│   └── assets/
│       ├── css/styles.css
│       ├── js/main.js
│       └── models/
│           ├── robot_sample.glb
│           └── crystal_sample.glb
│
├── Release/                        # Bản chạy để demo/nộp bài
│   ├── index.html
│   ├── index-jsdelivr.html
│   ├── readme.txt
│   └── assets/
│       ├── css/styles.css
│       ├── js/main.js
│       └── models/
│           ├── robot_sample.glb
│           └── crystal_sample.glb
│
├── Doc/                            # Báo cáo đồ án
│   └── BaoCao_Shadow_Light_Puzzle_3D.docx
│
└── README.md
```

---

## 4. Cách chạy project

Do project dùng ES Modules và nạp tài nguyên 3D, cần chạy qua local server thay vì mở file HTML trực tiếp.

### Bước 1: mở terminal tại thư mục project

```bash
cd Shadow_Light_Puzzle/Release
```

### Bước 2: chạy local server

```bash
python -m http.server 8000
```

### Bước 3: mở trình duyệt

```text
http://localhost:8000
```

Nếu CDN `unpkg` bị chậm hoặc bị chặn, có thể mở bản dự phòng:

```text
http://localhost:8000/index-jsdelivr.html
```

---

## 5. Luật tương tác trong gameplay

| Đối tượng | Luật tương tác |
|---|---|
| **Nguồn laser** | Đế cố định, đầu phát có thể quay ngang và nâng/hạ hướng chiếu. |
| **Gương** | Giữ nguyên vị trí, chỉ quay để đổi hướng phản xạ. |
| **Hộp/vật cản** | Có thể tịnh tiến trên mặt sàn tùy theo màn chơi. |
| **Vật thể chữ T** | Giữ nguyên vị trí, chủ yếu dùng phép quay. |
| **Cảm biến** | Cố định, nhận tia laser để hoàn thành điều kiện màn chơi. |
| **Cửa năng lượng** | Mở khi cảm biến đạt điều kiện. |
| **Cổng tỉ lệ** | Dùng để minh họa phép biến đổi tỉ lệ. |

Các luật tương tác được giới hạn để tránh người chơi phá vỡ logic giải đố của từng màn.

---

## 6. Các khối hình cơ bản trong đồ án

| Khối hình | Cách thể hiện trong project |
|---|---|
| **Hình hộp** | Hộp chắn, panel dịch chuyển, vật cản trong màn chơi. |
| **Hình cầu** | Lõi cảm biến, cầu chắn sáng và hiệu ứng năng lượng. |
| **Hình nón** | Đầu phát laser và nón chắn tia. |
| **Hình trụ** | Đế laser, trụ cảm biến, cột chắn sáng. |
| **Bánh xe** | Vật chắn sáng có thể xuất hiện trong một số màn chơi. |
| **Ấm trà** | Vật thể trang trí/chắn tia, dựng từ các geometry cơ bản. |

Các khối hình không chỉ dùng để trưng bày mà được đưa vào gameplay để phục vụ yêu cầu giải đố.

---

## 7. Texture mapping

Project hỗ trợ nhiều cách minh họa texture mapping:

1. **Texture sẵn:** sàn, tường, hộp, bánh xe, ấm trà và các vật thể trong phòng thí nghiệm.
2. **Texture mẫu:** Metal/Grid, Circuit, Warning Stripe, Plasma/Sphere, Rubber/Wheel, Ceramic/Teapot.
3. **Texture bitmap từ máy:** người dùng chọn ảnh `.png`, `.jpg` hoặc `.bmp`, sau đó áp lên object đang được chọn.

Công thức ý tưởng:

```text
C = T(u, v), 0 <= u, v <= 1
```

Trong đó `T` là ảnh chất liệu, `(u, v)` là tọa độ chất liệu và `C` là màu được lấy tại điểm bề mặt.

---

## 8. Load model từ tập tin

Project có sẵn 2 model mẫu trong thư mục `assets/models`:

```text
robot_sample.glb
crystal_sample.glb
```

Trong giao diện:

- bấm **Robot mẫu** để nạp model robot;
- bấm **Tinh thể mẫu** để nạp model tinh thể;
- hoặc chọn file `.glb/.gltf` từ máy để nạp model bên ngoài.

Sau khi nạp, model có thể được chọn và thao tác bằng TransformControls để tịnh tiến, quay hoặc tỉ lệ.

---

## 9. Phím tắt

| Phím | Chức năng |
|---|---|
| `W/A/S/D` | Di chuyển trong Walk mode |
| `Q/E` | Di chuyển xuống/lên |
| `Z/X` | Xoay ngang source hoặc gương |
| `C/V` | Nâng/hạ đầu laser |
| `T` | Áp texture mẫu cho object đang chọn |
| `R` | Reset màn chơi |
| `F` | Focus vào object đang chọn |
| `Esc` | Bỏ chọn object |

---

## 10. Gợi ý kịch bản demo

1. Chạy project trong thư mục `Release`.
2. Chọn các màn chơi từ danh sách để minh họa độ khó tăng dần.
3. Click vào gương hoặc vật cản để chọn object.
4. Dùng TransformControls hoặc nút điều khiển để tịnh tiến, quay, tỉ lệ.
5. Minh họa tia laser phản xạ qua gương và kích hoạt cảm biến.
6. Demo texture mapping bằng texture mẫu hoặc ảnh bitmap từ máy.
7. Demo load model bằng `robot_sample.glb` và `crystal_sample.glb`.
8. Bật/tắt chế độ ngày/đêm, thời tiết, Auto Tour và Walk mode.
9. Mở link demo/video minh chứng nếu cần trình bày nhanh.

---

## 11. Công nghệ sử dụng

| Thành phần | Công nghệ |
|---|---|
| Giao diện | HTML, CSS, JavaScript |
| Đồ họa 3D | Three.js, WebGL |
| Điều khiển camera | OrbitControls, Walk mode, Auto Tour |
| Tương tác object | Raycaster, TransformControls |
| Load model | GLTFLoader |
| Vật liệu/texture | CanvasTexture, MeshStandardMaterial, MeshPhysicalMaterial |
| Hiệu ứng | Shadow mapping, particle, fog, day/night mode |

---

## 12. Hướng phát triển

- Bổ sung thêm nhiều màn chơi và cơ chế giải đố mới.
- Thêm vật liệu quang học như kính, lăng kính, bề mặt khúc xạ.
- Nâng cấp hiệu ứng hậu xử lý như bloom, glare và volumetric light.
- Bổ sung âm thanh, lưu tiến trình và giao diện chọn màn hoàn chỉnh.
- Xây dựng công cụ tạo màn chơi để người dùng tự thiết kế puzzle.

---

## 13. Ghi chú

Đây là đồ án học phần **Đồ họa máy tính**. Project tập trung chứng minh các kỹ thuật đồ họa 3D cốt lõi thông qua một trò chơi có tương tác và logic gameplay rõ ràng.
