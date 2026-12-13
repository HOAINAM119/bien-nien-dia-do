/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ — MÔ-ĐUN 1: DATA.JS
   (Đường bờ biển chi tiết, Sông Hồng & Cửu Long, Dữ kiện Giai đoạn — Bản 1.4.4)
   ============================================================================ */

const DB_NAME = 'BienNienDiaDo_DB';
const DB_VERSION = 2;
const STORE_NAME = 'workspaces';
const WORKSPACE_KEY = 'main_workspace';

const DEFAULT_TIMELINE_MIN = 1802;
const DEFAULT_TIMELINE_MAX = 1865;

const DEFAULT_STATS_CONFIG = {
  panelTitle: 'Hiện trạng Đại Nam',
  labels: {
    economy: 'Ngân khố & Vật lực',
    stability: 'Ổn định Nội trị',
    logistics: 'Hậu cần & Hàng hải'
  },
  showSparkline: true
};

const TERRAIN_PRESETS = {
  delta: {
    label: 'Đồng bằng châu thổ',
    fill: '#E5DFC5',
    coast: '#7A6343',
    shelf: '#9BBAC3'
  },
  highland: {
    label: 'Đồi núi & Cao nguyên',
    fill: '#D8C7A4',
    coast: '#6E5538',
    shelf: '#9BBAC3'
  },
  rocky: {
    label: 'Đảo đá & Duyên hải',
    fill: '#CFC5B4',
    coast: '#5A4A3A',
    shelf: '#8CAAB8'
  },
  arid: {
    label: 'Vùng khô cằn / Sa thảo',
    fill: '#EAE0C0',
    coast: '#967644',
    shelf: '#A5BEC5'
  }
};

const ILLUSTRATIONS = {
  citadel: `
    <svg width="180" height="110" viewBox="0 0 180 110" xmlns="http://www.w3.org/2000/svg">
      <rect width="180" height="110" fill="#F8F1E1" stroke="#C5AE82"/>
      <path d="M10 86 Q 55 72, 90 80 T 170 84 L170 105 L10 105 Z" fill="#DDE4D5" stroke="#8A997E" stroke-width="0.8"/>
      <path d="M25 82 L45 55 L65 82 M115 82 L140 50 L165 82" fill="none" stroke="#9A7738" stroke-width="1"/>
      <rect x="52" y="64" width="76" height="20" fill="#E8DAC0" stroke="#5C4B3B" stroke-width="1.2"/>
      <path d="M46 64 L90 44 L134 64 Z" fill="#8F2D24" opacity="0.85" stroke="#5C4B3B"/>
      <rect x="82" y="72" width="16" height="12" fill="#5C4B3B"/>
      <path d="M20 96 Q 60 91, 100 96 T 165 95" fill="none" stroke="#2A4D69" stroke-width="1.2" stroke-dasharray="4 2"/>
    </svg>`,
  harbor: `
    <svg width="180" height="110" viewBox="0 0 180 110" xmlns="http://www.w3.org/2000/svg">
      <rect width="180" height="110" fill="#F8F1E1" stroke="#C5AE82"/>
      <path d="M5 72 Q 45 48, 88 66 T 175 62 L175 78 L5 78 Z" fill="#E4D8BF" stroke="#8C744A" stroke-width="0.9"/>
      <rect x="5" y="76" width="170" height="29" fill="#DCE6EC"/>
      <path d="M15 86 Q 45 82, 75 86 T 135 86 T 170 85" fill="none" stroke="#2A4D69" stroke-width="1"/>
      <path d="M62 78 L112 78 L104 86 L70 86 Z" fill="#5C4B3B"/>
      <line x1="87" y1="42" x2="87" y2="78" stroke="#2B2118" stroke-width="1.5"/>
      <path d="M88 45 Q 112 56, 88 72 Z" fill="#FFFDF7" stroke="#8F2D24" stroke-width="1"/>
      <path d="M85 49 Q 68 58, 85 70 Z" fill="#F3E6CC" stroke="#9A7738" stroke-width="1"/>
    </svg>`,
  crisis: `
    <svg width="180" height="110" viewBox="0 0 180 110" xmlns="http://www.w3.org/2000/svg">
      <rect width="180" height="110" fill="#F8EFE8" stroke="#8F2D24"/>
      <path d="M10 85 Q 50 52, 95 75 T 170 68 L170 105 L10 105 Z" fill="#DFC8B8" stroke="#8F2D24" stroke-width="1"/>
      <circle cx="90" cy="48" r="22" fill="none" stroke="#8F2D24" stroke-width="1.2" stroke-dasharray="3 2"/>
      <path d="M78 48 L102 48 M90 36 L90 60" stroke="#8F2D24" stroke-width="1.4"/>
      <path d="M22 92 Q 70 80, 118 92 T 165 88" fill="none" stroke="#5C4B3B" stroke-width="1.2"/>
    </svg>`,
  mapScroll: `
    <svg width="180" height="110" viewBox="0 0 180 110" xmlns="http://www.w3.org/2000/svg">
      <rect width="180" height="110" fill="#F8F1E1" stroke="#C5AE82"/>
      <rect x="26" y="18" width="128" height="74" fill="#FFFDF7" stroke="#9A7738" stroke-width="1.2"/>
      <path d="M52 28 Q 78 42, 74 58 T 96 82" fill="none" stroke="#8F2D24" stroke-width="1.8"/>
      <circle cx="54" cy="30" r="3" fill="#2A4D69"/>
      <circle cx="74" cy="56" r="3.5" fill="#8F2D24"/>
      <circle cx="95" cy="80" r="3" fill="#4E6B52"/>
      <line x1="110" y1="36" x2="142" y2="36" stroke="#C5AE82" stroke-width="1.2"/>
      <line x1="110" y1="46" x2="138" y2="46" stroke="#C5AE82" stroke-width="1.2"/>
      <line x1="110" y1="56" x2="144" y2="56" stroke="#C5AE82" stroke-width="1.2"/>
    </svg>`
};

