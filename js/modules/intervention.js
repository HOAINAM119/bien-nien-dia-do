/* ============================================================================
   BIÊN NIÊN ĐỊA ĐỒ 1.5b — MODULES: INTERVENTION.JS
   Bảng Can Thiệp Nhân Quả cục bộ, tự sinh Vá Bản Đồ Động & Cầu nối AI JSON
   ============================================================================ */

import { store } from '../core/store.js';
import { escapeHtml, formatYear, generateId } from '../core/utils.js';
import { getPhaseForYear } from './timeline.js';
import { updateBranchIndicatorUI } from './branches.js';

const FALLBACK_STATS_CFG = {
  panelTitle: 'Hiện trạng Đại Nam',
  labels: { economy: 'Ngân khố & Vật lực', stability: 'Ổn định Nội trị', logistics: 'Hậu cần & Hàng hải' }
};

const getActiveBranch = () => store.get('activeBranch');
const formatYearRange = (a, b) => `${formatYear(a)}–${formatYear(b)}`;
const toast = (msg) => store.emit('ui:toast', msg);

export function initIntervention() {
  store.on('branch:loaded', () => renderChatHistory());

  const inputEl = document.getElementById('intervention-input');
  if (inputEl) {
    inputEl.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.key === 'Enter') runIntervention();
    });
  }
}

export function renderChatHistory() {
  const br = getActiveBranch();
  const box = document.getElementById('chat-messages');
  if (!br || !box) return;

  box.innerHTML = '';
  (br.chatHistory || []).forEach(msg => {
    const div = document.createElement('div');
    div.className = `msg ${msg.role}`;
    if (msg.isHtml) {
      div.innerHTML = (msg.title ? `<div class="msg-title">${msg.title}</div>` : '') + msg.content;
    } else {
      div.innerHTML = (msg.title ? `<div class="msg-title" style="color:var(--prussian)">${escapeHtml(msg.title)}</div>` : '') + escapeHtml(msg.content);
    }
    box.appendChild(div);
  });
  box.scrollTop = box.scrollHeight;
}

export function fillPrompt(text) {
  const input = document.getElementById('intervention-input');
  if (!input) return;
  input.value = text;
  input.focus();
}

function makeLocalDiamondPolygon([lat, lng], dLat = 0.55, dLng = 0.65) {
  return [
    [+(lat + dLat).toFixed(4), +(lng - dLng * 0.35).toFixed(4)],
    [+(lat + dLat * 0.25).toFixed(4), +(lng + dLng).toFixed(4)],
    [+(lat - dLat).toFixed(4), +(lng + dLng * 0.3).toFixed(4)],
    [+(lat - dLat * 0.3).toFixed(4), +(lng - dLng).toFixed(4)]
  ];
}

