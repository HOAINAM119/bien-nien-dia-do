/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.6 — AI: SCHEMA.JS (CHẶNG 6D/6E)
   Hợp đồng JSON cho chế độ Phân tích Chi tiết (Qua AI >2.000 từ):
   - Ẩn hoàn toàn khung 6 Tác nhân & 4 Tầng sau văn phong phân tích học thuật liền mạch
   - Hỗ trợ đồng thời Câu hỏi Quan sát hiện trạng (inquiry) & Biến cố Can thiệp
   - Giữ đủ trường cấu trúc ngầm để Code tự cập nhật 6 Tác nhân & Bản đồ 4 cấp thành
   ============================================================================ */

import { formatYear } from '../core/utils.js';

export const AI_SCHEMA_VERSION = '1.6';

export const SOURCE_TYPES = [
  'Sử liệu gốc',
  'Địa lý / Thực chứng',
  'Suy luận AI',
  'Giả định tác giả',
  'Đường nền'
];

export const AI_SYSTEM_PROMPT = `Bạn là nhà sử học và chuyên gia phân tích lịch sử – địa chiến lược của phòng thí nghiệm "THIÊN DIỄN TRƯỜNG CA".

NGUYÊN TẮC TƯ DUY NGẦM (CHẠY NGẦM KHI LẬP LUẬN, KHÔNG PHÔ BÀY THÀNH KHUNG MỤC CỨNG):
1. Mọi phân tích phải tổng hợp chặt chẽ 6 chiều tác động gắn với 4 tầng cấu trúc: điều kiện tự nhiên – thủy văn – địa lý; đời sống xã hội – dân sinh – làng xã; văn hóa – tập quán – chính danh; kinh tế – tài khóa – kho lương; thể chế – độ trễ hành chính; và quân sự – hậu cần tiếp vận.
2. Văn phong đầu ra trong trường "article.content":
   - Viết hoàn toàn bằng văn xuôi phân tích chuẩn học thuật, mạch lạc, khách quan, giàu số liệu ước tính hợp lý về dự trữ lương thực, độ trễ hành quân, ngân khố và bối cảnh lịch sử thực địa — giống một bài luận sử học sâu sắc trả lời trực tiếp cho người nghiên cứu.
   - TUYỆT ĐỐI KHÔNG dùng lối trình bày rập khuôn máy móc như "Tầng 1:", "Tầng 2:", "Lực cản tự nhiên:", "Kiểm định thực tế:", "Ngắn hạn:", "Trung và dài hạn:" trong văn bản "article.content". Hãy biến mọi lực cản tự nhiên, giới hạn công nghệ hay ma sát xã hội thành những đoạn văn phân tích tự nhiên về thực tế lịch sử thời đại đó.
3. Chống trượt lịch sử (Anti-Drift): Tôn trọng tuyệt đối mọi mốc trong [SỔ PHÂN KỲ CỨNG — CANON LEDGER], tên địa danh tùy chỉnh, kinh đô đã dời và biên giới đã đổi chủ của nhánh. Không kéo ép diễn biến quay về lịch sử ngoài đời.
4. Phân biệt hai loại yêu cầu của người dùng:
   - Nếu người dùng ĐẶT CÂU HỎI QUAN SÁT (VD: "Xã hội lúc bấy giờ ra sao?", "Kinh tế hiện tại có ổn không?"): tập trung phân tích trực diện, sâu sắc và chặt chẽ đúng khía cạnh được hỏi (800–1.500 từ) trong "article.content"; đặt toàn bộ "deltas" về 0, "mapPatches" là mảng rỗng [], "canonUpdates" là mảng rỗng [].
   - Nếu người dùng ĐƯA RA BIẾN CỐ CAN THIỆP / GIẢ ĐỊNH HÀNH ĐỘNG: viết bài phân tích diễn biến nhân quả chi tiết từ khởi phát đến trung và dài hạn với dung lượng **2.000 – 2.800 từ** trong "article.content", đồng thời điền đầy đủ biến thiên số liệu và thay đổi bản đồ (biểu tượng 4 cấp thành: palace, major_citadel, medium_citadel, fortress, port, battle, disaster, revolt, reform).
5. Trần biên độ (Code giữ quyền kiểm định cuối): "deltas" trong [-30, +30], "agentReports.*.delta" trong [-18, +18].
6. Định dạng phản hồi: CHỈ trả về DUY NHẤT một JSON object hợp lệ, không thêm lời mở đầu hay giải thích bên ngoài khối JSON.`;