/* ---------------- ĐƯỜNG BỜ BIỂN & LÃNH THỔ 3 MIỀN MẬT ĐỘ CAO (1.4.4) ---------------- */
const VIETNAM_COORDS_NORTH = [
  [23.28, 105.32], [22.98, 105.82], [22.88, 106.58], [22.35, 106.74],
  [21.86, 107.18], [21.52, 107.96], [21.18, 107.52], [20.92, 107.02],
  [20.72, 106.78], [20.42, 106.58], [20.16, 106.32], [19.96, 106.02],
  [19.92, 105.52], [20.15, 105.05], [20.48, 104.58], [20.88, 103.85],
  [21.25, 103.12], [21.95, 102.45], [22.48, 102.38], [22.76, 103.18],
  [22.72, 104.05], [22.96, 104.68]
];

const VIETNAM_COORDS_CENTRAL = [
  [19.92, 105.52], [19.96, 106.02], [19.55, 105.82], [19.08, 105.68],
  [18.68, 105.78], [18.32, 106.02], [17.95, 106.45], [17.48, 106.66],
  [17.02, 107.08], [16.58, 107.62], [16.18, 108.16], [15.86, 108.42],
  [15.42, 108.78], [14.92, 108.95], [14.35, 109.16], [13.78, 109.26],
  [13.12, 109.32], [12.56, 109.38], [12.05, 109.24], [11.58, 109.08],
  [11.18, 108.68], [10.88, 108.22], [11.02, 107.72], [11.48, 107.48],
  [12.18, 107.52], [13.08, 107.65], [14.12, 107.56], [15.08, 107.42],
  [16.05, 107.06], [16.68, 106.58], [17.28, 106.12], [18.08, 105.38],
  [18.88, 104.62], [19.48, 104.35], [19.85, 104.95]
];

const VIETNAM_COORDS_SOUTH = [
  [11.48, 107.48], [11.02, 107.72], [10.88, 108.22], [10.52, 107.52],
  [10.36, 107.08], [10.32, 106.78], [10.05, 106.66], [9.68, 106.48],
  [9.32, 106.18], [9.02, 105.68], [8.58, 104.88], [8.68, 104.74],
  [9.18, 104.82], [9.66, 104.92], [10.02, 105.04], [10.38, 104.46],
  [10.72, 104.92], [10.95, 105.28], [11.08, 105.82], [11.46, 105.92],
  [11.78, 106.28], [11.98, 106.82]
];