function buildInterventionPatches(scenarioType, coords, regionName, targetYear, analysis, eventId) {
  const [lat, lng] = coords;
  const hueCoords = [16.56, 107.63];
  const daNangCoords = [16.0544, 108.2022];
  const giaDinhCoords = [10.65, 106.55];
  const nearHue = Math.hypot(lat - hueCoords[0], lng - hueCoords[1]) < 0.45;
  const hubTarget = nearHue ? daNangCoords : hueCoords;

  if (scenarioType === 'tech') {
    return [
      {
        id: generateId('patch'),
        kind: 'marker',
        name: `Căn cứ khí tài ${regionName}`,
        iconLabel: '⚓',
        yearStart: targetYear,
        yearEnd: targetYear + 25,
        coords,
        color: '#2A4D69',
        source: 'intervention',
        reason: analysis.shortTerm,
        eventId
      },
      {
        id: generateId('patch'),
        kind: 'route',
        name: `Tuyến tuần duyên hơi nước (${formatYear(targetYear)})`,
        iconLabel: '〰',
        yearStart: targetYear,
        yearEnd: targetYear + 25,
        coords: [coords, [+(lat + 0.1).toFixed(4), +(lng + 0.85).toFixed(4)], hubTarget],
        color: '#2A4D69',
        dashArray: '8 5',
        source: 'intervention',
        reason: 'Tăng cường cơ động phòng thủ duyên hải và liên lạc với Kinh kỳ.',
        eventId
      }
    ];
  }

  if (scenarioType === 'war') {
    return [
      {
        id: generateId('patch'),
        kind: 'blockade',
        name: `Vành đai phong tỏa ${regionName}`,
        iconLabel: '⚔',
        yearStart: targetYear,
        yearEnd: targetYear + 8,
        coords,
        radius: 76000,
        color: '#8F2D24',
        dashArray: '7 5',
        source: 'intervention',
        reason: analysis.reality,
        eventId
      },
      {
        id: generateId('patch'),
        kind: 'route',
        name: `Hành lang tiếp vận khẩn cấp (${formatYear(targetYear)})`,
        iconLabel: '〰',
        yearStart: targetYear,
        yearEnd: targetYear + 8,
        coords: [coords, [+(lat + (hubTarget[0] - lat) * 0.5).toFixed(4), +(Math.min(lng, hubTarget[1]) - 0.55).toFixed(4)], hubTarget],
        color: '#8F2D24',
        dashArray: '5 5',
        source: 'intervention',
        reason: 'Tuyến vận lương đường bộ ứng phó nguy cơ cắt đứt đường biển.',
        eventId
      }
    ];
  }

  if (scenarioType === 'port') {
    return [
      {
        id: generateId('patch'),
        kind: 'marker',
        name: `Thương cảng mở cửa ${regionName}`,
        iconLabel: '⛵',
        yearStart: targetYear,
        yearEnd: targetYear + 30,
        coords,
        color: '#2D6A4F',
        source: 'intervention',
        reason: analysis.shortTerm,
        eventId
      },
      {
        id: generateId('patch'),
        kind: 'route',
        name: `Hải trình ngoại thương ${regionName}`,
        iconLabel: '〰',
        yearStart: targetYear,
        yearEnd: targetYear + 30,
        coords: [coords, [+(lat - 0.15).toFixed(4), +(lng + 1.35).toFixed(4)], [+(lat - 0.55).toFixed(4), +(lng + 2.75).toFixed(4)]],
        color: '#2D6A4F',
        dashArray: '9 5',
        source: 'intervention',
        reason: 'Kết nối thương thuyền quốc tế và xưởng đóng tàu thí điểm.',
        eventId
      }
    ];
  }

  if (scenarioType === 'disaster') {
    const isNearSouth = Math.hypot(lat - giaDinhCoords[0], lng - giaDinhCoords[1]) < 1.2;
    const reliefFrom = isNearSouth ? hueCoords : giaDinhCoords;
    return [
      {
        id: generateId('patch'),
        kind: 'zone',
        name: `Vùng thiên tai ${regionName}`,
        iconLabel: '◈',
        yearStart: targetYear,
        yearEnd: targetYear + 4,
        coords: makeLocalDiamondPolygon(coords, 0.58, 0.68),
        color: '#B5651D',
        fillOpacity: 0.25,
        dashArray: '5 4',
        source: 'intervention',
        reason: analysis.shortTerm,
        eventId
      },
      {
        id: generateId('patch'),
        kind: 'route',
        name: `Tuyến điều chuyển lúa gạo cứu tế (${formatYear(targetYear)})`,
        iconLabel: '〰',
        yearStart: targetYear,
        yearEnd: targetYear + 4,
        coords: [reliefFrom, [15.5, 109.2], coords],
        color: '#9A7738',
        dashArray: '6 5',
        source: 'intervention',
        reason: analysis.reality,
        eventId
      }
    ];
  }

  return [
    {
      id: generateId('patch'),
      kind: 'zone',
      name: `Vùng thí điểm cải cách ${regionName}`,
      iconLabel: '✦',
      yearStart: targetYear,
      yearEnd: targetYear + 15,
      coords,
      radius: 56000,
      color: '#9A7738',
      fillOpacity: 0.18,
      source: 'intervention',
      reason: analysis.longTerm,
      eventId
    }
  ];
}