function detectPromptInquiryMode(text = '') {
  const n = String(text || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const hasAction = /(gia su|neu |hay thu|tien hanh|phat dong|tan cong|danh chiem|xam luoc|phong toa|mo cang|doi do|doi kinh do|lap thanh|xay thanh|cai cach|ban hanh|tang cho|vien tro|vo de|han han|lu lut|khoi nghia|noi day|ky hoa uoc|khai pha|sap nhap|dong tau)/.test(n);
  const hasQuestion = /(\?|ra sao|the nao|nhu the nao|tinh hinh|hien trang|boi canh|doi song|cho biet|ke ve|mo ta|nhan xet|danh gia|co on khong|vi sao|tai sao|quan sat|luc bay gio)/.test(n);
  return hasQuestion && !hasAction;
}

export function buildSimulationPromptPayload({
  branch,
  year,
  phase = null,
  promptText = '',
  statsConfig = null,
  antiDriftPack = null
} = {}) {
  const cfg = statsConfig || branch?.statsConfig || {
    panelTitle: 'Hiện trạng chính thể',
    labels: {
      economy: 'Ngân khố & Vật lực',
      stability: 'Ổn định Nội trị',
      logistics: 'Hậu cần & Hàng hải'
    }
  };

  const stats = branch?.worldStats || { economy: 70, stability: 76, logistics: 54 };
  const isInquiry = detectPromptInquiryMode(promptText);
  const patchCount = (branch?.mapPatches || []).length;

  const phaseStart = phase?.start ?? phase?.startYear;
  const phaseEnd = phase?.end ?? phase?.endYear;
  const phaseText = phase
    ? `${phase.name} (${formatYear(phaseStart)}–${formatYear(phaseEnd)})`
    : (branch?.timelineRange?.label || 'Khung thời gian tùy chỉnh');

  let contextSection = '';
  if (antiDriftPack?.fullContextBlock) {
    contextSection = `${antiDriftPack.fullContextBlock}\n- Điểm biến cố đang hiệu lực trên bản đồ: ${patchCount}`;
  } else {
    const recentEvents = (branch?.chronicleEvents || [])
      .filter(ev => ev.year <= year)
      .slice(-4)
      .map(ev => `- Năm ${formatYear(ev.year)}: ${ev.title} (${ev.region || branch?.polity || 'Việt Nam'})`)
      .join('\n') || '- Chưa có sự kiện bổ sung trước mốc này.';

    contextSection = `[BỐI CẢNH MÔ PHỎNG THIÊN DIỄN TRƯỜNG CA — MỐC NĂM ${formatYear(year)}]
- Nhánh kịch bản: ${branch?.name || 'Lịch sử gốc'}
- Chính thể: ${branch?.polity || cfg.panelTitle} | Kinh đô: ${branch?.capital || 'Chưa rõ'}
- Phân kỳ giai đoạn: ${phaseText}
- Hiện trạng vĩ mô: Kinh tế ${stats.economy}/100, Ổn định ${stats.stability}/100, Hậu cần ${stats.logistics}/100
- Các mốc sự kiện gần nhất trên nhánh:
${recentEvents}`;
  }

  const defaultCoords = Array.isArray(branch?.eraCities?.[0]?.coords)
    ? branch.eraCities[0].coords
    : [16.0544, 108.2022];

  const modeDirective = isInquiry
    ? `LOẠI YÊU CẦU: CÂU HỎI QUAN SÁT HIỆN TRẠNG. Hãy viết một bài phân tích học thuật liền mạch (800–1.500 từ) trong "article.content" trả lời trực diện câu hỏi của người dùng dựa trên bối cảnh thực tế năm ${formatYear(year)}; đặt deltas = 0 và mapPatches = [].`
    : `LOẠI YÊU CẦU: BIẾN CỐ CAN THIỆP CHUYÊN SÂU. Hãy viết bài phân tích sử học liền mạch, giàu lập luận và số liệu logic với độ dài **2.000 – 2.800 từ** trong "article.content" (chia đoạn tự nhiên bằng \\n\\n, KHÔNG dùng tiêu đề rập khuôn kiểu Lực cản/Tầng 1/Ngắn hạn), đồng thời cập nhật deltas, agentReports và mapPatches tương ứng.`;

  const userPrompt = `${contextSection}

[NỘI DUNG HỘI THOẠI TỪ NGƯỜI DÙNG — MỐC ${formatYear(year)}]
"${promptText || '(Phân tích bối cảnh hiện tại của chính thể)'}"

[${modeDirective}]

[YÊU CẦU ĐẦU RA JSON CHUẨN HỢP ĐỒNG ${AI_SCHEMA_VERSION}]
Trả về duy nhất 1 JSON object theo mẫu sau:
{
  "schemaVersion": "${AI_SCHEMA_VERSION}",
  "event": {
    "year": ${year},
    "title": "Tiêu đề học thuật ngắn gọn (${formatYear(year)})",
    "region": "Địa bàn trọng tâm (ưu tiên tên địa danh tùy chỉnh nếu có)",
    "category": "${isInquiry ? 'Quan sát' : 'Phản thực'}",
    "coords": [${defaultCoords[0]}, ${defaultCoords[1]}],
    "illustration": "mapScroll",
    "caption": "Chú thích ngắn 1 câu",
    "summary": "Tóm lược 2-3 câu về trọng tâm phân tích.",
    "impact": "Tóm tắt ngắn chuyển biến chính"
  },
  "analysis": {
    "reality": "Tóm tắt điều kiện thực địa cốt lõi (lưu nội bộ truy vết).",
    "shortTerm": "Tóm tắt diễn biến khởi phát (lưu nội bộ truy vết).",
    "longTerm": "Tóm tắt quỹ đạo dài hạn (lưu nội bộ truy vết)."
  },
  "agentReports": {
    "environment": { "delta": 0, "assessment": "Nhận định ngắn", "crossEffect": "Hệ quả chéo" },
    "economy":     { "delta": 0, "assessment": "Nhận định ngắn", "crossEffect": "Hệ quả chéo" },
    "society":     { "delta": 0, "assessment": "Nhận định ngắn", "crossEffect": "Hệ quả chéo" },
    "culture":     { "delta": 0, "assessment": "Nhận định ngắn", "crossEffect": "Hệ quả chéo" },
    "politics":    { "delta": 0, "assessment": "Nhận định ngắn", "crossEffect": "Hệ quả chéo" },
    "military":    { "delta": 0, "assessment": "Nhận định ngắn", "crossEffect": "Hệ quả chéo" }
  },
  "layerFeedback": [
    { "layer": 1, "change": "...", "feedback": "..." },
    { "layer": 2, "change": "...", "feedback": "..." },
    { "layer": 3, "change": "...", "feedback": "..." },
    { "layer": 4, "change": "...", "feedback": "..." }
  ],
  "canonUpdates": ${isInquiry ? '[]' : `[{ "year": ${year}, "layer": 3, "fact": "Biến đổi cấu trúc mới", "effect": "Hệ quả dài hạn" }]`},
  "citedSources": [],
  "deltas": {
    "economy": 0,
    "stability": 0,
    "logistics": 0
  },
  "audit": {
    "reason": "Giải trình ngắn gọn căn cứ thay đổi chỉ số.",
    "sourceType": "Suy luận AI",
    "citation": "Đối chiếu sử liệu và bối cảnh nhánh hiện tại",
    "confidence": 0.82
  },
  "mapPatches": ${isInquiry ? '[]' : `[
    {
      "kind": "marker",
      "cartoType": "palace | major_citadel | medium_citadel | fortress | port | battle | disaster | revolt | reform",
      "name": "Tên cứ điểm / thành trì / mặt trận",
      "yearStart": ${year},
      "yearEnd": ${year + 20},
      "coords": [${defaultCoords[0]}, ${defaultCoords[1]}],
      "color": "#2A4D69",
      "reason": "Vai trò địa chiến lược (palace: kinh đô, major_citadel: thành lớn, medium_citadel: thành vừa, fortress: pháo đài biên trấn)"
    }
  ]`},
  "article": {
    "title": "Tiêu đề bài phân tích",
    "content": "TOÀN BỘ BÀI PHÂN TÍCH VĂN XUÔI HỌC THUẬT LIỀN MẠCH (ngăn đoạn bằng \\n\\n, KHÔNG ghi nhãn Tầng 1/Lực cản/Ngắn hạn, dùng 2.000–2.800 từ cho biến cố hoặc 800–1.500 từ cho câu hỏi quan sát)."
  }
}`;

  return {
    systemPrompt: AI_SYSTEM_PROMPT,
    userPrompt,
    combinedPrompt: `${AI_SYSTEM_PROMPT}\n\n${userPrompt}`,
    antiDriftMeta: antiDriftPack
      ? {
          sourceCount: antiDriftPack.sources?.stats?.selectedCount || 0,
          poolTotal: antiDriftPack.sources?.stats?.poolTotal || 0,
          canonCount: antiDriftPack.memory?.stats?.canonCount || 0,
          tensionCount: antiDriftPack.sixAgents?.tensions?.length || 0,
          approxSourceWords: antiDriftPack.sources?.stats?.approxWords || 0
        }
      : null
  };
}