/* ---------------- HỆ THỐNG THỦY VĂN HUYẾT MẠCH (BẢN 1.4.4) ---------------- */
const VIETNAM_MAJOR_RIVERS = [
  {
    id: 'riv-hong',
    name: 'Sông Hồng (Nhị Hà)',
    weight: 2.6,
    info: 'Trục thủy văn trung tâm Bắc Kỳ, quyết định hệ thống đê điều, giao thông đường thủy và nông nghiệp châu thổ.',
    coords: [
      [22.52, 103.92], [22.05, 104.22], [21.72, 104.82], [21.32, 105.38],
      [21.14, 105.68], [21.03, 105.86], [20.75, 105.98], [20.42, 106.22],
      [20.24, 106.54]
    ]
  },
  {
    id: 'riv-da',
    name: 'Sông Đà (Nhánh Tây Bắc)',
    weight: 1.9,
    info: 'Phụ lưu lớn phía Tây cung cấp lưu lượng nước mùa lũ đổ vào hạ lưu sông Hồng.',
    coords: [
      [22.38, 102.82], [21.95, 103.18], [21.48, 103.85], [21.02, 104.65],
      [20.82, 105.32], [21.24, 105.38]
    ]
  },
  {
    id: 'riv-lo',
    name: 'Sông Lô',
    weight: 1.7,
    info: 'Tuyến thủy vận nối miền núi phía Bắc xuống ngã ba Bạch Hạc.',
    coords: [
      [22.82, 104.98], [22.25, 105.08], [21.82, 105.22], [21.32, 105.38]
    ]
  },
  {
    id: 'riv-tien',
    name: 'Sông Tiền (Hệ thống Cửu Long)',
    weight: 2.7,
    info: 'Nhánh Bắc sông Mê Kông chảy qua Đồng Tháp Mười, Mỹ Tho, Bến Tre ra Biển Đông — mạch lúa gạo chủ lực Nam Kỳ.',
    coords: [
      [11.02, 105.12], [10.78, 105.26], [10.48, 105.54], [10.28, 105.95],
      [10.34, 106.34], [10.22, 106.68]
    ]
  },
  {
    id: 'riv-hau',
    name: 'Sông Hậu (Hệ thống Cửu Long)',
    weight: 2.6,
    info: 'Nhánh Nam sông Mê Kông đi qua Châu Đốc, Long Xuyên, Cần Thơ ra cửa Định An, nối liền tuyến kênh Vĩnh Tế.',
    coords: [
      [10.96, 105.06], [10.71, 105.12], [10.38, 105.44], [10.04, 105.78],
      [9.72, 106.08], [9.52, 106.32]
    ]
  },
  {
    id: 'riv-saigon',
    name: 'Sông Đồng Nai – Sài Gòn',
    weight: 2.0,
    info: 'Cửa ngõ đường thủy đưa thương thuyền biển tiến sâu vào cảng thị Gia Định.',
    coords: [
      [11.42, 107.12], [11.08, 106.96], [10.82, 106.76], [10.58, 106.82],
      [10.38, 106.92]
    ]
  }
];

/* ---------------- DỮ KIỆN PHÂN KỲ GIAI ĐOẠN MẶC ĐỊNH (BẢN 1.4.4) ---------------- */
function createDefaultPhases() {
  return [
    {
      id: 'ph-1802',
      name: 'Triều Gia Long • Tái thiết',
      startYear: 1802,
      endYear: 1819,
      color: '#9A7738',
      institution: 'Cơ chế Bắc Thành & Gia Định Thành bán tự trị, định đô tại Phú Xuân.',
      logistics: 'Phục hồi đường Thiên Lý; hậu cần Bắc - Nam phụ thuộc chặt vào gió mùa.',
      summary: 'Giai đoạn tái thiết sau nội chiến, thống nhất lãnh thổ, ban hành Hoàng Việt luật lệ và ổn định sản xuất nông nghiệp.'
    },
    {
      id: 'ph-1820',
      name: 'Minh Mạng • Tiền cải cách',
      startYear: 1820,
      endYear: 1831,
      color: '#4E6B52',
      institution: 'Tăng cường đo đạc địa bạ, thu hẹp quyền lực các tổng trấn vùng biên.',
      logistics: 'Hoàn thiện kênh Vĩnh Tế, mở rộng khai khẩn ven biển Bắc Bộ (Tiền Hải, Kim Sơn).',
      summary: 'Chuẩn bị nền tảng nhân sự và tài chính cho cuộc cải cách tập quyền toàn quốc; đẩy mạnh khảo sát biên giới và hải đảo.'
    },
    {
      id: 'ph-1832',
      name: 'Cải cách 30 Tỉnh & Tập quyền',
      startYear: 1832,
      endYear: 1857,
      color: '#2A4D69',
      institution: 'Bãi bỏ Bắc Thành & Gia Định Thành, lập hệ thống tỉnh trực thuộc triều đình.',
      logistics: 'Chuẩn hóa thuế khóa và trạm dịch; độ trễ phản ứng cao tại các vùng xa kinh đô.',
      summary: 'Đỉnh cao mô hình hành chính tập quyền triều Nguyễn (Minh Mạng – Thiệu Trị – đầu Tự Đức), đi kèm sức ép ngoại thương và thiên tai.'
    },
    {
      id: 'ph-1858',
      name: 'Khủng hoảng Duyên hải & Đối đầu',
      startYear: 1858,
      endYear: 1883,
      color: '#8F2D24',
      institution: 'Bế tắc giữa phe chủ chiến, chủ hòa và các đề nghị canh tân (Nguyễn Trường Tộ).',
      logistics: 'Tuyến vận chuyển lúa gạo Nam Kỳ – Phú Xuân bị hạm đội hơi nước uy hiếp, đứt gãy nghiêm trọng.',
      summary: 'Liên quân Pháp – Tây Ban Nha nổ súng tại Đà Nẵng rồi tiến chiếm Nam Kỳ và Bắc Kỳ, đẩy triều đình vào khủng hoảng toàn diện.'
    },
    {
      id: 'ph-1884',
      name: 'Hậu Tự Đức & Thời kỳ Chuyển giao',
      startYear: 1884,
      endYear: 1900,
      color: '#6B3A5C',
      institution: 'Chế độ bảo hộ phân tách ba kỳ sau Hòa ước Giáp Thân (1884); phong trào Cần Vương bùng nổ.',
      logistics: 'Mạng lưới giao thông thuộc địa bắt đầu xuất hiện song song với căn cứ địa kháng chiến miền núi.',
      summary: 'Cấu trúc nhà nước quân chủ truyền thống chuyển hóa sâu sắc dưới sức ép thực dân và các cuộc khởi nghĩa vũ trang rộng khắp.'
    }
  ];
}