function evaluateLocalIntervention(rawText, targetYear) {
  const lower = rawText.toLowerCase();
  let coords = [16.4637, 107.5909];
  let regionName = 'Kinh Kỳ - Trung Bộ';

  if (lower.includes('thuận an') || lower.includes('phú xuân') || lower.includes('huế')) {
    coords = [16.56, 107.63];
    regionName = 'Cửa biển Thuận An - Kinh đô Phú Xuân';
  } else if (lower.includes('bắc') || lower.includes('hà nội') || lower.includes('thăng long') || lower.includes('sông hồng')) {
    coords = [20.75, 106.05];
    regionName = 'Đồng bằng Bắc Kỳ';
  } else if (lower.includes('đà nẵng') || lower.includes('hội an')) {
    coords = [16.0544, 108.2022];
    regionName = 'Cửa biển Đà Nẵng - Quảng Nam';
  } else if (lower.includes('nam') || lower.includes('gia định') || lower.includes('sài gòn') || lower.includes('cửu long')) {
    coords = [10.65, 106.55];
    regionName = 'Gia Định & Nam Kỳ';
  }

  let scenarioType = 'general';
  let analysis;
  if (lower.includes('tặng') || lower.includes('viện trợ') || lower.includes('súng') || lower.includes('vũ khí') || lower.includes('hơi nước') || lower.includes('công nghệ')) {
    scenarioType = 'tech';
    analysis = {
      title: `Tiếp nhận Khí tài & Hiện đại hóa Quân sự (${formatYear(targetYear)})`,
      reality: 'Sở hữu đột biến khí tài hiện đại nhưng vấp phải nút thắt vật chất lớn: thiếu nguồn than đá ổn định, xưởng sửa chữa nồi hơi, đạn dược chuẩn hóa và đội ngũ sĩ quan, thợ máy vận hành.',
      shortTerm: 'Năng lực phòng thủ duyên hải tăng vọt; ngân khố phát sinh chi phí bảo dưỡng định kỳ và đào tạo nhân lực kỹ thuật.',
      longTerm: 'Nếu triều đình lập ngay xưởng cơ khí nội địa để tự chủ phụ tùng, Đại Nam sẽ tạo bước ngoặt tự cường; ngược lại, sau 5–10 năm khí tài sẽ xuống cấp nhanh do đứt nguồn linh kiện.',
      deltas: { economy: -4, stability: +4, logistics: +18 },
      impactText: 'Hậu cần & Hàng hải +18 • Ổn định nội trị +4 • Ngân khố -4 (chi phí vận hành & bảo trì)',
      illustration: 'harbor',
      caption: 'Biên chế tàu hơi nước và khí tài mới tại cửa biển'
    };
  } else if (lower.includes('tấn công') || lower.includes('chiến tranh') || lower.includes('phong tỏa') || lower.includes('xâm lược') || lower.includes('nổ súng') || lower.includes('pháp')) {
    scenarioType = 'war';
    analysis = {
      title: `Khủng hoảng Quân sự & Phong tỏa Duyên hải (${formatYear(targetYear)})`,
      reality: 'Hỏa lực hải quân hiện đại tạo áp lực trực diện lên các pháo đài cửa biển, trong khi tuyến tiếp vận lương thực Bắc - Nam qua đường biển đứng trước nguy cơ bị cắt đứt.',
      shortTerm: 'Triều đình buộc phải điều động quân tinh nhuệ về phòng thủ kinh kỳ, ngân khố chi tiêu quân sự tăng đột biến.',
      longTerm: 'Nếu không sớm cải tổ kỹ thuật quân sự hoặc mở lối thoát ngoại giao linh hoạt, sự bế tắc kéo dài sẽ làm suy kiệt hậu cần và kích hoạt bất ổn nội trị.',
      deltas: { economy: -10, stability: -12, logistics: -16 },
      impactText: 'Hậu cần & Hàng hải -16 • Ổn định nội trị -12 • Ngân khố -10',
      illustration: 'crisis',
      caption: 'Sơ đồ phòng thủ cửa biển và tuyến tiếp vận khẩn cấp'
    };
  } else if (lower.includes('cảng') || lower.includes('thương') || lower.includes('tàu') || lower.includes('mở cửa')) {
    scenarioType = 'port';
    analysis = {
      title: `Thử nghiệm Mở Cảng & Đóng Tàu (${formatYear(targetYear)})`,
      reality: 'Ngân khố ban đầu chịu áp lực lớn do phải nhập vật liệu cơ khí và thuê kỹ sư ngoại quốc; giới quan lại bảo thủ phản đối vì lo ngại mất kiểm soát ngoại thương.',
      shortTerm: 'Lưu lượng thương thuyền tăng rõ rệt tại cửa biển mục tiêu; hình thành nhóm thợ thủ công tiếp cận kỹ thuật hơi nước.',
      longTerm: 'Sau 8–12 năm, năng lực vận tải ven biển Bắc - Nam cải thiện mạnh, giảm nguy cơ bị phong tỏa hàng hải nhưng làm tăng sự chênh lệch giàu nghèo vùng cảng thị.',
      deltas: { economy: +8, stability: -6, logistics: +15 },
      impactText: 'Hậu cần & Hàng hải +15 • Ngân khố +8 • Ổn định nội trị -6 (ma sát thể chế)',
      illustration: 'harbor',
      caption: 'Ký họa thương cảng và xưởng đóng tàu thí điểm'
    };
  } else if (lower.includes('hạn hán') || lower.includes('vỡ đê') || lower.includes('thiên tai') || lower.includes('lũ') || lower.includes('mất mùa')) {
    scenarioType = 'disaster';
    analysis = {
      title: `Khủng hoảng Thiên tai & Lương thực (${formatYear(targetYear)})`,
      reality: 'Hệ thống vận chuyển Bắc - Nam phụ thuộc gió mùa khiến việc điều chuyển lúa gạo cứu tế từ Nam Kỳ ra Bắc gặp độ trễ lớn.',
      shortTerm: 'Sản lượng nông nghiệp sụt giảm mạnh; triều đình buộc phải mở kho dự trữ và miễn giảm thuế tại các huyện chịu thiệt hại.',
      longTerm: 'Nếu không kết hợp khai hoang và đắp đê kiên cố ngay sau đó, nguy cơ dân lưu tán và biến động xã hội vùng nông thôn sẽ kéo dài 3–5 năm.',
      deltas: { economy: -12, stability: -11, logistics: -5 },
      impactText: 'Ngân khố -12 • Ổn định xã hội -11 • Áp lực đê điều tăng cao',
      illustration: 'crisis',
      caption: 'Sơ đồ vùng chịu ảnh hưởng thiên tai & cứu tế'
    };
  } else {
    analysis = {
      title: `Biến cố Can thiệp tại ${regionName} (${formatYear(targetYear)})`,
      reality: 'Mọi thay đổi chính sách đều vấp phải giới hạn về nhân lực hành chính, chi phí hậu cần và sức ì của cơ cấu địa phương trong 2–3 năm đầu.',
      shortTerm: `Khu vực ${regionName} ghi nhận sự dịch chuyển rõ rệt về nguồn lực và chú ý của triều đình trung ương.`,
      longTerm: 'Tạo ra tiền lệ cải cách cục bộ, làm phân hóa tốc độ phát triển giữa vùng thí điểm với các địa phương lân cận.',
      deltas: { economy: +4, stability: -3, logistics: +6 },
      impactText: 'Kinh tế +4 • Hậu cần +6 • Ma sát chuyển đổi -3',
      illustration: 'mapScroll',
      caption: `Bản đồ ghi nhận biến chuyển mới tại ${regionName}`
    };
  }

  return { coords, regionName, scenarioType, analysis };
}

