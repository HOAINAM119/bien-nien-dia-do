/* ================================================================
   THIÊN DIỄN TRƯỜNG CA 1.5 — MODULES: MODALS-UI.JS
   Dựng động toàn bộ 7 hộp thoại vào #modals-root để giữ index.html gọn
================================================================ */

const MODALS_TEMPLATE = `
  <!-- HỘP THOẠI 1: LƯU / SỬA VÙNG ĐẤT / LÃNH THỔ / TUYẾN ĐƯỜNG & SÔNG -->
  <div class="modal-backdrop" id="draw-modal-backdrop">
    <div class="modal-card">
      <div class="modal-head">
        <h3 id="draw-modal-title">Lưu Vùng Lãnh Thổ Mới</h3>
        <button class="panel-close" onclick="closeSaveDrawModal()">✕</button>
      </div>
      <div class="modal-body modal-scroll">
        <div class="form-group">
          <label for="draw-name">Tên vùng đất / lãnh thổ / tuyến đường</label>
          <input type="text" id="draw-name" placeholder="VD: Đảo Tân Châu, Sông Hồng Mới, Trấn Tây Thành..." />
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label for="draw-year-start">Hiển thị từ năm</label>
            <input type="number" id="draw-year-start" min="-5000" max="5000" value="1832" />
          </div>
          <div class="form-group">
            <label for="draw-year-end">Đến năm</label>
            <input type="number" id="draw-year-end" min="-5000" max="5000" value="1865" />
          </div>
        </div>

        <div class="form-group" id="draw-terrain-group" style="display: none;">
          <label for="draw-terrain">Chất địa hình bề mặt</label>
          <select id="draw-terrain">
            <option value="delta">Đồng bằng châu thổ (Tông giấy ngà lục nhạt)</option>
            <option value="highland">Đồi núi & Cao nguyên (Tông nâu đất cổ điển)</option>
            <option value="rocky">Đảo đá & Duyên hải (Tông xám đá)</option>
            <option value="arid">Vùng khô cằn / Sa thảo (Tông cát vàng nhạt)</option>
          </select>
        </div>

        <div class="form-group checkbox-row" id="draw-show-label-group" style="display: none;">
          <input type="checkbox" id="draw-show-label" checked />
          <label for="draw-show-label">Hiện tên vùng đất in nghiêng trực tiếp trên bản đồ</label>
        </div>

        <div class="form-group" id="draw-route-kind-group" style="display: none;">
          <label for="draw-route-kind">Phân loại nét vẽ</label>
          <select id="draw-route-kind" onchange="onRouteKindChange(this.value)">
            <option value="route">Tuyến hành quân / Hải vận / Thương mại</option>
            <option value="river">Sông ngòi tự nhiên (Nét xanh nước có viền bờ mềm)</option>
          </select>
        </div>

        <div class="form-row-2" id="draw-color-style-row">
          <div class="form-group">
            <label>Màu mực bản đồ</label>
            <div class="color-swatches">
              <button type="button" class="color-dot active" data-color="#8F2D24" style="background:#8F2D24" onclick="pickDrawColor('#8F2D24', this)" title="Đỏ son"></button>
              <button type="button" class="color-dot" data-color="#2A4D69" style="background:#2A4D69" onclick="pickDrawColor('#2A4D69', this)" title="Xanh Phổ"></button>
              <button type="button" class="color-dot" data-color="#4F819C" style="background:#4F819C" onclick="pickDrawColor('#4F819C', this)" title="Xanh sông ngòi"></button>
              <button type="button" class="color-dot" data-color="#4E6B52" style="background:#4E6B52" onclick="pickDrawColor('#4E6B52', this)" title="Xanh rêu"></button>
              <button type="button" class="color-dot" data-color="#9A7738" style="background:#9A7738" onclick="pickDrawColor('#9A7738', this)" title="Vàng đồng"></button>
              <button type="button" class="color-dot" data-color="#6B3A5C" style="background:#6B3A5C" onclick="pickDrawColor('#6B3A5C', this)" title="Tím mận"></button>
              <input type="color" id="draw-color" value="#8F2D24" title="Tùy chọn màu khác" oninput="syncCustomColor(this.value)" />
            </div>
          </div>

          <div class="form-group">
            <label for="draw-style">Kiểu nét vẽ</label>
            <select id="draw-style">
              <option value="solid">Nét liền (Biên giới chính thức / Sông ngòi)</option>
              <option value="dashed">Nét đứt (Vùng ảnh hưởng / Hải vận)</option>
              <option value="dotted">Nét chấm (Tuyến thương mại / Giả định)</option>
            </select>
          </div>
        </div>

        <div class="form-group checkbox-row">
          <input type="checkbox" id="draw-smooth" checked />
          <label for="draw-smooth">Áp dụng độ mượt Chaikin để bám sát đường cong địa lý</label>
        </div>

        <div class="form-group">
          <label for="draw-notes">Ghi chú sử học / Địa lý</label>
          <textarea id="draw-notes" rows="3" placeholder="Mô tả đặc điểm địa hình, bối cảnh lịch sử hoặc giả thuyết của khu vực này..."></textarea>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn-outline" onclick="closeSaveDrawModal()">Quay lại chỉnh nét</button>
        <button class="btn-primary" onclick="confirmSaveDrawing()">Lưu vào Bản đồ</button>
      </div>
    </div>
  </div>

  <!-- HỘP THOẠI 2: TRÌNH SOẠN THẢO SỰ KIỆN BIÊN NIÊN SỬ -->
  <div class="modal-backdrop" id="event-modal-backdrop">
    <div class="modal-card modal-wide">
      <div class="modal-head">
        <h3 id="event-modal-title">Thêm Sự Kiện Biên Niên Sử</h3>
        <button class="panel-close" onclick="closeEventModal()">✕</button>
      </div>
      <div class="modal-body modal-scroll">
        <div class="form-group">
          <label for="ev-title">Tiêu đề sự kiện *</label>
          <input type="text" id="ev-title" placeholder="VD: Khởi công đào kênh Vĩnh Tế nối Châu Đốc - Hà Tiên" />
        </div>

        <div class="form-row-3">
          <div class="form-group">
            <label for="ev-year">Năm *</label>
            <input type="number" id="ev-year" min="-5000" max="5000" value="1832" />
          </div>
          <div class="form-group">
            <label for="ev-region">Địa danh / Khu vực</label>
            <input type="text" id="ev-region" placeholder="VD: Nam Kỳ • Hà Tiên" />
          </div>
          <div class="form-group">
            <label for="ev-category">Phân loại</label>
            <input type="text" id="ev-category" placeholder="VD: Kinh tế - Thủy lợi" />
          </div>
        </div>

        <div class="form-row-coords">
          <div class="form-group">
            <label for="ev-lat">Vĩ độ (Lat)</label>
            <input type="number" id="ev-lat" step="0.0001" value="16.4637" />
          </div>
          <div class="form-group">
            <label for="ev-lng">Kinh độ (Lng)</label>
            <input type="number" id="ev-lng" step="0.0001" value="107.5909" />
          </div>
          <button type="button" class="btn-outline" onclick="startPickEventCoords()">⌖ Chọn trên bản đồ</button>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label for="ev-illustration">Minh họa vẽ sẵn (khi chưa tải ảnh)</label>
            <select id="ev-illustration">
              <option value="mapScroll">Bản đồ & Địa dư chí</option>
              <option value="citadel">Kinh thành & Kiến trúc</option>
              <option value="harbor">Thương cảng & Hàng hải</option>
              <option value="crisis">Điểm nóng & Khủng hoảng</option>
            </select>
          </div>
          <div class="form-group">
            <label for="ev-caption">Chú thích hình ảnh</label>
            <input type="text" id="ev-caption" placeholder="VD: Ký họa công trường đào kênh thế kỷ 19" />
          </div>
        </div>

        <div class="form-group">
          <label for="ev-image-file">Hoặc tải ảnh minh họa từ máy tính (tự nén gọn để lưu bền vững)</label>
          <input type="file" id="ev-image-file" accept="image/*" onchange="handleEventImageUpload(event)" />
          <div class="upload-preview-box" id="ev-image-preview-wrap" style="display: none;">
            <img id="ev-image-preview" alt="Xem trước ảnh minh họa" />
            <button type="button" class="mini-btn danger" onclick="clearEventImage()">Gỡ ảnh này</button>
          </div>
        </div>

        <div class="form-group">
          <label for="ev-summary">Nội dung biên niên sử *</label>
          <textarea id="ev-summary" rows="4" placeholder="Ghi chép diễn biến, bối cảnh địa lý, lực cản vật chất và ý nghĩa của sự kiện..."></textarea>
        </div>

        <div class="form-group">
          <label for="ev-impact">Hệ quả cấu trúc (ngắn gọn)</label>
          <input type="text" id="ev-impact" placeholder="VD: Hậu cần +10 • Củng cố tuyến phòng thủ biên giới Tây Nam" />
        </div>

        <div class="form-group checkbox-row">
          <input type="checkbox" id="ev-is-alt" />
          <label for="ev-is-alt">Đánh dấu là sự kiện thuộc Nhánh Can Thiệp / Giả tưởng (viền đỏ son)</label>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn-outline" onclick="closeEventModal()">Hủy</button>
        <button class="btn-primary" onclick="saveEventFromModal()">Lưu Sự Kiện</button>
      </div>
    </div>
  </div>

  <!-- HỘP THOẠI 3: TRÌNH SOẠN THẢO HỒ SƠ NHÂN VẬT -->
  <div class="modal-backdrop" id="char-modal-backdrop">
    <div class="modal-card modal-wide">
      <div class="modal-head">
        <h3 id="char-modal-title">Thêm Hồ Sơ Nhân Vật</h3>
        <button class="panel-close" onclick="closeCharModal()">✕</button>
      </div>
      <div class="modal-body modal-scroll">
        <div class="form-row-2">
          <div class="form-group">
            <label for="ch-name">Họ tên nhân vật *</label>
            <input type="text" id="ch-name" placeholder="VD: Nguyễn Tri Phương" />
          </div>
          <div class="form-group">
            <label for="ch-role">Chức danh / Vai trò *</label>
            <input type="text" id="ch-role" placeholder="VD: Đại danh thần • Tổng đốc phòng thủ" />
          </div>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label for="ch-region">Địa bàn hoạt động chính</label>
            <input type="text" id="ch-region" placeholder="VD: Đà Nẵng • Gia Định • Hà Nội" />
          </div>
          <div class="form-group">
            <label for="ch-stance">Khuynh hướng / Lập trường</label>
            <input type="text" id="ch-stance" placeholder="VD: Kiên thủ thực địa • Vườn không nhà trống" />
          </div>
        </div>

        <div class="form-group">
          <label for="ch-portrait-file">Ảnh chân dung từ máy tính (tùy chọn)</label>
          <input type="file" id="ch-portrait-file" accept="image/*" onchange="handleCharPortraitUpload(event)" />
          <div class="upload-preview-box" id="ch-portrait-preview-wrap" style="display: none;">
            <img id="ch-portrait-preview" class="portrait-thumb" alt="Xem trước chân dung" />
            <button type="button" class="mini-btn danger" onclick="clearCharPortrait()">Gỡ chân dung</button>
          </div>
        </div>

        <div class="form-group">
          <label for="ch-bio">Tiểu sử & Vai trò cấu trúc *</label>
          <textarea id="ch-bio" rows="4" placeholder="Mô tả hành trạng, năng lực tổ chức và tác động của nhân vật đối với tiến trình lịch sử..."></textarea>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn-outline" onclick="closeCharModal()">Hủy</button>
        <button class="btn-primary" onclick="saveCharFromModal()">Lưu Nhân Vật</button>
      </div>
    </div>
  </div>

  <!-- HỘP THOẠI 4: TẠO / ĐỔI TÊN NHÁNH THỜI GIAN -->
  <div class="modal-backdrop" id="branch-modal-backdrop">
    <div class="modal-card">
      <div class="modal-head">
        <h3 id="branch-modal-title">Tạo Nhánh Thời Gian Mới</h3>
        <button class="panel-close" onclick="closeBranchModal()">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label for="br-name">Tên nhánh kịch bản *</label>
          <input type="text" id="br-name" placeholder="VD: Kịch bản 1838 - Minh Mạng mở cảng Đà Nẵng" />
        </div>

        <div class="form-group" id="br-source-group">
          <label for="br-source-mode">Nguồn khởi tạo dữ liệu</label>
          <select id="br-source-mode">
            <option value="clone">Nhân bản từ nhánh đang mở (giữ nguyên vùng đất, sự kiện & nhân vật hiện tại)</option>
            <option value="fresh">Khởi tạo sạch từ Lịch sử gốc Đại Nam (1802–1865)</option>
          </select>
        </div>

        <div class="form-group">
          <label for="br-desc">Ghi chú điểm rẽ / giả thuyết trung tâm</label>
          <textarea id="br-desc" rows="3" placeholder="Mô tả ngắn điều kiện ban đầu hoặc câu hỏi nghiên cứu của nhánh thời gian này..."></textarea>
        </div>

        <div class="form-group checkbox-row">
          <input type="checkbox" id="br-is-alt" checked />
          <label for="br-is-alt">Đánh dấu màu đỏ son (Nhánh phản thực / giả tưởng)</label>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn-outline" onclick="closeBranchModal()">Hủy</button>
        <button class="btn-primary" onclick="saveBranchFromModal()">Lưu Nhánh Thời Gian</button>
      </div>
    </div>
  </div>

  <!-- HỘP THOẠI 5: CHỈNH CHỈ SỐ ĐỘNG (KEYFRAME) & TÙY BIẾN NHÃN -->
  <div class="modal-backdrop" id="stats-modal-backdrop">
    <div class="modal-card modal-wide">
      <div class="modal-head">
        <h3>Điều Chỉnh Chỉ Số Động & Nhãn Giai Đoạn</h3>
        <button class="panel-close" onclick="closeStatsModal()">✕</button>
      </div>
      <div class="modal-body modal-scroll">
        <div class="modal-section-box">
          <div class="modal-section-title">1. Tùy biến tiêu đề & tên chỉ số (riêng cho nhánh đang mở)</div>
          <div class="form-group">
            <label for="st-panel-title">Tiêu đề bảng chỉ số</label>
            <input type="text" id="st-panel-title" placeholder="VD: Hiện trạng Đại Nam / Liên minh Cổ Loa..." />
          </div>
          <div class="form-row-3-eq">
            <div class="form-group">
              <label for="st-name-eco">Tên chỉ số 1</label>
              <input type="text" id="st-name-eco" placeholder="Ngân khố & Vật lực" />
            </div>
            <div class="form-group">
              <label for="st-name-sta">Tên chỉ số 2</label>
              <input type="text" id="st-name-sta" placeholder="Ổn định Nội trị" />
            </div>
            <div class="form-group">
              <label for="st-name-log">Tên chỉ số 3</label>
              <input type="text" id="st-name-log" placeholder="Hậu cần & Hàng hải" />
            </div>
          </div>
        </div>

        <div class="modal-section-box">
          <div class="modal-section-title">2. Đặt mốc chỉ số chuẩn theo năm (Keyframe)</div>
          <p class="modal-hint">Hệ thống sẽ nội suy mượt giữa các mốc bạn đặt, rồi cộng thêm biến thiên của các biến cố can thiệp có năm nhỏ hơn hoặc bằng mốc đang xem.</p>
          <div class="form-row-2">
            <div class="form-group">
              <label for="kf-year">Năm áp dụng mốc (nhập số âm cho năm TCN)</label>
              <input type="number" id="kf-year" min="-5000" max="5000" value="1832" />
            </div>
            <div class="form-group">
              <label for="kf-era">Nhãn thời đại / Triều đại tại mốc này</label>
              <input type="text" id="kf-era" placeholder="VD: Thời Đông Sơn / Triều Minh Mạng" />
            </div>
          </div>

          <div class="form-row-3-eq">
            <div class="form-group">
              <label for="kf-eco">Chỉ số 1 (5–100)</label>
              <input type="number" id="kf-eco" min="5" max="100" value="70" />
            </div>
            <div class="form-group">
              <label for="kf-sta">Chỉ số 2 (5–100)</label>
              <input type="number" id="kf-sta" min="5" max="100" value="76" />
            </div>
            <div class="form-group">
              <label for="kf-log">Chỉ số 3 (5–100)</label>
              <input type="number" id="kf-log" min="5" max="100" value="54" />
            </div>
          </div>

          <div class="form-group">
            <label for="kf-note">Tóm tắt bối cảnh (hiện dưới bảng chỉ số)</label>
            <input type="text" id="kf-note" placeholder="VD: Bối cảnh nông nghiệp châu thổ, hệ thống giao thông thủy chủ đạo..." />
          </div>

          <div style="display:flex; justify-content:flex-end;">
            <button type="button" class="mini-btn" onclick="saveStatKeyframe()">+ Lưu mốc chỉ số này</button>
          </div>
        </div>

        <div class="modal-section-box">
          <div class="modal-section-title">3. Các mốc chỉ số đã thiết lập trong nhánh</div>
          <div class="keyframe-list" id="keyframe-list"></div>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn-outline" onclick="closeStatsModal()">Đóng</button>
        <button class="btn-primary" onclick="saveStatsLabelsFromModal()">Lưu cấu hình bảng</button>
      </div>
    </div>
  </div>

  <!-- HỘP THOẠI 6: TRÌNH BIÊN TẬP DỮ KIỆN GIAI ĐOẠN -->
  <div class="modal-backdrop" id="phase-modal-backdrop">
    <div class="modal-card modal-wide">
      <div class="modal-head">
        <h3>Biên Tập Thanh Dữ Kiện Giai Đoạn</h3>
        <button class="panel-close" onclick="closePhaseModal()">✕</button>
      </div>
      <div class="modal-body modal-scroll">
        <div class="modal-section-box">
          <div class="modal-section-title" id="phase-form-title">Thêm / Sửa phân kỳ giai đoạn cho nhánh hiện tại</div>
          <p class="modal-hint">Các phân kỳ này hiển thị thành dải màu tương tác ngay phía trên thanh trượt thời gian và đồng bộ vào bảng Hồ sơ Giai đoạn ở góc trái bản đồ.</p>

          <div class="form-row-2">
            <div class="form-group">
              <label for="ph-name">Tên giai đoạn / Triều đại *</label>
              <input type="text" id="ph-name" placeholder="VD: Cải cách tự cường 1840–1865" />
            </div>
            <div class="form-group">
              <label for="ph-color">Màu sắc trên dải phân kỳ</label>
              <select id="ph-color">
                <option value="#9A7738">Vàng đồng (Tái thiết / Hành chính)</option>
                <option value="#4E6B52">Xanh rêu (Ổn định / Khai hoang)</option>
                <option value="#2A4D69">Xanh Phổ (Hàng hải / Cải cách kỹ thuật)</option>
                <option value="#8F2D24">Đỏ son (Khủng hoảng / Chiến tranh)</option>
                <option value="#6B3A5C">Tím mận (Chuyển giao / Phản thực)</option>
              </select>
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label for="ph-start">Từ năm *</label>
              <input type="number" id="ph-start" min="-5000" max="5000" value="1832" />
            </div>
            <div class="form-group">
              <label for="ph-end">Đến năm *</label>
              <input type="number" id="ph-end" min="-5000" max="5000" value="1857" />
            </div>
          </div>

          <div class="form-group">
            <label for="ph-institution">Đặc trưng thể chế & hành chính</label>
            <input type="text" id="ph-institution" placeholder="VD: Hệ thống 30 tỉnh trực thuộc trung ương, tập quyền hành chính." />
          </div>

          <div class="form-group">
            <label for="ph-logistics">Hậu cần & lực cản vật chất (Annales)</label>
            <input type="text" id="ph-logistics" placeholder="VD: Phụ thuộc gió mùa hải vận Bắc - Nam; độ trễ tiếp vận xa kinh đô." />
          </div>

          <div class="form-group">
            <label for="ph-summary">Tóm tắt bối cảnh giai đoạn *</label>
            <textarea id="ph-summary" rows="2" placeholder="Tóm lược diễn biến chủ đạo của giai đoạn này..."></textarea>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <button type="button" class="mini-btn" onclick="resetPhaseForm()">Làm mới ô nhập</button>
            <button type="button" class="btn-primary" style="flex:0 0 auto; padding:6px 14px;" onclick="savePhaseFromModal()">Lưu giai đoạn này</button>
          </div>
        </div>

        <div class="modal-section-box">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <div class="modal-section-title" style="border:none; padding:0;">Danh sách phân kỳ trong nhánh đang mở</div>
            <button type="button" class="mini-btn" onclick="resetBranchPhasesToDefault()">Khôi phục mặc định</button>
          </div>
          <div class="keyframe-list" id="phase-editor-list"></div>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn-primary" onclick="closePhaseModal()">Xong</button>
      </div>
    </div>
  </div>

  <!-- HỘP THOẠI 7: SO SÁNH ĐA NHÁNH SONG SONG (BRANCH DIFF) -->
  <div class="modal-backdrop" id="diff-modal-backdrop">
    <div class="modal-card modal-wide modal-diff">
      <div class="modal-head">
        <h3>Đối Chiếu Đa Nhánh Song Song (Branch Diff)</h3>
        <button class="panel-close" onclick="closeBranchDiffModal()">✕</button>
      </div>
      <div class="modal-body modal-scroll">
        <div class="diff-controls">
          <div class="form-group">
            <label for="diff-branch-a">Nhánh đối chiếu A (Nét liền)</label>
            <select id="diff-branch-a" onchange="renderBranchDiffContent()"></select>
          </div>
          <div class="form-group">
            <label for="diff-branch-b">Nhánh đối chiếu B (Nét đứt)</label>
            <select id="diff-branch-b" onchange="renderBranchDiffContent()"></select>
          </div>
          <div class="form-group">
            <label for="diff-year-input">Tại mốc năm</label>
            <input type="number" id="diff-year-input" min="-5000" max="5000" value="1858" oninput="renderBranchDiffContent()" />
          </div>
        </div>
        <div id="diff-comparison-body"></div>
      </div>
      <div class="modal-foot">
        <button class="btn-outline" onclick="closeBranchDiffModal()">Đóng</button>
      </div>
    </div>
  </div>
`;

export function mountModals(containerId = 'modals-root') {
  const root = document.getElementById(containerId);
  if (!root || root.dataset.mounted === 'true') return;
  root.innerHTML = MODALS_TEMPLATE;
  root.dataset.mounted = 'true';
}

/* Tự gắn khi nạp trực tiếp ở giai đoạn đệm 1.5a */
if (typeof document !== 'undefined') {
  mountModals();
}