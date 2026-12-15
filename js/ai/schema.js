/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.5c — AI: SCHEMA.JS
   Hợp đồng JSON thống nhất cho mô phỏng nhân quả sử học (Bridge & Direct API)
   ============================================================================ */

import { formatYear } from '../core/utils.js';

export const AI_SCHEMA_VERSION = '1.5c';

export const SOURCE_TYPES = [
  'Sử liệu gốc',
  'Suy luận AI',
  'Giả định tác giả',
  'Đường nền'
];

export const AI_SYSTEM_PROMPT = `Bạn là động cơ mô phỏng nhân quả sử học không gian (Spatial & Counterfactual History) của phòng thí nghiệm "Biên Niên Địa Đồ", vận hành theo phương pháp luận Trường phái Niên giám (Annales).

NGUYÊN TẮC PHÂN TÍCH BẮT BUỘC:
1. Kiểm định lực cản vật chất: Mọi biến cố phải đối chiếu với giới hạn địa hình, khí hậu/gió mùa, năng lực hậu cần vận tải, ngân khố, cơ cấu quan lại/thể chế và trình độ kỹ thuật đương thời. Tuyệt đối tránh lối viết lạc quan phi lịch sử.
2. Phân tầng thời gian: Tách bạch rõ nút thắt thực tế ban đầu, hệ quả ngắn hạn (1–3 năm) và hệ quả trung/dài hạn (5–20 năm).
3. Truy vết chỉ số (Audit Trail): Mọi mức tăng/giảm chỉ số (economy, stability, logistics) đều phải nằm trong khoảng [-30, +30], kèm lý do cụ thể, loại nguồn ("Sử liệu gốc" | "Suy luận AI" | "Giả định tác giả" | "Đường nền"), trích dẫn tham chiếu và độ tin cậy (0.0 đến 1.0).
4. Định dạng đầu ra: CHỈ trả về DUY NHẤT một đối tượng JSON hợp lệ đúng cấu trúc yêu cầu, không kèm lời chào hay giải thích bên ngoài khối JSON.`;

export function buildSimulationPromptPayload({
  branch,
  year,
  phase = null,
  promptText = '',
  statsConfig = null
} = {}) {
  const cfg = statsConfig || branch?.statsConfig || {
    panelTitle: 'Hiện trạng Đại Nam',
    labels: {
      economy: 'Ngân khố & Vật lực',
      stability: 'Ổn định Nội trị',
      logistics: 'Hậu cần & Hàng hải'
    }
  };

  const stats = branch?.worldStats || { economy: 70, stability: 76, logistics: 54 };
  const customCount = (branch?.customLandmasses?.length || 0)
    + (branch?.customTerritories?.length || 0)
    + (branch?.customRoutes?.length || 0);
  const patchCount = (branch?.mapPatches || []).length;

  const recentEvents = (branch?.chronicleEvents || [])
    .filter(ev => ev.year <= year)
    .slice(-4)
    .map(ev => `- Năm ${formatYear(ev.year)}: ${ev.title} (${ev.region || 'Đại Nam'})`)
    .join('\n') || '- Chưa có sự kiện bổ sung trước mốc này.';

  const phaseText = phase
    ? `${phase.name} (${formatYear(phase.startYear)}–${formatYear(phase.endYear)})`
    : (branch?.timelineRange?.label || 'Khung thời gian tùy chỉnh');

  const userPrompt = `[BỐI CẢNH MÔ PHỎNG BIÊN NIÊN ĐỊA ĐỒ — MỐC NĂM ${formatYear(year)}]
- Nhánh kịch bản: ${branch?.name || 'Lịch sử gốc'}
- Phân kỳ giai đoạn: ${phaseText}
- Lực cản vật chất giai đoạn: ${phase?.logistics || phase?.institution || 'Chưa ghi nhận đặc thù'}
- Chỉ số hiện tại (${cfg.panelTitle}):
  + ${cfg.labels.economy} (economy): ${stats.economy}/100
  + ${cfg.labels.stability} (stability): ${stats.stability}/100
  + ${cfg.labels.logistics} (logistics): ${stats.logistics}/100
- Lớp địa đồ tự tạo: ${customCount} | Bản vá động đang lưu: ${patchCount}
- Các mốc sự kiện gần nhất trên nhánh:
${recentEvents}

[BIẾN CỐ CẦN PHÂN TÍCH NHÂN QUẢ]
"${promptText || '(Phân tích xu hướng tiếp theo tại mốc năm hiện tại)'}"

[YÊU CẦU ĐẦU RA JSON CHUẨN HỢP ĐỒNG ${AI_SCHEMA_VERSION}]
Trả về duy nhất 1 JSON object theo đúng mẫu sau:
{
  "schemaVersion": "${AI_SCHEMA_VERSION}",
  "event": {
    "year": ${year},
    "title": "Tên ngắn gọn của biến cố (${formatYear(year)})",
    "region": "Tên vùng địa lý trọng tâm",
    "category": "Phản thực",
    "coords": [16.0544, 108.2022],
    "illustration": "harbor",
    "caption": "Chú thích minh họa 1 câu",
    "summary": "Tóm tắt diễn biến và hệ quả nhân quả khách quan (2-3 câu).",
    "impact": "Tóm tắt ngắn tác động chỉ số"
  },
  "analysis": {
    "reality": "Kiểm định thực tế & lực cản vật chất (địa hình, ngân khố, kỹ thuật, thể chế).",
    "shortTerm": "Hệ quả ngắn hạn (1-3 năm đầu).",
    "longTerm": "Hệ quả trung & dài hạn (5-20 năm)."
  },
  "deltas": {
    "economy": -4,
    "stability": 2,
    "logistics": 12
  },
  "audit": {
    "reason": "Giải trình ngắn gọn vì sao 3 chỉ số biến thiên ở mức trên.",
    "sourceType": "Suy luận AI",
    "citation": "Đối chiếu bối cảnh Đại Nam thế kỷ XIX & lực cản hậu cần duyên hải",
    "confidence": 0.78
  },
  "mapPatches": [
    {
      "kind": "marker",
      "name": "Tên công trình / vùng ảnh hưởng / tuyến mới",
      "iconLabel": "⚓",
      "yearStart": ${year},
      "yearEnd": ${year + 20},
      "coords": [16.0544, 108.2022],
      "color": "#2A4D69",
      "reason": "Vai trò địa-chiến lược của bản vá này"
    }
  ],
  "article": {
    "title": "Tiêu đề tiểu luận phân tích sâu (tùy chọn)",
    "content": "Phân tích chi tiết cấu trúc kinh tế - xã hội - địa lý nếu cần lưu hồ sơ dài."
  }
}`;

  return {
    systemPrompt: AI_SYSTEM_PROMPT,
    userPrompt,
    combinedPrompt: `${AI_SYSTEM_PROMPT}\n\n${userPrompt}`
  };
}