export function runIntervention() {
  store.emit('timeline:stopPlay');
  const inputEl = document.getElementById('intervention-input');
  const rawText = inputEl?.value.trim();
  const br = getActiveBranch();
  if (!rawText || !br) return;

  br.chatHistory.push({
    role: 'user',
    title: 'Biến cố can thiệp của bạn',
    content: rawText,
    isHtml: false
  });
  inputEl.value = '';

  const yearMatch = rawText.match(/\b(-?\d{3,4})\b/);
  const parsedYear = yearMatch ? parseInt(yearMatch[1], 10) : (br.currentYear + 2);
  const targetYear = Math.min(br.timelineRange.max, Math.max(br.timelineRange.min, parsedYear));

  const { coords, regionName, scenarioType, analysis } = evaluateLocalIntervention(rawText, targetYear);
  const eventId = generateId('alt');
  const newPatches = buildInterventionPatches(scenarioType, coords, regionName, targetYear, analysis, eventId);

  br.isCounterfactual = true;
  br.isAlt = true;
  updateBranchIndicatorUI();

  if (targetYear > br.currentYear) {
    br.currentYear = targetYear;
  }

  const htmlReply = `
    <ul>
      <li><strong>Kiểm định thực tế (Lực cản):</strong> ${analysis.reality}</li>
      <li><strong>Ngắn hạn:</strong> ${analysis.shortTerm}</li>
      <li><strong>Trung & Dài hạn:</strong> ${analysis.longTerm}</li>
    </ul>
    <div style="font-size:11.5px; color: var(--prussian); margin-top:6px;">
      ✓ Đã lưu vào nhánh "<strong>${escapeHtml(br.name)}</strong>", chấm mốc <strong>★ ${formatYear(targetYear)}</strong>,
      tạo <strong>${newPatches.length} bản vá bản đồ động</strong> và ghi vào <strong>Biên niên sử</strong>.
    </div>
  `;

  br.chatHistory.push({
    role: 'system',
    title: analysis.title,
    content: htmlReply,
    isHtml: true
  });

  br.altMapEffects.push({
    id: generateId('ef'),
    year: targetYear,
    title: analysis.title,
    shortTerm: analysis.shortTerm,
    coords,
    radius: 62000,
    deltas: analysis.deltas
  });

  if (!Array.isArray(br.mapPatches)) br.mapPatches = [];
  br.mapPatches.push(...newPatches);

  br.chronicleEvents.push({
    id: eventId,
    year: targetYear,
    region: regionName,
    category: 'Phản thực',
    title: analysis.title,
    coords,
    illustration: analysis.illustration,
    imageData: null,
    caption: analysis.caption,
    summary: `<strong>Biến cố khởi phát:</strong> "${escapeHtml(rawText)}"<br><br><strong>Phân tích khách quan:</strong> ${analysis.reality} ${analysis.longTerm}`,
    summaryIsHtml: true,
    impact: analysis.impactText,
    isAlt: true
  });

  renderChatHistory();
  store.emit('patches:changed');
  store.emit('chronicle:updated');
  store.emit('year:request', { year: br.currentYear, silent: true });
  store.emit('map:flyTo', { coords, zoom: 7, duration: 1.0 });
  document.getElementById('chronicle-badge')?.classList.add('show');
  store.emit('branch:save');
}