/* ---------------- CÁC LỚP BẢN ĐỒ LÃNH THỔ VIỆT NAM THEO GIAI ĐOẠN ---------------- */
const VIETNAM_STAGE_LAYERS = [
  {
    id: 'stage-1802-1819',
    minYear: 1802,
    maxYear: 1819,
    label: 'Lớp: 1802–1819 • Gia Long & Trấn lớn',
    dashArray: '',
    strokeWeight: 2.2,
    fillOpacity: 0.22,
    regions: [
      {
        name: 'Bắc Thành (1802–1819)',
        color: '#8A682C',
        fillColor: '#B58F46',
        info: 'Đơn vị trấn tổng hợp phía Bắc dưới quyền điều phối của Bắc Thành, giữ cấu trúc thủy lợi châu thổ sông Hồng.',
        coords: VIETNAM_COORDS_NORTH
      },
      {
        name: 'Kinh Kỳ Phú Xuân & Trung Bộ (1802–1819)',
        color: '#8F2D24',
        fillColor: '#A84236',
        info: 'Vùng trung tâm định đô Phú Xuân năm 1802, nối liền Bắc – Nam qua đường Thiên Lý và hệ thống cửa biển.',
        coords: VIETNAM_COORDS_CENTRAL
      },
      {
        name: 'Gia Định Thành (1802–1819)',
        color: '#4E6B52',
        fillColor: '#5D8062',
        info: 'Vùng châu thổ Cửu Long – Gia Định rộng mở với mạng lưới kinh rạch và trung tâm thương cảng phương Nam.',
        coords: VIETNAM_COORDS_SOUTH
      }
    ],
    extraCities: [
      {
        name: 'Trấn Thành Gia Định',
        coords: [10.86, 106.76],
        kind: 'secondary',
        priority: 3,
        minZoom: 7,
        desc: 'Trung tâm hành chính – quân sự của Gia Định Thành thời Gia Long.'
      }
    ]
  },
  {
    id: 'stage-1820-1831',
    minYear: 1820,
    maxYear: 1831,
    label: 'Lớp: 1820–1831 • Minh Mạng tiền cải cách',
    dashArray: '5 3',
    strokeWeight: 1.9,
    fillOpacity: 0.21,
    regions: [
      {
        name: 'Bắc Kỳ & Vùng Duyên Hải (1820–1831)',
        color: '#8A682C',
        fillColor: '#B58F46',
        info: 'Đẩy mạnh đo đạc địa bạ, khai khẩn ven biển và chuẩn bị thu hẹp cơ chế trấn tổng hợp trước cải cách 1831–1832.',
        coords: VIETNAM_COORDS_NORTH
      },
      {
        name: 'Kinh Kỳ & Trung Kỳ (1820–1831)',
        color: '#8F2D24',
        fillColor: '#A84236',
        info: 'Củng cố hệ thống đồn lũy, khảo sát hải đảo và điều hành trực tiếp các trấn miền Trung từ Phú Xuân.',
        coords: VIETNAM_COORDS_CENTRAL
      },
      {
        name: 'Nam Kỳ & Lưu Vực Cửu Long (1820–1831)',
        color: '#4E6B52',
        fillColor: '#5D8062',
        info: 'Mở rộng kênh đào thủy lợi (như kênh Vĩnh Tế) và tăng cường kết nối hành chính vùng Tây Nam.',
        coords: VIETNAM_COORDS_SOUTH
      }
    ],
    extraCities: [
      {
        name: 'Châu Đốc – Hà Tiên',
        coords: [10.52, 104.95],
        kind: 'secondary',
        priority: 3,
        minZoom: 6,
        desc: 'Tuyến biên giới Tây Nam gắn với công trình thủy lợi kênh Vĩnh Tế.'
      }
    ]
  },
  {
    id: 'stage-1832-1857',
    minYear: 1832,
    maxYear: 1857,
    label: 'Lớp: 1832–1857 • 30 Tỉnh & Thừa Thiên',
    dashArray: '4 4',
    strokeWeight: 1.65,
    fillOpacity: 0.21,
    regions: [
      {
        name: 'Bắc Kỳ — Các Tỉnh Lưu Vực Sông Hồng (Sau 1832)',
        color: '#8A682C',
        fillColor: '#B58F46',
        info: 'Bãi bỏ Bắc Thành, phân chia thành các tỉnh đặt dưới sự quản lý trực tiếp của trung ương.',
        coords: VIETNAM_COORDS_NORTH
      },
      {
        name: 'Kinh Kỳ & Trung Kỳ — Phủ Thừa Thiên & Các Tỉnh',
        color: '#8F2D24',
        fillColor: '#A84236',
        info: 'Trung tâm điều phối hành chính thống nhất cả nước sau cải cách chia tỉnh.',
        coords: VIETNAM_COORDS_CENTRAL
      },
      {
        name: 'Nam Kỳ — Lục Tỉnh Nam Kỳ (Sau 1832)',
        color: '#4E6B52',
        fillColor: '#5D8062',
        info: 'Phân định các tỉnh Nam Kỳ trực thuộc trung ương, giữ vai trò trọng yếu về lúa gạo và xuất khẩu.',
        coords: VIETNAM_COORDS_SOUTH
      }
    ],
    extraCities: []
  },
  {
    id: 'stage-1858-1883',
    minYear: 1858,
    maxYear: 1883,
    label: 'Lớp: 1858–1883 • Phòng thủ duyên hải & Biến cố',
    dashArray: '6 4',
    strokeWeight: 1.85,
    fillOpacity: 0.22,
    regions: [
      {
        name: 'Bắc Kỳ (1858–1883)',
        color: '#8A682C',
        fillColor: '#B58F46',
        info: 'Duy trì trật tự lưu vực sông Hồng trước áp lực hàng hải và ngoại giao gia tăng.',
        coords: VIETNAM_COORDS_NORTH
      },
      {
        name: 'Kinh Kỳ & Trung Kỳ — Tuyến Phòng Thủ Duyên Hải',
        color: '#8F2D24',
        fillColor: '#A84236',
        info: 'Trọng điểm đối đầu tại cửa biển Đà Nẵng, cửa Thuận An và bảo vệ trực tiếp kinh đô Phú Xuân.',
        coords: VIETNAM_COORDS_CENTRAL
      },
      {
        name: 'Nam Kỳ — Vựa Lúa & Cửa Ngõ Phương Nam',
        color: '#4E6B52',
        fillColor: '#5D8062',
        info: 'Vùng cung ứng lương thực chủ lực chịu sức ép quân sự trực diện từ cuối thập niên 1850.',
        coords: VIETNAM_COORDS_SOUTH
      }
    ],
    extraCities: [
      {
        name: 'Sơn Trà – Đà Nẵng (1858)',
        coords: [16.12, 108.28],
        kind: 'secondary',
        priority: 3,
        minZoom: 7,
        desc: 'Điểm mở màn biến cố quân sự ven biển năm 1858.'
      }
    ]
  },
  {
    id: 'stage-1884-plus',
    minYear: 1884,
    maxYear: 9999,
    label: 'Lớp: Từ 1884 • Thời kỳ Chuyển giao & Phân kỳ mới',
    dashArray: '2 4',
    strokeWeight: 1.9,
    fillOpacity: 0.20,
    regions: [
      {
        name: 'Bắc Kỳ (Từ 1884)',
        color: '#6B3A5C',
        fillColor: '#946284',
        info: 'Vùng Bắc Kỳ trong bối cảnh phân tách hành chính hậu 1884 và mạng lưới khởi nghĩa trung du.',
        coords: VIETNAM_COORDS_NORTH
      },
      {
        name: 'Trung Kỳ — Kinh đô Huế (Từ 1884)',
        color: '#8F2D24',
        fillColor: '#A84236',
        info: 'Khu vực triều đình Huế duy trì danh nghĩa quân chủ trong khi phong trào Cần Vương lan rộng dọc Trường Sơn.',
        coords: VIETNAM_COORDS_CENTRAL
      },
      {
        name: 'Nam Kỳ — Vùng Thương Cảng & Lúa Gạo (Từ 1884)',
        color: '#2A4D69',
        fillColor: '#4A7496',
        info: 'Khu vực chuyển đổi mạnh về hạ tầng cảng biển, đào kênh và sản xuất lúa gạo xuất khẩu.',
        coords: VIETNAM_COORDS_SOUTH
      }
    ],
    extraCities: [
      {
        name: 'Hải Phòng (Cảng mới)',
        coords: [20.8449, 106.6881],
        kind: 'port',
        priority: 2.5,
        minZoom: 6,
        desc: 'Thương cảng nước sâu cửa ngõ hàng hải trọng yếu của vùng đồng bằng sông Hồng.'
      }
    ]
  }
];

