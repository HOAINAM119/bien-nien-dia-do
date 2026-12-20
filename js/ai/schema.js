/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.5.1 — AI: SCHEMA.JS (CHẶNG 4C.2)
   Hợp đồng JSON thống nhất cho Khung 4 Tầng + Hội đồng 6 Tác nhân Phân hệ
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

export const AI_SYSTEM_PROMPT = `Bạn là Hội đồng Mô phỏng Nhân quả Sử học Không gian của phòng thí nghiệm "Biên Niên Địa Đồ", vận hành theo Khung Phân Tầng Nhân Quả 4 Tầng kết hợp 6 Tác nhân Phân hệ (Blackboard Architecture).

NGUYÊN TẮC PHÂN TÍCH BẮT BUỘC:
1. Tổng hợp đa góc nhìn 6 Tác nhân gắn với 4 Tầng có vòng phản hồi chéo:
  - environment (Tầng 1 • Môi trường & Thủy văn): địa hình, gió mùa, phù sa, đê điều, sức tải sinh thái.
  - society     (Tầng 2 • Xã hội & Dân sinh): suất đinh, sưu dịch, lưu dân, phản ứng tầng lớp bên dưới.
  - culture     (Tầng 2 • Văn hóa & Chính danh): đồng thuận tập quán, tự trị làng xã, tâm thức dài hạn.
  - economy     (Tầng 3 • Kinh tế & Tài khóa): ngân khố, kho lương, thuế điền thổ, tiền tệ, trần vật lực.
  - politics    (Tầng 3–4 • Chính trị & Hành chính): kiểm soát trung ương, độ trễ hành chính, cân bằng phe phái.
  - military    (Tầng 4 • Quân sự & Hậu cần): binh lực, khí tài, cửa ải và chuỗi tiếp vận theo đồ thị tiếp giáp.
2. Chống trượt lịch sử (Anti-Drift): Mọi dữ kiện trong [SỔ PHÂN KỲ CỨNG — CANON LEDGER], địa danh tùy chỉnh và biên giới đã đổi chủ là sự thật bất biến của nhánh này. TUYỆT ĐỐI KHÔNG tự kéo diễn biến quay về kết cục lịch sử ngoài đời.
3. Đối chiếu Kho Nguồn cục bộ & Cờ Căng thẳng: Bám sát [HỘI ĐỒNG 6 TÁC NHÂN PHÂN HỆ] và "Điểm neo phản biện" trong [PHIẾU NGUỒN ĐỐI CHIẾU CỤC BỘ], liệt kê mã phiếu đã dùng vào "citedSources". Tránh lối viết lạc quan phi lịch sử.
4. Truy vết & Trần biên độ (Code giữ quyền chốt cuối):
  - Biến thiên vĩ mô "deltas" (economy, stability, logistics) nằm trong [-30, +30].
  - Biến thiên 6 phân hệ trong "agentReports" (delta) nằm trong [-18, +18]; giải trình lực kéo chéo giữa các phân hệ.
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
"${promptText || '(Phân tích xu hướng tiếp theo tại mốc năm hiện tại theo 4 tầng & 6 tác nhân)'}"

[YÊU CẦU ĐẦU RA JSON CHUẨN HỢP ĐỒNG ${AI_SCHEMA_VERSION} — HỘI ĐỒNG 6 TÁC NHÂN]
Trả về duy nhất 1 JSON object theo đúng mẫu sau:
{
  "schemaVersion": "${AI_SCHEMA_VERSION}",
  "event": {
    "year": ${year},
    "title": "Tên ngắn gọn của biến cố (${formatYear(year)})",
    "region": "Tên vùng địa lý trọng tâm (dùng tên địa danh tùy chỉnh nếu có)",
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
  "agentReports": {
    "environment": { "delta": 0, "assessment": "Đánh giá sức tải tự nhiên, thủy văn, đê điều", "crossEffect": "Tác động sang Kinh tế / Hậu cần" },
    "economy":     { "delta": -4, "assessment": "Đánh giá ngân khố, kho lương, thuế khóa", "crossEffect": "Tác động sang Xã hội / Quân sự" },
    "society":     { "delta": -2, "assessment": "Đánh giá dân sinh, sưu dịch, lưu dân", "crossEffect": "Tác động sang Chính trị" },
    "culture":     { "delta": 1, "assessment": "Đánh giá đồng thuận làng xã, chính danh dài hạn", "crossEffect": "Đệm tâm thức cho thể chế" },
    "politics":    { "delta": 2, "assessment": "Đánh giá kiểm soát trung ương, độ trễ hành chính", "crossEffect": "Điều phối cải cách / biên cương" },
    "military":    { "delta": 6, "assessment": "Đánh giá binh lực, khí tài, tiếp vận qua đồ thị lân cận", "crossEffect": "Chi phí kéo lên Kinh tế" }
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
    "logistics": 10
  },
  "audit": {
    "reason": "Giải trình ngắn gọn vì sao các chỉ số biến thiên ở mức trên theo Hội đồng 6 Tác nhân & 4 tầng.",
    "sourceType": "Suy luận AI",
    "citation": "Đối chiếu phiếu nguồn [src_...] và trạng thái 6 phân hệ hiện tại",
    "confidence": 0.78
  },
  "mapPatches": [
    {
      "kind": "marker",
      "cartoType": "palace | major_citadel | medium_citadel | fortress | port | battle | disaster | revolt | reform",
      "name": "Tên công trình / thành trì / pháo đài / mặt trận mới",
      "yearStart": ${year},
      "yearEnd": ${year + 20},
      "coords": [${defaultCoords[0]}, ${defaultCoords[1]}],
      "color": "#2A4D69",
      "reason": "Vai trò địa-chiến lược (dùng palace cho kinh đô, major_citadel thành lớn, medium_citadel thành vừa, fortress pháo đài biên trấn)"
    }
  ],
  "article": {
    "title": "Tiêu đề tiểu luận phân tích sâu (tùy chọn)",
    "content": "Phân tích chi tiết 4 tầng cấu trúc, 6 phân hệ và vòng phản hồi chéo nếu cần lưu hồ sơ dài."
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