export function copyGeminiBridge() {
  const br = getActiveBranch();
  if (!br) return;
  const cfg = br.statsConfig || store.get('presets')?.statsConfig || FALLBACK_STATS_CFG;
  const phase = getPhaseForYear(br, br.currentYear);
  const draft = document.getElementById('intervention-input')?.value.trim() || '(Chưa nhập biến cố mới)';
  const customCount = (br.customLandmasses?.length || 0)
    + (br.customTerritories?.length || 0)
    + (br.customRoutes?.length || 0);
  const patchCount = (br.mapPatches || []).length;
  const branchCount = Math.max(1, (store.get('branchesMeta') || []).length);

  const payload = `[GÓI DỮ KIỆN MÔ PHỎNG — NĂM ${formatYear(br.currentYear)}]
- Nhánh hiện tại: ${br.name} (Tổng: ${branchCount} nhánh đang lưu)
- Phân kỳ giai đoạn hiện tại: ${phase ? `${phase.name} (${formatYearRange(phase.startYear, phase.endYear)})` : br.timelineRange.label}
- Lực cản vật chất giai đoạn: ${phase?.logistics || '(Chưa ghi nhận)'}
- Chỉ số nền tảng (${cfg.panelTitle}): ${cfg.labels.economy} ${br.worldStats.economy}/100 | ${cfg.labels.stability} ${br.worldStats.stability}/100 | ${cfg.labels.logistics} ${br.worldStats.logistics}/100
- Số mốc Keyframe: ${(br.statKeyframes || []).length} | Lớp tự tạo: ${customCount} | Bản vá động: ${patchCount}
- Biến cố muốn phân tích nhân quả khách quan: ${draft}
Yêu cầu: Phân tích theo lực cản vật chất (địa hình, hậu cần, thể chế), đưa ra diễn biến ngắn-trung-dài hạn, và xuất kèm 1 khối JSON "mapPatches" gồm các phần tử {kind: "zone"|"blockade"|"route"|"marker", name, yearStart, yearEnd, coords, color, reason} để dán trực tiếp vào ứng dụng.`;

  navigator.clipboard.writeText(payload).then(() => {
    toast('Đã sao chép gói dữ kiện kèm khuôn JSON mapPatches!');
  }).catch(() => {
    toast('Trình duyệt chặn tự sao chép. Hãy gõ trực tiếp biến cố sang Gemini.');
  });
}