function getStageLayerForYear(year) {
  if (year < 1802) return VIETNAM_STAGE_LAYERS[0];
  return VIETNAM_STAGE_LAYERS.find(s => year >= s.minYear && year <= s.maxYear)
    || VIETNAM_STAGE_LAYERS[VIETNAM_STAGE_LAYERS.length - 1];
}

const MARITIME_ROUTE = [
  [21.45, 107.55], [20.85, 106.95], [19.75, 106.22], [18.45, 106.42],
  [17.25, 107.22], [16.52, 107.88], [16.08, 108.48], [14.85, 109.32],
  [13.25, 109.52], [11.55, 109.18], [10.35, 107.55], [10.68, 106.85]
];

const KEY_CITIES = [
  {
    name: 'Thăng Long / Hà Nội',
    coords: [21.0285, 105.8542],
    kind: 'capital',
    priority: 1,
    minZoom: 4,
    desc: 'Trung tâm hành chính - văn hóa phương Bắc, đầu mối giao thông lưu vực sông Hồng.'
  },
  {
    name: 'Kinh đô Phú Xuân (Huế)',
    coords: [16.4637, 107.5909],
    kind: 'capital',
    priority: 1,
    minZoom: 4,
    desc: 'Trung tâm quyền lực của triều Nguyễn, kết nối hai miền qua đèo Hải Vân và đường Thiên Lý.'
  },
  {
    name: 'Cửa biển Đà Nẵng',
    coords: [16.0544, 108.2022],
    kind: 'port',
    priority: 2,
    minZoom: 5,
    desc: 'Vịnh nước sâu chiến lược bảo vệ trực tiếp lối vào kinh đô từ Biển Đông.'
  },
  {
    name: 'Gia Định',
    coords: [10.7769, 106.7009],
    kind: 'capital',
    priority: 1,
    minZoom: 4,
    desc: 'Thương cảng và trung tâm quân sự - kinh tế trọng yếu của toàn vùng Nam Kỳ.'
  }
];

