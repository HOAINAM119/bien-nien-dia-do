/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.5.1 — AI: SCHEMA.JS (CHẶNG 3B)
   Hợp đồng JSON thống nhất cho mô phỏng nhân quả 4 tầng & chống trượt lịch sử
   ============================================================================ */

import { formatYear } from '../core/utils.js';

export const AI_SCHEMA_VERSION = '1.5.1';

export const SOURCE_TYPES = [
  'Sử liệu gốc',
  'Địa lý / Thực chứng',
  'Suy luận AI',
  'Giả định tác giả',
  'Đường nền'
];

export const AI_SYSTEM_PROMPT = `Bạn là động cơ mô phỏng nhân quả sử học không gian (Spatial & Counterfactual History) của phòng thí nghiệm "Biên Niên Địa Đồ", vận hành theo Khung Phân Tầng Nhân Quả 4 Tầng có vòng phản hồi chéo.

NGUYÊN TẮC PHÂN TÍCH BẮT BUỘC:
1. Phân tầng nhân quả 4 tầng đan xen:
   - Tầng 1 (Tự nhiên – Khách quan | Annales + Sử học Môi trường): địa hình, khí hậu, gió mùa, thủy văn, đê điều, tải trọng sinh thái.
   - Tầng 2 (Chủ thể Xã hội – Tâm thức | Sử học từ bên dưới + Mentalités): phản ứng của nông dân, dân phu, lưu dân, làng xã, tâm thức thiên mệnh và mức đồng thuận.
   - Tầng 3 (Kinh tế – Thể chế – Chu kỳ | Kinh tế Thể chế + Cliodynamics): thuế khóa, ruộng đất, tiền tệ, áp lực tài khóa và dư thừa tầng lớp tinh hoa.
   - Tầng 4 (Tiến trình Nhân quả & Mạng lưới | Sử học Mạng lưới): lan truyền qua kinh đô, thương cảng, tuyến tào vận, trạm dịch, phe phái và tác động ngược về 3 tầng trên.
2. Chống trượt lịch sử (Anti-Drift): Mọi dữ kiện trong [SỔ PHÂN KỲ CỨNG — CANON LEDGER] là sự thật bất biến của nhánh này. Tuyệt đối KHÔNG tự ý kéo diễn biến quay về kết cục lịch sử ngoài đời nếu nhánh đã rẽ.
3. Đối chiếu Kho Nguồn cục bộ: Ưu tiên bám sát dữ kiện và "Điểm neo phản biện" trong các [PHIẾU NGUỒN ĐỐI CHIẾU CỤC BỘ], liệt kê mã phiếu đã dùng vào mảng "citedSources" (VD: ["src_vn_monsoon_01"]). Tránh lối viết lạc quan phi lịch sử.
4. Truy vết chỉ số (Audit Trail): Biến thiên economy, stability, logistics nằm trong khoảng [-30, +30], kèm lý do, loại nguồn, trích dẫn và độ tin cậy (0.0 đến 1.0).
5. Định dạng đầu ra: CHỈ trả về DUY NHẤT một đối tượng JSON hợp lệ đúng cấu trúc yêu cầu, không kèm lời chào hay giải thích bên ngoài khối JSON.`;

