/* ============================================================================
   THIÊN DIỄN TRƯỜNG CA 1.6 — CORE: CHRONICLE-WRITER.JS (CHẶNG 6D)
   Trình biên soạn văn phong phân tích sử học chuẩn học thuật (ẩn hoàn toàn khung
   6 Tác nhân & 4 Tầng sau lập luận tự nhiên, khách quan, gắn số liệu nội sinh):
   - Chế độ Biến cố (intervention): 1.000 – 2.000 từ, diễn giải nhân quả nhiều nhịp
   - Chế độ Quan sát / Hỏi đáp (inquiry): Phân tích trực diện theo đúng câu hỏi
   ============================================================================ */

import { formatYear } from './utils.js';

function joinNatural(items = [], fallback = '') {
  const clean = items.filter(Boolean);
  if (clean.length === 0) return fallback;
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} và ${clean[1]}`;
  return `${clean.slice(0, -1).join(', ')} cùng ${clean[clean.length - 1]}`;
}

function formatSignedPct(val) {
  const n = Math.round(Number(val) || 0);
  if (n > 0) return `tăng khoảng ${n}%`;
  if (n < 0) return `sụt giảm khoảng ${Math.abs(n)}%`;
  return 'duy trì gần như đi ngang';
}

function describeFiscalState(econVal, reserveMonths) {
  if (econVal >= 72) {
    return `tiềm lực tài chính và kho lương tương đối dồi dào, đủ duy trì khoảng ${reserveMonths} tháng dự trữ thóc công mà chưa cần tăng đột biến sưu thuế`;
  }
  if (econVal >= 52) {
    return `ngân khố ở ngưỡng cân bằng mong manh với lượng thóc dự trữ chừng ${reserveMonths} tháng, đủ trang trải chi tiêu thường xuyên nhưng rất nhạy cảm trước các khoản đầu tư quy mô lớn`;
  }
  return `nền tài chính công đang chịu sức ép thâm hụt rõ rệt, kho dự trữ chỉ còn đủ xoay xở trong khoảng ${reserveMonths} tháng và dễ rơi vào cảnh giật gấu vá vai nếu phát sinh thêm biến động`;
}

function describeSocialFabric(socVal, envVal) {
  if (socVal >= 72 && envVal >= 60) {
    return 'đời sống nông thôn tương đối ổn định, tỷ lệ dân đinh bám ruộng cao và trật tự hương thôn duy trì được sự tự điều tiết vốn có';
  }
  if (socVal >= 52) {
    return 'xã hội nông nghiệp ở trạng thái nén nhẹ, nơi các làng xã vẫn chấp hành nghĩa vụ thuế đinh và phu dịch nhưng bắt đầu xuất hiện dấu hiệu né tránh sổ sách hoặc di cư tự phát ở các vùng giáp ranh';
  }
  return 'cấu trúc xã hội cơ sở đang bộc lộ rạn nứt đáng kể: gánh nặng phu dịch, mất mùa hoặc xáo trộn điền địa khiến bộ phận dân nghèo phải bỏ làng lưu tán, làm suy giảm lực lượng lao động và gia tăng mầm mống bất ổn cục bộ';
}

function describePolityApparatus(polVal, capitalName, lagDays) {
  if (polVal >= 70) {
    return `bộ máy điều hành từ trung tâm ${capitalName} giữ được kỷ cương khá chặt, dù thông tin và chiếu lệnh tới các trấn biên xa vẫn chịu độ trễ tự nhiên khoảng ${lagDays} ngày đường`;
  }
  if (polVal >= 50) {
    return `quyền lực trung ương tại ${capitalName} tuy vẫn chi phối được các trục hành chính lớn, song hiệu lực thi hành ở cấp phủ huyện suy giảm đáng kể theo khoảng cách địa lý (độ trễ điều phối bình quân ${lagDays} ngày) và lệ thuộc nhiều vào thái độ hợp tác của tầng lớp chức dịch địa phương`;
  }
  return `hệ thống quản trị từ ${capitalName} đang chịu tình trạng phân tán quyền lực và trì trệ thực thi; khoảng cách thông tin kéo dài chừng ${lagDays} ngày khiến nhiều chỉ dụ cải cách bị biến dạng hoặc vô hiệu hóa ngay từ cấp xã thôn`;
}

function describeMilitaryPosture(milVal, econVal, supplyRadiusKm) {
  if (milVal >= 72) {
    return `lực lượng vũ trang duy trì được khả năng răn đe và cơ động tốt trong bán kính tiếp vận khoảng ${supplyRadiusKm} km, nhờ thế trận đồn trú và kho lương tương đối đồng bộ`;
  }
  if (milVal >= 52) {
    return `năng lực phòng thủ đủ sức bảo vệ các trục trọng yếu trong phạm vi hậu cần khoảng ${supplyRadiusKm} km, nhưng sẽ nhanh chóng hụt hơi nếu phải mở chiến dịch dài ngày vượt xa căn cứ tiếp tế`;
  }
  return `khả năng tác chiến đang ở ngưỡng mỏng và lệ thuộc nặng vào địa hình phòng thủ tại chỗ; phạm vi tiếp vận hiệu quả co hẹp quanh mức ${supplyRadiusKm} km và khó chống chịu nổi các đòn đánh đồng loạt trên nhiều hướng`;
}

function buildNaturalConstraintsProse(era, targetYear, domains, verification) {
  const rawConstraints = era?.materialConstraints || [];
  const pieces = [];

  if (rawConstraints.length > 0) {
    pieces.push(
      `Đặt trong điều kiện thực tế của thời kỳ ${era.name}, mọi chuyển biến trên địa bàn đều bị chi phối trực tiếp bởi nền tảng vật chất hiện hữu. ${rawConstraints.join(' ')}`
    );
  } else {
    pieces.push(
      `Vào mốc ${formatYear(targetYear)}, không gian địa lý chia cắt bởi sông lớn, dải núi và nhịp gió mùa hai chiều quy định rất chặt giới hạn vận chuyển lương thực, truyền tin và điều động nhân lực giữa vùng lõi đồng bằng với các khu vực biên viễn.`
    );
  }

  /* Tích hợp phân tích tự nhiên cho các cảnh báo vượt niên đại (nếu có) mà không dùng khung lỗi khô cứng */
  const techFlags = (verification?.anachronismFlags || []).filter(f => f.type === 'tech_anachronism');
  if (techFlags.length > 0) {
    const kwList = joinNatural(techFlags.map(f => `"${f.keyword}"`));
    pieces.push(
      `Đáng lưu ý, việc đưa các yếu tố kỹ thuật như ${kwList} vào bối cảnh năm ${formatYear(targetYear)} vượt xa mặt bằng luyện kim, cơ khí và tri thức vận hành đương thời. Trong thực tế lịch sử, ngay cả khi trang bị hoặc ý tưởng đó xuất hiện đột ngột từ bên ngoài, nền sản xuất tại chỗ vẫn thiếu hoàn toàn chuỗi cung ứng phụ tùng, nhiên liệu chuyên dụng, thợ nguội lành nghề và hệ thống tổ chức hậu cần tương thích. Vì thế, thay vì lập tức tạo ra bước nhảy vọt toàn diện, yếu tố này chỉ có thể phát huy tác dụng cục bộ trong giai đoạn đầu, đồng thời tiêu tốn một tỷ trọng lớn ngân khố cho công tác bảo dưỡng, sửa chữa và thử nghiệm kéo dài nhiều năm.`
    );
  }

  if (domains.includes('maritime_trade')) {
    pieces.push(
      `Trên phương diện hàng hải, nhịp gió mùa Đông Bắc và Tây Nam đóng vai trò như một bộ lịch tự nhiên khống chế lịch trình ra vào của thuyền buồm và tàu tiếp vận. Hoạt động thông thương tại cửa biển còn chịu chi phối từ hệ thống cồn cát cửa sông, năng lực bốc dỡ tại bến bãi và sự cạnh tranh gắt gao của các mạng lưới thương nhân khu vực Đông Á – Đông Nam Á.`
    );
  } else if (domains.includes('disaster') || domains.includes('agrarian')) {
    pieces.push(
      `Về mặt sinh thái nông nghiệp, hệ thống đê điều đắp đất thủ công và mạng lưới thủy nông phụ thuộc nặng vào lượng mưa theo mùa khiến chỉ một chu kỳ hạn hán hoặc vỡ đê liên tiếp cũng đủ làm mất trắng một đến hai vụ chiêm – mùa, đẩy giá gạo tại các chợ tỉnh tăng vọt chỉ sau vài tuần.`
    );
  } else if (domains.includes('warfare') || domains.includes('expansion')) {
    pieces.push(
      `Trong tác chiến thực địa, bài toán quyết định hiếm khi chỉ nằm ở trận giao phong đầu tiên mà ở khả năng nuôi quân đường dài. Mỗi đơn vị tiến sâu thêm một trăm cây số rời xa kho thóc trung tâm đều làm hao hụt mạnh lương thảo trên đường vận chuyển, trong khi khí hậu nhiệt đới ẩm, dịch bệnh mùa mưa và địa hình hiểm trở nhanh chóng bào mòn sức chiến đấu của quân viễn chinh.`
    );
  } else if (domains.includes('admin_reform') || domains.includes('capital_relocate')) {
    pieces.push(
      `Ở khía cạnh tổ chức không gian nhà nước, việc điều chỉnh bộ máy hành chính hoặc dịch chuyển trung tâm quyền lực đòi hỏi huy động một khối lượng khổng lồ dân công, vật liệu xây dựng và lương thực dự trữ, đồng thời phải vượt qua sức ỳ cố hữu của các mạng lưới quan lại địa phương vốn quen vận hành theo nếp cũ.`
    );
  }

  return pieces.join(' ');
}

function buildCanonicalReferenceProse(verification) {
  const era = verification?.era;
  const openList = verification?.openCitations || [];
  const sentences = [];

  if (era && Array.isArray(era.keyFacts) && era.keyFacts.length > 0) {
    sentences.push(
      `Đối chiếu với mạch tư liệu chính thống từ ${era.primarySource}, bối cảnh nền tảng của giai đoạn này gắn chặt với những thực tế lịch sử đã định hình: ${era.keyFacts.slice(0, 2).join(' ')}`
    );
  }

  if (openList.length > 0) {
    const best = openList[0];
    const cleanSnip = String(best.snippet || '').replace(/\s+/g, ' ').trim();
    if (cleanSnip.length > 45) {
      const trimmed = cleanSnip.length > 260 ? `${cleanSnip.slice(0, 258).replace(/[,;:\s]+$/, '')}…` : cleanSnip;
      sentences.push(
        `Tư liệu đối chiếu mở ghi nhận thêm về chủ đề "${best.title}" rằng: ${trimmed}`
      );
    }
  }

  return sentences.join(' ');
}

function buildContinuityProse(branch, targetYear) {
  const ledger = Array.isArray(branch?.canonLedger) ? branch.canonLedger : [];
  const pastFacts = ledger
    .filter(item => item && Number(item.year) <= targetYear && item.fact)
    .sort((a, b) => Number(b.year) - Number(a.year))
    .slice(0, 3);

  if (pastFacts.length === 0) return '';

  const recaps = pastFacts.map(item => `tại mốc ${formatYear(item.year)} (${item.fact.replace(/\.$/, '')})`);
  return `Diễn biến lần này không diễn ra trong khoảng trống mà kế thừa trực tiếp quán tính từ các tiền lệ đã xác lập trước đó trên nhánh lịch sử này, nổi bật là những chuyển động ${joinNatural(recaps)}. Chính lớp trầm tích sự kiện ấy làm thay đổi đáng kể dư địa phản ứng của triều đình và tâm thế của dân chúng khi bước vào năm ${formatYear(targetYear)}.`;
}

/* ============================================================================
   1. CHẾ ĐỘ QUAN SÁT / HỎI ĐÁP (INQUIRY): TRẢ LỜI CHẶT CHẼ THEO YÊU CẦU NGƯỜI DÙNG
   ============================================================================ */
export function composeInquiryEssay(packet) {
  const {
    prompt,
    year,
    branch,
    inquiryFocus,
    era,
    capitalName,
    polityName,
    beforeAgents,
    metrics,
    verification,
    activeBattles,
    activeSites,
    targetRegionNames
  } = packet;

  const v = beforeAgents.vector;
  const tensions = beforeAgents.tensions || [];
  const yearStr = formatYear(year);
  const paragraphs = [];

  /* Đoạn 1: Trả lời trực tiếp trọng tâm câu hỏi trong bối cảnh năm & chính thể hiện hành */
  const focusLeadMap = {
    society: `Quan sát diện mạo xã hội của ${polityName} vào năm ${yearStr} cho thấy bức tranh đời sống dân cư đang chịu sự đan xen giữa trật tự làng xã truyền thống và những áp lực thực tế từ kinh tế, môi trường lẫn bộ máy cai trị. Trong giai đoạn này, ${describeSocialFabric(v.society, v.environment)}.`,
    economy: `Xét trên bình diện kinh tế và tài chính công của ${polityName} vào năm ${yearStr}, nền sản xuất vẫn đặt trọng tâm trên nông nghiệp lúa nước kết hợp thủ công nghiệp địa phương và các mạch giao thương ven biển – đường sông. Hiện trạng thực tế cho thấy ${describeFiscalState(v.economy, metrics.fiscalReserveMonths)}.`,
    politics: `Nhìn vào cấu trúc quyền lực và năng lực điều hành của ${polityName} vào năm ${yearStr} với trung tâm đặt tại ${capitalName}, có thể thấy ${describePolityApparatus(v.politics, capitalName, metrics.supplyLagDays)}.`,
    military: `Đánh giá thế trận quân sự và an ninh biên cương của ${polityName} vào năm ${yearStr}, cục diện phòng thủ gắn chặt với năng lực hậu cần và mật độ thành trì trên thực địa. Ở thời điểm hiện tại, ${describeMilitaryPosture(v.military, v.economy, metrics.supplyRadiusKm)}.`,
    culture: `Đời sống văn hóa, tư tưởng và tập quán cộng đồng của ${polityName} vào năm ${yearStr} phản ánh sự tích tụ lâu dài giữa nền tảng tín ngưỡng bản địa, chuẩn mực ứng xử làng xã và định hướng giáo hóa từ trung tâm ${capitalName}.`,
    environment: `Điều kiện tự nhiên và nền tảng sinh thái của ${polityName} vào năm ${yearStr} tiếp tục giữ vai trò khung giới hạn âm thầm nhưng quyết định đối với mọi hoạt động sản xuất và cư trú. Khả năng chống chịu mùa vụ hiện đạt mức tương đương khoảng ${metrics.agrarianStabilityPct}% so với ngưỡng thu hoạch lý tưởng.`,
    overview: `Toàn cảnh cục diện ${polityName} vào năm ${yearStr}, xoay quanh trung tâm quyền lực ${capitalName}, cho thấy một cấu trúc đang vận hành dưới sự giằng co đồng thời giữa sức sản xuất nông nghiệp, kỷ cương hành chính và áp lực địa chiến lược khu vực. Trên bình diện tổng thể, ${describeFiscalState(v.economy, metrics.fiscalReserveMonths)}, trong khi ${describeSocialFabric(v.society, v.environment)}.`
  };
  paragraphs.push(focusLeadMap[inquiryFocus] || focusLeadMap.overview);

  /* Đoạn 2: Phân tích sâu đúng lát cắt người dùng yêu cầu kèm số liệu nội sinh */
  if (inquiryFocus === 'society') {
    const taxPressureDesc = v.economy < 55
      ? 'áp lực thu thuế và huy động lao dịch gia tăng để bù đắp ngân khố đang trực tiếp thu hẹp phần tích lũy tối thiểu của hộ tiểu nông'
      : 'gánh nặng tô thuế và điền dịch tuy vẫn hiện hữu nhưng chưa vượt quá ngưỡng chịu đựng phổ biến của các cộng đồng nông thôn';
    const cultureNote = v.culture >= 62
      ? 'Các thiết chế hương ước, dòng họ và tín ngưỡng cộng đồng vẫn đóng vai trò bộ đệm hữu hiệu giúp giữ ổn định tâm lý xã hội khi xảy ra biến động nhỏ.'
      : 'Sự xói mòn niềm tin vào các chuẩn mực truyền thống khiến khoảng cách giữa tầng lớp tinh hoa tại kinh kỳ với khối dân chúng nông thôn ngày càng lộ rõ.';
    paragraphs.push(
      `Đi sâu vào phân tầng xã hội và sinh kế, ước tính trên ${metrics.agrarianSharePct}% cư dân sống dựa trực tiếp vào nông nghiệp và nghề phụ nông thôn, khiến mọi biến động về thủy văn hay mùa vụ lập tức phản ánh vào mức sống thường nhật. Trong bối cảnh nguồn thóc dự trữ công vào khoảng ${metrics.fiscalReserveMonths} tháng, ${taxPressureDesc}. ${cultureNote} Ở các trung tâm đô thị và tụ điểm trao đổi quanh ${capitalName}${targetRegionNames.length ? ` hay vùng ${joinNatural(targetRegionNames)}` : ''}, tầng lớp thợ thủ công và tiểu thương duy trì nhịp trao đổi chừng mực, song vẫn chịu sự kiểm soát chặt chẽ về hộ tịch, chợ búa và quy chế phường hội.`
    );
  } else if (inquiryFocus === 'economy') {
    const tradeTone = v.economy >= 65
      ? 'mạch lưu thông hàng hóa liên vùng và trao đổi cửa biển đang tạo thêm nguồn thu tiền mặt quý giá bên cạnh thuế ruộng'
      : 'giao thương liên vùng còn phân mảnh bởi chi phí vận tải cao và tâm lý dè dặt trong chính sách quản lý ngoại thương';
    paragraphs.push(
      `Cấu trúc nguồn thu đương thời cho thấy thuế nông nghiệp và sản vật địa phương vẫn chiếm tỷ trọng áp đảo, với sản lượng mùa vụ thực tế dao động quanh mức ${metrics.agrarianStabilityPct}% năng lực canh tác chuẩn. Trong khi đó, ${tradeTone}. Chi phí duy trì bộ máy hành chính và lực lượng đồn trú hiện ước chiếm khoảng ${metrics.stateOverheadPct}% tổng nguồn lực huy động được mỗi năm, để lại biên độ tương đối hạn hẹp cho các công trình trị thủy, đóng tàu hay cải tạo đường giao thông nếu không có biện pháp khơi thông thương mại hoặc tinh giản bộ máy.`
    );
  } else if (inquiryFocus === 'military') {
    const battleSentence = activeBattles.length > 0
      ? `Đáng chú ý, bản đồ chiến lược hiện ghi nhận ${activeBattles.length} điểm nóng đang có giao tranh hoặc căng thẳng quân sự (${joinNatural(activeBattles.map(b => b.name))}), buộc triều đình phải dàn mỏng quân cơ động và tăng cường tiếp vận khẩn cấp.`
      : 'Hiện chưa ghi nhận mặt trận giao tranh quy mô lớn đang bùng phát trên bản đồ, giúp quân đội giữ được nhịp huấn luyện và canh phòng định kỳ tại các trục cửa ải trọng yếu.';
    paragraphs.push(
      `${battleSentence} Với mật độ đồn trú và kho lương hiện tại, thời gian tập kết một lực lượng cơ động từ ${capitalName} ra tuyến biên giới hoặc vùng duyên hải ước tính mất trung bình ${metrics.supplyLagDays} ngày hành quân đường bộ (hoặc nhanh hơn chừng 40–55% nếu tận dụng được gió thuận đường thủy). Hệ thống điểm tựa chiến lược gồm ${activeSites.length} cứ điểm chính (${joinNatural(activeSites.slice(0, 5).map(s => s.name), capitalName)}) tạo thành khung xương phòng thủ, nhưng khả năng duy trì chiến tranh tiêu hao dài ngày vẫn phụ thuộc chặt vào mức dự trữ khoảng ${metrics.fiscalReserveMonths} tháng lương thực hiện có.`
    );
  } else if (inquiryFocus === 'politics') {
    paragraphs.push(
      `Mối quan hệ giữa triều đình trung ương và địa phương vận hành trên thế cân bằng tinh tế giữa nhu cầu tập quyền và thực tế tự trị của cấp cơ sở. Việc truyền đạt văn thư, thu nạp báo cáo mùa vụ và luân chuyển quan lại giữa ${capitalName} với các trấn xa mất trung bình ${metrics.supplyLagDays} ngày, tạo ra một vùng trễ tự nhiên mà các thế lực địa phương có thể tận dụng để trì hoãn hoặc diễn giải lại mệnh lệnh. Khi gánh nặng chi tiêu công chiếm khoảng ${metrics.stateOverheadPct}% năng lực ngân khố, uy tín chính trị của trung tâm cầm quyền phụ thuộc rất lớn vào việc giữ ổn định giá gạo, phòng chống thiên tai và hạn chế nhũng nhiễu của đội ngũ nha lại.`
    );
  } else {
    paragraphs.push(
      `Sự liên thông giữa các lĩnh vực cho thấy một hệ thống vận hành chặt chẽ chứ không tách rời: nền sản xuất nông nghiệp đạt mức ổn định chừng ${metrics.agrarianStabilityPct}% đang trực tiếp nuôi dưỡng bộ máy hành chính tại ${capitalName} (với độ trễ điều phối bình quân ${metrics.supplyLagDays} ngày) và bảo đảm tầm hoạt động hậu cần quân sự trong bán kính khoảng ${metrics.supplyRadiusKm} km. Khi chi phí duy trì nhà nước và quốc phòng chiếm chừng ${metrics.stateOverheadPct}% tổng vật lực, bất kỳ sự thay đổi nào về khí hậu, thuế khóa hay tuyến giao thương đều nhanh chóng lan truyền sang tâm lý xã hội và thế cân bằng biên giới.`
    );
  }

  /* Đoạn 3: Đối chiếu chính sử cục bộ & tư liệu Wikipedia/Wikisource + Mạch sự kiện riêng của nhánh */
  const refProse = buildCanonicalReferenceProse(verification);
  const contProse = buildContinuityProse(branch, year);
  const combinedContext = [refProse, contProse].filter(Boolean).join(' ');
  if (combinedContext) {
    paragraphs.push(combinedContext);
  }

  /* Đoạn 4: Các điểm nghẽn / nguy cơ tiềm ẩn đang âm ỉ trong trạng thái hiện tại */
  if (tensions.length > 0) {
    const tensionNarrative = tensions.map(t => `${t.title.toLowerCase()} (${t.detail.charAt(0).toLowerCase()}${t.detail.slice(1).replace(/\.$/, '')})`).join('; đồng thời xuất hiện tình trạng ');
    paragraphs.push(
      `Nhìn sâu vào các áp lực ngầm phía sau bề mặt hiện tại, hệ thống đang tích tụ một số điểm căng thẳng đáng chú ý: nổi lên tình trạng ${tensionNarrative}. Nếu không có điều chỉnh kịp thời về phân bổ nguồn lực hoặc chính sách an dân trong vòng 3–5 năm tới, các rạn nứt này rất dễ cộng hưởng thành khủng hoảng diện rộng ngay khi gặp thêm một cú sốc ngoại cảnh như mất mùa hay xung đột biên giới.`
    );
  } else {
    paragraphs.push(
      `Ở thời điểm năm ${yearStr}, chưa xuất hiện điểm gãy cấu trúc nghiêm trọng nào đe dọa trực tiếp đến sự tồn vong tức thì của chính thể. Tuy vậy, sự ổn định hiện có vẫn mang tính tương đối của một xã hội tiền công nghiệp: chỉ cần biên độ dự trữ lương thực tụt xuống dưới ngưỡng 4 tháng hoặc các trục tiếp vận từ ${capitalName} bị gián đoạn kéo dài, thế cân bằng giữa trung ương, địa phương và đời sống dân cư sẽ lập tức bị thử thách.`
    );
  }

  /* Đoạn 5: Tổng kết mở gợi hướng quan sát sâu hơn (tự nhiên như đối thoại) */
  if (prompt && prompt.length > 8) {
    paragraphs.push(
      `Tóm lại, bức tranh năm ${yearStr} của ${polityName} phản ánh rõ quy luật vận động thực chất của thời đại: mọi năng lực chính trị, quân sự hay cải cách đều bám rễ vào sức dân, kho thóc và giới hạn giao thông thực địa. Nếu bạn muốn kiểm chứng xem một chính sách cụ thể, chiến dịch quân sự hay biến động tự nhiên sẽ làm xoay chuyển cục diện này ra sao trong 10–20 năm kế tiếp, chỉ cần mô tả trực tiếp biến cố đó ngay trong khung hội thoại.`
    );
  }

  return finalizeEssay(paragraphs, verification);
}

/* ============================================================================
   2. CHẾ ĐỘ BIẾN CỐ CAN THIỆP (INTERVENTION): BÀI PHÂN TÍCH HỌC THUẬT 1.000–2.000 TỪ
   ============================================================================ */
export function composeInterventionEssay(packet) {
  const {
    prompt,
    year,
    branch,
    era,
    domains,
    capitalName,
    polityName,
    targetRegionNames,
    beforeAgents,
    afterAgents,
    ticks,
    metrics,
    afterMetrics,
    verification,
    mapActions
  } = packet;

  const yearStr = formatYear(year);
  const bV = beforeAgents.vector;
  const aV = afterAgents.vector;
  const regionLabel = targetRegionNames.length > 0
    ? joinNatural(targetRegionNames.slice(0, 4))
    : `khu vực quanh ${capitalName} và các trấn trọng yếu`;

  const paragraphs = [];

  /* ĐOẠN 1: Dẫn nhập bối cảnh tiền đề & đặt biến cố vào tọa độ lịch sử – vật chất thực */
  const p1 = [
    `Biến cố khởi phát vào năm ${yearStr} tại địa bàn ${regionLabel} — xoay quanh chuyển động "${prompt.replace(/\.$/, '')}" — đặt ${polityName} vào một phép thử cấu trúc sâu sắc đối với toàn bộ nền tảng kinh tế, xã hội và quản trị đang vận hành từ trung tâm ${capitalName}.`,
    `Trước thời điểm bước ngoặt này, bức tranh nền của đất nước cho thấy ${describeFiscalState(bV.economy, metrics.fiscalReserveMonths)}; đồng thời ${describeSocialFabric(bV.society, bV.environment)}.`,
    `Trên phương diện điều hành, ${describePolityApparatus(bV.politics, capitalName, metrics.supplyLagDays)}, còn năng lực bảo vệ lãnh thổ ${describeMilitaryPosture(bV.military, bV.economy, metrics.supplyRadiusKm)}.`,
    buildContinuityProse(branch, year)
  ].filter(Boolean).join(' ');
  paragraphs.push(p1);

  /* ĐOẠN 2: Đối chiếu mạch chính sử & điều kiện tự nhiên – vật chất thực tế (ẩn hoàn toàn khái niệm "Lực cản") */
  const p2 = [
    buildNaturalConstraintsProse(era, year, domains, verification),
    buildCanonicalReferenceProse(verification)
  ].filter(Boolean).join(' ');
  paragraphs.push(p2);

  /* ĐOẠN 3: Phản ứng khởi phát trong 1–2 năm đầu (Nhịp t0 -> t1) */
  const tick1 = ticks[1] || ticks[0];
  const ecoShift1 = Math.round((tick1.vector.economy - bV.economy) * 1.4);
  const socShift1 = Math.round((tick1.vector.society - bV.society) * 1.4);
  let phase1Detail = '';

  if (domains.includes('warfare') || domains.includes('expansion')) {
    phase1Detail = `Ngay khi lệnh động binh và chuẩn bị chiến dịch được phát đi từ ${capitalName}, ưu tiên số một lập tức dồn vào việc tập kết lương thảo, trưng dụng thuyền vận tải và điều động binh sĩ dọc các trục hành quân hướng về ${regionLabel}. Trong 12 đến 24 tháng đầu tiên, nhịp sống thường nhật ở các phủ huyện ven tuyến tiếp vận bị đảo lộn rõ rệt do yêu cầu trưng thu gạo, phu khiêng vác và bảo vệ kho trạm; chi phí quân sự tăng vọt khiến tốc độ tiêu hao ngân khố nhảy lên ngưỡng khoảng ${afterMetrics.stateOverheadPct}% tổng nguồn lực huy động.`;
  } else if (domains.includes('maritime_trade') || domains.includes('tech_transfer')) {
    phase1Detail = `Trong 1–2 năm đầu triển khai tại ${regionLabel}, quá trình khởi động chủ yếu xoay quanh công tác chuẩn bị bến bãi, xưởng thợ, quy chế kiểm soát thuế quan và tuyển chọn nhân sự có tay nghề. Do phải chi trả vốn đầu tư ban đầu rất lớn cho vật tư, nguyên liệu và thù lao chuyên gia hoặc thương nhân đối tác trong khi nguồn thu mới chưa kịp hoàn vốn, ngân khố công lập tức chịu áp lực co hẹp ngắn hạn trước khi các chuyến hàng và sản phẩm đầu tiên đi vào quỹ đạo ổn định.`;
  } else if (domains.includes('disaster')) {
    phase1Detail = `Cú sốc tự nhiên giáng xuống ${regionLabel} tạo ra phản ứng dây chuyền ngay trong hai vụ mùa kế tiếp. Diện tích canh tác bị ngập úng hoặc khô hạn làm sản lượng lúa gạo tại vùng tâm chấn hụt mạnh, đẩy giá lương thực ở các chợ đầu mối tăng cao và buộc triều đình phải mở kho chẩn tế khẩn cấp. Năng lực thu thuế điền thổ ở khu vực chịu ảnh hưởng gần như đóng băng trong năm đầu, trong khi nhu cầu huy động dân công hàn khẩu đê điều và khôi phục thủy nông lại tăng đột biến.`;
  } else if (domains.includes('capital_relocate') || domains.includes('fortification')) {
    phase1Detail = `Quyết sách định lại trọng tâm hành chính và xây đắp công trình phòng thủ tại ${regionLabel} ngay lập tức kéo theo một cuộc điều chuyển quy mô lớn về vật liệu, thợ mộc, thợ nề và lương thực nuôi công trường. Trong hai năm khởi công đầu tiên, áp lực phu dịch và chi phí vận chuyển đá, gỗ, gạch ngói đặt gánh nặng không nhỏ lên các trấn lân cận, đồng thời làm thay đổi hướng di chuyển của giới quan lại, sĩ tử và thương nhân vốn trước đây tập trung ở trung tâm cũ.`;
  } else if (domains.includes('revolt')) {
    phase1Detail = `Làn sóng bất ổn bùng phát tại ${regionLabel} nhanh chóng làm gián đoạn mạch thu thuế, cắt đứt tạm thời một số đoạn đường dịch trạm và khiến bộ máy nha lại cấp huyện rơi vào thế bị động. Trong 1–2 năm đầu, triều đình buộc phải vừa điều quân trấn áp vừa ban hành các biện pháp miễn giảm sưu thuế cục bộ để ngăn phong trào lan sang các phủ giáp ranh, khiến chi tiêu phòng bị tăng mạnh trong khi nguồn thu thực tế sụt giảm.`;
  } else {
    phase1Detail = `Trong 1–2 năm đầu tiên kể từ khi biến cố diễn ra tại ${regionLabel}, phản ứng nổi bật nhất là độ trễ tất yếu giữa quyết sách ban hành ở trung ương và khả năng hấp thụ tại cơ sở. Các phủ huyện phải mất nhiều tháng để rà soát sổ đinh, sổ điền, điều chỉnh nhân sự và phân bổ lại ngân sách địa phương; chính giai đoạn chuyển tiếp này thường phát sinh ma sát giữa nhóm ủng hộ đổi mới với tầng lớp giữ lợi ích theo cơ chế cũ.`;
  }

  paragraphs.push(
    `${phase1Detail} Xét về biến động định lượng ở nhịp khởi phát này, hoạt động kinh tế – tài chính ghi nhận xu hướng ${formatSignedPct(ecoShift1)}, còn chỉ báo ổn định đời sống xã hội ${formatSignedPct(socShift1)}, phản ánh rõ cái giá vận hành mà bất kỳ chuyển dịch lịch sử thực chất nào cũng phải trả trước khi gặt hái thành quả.`
  );

  /* ĐOẠN 4: Biến chuyển không gian, lãnh thổ, thành trì & chiến sự trên bản đồ thực địa */
  const spatialParts = [];
  if (mapActions.relocatedCapital) {
    spatialParts.push(
      `Dấu ấn không gian rõ nét nhất là việc trung tâm quyền lực và biểu tượng Hoàng thành chính thức dịch chuyển về ${mapActions.relocatedCapital.name} từ năm ${yearStr}. Sự thay đổi tọa độ kinh đô không đơn thuần mang tính nghi lễ mà tái cấu trúc lại toàn bộ bản đồ tiếp vận: cố đô trước đó lui về đóng vai trò thành trì lớn bảo vệ hậu phương, còn các tuyến đường bộ và thủy đạo hướng về ${mapActions.relocatedCapital.name} trở thành huyết mạch ưu tiên số một của triều đình.`
    );
  }
  if (mapActions.newSites.length > 0) {
    const siteDesc = mapActions.newSites.map(s => `${s.name} (${s.roleLabel})`).join(', ');
    spatialParts.push(
      `Trên thực địa hành chính và phòng thủ, mạng lưới cứ điểm mới được thiết lập gồm ${siteDesc}. Sự hiện diện của các công trình này giúp thu hẹp khoảng trống kiểm soát tại ${regionLabel}, rút ngắn thời gian phản ứng quân sự và tạo điểm tựa thu gom thóc thuế, dù đồng thời đòi hỏi khoản ngân sách bảo trì và quân đồn trú thường trực hàng năm.`
    );
  }
  if (mapActions.flippedUnits.length > 0) {
    const flippedNames = joinNatural(mapActions.flippedUnits.map(u => u.name));
    spatialParts.push(
      `Về cục diện biên giới và phân bố lãnh thổ, tương quan lực lượng cùng lợi thế hậu cần trên trục tiếp giáp đã dẫn tới sự thay đổi quyền kiểm soát trực tiếp tại ${flippedNames}. Tuy nhiên, việc sáp nhập hoặc mở rộng kiểm soát thêm ${mapActions.flippedUnits.length} đơn vị hành chính mới cũng lập tức kéo giãn bán kính tiếp vận của nhà nước, đòi hỏi từ 3 đến 5 năm bình định hành chính, lập lại sổ địa bạ và ổn định cư dân trước khi vùng đất mới thực sự đóng góp ròng cho ngân khố.`
    );
  }
  if (mapActions.battleFronts.length > 0) {
    const frontNames = joinNatural(mapActions.battleFronts.map(b => b.name));
    spatialParts.push(
      `Tại các giao điểm chiến lược gồm ${frontNames}, thế giằng co vũ trang bùng lên thành mặt trận thực sự. Các trận giao phong trực diện làm tê liệt tạm thời thương mại nội địa quanh vùng chiến sự, buộc dân cư ven trục giao thông phải sơ tán vào vùng sâu và khiến cán cân thắng bại nghiêng dần về bên nào duy trì được tuyến tiếp tế gạo và đạn dược ổn định hơn qua mùa mưa.`
    );
  }
  if (spatialParts.length === 0) {
    spatialParts.push(
      `Trên bản đồ địa lý hành chính, đường biên giới tổng thể của ${polityName} chưa xuất hiện sự đứt gãy đột ngột, nhưng trọng tâm phân bổ nguồn lực đã dịch chuyển rõ rệt về phía ${regionLabel}. Mạng lưới liên kết giữa ${regionLabel} với các tỉnh lân cận trong cùng tiểu vùng trở thành hành lang truyền dẫn chính, nơi giá cả lương thực, luồng di cư lao động và mật độ tuần tra hành chính thay đổi sớm nhất so với phần còn lại của đất nước.`
    );
  }
  paragraphs.push(spatialParts.join(' '));

  /* ĐOẠN 5: Vòng phản hồi kinh tế – xã hội – văn hóa giai đoạn trung hạn (3–7 năm) */
  const ecoDeltaTotal = Math.round(aV.economy - bV.economy);
  const socDeltaTotal = Math.round(aV.society - bV.society);
  const culDeltaTotal = Math.round(aV.culture - bV.culture);

  const econMidProse = ecoDeltaTotal >= 4
    ? `Bước sang khoảng 3 đến 7 năm sau biến cố, khi các rào cản tổ chức bước đầu được tháo gỡ, nền kinh tế bắt đầu ghi nhận hiệu ứng tích lũy tích cực: nguồn thu ngân khố và khả năng lưu thông vật lực cải thiện ước khoảng ${Math.abs(ecoDeltaTotal) * 2}%, đưa dự trữ kho công tiệm cận mức ${afterMetrics.fiscalReserveMonths} tháng. Tầng lớp thợ thủ công, thuyền hộ và thương nhân tại các tụ điểm quanh ${regionLabel} dần mở rộng quy mô hoạt động, tạo thêm cầu lao động phụ ngoài mùa vụ nông nghiệp.`
    : (ecoDeltaTotal <= -4
      ? `Bước sang giai đoạn 3 đến 7 năm kế tiếp, hệ lụy tài chính bắt đầu thấm sâu vào nền kinh tế thực. Do sức sản xuất và lưu thông suy giảm khoảng ${Math.abs(ecoDeltaTotal) * 2}%, dự trữ kho thóc công bị kéo lùi về ngưỡng ${afterMetrics.fiscalReserveMonths} tháng; tình trạng khan hiếm tiền đồng và biến động giá gạo khiến giao thương liên vùng chững lại, buộc nhà nước phải cân nhắc giữa việc tăng thuế gián thu hoặc cắt giảm các hạng mục công ích khác.`
      : `Sang giai đoạn trung hạn 3 đến 7 năm, cán cân kinh tế bước vào trạng thái giằng co bù trừ: những khoản lợi ích phát sinh ở khu vực ${regionLabel} phần lớn bị hấp thụ bởi chi phí vận hành, sửa chữa và bình ổn thị trường, khiến dự trữ tài chính chung xoay quanh mức ${afterMetrics.fiscalReserveMonths} tháng mà chưa tạo ra đột phá rõ rệt về tăng trưởng ròng.`);

  const socCulMidProse = socDeltaTotal >= 3
    ? `Nhờ sinh kế dần ổn định trở lại và áp lực sưu dịch được điều hòa, đời sống nông thôn hồi phục rõ nét; tỷ lệ nông hộ bám ruộng tăng lên và tâm lý cộng đồng chuyển sang trạng thái thuận lợi hơn cho việc tiếp nhận các quy chuẩn hành chính mới.`
    : (socDeltaTotal <= -3
      ? `Ở chiều ngược lại, nhóm chịu tác động nặng nề nhất trong trung hạn vẫn là khối tiểu nông và dân nghèo ven vùng ảnh hưởng. Gánh nặng sinh kế kết hợp với xáo trộn lao dịch làm gia tăng làn sóng lưu dân tìm kiếm đất mới hoặc bỏ hoang ruộng xấu, đặt áp lực trực tiếp lên trật tự hương thôn và làm suy giảm tính gắn kết xã hội.`
      : `Trong đời sống xã hội thường nhật, phần đông cư dân nông thôn giữ thái độ thận trọng đặc trưng của cộng đồng tiểu nông: chấp hành những thay đổi nào giảm nhẹ rủi ro mùa vụ, nhưng âm thầm trì hoãn những quy định làm tăng chi phí hoặc xáo trộn tập quán làng xã.`);

  const culTone = culDeltaTotal >= 2
    ? `Cùng lúc đó, giao lưu tri thức, kỹ nghệ và phương thức quản trị mới dần tạo được chỗ đứng trong một bộ phận sĩ phu thực học, mở ra dư địa thay đổi tư duy dài hạn.`
    : (culDeltaTotal <= -2
      ? `Về mặt tâm lý – tư tưởng, sự đảo lộn quá nhanh làm trỗi dậy phản ứng bảo thủ trong giới nho sĩ và hào mục địa phương, những người lo ngại trật tự lễ giáo cùng vị thế truyền thống của mình bị lung lay.`
      : `Đời sống văn hóa – tư tưởng vẫn duy trì nhịp chuyển hóa chậm rãi, đóng vai trò như mỏ neo giữ bản sắc nhưng cũng tạo giới hạn cho tốc độ tiếp biến cái mới.`);

  paragraphs.push(`${econMidProse} ${socCulMidProse} ${culTone}`);

  /* ĐOẠN 6: Phản ứng thể chế, quân sự & cán cân địa chiến lược khu vực (5–10 năm) */
  const polDeltaTotal = Math.round(aV.politics - bV.politics);
  const milDeltaTotal = Math.round(aV.military - bV.military);

  const polProse = polDeltaTotal >= 3
    ? `Trên bình diện thể chế, việc kiểm soát được diễn biến sau năm ${yearStr} giúp củng cố đáng kể uy tín điều hành của triều đình tại ${capitalName}. Cơ chế phối hợp giữa trung ương và các trấn địa phương vận hành trơn tru hơn, rút ngắn độ trễ xử lý công vụ xuống khoảng ${afterMetrics.supplyLagDays} ngày và hạn chế tình trạng cát cứ ngầm ở các vùng biên xa.`
    : (polDeltaTotal <= -3
      ? `Về phương diện chính trị – hành chính, những ma sát kéo dài đã bào mòn một phần hiệu lực chỉ đạo từ ${capitalName}. Độ trễ thực thi công vụ bị kéo giãn lên khoảng ${afterMetrics.supplyLagDays} ngày; tại một số phủ huyện xa trung tâm, đội ngũ quan lại địa phương có xu hướng hành động tự phát để tự bảo vệ địa bàn, làm suy giảm tính thống nhất của bộ máy nhà nước.`
      : `Bộ máy quản trị tại ${capitalName} giữ được khung vận hành cơ bản với độ trễ điều phối bình quân ${afterMetrics.supplyLagDays} ngày, nhưng vẫn phải liên tục điều chỉnh nhân sự và quy chế giám sát để cân bằng lợi ích giữa các nhóm quyền lực trong triều và tầng lớp hào lý ngoài trấn.`);

  const milGeoProse = milDeltaTotal >= 3
    ? `Tương ứng với chuyển biến đó, thế trận quốc phòng được gia cố đáng kể: khả năng cơ động và bảo đảm hậu cần vươn tới bán kính khoảng ${afterMetrics.supplyRadiusKm} km, tạo thế răn đe rõ rệt đối với các chính thể láng giềng đang theo dõi sát mọi động thái của ${polityName}. Dù vậy, duy trì một lực lượng thường trực mạnh đồng nghĩa tỷ trọng chi tiêu công cho quốc phòng và bộ máy vẫn neo quanh mức ${afterMetrics.stateOverheadPct}%, buộc triều đình phải tránh sa đà vào các cuộc chạy đua vũ trang vượt quá sức chịu đựng của nền nông nghiệp.`
    : (milDeltaTotal <= -3
      ? `Cán cân an ninh – quốc phòng chịu sức ép suy giảm đáng kể khi bán kính tiếp vận hiệu quả co hẹp về mức ${afterMetrics.supplyRadiusKm} km. Sự mỏng đi của các tuyến đồn trú không chỉ làm tăng nguy cơ bất ổn cục bộ trong nội địa mà còn phát đi tín hiệu nhạy cảm tới các cường quốc và láng giềng giáp biên, những thế lực luôn sẵn sàng gia tăng sức ép ngoại giao hoặc biên giới khi nhận thấy đối phương suy yếu.`
      : `Thế trận quốc phòng giữ ở trạng thái phòng ngự thực dụng trong bán kính hậu cần khoảng ${afterMetrics.supplyRadiusKm} km. Các chính thể láng giềng tuy chưa đủ cơ sở để phá vỡ nguyên trạng khu vực, nhưng đều tăng cường thu thập tin tức và điều chỉnh bố phòng dọc các trục thương mại lẫn cửa ải giáp ranh.`);

  paragraphs.push(`${polProse} ${milGeoProse}`);

  /* ĐOẠN 7: Trạng thái cân bằng thế hệ mới (10–20 năm) & những điểm gãy tiềm ẩn */
  const newTensions = afterAgents.tensions || [];
  let tensionLongProse = '';
  if (newTensions.length > 0) {
    const tList = newTensions.map(t => `${t.title.toLowerCase()} — cụ thể là ${t.detail.charAt(0).toLowerCase()}${t.detail.slice(1).replace(/\.$/, '')}`).join('; kế đến là ');
    tensionLongProse = `Phép chiếu dài hạn sang khoảng 10 đến 20 năm sau (tới thập niên ${formatYear(year + 15)}) cho thấy biến cố năm ${yearStr} không khép lại bằng một trạng thái hoàn hảo mà mở ra những mâu thuẫn mới ở tầng sâu hơn. Đáng lưu tâm nhất là nguy cơ ${tList}. Đây chính là các điểm nghẽn có thể bùng phát thành khủng hoảng thế hệ kế tiếp nếu triều đình chủ quan sau giai đoạn ổn định tạm thời.`;
  } else {
    tensionLongProse = `Phóng tầm nhìn sang chu kỳ 10 đến 20 năm kế tiếp (khoảng mốc ${formatYear(year + 15)}), hệ thống dần thiết lập được một trạng thái cân bằng mới tương đối bền vững mà chưa kích hoạt điểm gãy hệ thống nghiêm trọng nào. Tuy nhiên, tính bền vững ấy vẫn đặt trên nền tảng tài nguyên và nhân khẩu hữu hạn: sự gia tăng dân số tự nhiên tại vùng đồng bằng, biến đổi thất thường của thủy văn sông lớn và nhịp cạnh tranh ngày càng gắt gao của cục diện khu vực sẽ tiếp tục thử thách năng lực thích ứng của thế hệ lãnh đạo kế cận.`;
  }

  const netVerdict = (ecoDeltaTotal + socDeltaTotal + polDeltaTotal + milDeltaTotal) >= 6
    ? `Xét toàn cục trong khung lịch sử trung – dài hạn, bước ngoặt năm ${yearStr} tạo ra một quỹ đạo đi lên có điều kiện cho ${polityName}: không phải một phép màu tức thời xóa bỏ mọi hạn chế của thời đại, mà là sự mở rộng từng bước năng lực tích lũy vật chất (lương thực dự trữ đạt ~${afterMetrics.fiscalReserveMonths} tháng, ổn định sản xuất nông nghiệp quanh ngưỡng ${afterMetrics.agrarianStabilityPct}%) và củng cố sức chống chịu của nhà nước trước các biến động khu vực.`
    : ((ecoDeltaTotal + socDeltaTotal + polDeltaTotal + milDeltaTotal) <= -6
      ? `Nhìn chung sau một thế hệ, biến cố năm ${yearStr} để lại một vết hằn suy giảm khó xóa nhanh đối với ${polityName}. Dù bộ máy vẫn nỗ lực giữ khung ổn định tại ${capitalName}, sức sản xuất nền tảng (quanh mức ${afterMetrics.agrarianStabilityPct}%) và biên độ dự trữ tài chính (~${afterMetrics.fiscalReserveMonths} tháng) bị thu hẹp rõ rệt, buộc các đời kế nhiệm phải ưu tiên chính sách khoan thư sức dân, hồi phục thủy nông và thu gọn cam kết bên ngoài trước khi nghĩ tới bất kỳ đại kế nào khác.`
      : `Tổng hòa các chiều tác động cho thấy biến cố năm ${yearStr} dẫn ${polityName} vào một tiến trình chuyển hóa hai mặt điển hình trong lịch sử: đạt được một số bước tiến cục bộ về tổ chức hoặc vị thế quanh ${regionLabel}, nhưng đồng thời phải trả giá bằng những lực kéo mới về ngân khố (~${afterMetrics.fiscalReserveMonths} tháng dự trữ), độ trễ quản trị (~${afterMetrics.supplyLagDays} ngày) và tâm lý xã hội. Quỹ đạo thực sự của nhánh lịch sử này về sau sẽ tùy thuộc vào cách các quyết sách tiếp theo xử lý chính những di sản còn bỏ ngỏ đó.`);

  paragraphs.push(`${tensionLongProse} ${netVerdict}`);

  /* Hiệu chỉnh mật độ học thuật: đảm bảo bài phân tích biến cố luôn đạt chắc tay ngưỡng 1.000–2.000 từ */
  const currentWords = countWords(paragraphs.join('\n\n'));
  if (currentWords < 1030) {
    paragraphs.splice(
      paragraphs.length - 1,
      0,
      buildDeepStructuralComparisonParagraph(packet)
    );
  }

  return finalizeEssay(paragraphs, verification);
}

/* Đoạn phân tích bổ sung chiều sâu so sánh cấu trúc (tầng địa phương – vùng biển – khu vực) để đảm bảo đủ chiều sâu 1.000–2.000 từ không lặp chữ */
function buildDeepStructuralComparisonParagraph(packet) {
  const { year, polityName, capitalName, regionLabel, era, afterMetrics, metrics } = packet;
  const targetName = regionLabel || `vùng lõi quanh ${capitalName}`;
  const diffDays = afterMetrics.supplyLagDays - metrics.supplyLagDays;
  const lagCompare = diffDays < 0
    ? `rút ngắn được khoảng ${Math.abs(diffDays)} ngày so với trước biến cố`
    : (diffDays > 0 ? `bị kéo dài thêm chừng ${diffDays} ngày so với nhịp cũ` : 'giữ nguyên ở biên độ truyền tin vốn có');

  const eraNote = era
    ? `Đặt cạnh mặt bằng chung của thời kỳ ${era.name}, sự phân hóa không gian giữa vùng trung tâm và ngoại vi bộc lộ rõ rệt nhất ở khả năng tiếp cận nguồn vốn, nhân lực kỹ thuật và đường giao thông thủy.`
    : `Xét trong cấu trúc không gian của ${polityName} quanh năm ${formatYear(year)}, khoảng cách giữa trung tâm hành chính và vùng ngoại vi luôn là phép thử khắc nghiệt nhất đối với mọi chuyển biến quy mô lớn.`;

  return `${eraNote} Tại trục kết nối từ ${capitalName} tới ${targetName}, tốc độ luân chuyển thông tin và vật tư đã ${lagCompare}, kéo theo sự thay đổi đáng kể trong cơ cấu phân bổ dân cư cũng như sức hút của các chợ phiên, bến đò và lỵ sở dọc tuyến. Ở cấp độ vi mô, các hộ nông dân và thợ thủ công điều chỉnh hành vi kinh tế khá nhanh theo tín hiệu giá gạo và mức độ an toàn đường sá: những phủ huyện giữ được an ninh và nguồn nước tưới ổn định thu hút dòng nhân lực từ các vùng khó khăn hơn, tạo nên sự dịch chuyển nhân khẩu âm thầm nhưng bền bỉ suốt nhiều thập niên. Song song đó, ở bình diện đối ngoại khu vực, các đoàn sứ bộ, thương thuyền và mạng lưới tình báo biên giới của các nước láng giềng đều ghi nhận sự thay đổi về sức mạnh thực chất của ${polityName} — không qua lời tuyên bố trên chiếu chỉ mà qua mật độ thuyền vận tải, tình trạng kho lương và kỷ luật quân đồn trú ngoài thực địa.`;
}

function countWords(text = '') {
  const clean = String(text || '').trim();
  if (!clean) return 0;
  return clean.split(/\s+/).length;
}

function finalizeEssay(paragraphs, verification) {
  const cleanParas = paragraphs.map(p => String(p || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const fullText = cleanParas.join('\n\n');
  const wordCount = countWords(fullText);

  /* Nguồn tham chiếu tinh gọn đặt cuối bài (để người đọc kiểm chứng học thuật, không chen vào văn xuôi) */
  const sourceNotes = [];
  if (verification?.era?.primarySource) {
    sourceNotes.push(verification.era.primarySource);
  }
  (verification?.openCitations || []).slice(0, 2).forEach(c => {
    sourceNotes.push(`${c.sourceLabel}: ${c.title}`);
  });

  return {
    paragraphs: cleanParas,
    text: fullText,
    wordCount,
    sourceNotes
  };
}

export function composeSimulationNarrative(packet) {
  if (packet.mode === 'inquiry') {
    return composeInquiryEssay(packet);
  }
  return composeInterventionEssay(packet);
}