/* ---------------- TIỆN ÍCH CHUNG & KHUÔN DỮ LIỆU NHÁNH ---------------- */
function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function clampStat(v) {
  return Math.max(5, Math.min(100, Math.round(v)));
}

function formatYear(year) {
  const n = parseInt(year, 10);
  if (isNaN(n)) return '—';
  return n < 0 ? `${Math.abs(n)} TCN` : String(n);
}

function formatYearRange(a, b) {
  return `${formatYear(a)}–${formatYear(b)}`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"');
}

function createDefaultBranchData(
  branchId = 'branch-root',
  name = 'Lịch sử gốc',
  isAlt = false,
  desc = 'Tiến trình lịch sử nền tảng Đại Nam (1802–1865)'
) {
  return {
    id: branchId,
    name,
    isAlt,
    desc,
    createdAt: new Date().toISOString(),
    currentYear: 1832,
    timelineRange: {
      min: DEFAULT_TIMELINE_MIN,
      max: DEFAULT_TIMELINE_MAX,
      label: 'Toàn khung (1802–1865)'
    },
    isCounterfactual: isAlt,
    activeBaseLayer: 'relief',
    showBaseVietnam: true,
    showBaseRivers: true,
    smartLabels: true,
    statsConfig: deepClone(DEFAULT_STATS_CONFIG),
    statKeyframes: [],
    phases: createDefaultPhases(),
    worldStats: { economy: 70, stability: 76, logistics: 54 },
    chronicleEvents: [
      {
        id: 'ev-1802',
        year: 1802,
        region: 'Phú Xuân • Toàn quốc',
        category: 'Chính trị - Địa lý',
        title: 'Định đô Phú Xuân & Xác lập trục thống nhất Bắc - Nam',
        coords: [16.4637, 107.5909],
        illustration: 'citadel',
        imageData: null,
        caption: 'Minh họa Kinh thành Phú Xuân bên sông Hương',
        summary: 'Sau khi thống nhất lãnh thổ từ ải Nam Quan đến mũi Cà Mau, triều Nguyễn chọn Phú Xuân làm trung tâm điều phối. Địa thế hẹp chiều ngang ở miền Trung khiến việc duy trì tuyến đường Thiên Lý và hải vận ven biển trở thành mạch máu sống còn của nhà nước.',
        impact: 'Ổn định +10 • Áp lực hậu cần trục Bắc - Nam ở mức cao',
        isAlt: false
      },
      {
        id: 'ev-1832',
        year: 1832,
        region: 'Toàn quốc (30 tỉnh & phủ Thừa Thiên)',
        category: 'Thể chế & Hành chính',
        title: 'Cuộc cải cách hành chính quy mô lớn dưới triều Minh Mạng',
        coords: [18.5, 106.2],
        illustration: 'mapScroll',
        imageData: null,
        caption: 'Bản đồ phân chia đơn vị hành chính cấp tỉnh',
        summary: 'Triều đình bãi bỏ cơ chế Bắc Thành và Gia Định Thành mang tính bán tự trị, chia cả nước thành các tỉnh đặt dưới sự quản lý trực tiếp từ trung ương. Cấu trúc mới giúp chuẩn hóa thuế khóa và đinh điền, nhưng cũng làm tăng độ trễ phản ứng ở những vùng biên xa xôi.',
        impact: 'Ngân khố +12 • Kiểm soát trung ương tăng mạnh',
        isAlt: false
      },
      {
        id: 'ev-1858',
        year: 1858,
        region: 'Vịnh Đà Nẵng',
        category: 'Địa chính trị - Quân sự',
        title: 'Biến cố cửa biển Đà Nẵng & Thử thách phòng thủ duyên hải',
        coords: [16.0544, 108.2022],
        illustration: 'harbor',
        imageData: null,
        caption: 'Cửa biển Đà Nẵng — tiền đồn bảo vệ kinh đô Phú Xuân',
        summary: 'Liên quân Pháp - Tây Ban Nha nổ súng vào bán đảo Sơn Trà nhằm áp sát kinh thành Phú Xuân. Nhờ địa hình ven biển chia cắt và chiến thuật vườn không nhà trống của Nguyễn Tri Phương, đối phương bị cầm chân tại chỗ nhưng buộc phải chuyển hướng xuống vựa lúa Nam Kỳ.',
        impact: 'Hậu cần -14 • Nguy cơ đứt gãy nguồn lương thực từ Nam Kỳ',
        isAlt: false
      }
    ],
    historicalCharacters: [
      {
        id: 'char-minhmang',
        name: 'Vua Minh Mạng (Nguyễn Phúc Đảm)',
        role: 'Hoàng đế Đại Nam (trị vì 1820–1841)',
        region: 'Kinh đô Phú Xuân',
        stance: 'Tập quyền Nho giáo • Cải cách hành chính chặt chẽ',
        portraitData: null,
        bio: 'Chủ trương thống nhất bộ máy hành chính từ trung ương đến địa phương, chú trọng đo đạc địa bạ và khảo sát biển đảo, nhưng thận trọng cao độ trước giao thương mở cửa với phương Tây.'
      },
      {
        id: 'char-nguyencontru',
        name: 'Nguyễn Công Trứ',
        role: 'Dinh điền sứ • Nhà kinh tế - quân sự',
        region: 'Đồng bằng Bắc Bộ (Tiền Hải, Kim Sơn)',
        stance: 'Thực dụng • Khai khẩn đất hoang lấn biển',
        portraitData: null,
        bio: 'Đại diện tiêu biểu cho năng lực tổ chức vật chất: huy động dân nghèo quai đê lấn biển lập huyện mới, giải quyết đồng thời bài toán ngân khố, lương thực và bất ổn xã hội nông thôn.'
      },
      {
        id: 'char-levanduyet',
        name: 'Lê Văn Duyệt',
        role: 'Tổng trấn Gia Định Thành',
        region: 'Gia Định & Nam Kỳ',
        stance: 'Tự chủ vùng biên • Cởi mở với thương mại',
        portraitData: null,
        bio: 'Nắm giữ vùng kinh tế nông nghiệp và thương cảng năng động nhất phía Nam, tạo ra lực đối trọng cấu trúc rõ rệt giữa mô hình quản trị mở ở Gia Định và tập quyền tại Huế.'
      }
    ],
    chatHistory: [
      {
        role: 'system',
        title: `Sẵn sàng mô phỏng — Nhánh "${name}"`,
        content: 'Bản 1.4.4 đã tích hợp <strong>Thanh Dữ Kiện Giai Đoạn</strong> tương tác, chấm mốc sự kiện, nút <strong>Phát (▶)</strong>, <strong>Thước đo Hậu cần Annales</strong>, <strong>So sánh 2 nhánh</strong>, lớp <strong>Sông Hồng & Cửu Long</strong> và <strong>Khung in tư liệu</strong>.',
        isHtml: true
      }
    ],
    altMapEffects: [],
    customLandmasses: [],
    customTerritories: [],
    customRoutes: []
  };
}