export function buildSimulationPromptPayload({
  branch,
  year,
  phase = null,
  promptText = '',
  statsConfig = null,
  antiDriftPack = null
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

  const phaseStart = phase?.start ?? phase?.startYear;
  const phaseEnd = phase?.end ?? phase?.endYear;
  const phaseText = phase
    ? `${phase.name} (${formatYear(phaseStart)}–${formatYear(phaseEnd)})`
    : (branch?.timelineRange?.label || 'Khung thời gian tùy chỉnh');

  let contextSection = '';
  if (antiDriftPack?.fullContextBlock) {
    contextSection = `${antiDriftPack.fullContextBlock}\n- Lớp địa đồ tự tạo: ${customCount} | Bản vá động đang lưu: ${patchCount}`;
  } else {
    const recentEvents = (branch?.chronicleEvents || [])
      .filter(ev => ev.year <= year)
      .slice(-4)
      .map(ev => `- Năm ${formatYear(ev.year)}: ${ev.title} (${ev.region || branch?.polity || 'Việt Nam'})`)
      .join('\n') || '- Chưa có sự kiện bổ sung trước mốc này.';

    contextSection = `[BỐI CẢNH MÔ PHỎNG BIÊN NIÊN ĐỊA ĐỒ — MỐC NĂM ${formatYear(year)}]
- Nhánh kịch bản: ${branch?.name || 'Lịch sử gốc'}
- Chính thể: ${branch?.polity || cfg.panelTitle} | Kinh đô: ${branch?.capital || 'Chưa rõ'}
- Phân kỳ giai đoạn: ${phaseText}
- Lực cản vật chất giai đoạn: ${phase?.logistics || phase?.institution || 'Chưa ghi nhận đặc thù'}
- Chỉ số hiện tại (${cfg.panelTitle}):
  + ${cfg.labels.economy} (economy): ${stats.economy}/100
  + ${cfg.labels.stability} (stability): ${stats.stability}/100
  + ${cfg.labels.logistics} (logistics): ${stats.logistics}/100
- Lớp địa đồ tự tạo: ${customCount} | Bản vá động đang lưu: ${patchCount}
- Các mốc sự kiện gần nhất trên nhánh:
${recentEvents}`;
  }

  const defaultCoords = Array.isArray(branch?.eraCities?.[0]?.coords)
    ? branch.eraCities[0].coords
    : [16.0544, 108.2022];

  const userPrompt = `${contextSection}

[BIẾN CỐ CẦN PHÂN TÍCH NHÂN QUẢ — MỐC ${formatYear(year)}]
"${promptText || '(Phân tích xu hướng tiếp theo tại mốc năm hiện tại theo 4 tầng nhân quả)'}"

[YÊU CẦU ĐẦU RA JSON CHUẨN HỢP ĐỒNG ${AI_SCHEMA_VERSION}]
Trả về duy nhất 1 JSON object theo đúng mẫu sau:
{
  "schemaVersion": "${AI_SCHEMA_VERSION}",
  "event": {
    "year": ${year},
    "title": "Tên ngắn gọn của biến cố (${formatYear(year)})",
    "region": "Tên vùng địa lý trọng tâm",
    "category": "Phản thực",
    "coords": [${defaultCoords[0]}, ${defaultCoords[1]}],
    "illustration": "harbor",
    "caption": "Chú thích minh họa 1 câu",
    "summary": "Tóm tắt diễn biến và hệ quả nhân quả khách quan (2-3 câu).",
    "impact": "Tóm tắt ngắn tác động chỉ số"
  },
  "analysis": {
    "reality": "Kiểm định thực tế & lực cản vật chất (Tầng 1 & 2: tự nhiên, hậu cần, tâm thức dân sinh).",
    "shortTerm": "Hệ quả ngắn hạn (1-3 năm đầu) lên thể chế, ngân khố và mạng lưới.",
    "longTerm": "Hệ quả trung & dài hạn (5-20 năm) kèm tác động phản hồi ngược."
  },
  "layerFeedback": [
    {
      "layer": 1,
      "change": "Biến đổi cụ thể ở Tầng 1 Tự nhiên / Môi trường",
      "feedback": "Tác động chuyển tiếp sang Tầng 2–3"
    },
    {
      "layer": 2,
      "change": "Phản ứng của tầng lớp bên dưới & tâm thức xã hội",
      "feedback": "Tác động lên đồng thuận xã hội / chi phí thực thi"
    },
    {
      "layer": 3,
      "change": "Biến đổi thể chế, tài khóa, chu kỳ Cliodynamics",
      "feedback": "Chính sách phản hồi ngược về Tầng 1 hoặc 2"
    },
    {
      "layer": 4,
      "change": "Dịch chuyển trên mạng lưới thương cảng, vận tải, phe phái",
      "feedback": "Hệ quả khuếch đại hoặc đứt gãy dài hạn"
    }
  ],
  "canonUpdates": [
    {
      "year": ${year},
      "layer": 3,
      "fact": "1 biến đổi cấu trúc bất biến mới hình thành trên nhánh này",
      "effect": "Hệ quả duy trì dài hạn mà các lượt sau bắt buộc phải nhớ"
    }
  ],
  "citedSources": ["src_vn_monsoon_01"],
  "deltas": {
    "economy": -4,
    "stability": 2,
    "logistics": 12
  },
  "audit": {
    "reason": "Giải trình ngắn gọn vì sao 3 chỉ số biến thiên ở mức trên theo 4 tầng.",
    "sourceType": "Suy luận AI",
    "citation": "Đối chiếu phiếu nguồn [src_...] và bối cảnh giai đoạn hiện tại",
    "confidence": 0.78
  },
  "mapPatches": [
    {
      "kind": "marker",
      "name": "Tên công trình / vùng ảnh hưởng / tuyến mới",
      "iconLabel": "⚓",
      "yearStart": ${year},
      "yearEnd": ${year + 20},
      "coords": [${defaultCoords[0]}, ${defaultCoords[1]}],
      "color": "#2A4D69",
      "reason": "Vai trò địa-chiến lược của bản vá này"
    }
  ],
  "article": {
    "title": "Tiêu đề tiểu luận phân tích sâu (tùy chọn)",
    "content": "Phân tích chi tiết 4 tầng cấu trúc và vòng phản hồi chéo nếu cần lưu hồ sơ dài."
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
          approxSourceWords: antiDriftPack.sources?.stats?.approxWords || 0
        }
      : null
  };
}