function createDefaultWorkspace() {
  const rootBranch = createDefaultBranchData(
    'branch-root',
    'Lịch sử gốc',
    false,
    'Tiến trình lịch sử nền tảng Đại Nam (1802–1865)'
  );
  return {
    id: WORKSPACE_KEY,
    schemaVersion: '1.4.4',
    updatedAt: new Date().toISOString(),
    activeBranchId: 'branch-root',
    branches: {
      'branch-root': rootBranch
    }
  };
}

function migrateLegacyToWorkspace(legacy) {
  const ws = createDefaultWorkspace();
  const migratedBranch = {
    ...createDefaultBranchData(
      'branch-root',
      legacy.isCounterfactual ? (legacy.branchLabel || 'Nhánh Phản Thực') : 'Lịch sử gốc',
      Boolean(legacy.isCounterfactual),
      'Chuyển đổi tự động từ dữ liệu phiên bản trước'
    ),
    currentYear: legacy.currentYear ?? 1832,
    timelineRange: legacy.timelineRange || {
      min: DEFAULT_TIMELINE_MIN,
      max: DEFAULT_TIMELINE_MAX,
      label: 'Toàn khung (1802–1865)'
    },
    isCounterfactual: Boolean(legacy.isCounterfactual),
    activeBaseLayer: legacy.activeBaseLayer || 'relief',
    showBaseVietnam: legacy.showBaseVietnam !== false,
    showBaseRivers: legacy.showBaseRivers !== false,
    smartLabels: legacy.smartLabels !== false,
    statsConfig: legacy.statsConfig ? deepClone(legacy.statsConfig) : deepClone(DEFAULT_STATS_CONFIG),
    statKeyframes: Array.isArray(legacy.statKeyframes) ? deepClone(legacy.statKeyframes) : [],
    phases: Array.isArray(legacy.phases) && legacy.phases.length > 0 ? deepClone(legacy.phases) : createDefaultPhases(),
    worldStats: legacy.worldStats ? deepClone(legacy.worldStats) : { economy: 70, stability: 76, logistics: 54 },
    chronicleEvents: Array.isArray(legacy.chronicleEvents) ? deepClone(legacy.chronicleEvents) : ws.branches['branch-root'].chronicleEvents,
    historicalCharacters: Array.isArray(legacy.historicalCharacters) ? deepClone(legacy.historicalCharacters) : ws.branches['branch-root'].historicalCharacters,
    chatHistory: Array.isArray(legacy.chatHistory) ? deepClone(legacy.chatHistory) : ws.branches['branch-root'].chatHistory,
    altMapEffects: Array.isArray(legacy.altMapEffects) ? deepClone(legacy.altMapEffects) : [],
    customLandmasses: Array.isArray(legacy.customLandmasses) ? deepClone(legacy.customLandmasses) : [],
    customTerritories: Array.isArray(legacy.customTerritories) ? deepClone(legacy.customTerritories) : [],
    customRoutes: Array.isArray(legacy.customRoutes) ? deepClone(legacy.customRoutes) : []
  };

  ws.branches['branch-root'] = migratedBranch;
  ws.activeBranchId = 'branch-root';
  return ws;
}

let workspace = createDefaultWorkspace();

function getActiveBranch() {
  if (!workspace.branches || !workspace.branches[workspace.activeBranchId]) {
    const firstKey = Object.keys(workspace.branches || {})[0];
    if (firstKey) {
      workspace.activeBranchId = firstKey;
    } else {
      const fresh = createDefaultWorkspace();
      workspace.branches = fresh.branches;
      workspace.activeBranchId = fresh.activeBranchId;
    }
  }
  const br = workspace.branches[workspace.activeBranchId];
  if (!br.timelineRange) {
    br.timelineRange = {
      min: DEFAULT_TIMELINE_MIN,
      max: DEFAULT_TIMELINE_MAX,
      label: 'Toàn khung (1802–1865)'
    };
  }
  if (!br.statsConfig) br.statsConfig = deepClone(DEFAULT_STATS_CONFIG);
  if (!br.statsConfig.labels) br.statsConfig.labels = deepClone(DEFAULT_STATS_CONFIG.labels);
  if (!Array.isArray(br.statKeyframes)) br.statKeyframes = [];
  if (!Array.isArray(br.phases) || br.phases.length === 0) br.phases = createDefaultPhases();
  if (typeof br.showBaseRivers !== 'boolean') br.showBaseRivers = true;
  if (typeof br.smartLabels !== 'boolean') br.smartLabels = true;
  return br;
}