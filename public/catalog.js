(function () {
  'use strict';

  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const product = () => window.PRODUCT || { funeral: [], everyday: [], major: [], cards: [] };
  const row = (label, value) => '<div class="spec-row"><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>';
  const group = (title, rows, caption) => '<section class="spec-group"><h3>' + esc(title) + '</h3><dl>' + rows.map(item => row(item[0], item[1])).join('') + '</dl>' + (caption ? '<p class="spec-note">' + esc(caption) + '</p>' : '') + '</section>';
  const lead = (title, text) => '<div class="catalog-lead"><h2>' + esc(title) + '</h2><p>' + esc(text) + '</p></div>';
  const note = text => '<p class="spec-note">' + esc(text) + '</p>';

  // Each scene stays with its full, unchanged product specification.
  const sceneData = {
    'funeral-guidance': ['장례지도사와 함께', '가족 곁에서, 차근차근.', '장례 절차를 함께 확인하는 가족과 장례지도사'],
    'funeral-flowers': ['의전 준비', '마지막 인사를 정성스럽게.', '흰 국화와 의전용품을 정돈하는 손길'],
    'health-call': ['평상시 케어', '건강이 궁금할 때, 전문가에게.', '헤드셋으로 건강상담을 진행하는 상담 전문가'],
    'health-escort': ['중대질환 케어', '병원에 가는 길에도, 곁에서.', '병원에서 어르신의 이동을 돕는 간호사'],
    cruise: ['하이브리드 전환', '준비한 마음, 새로운 경험으로.', '크루즈 갑판에서 바다를 바라보는 여행자들'],
    resort: ['가입 고객 전용 혜택', '잠깐의 쉼도, 나의 일상.', '바다가 보이는 객실에서 휴식하는 여행자들'],
    cards: ['제휴카드', '매월 납입, 혜택까지 확인.', '휴대전화와 카드를 들고 납입 정보를 확인하는 사람'],
    family: ['일반 상조', '함께 준비하는 가족의 내일.', '식탁에 둘러앉아 함께 계획을 살펴보는 가족'],
    donation: ['모두의기부 정기후원', '매월의 마음이 이어지는 곳.', '이웃에게 전할 식료품 꾸러미를 준비하는 봉사자들'],
    points: ['모두아 후원 포인트', '내가 고른 단체에, 마음을 더해요.', '단체 활동 공간에서 휴대전화로 참여하는 사람']
  };
  const scenePhoto = key => {
    const [kicker, title, alt] = sceneData[key];
    return '<figure class="service-photo service-photo-' + key + '">' +
      '<img src="/assets/detail-' + key + '.webp" srcset="/assets/detail-' + key + '-sm.webp 720w, /assets/detail-' + key + '.webp 1440w" sizes="(max-width: 619px) calc(100vw - 44px), (max-width: 1000px) 48vw, 660px" width="1536" height="1024" loading="lazy" decoding="async" alt="' + esc(alt) + '">' +
      '<figcaption><span>' + esc(kicker) + '</span><strong>' + esc(title) + '</strong></figcaption></figure>';
  };
  const scene = (key, content) => '<div class="service-scene">' + scenePhoto(key) + '<div class="scene-content">' + content + '</div></div>';


  // Accurate, text-based diagrams complement the unchanged product copy.
  const mapIcon = name => {
    const shapes = {
      calendar: '<rect x="5" y="7" width="30" height="28" rx="4"/><path d="M5 15h30M13 4v7M27 4v7m-13 14 4 4 9-10"/>',
      points: '<circle cx="20" cy="20" r="15"/><path d="M16 29V11h6a6 6 0 0 1 0 12h-6m-4 3h11"/>',
      people: '<circle cx="20" cy="11" r="5"/><path d="M10 34v-4a10 10 0 0 1 20 0v4M8 11a4 4 0 1 0 0 8m24-8a4 4 0 1 1 0 8M3 31v-3a7 7 0 0 1 4-6m30 9v-3a7 7 0 0 0-4-6"/>',
      shield: '<path d="m20 4 14 5v10c0 9-6 14-14 18C12 33 6 28 6 19V9Z"/><path d="m12 20 5 5 11-12"/>',
      heart: '<path d="M20 34 7 21C-2 11 10 1 20 12 30 1 42 11 33 21Z"/>',
      foundation: '<path d="m5 13 15-9 15 9M7 15h26M5 35h30M9 18v13m11-13v13m11-13v13"/>'
    };
    return '<svg viewBox="0 0 40 40" aria-hidden="true">' + shapes[name] + '</svg>';
  };
  const mapArrow = '<span class="map-arrow" aria-hidden="true"><svg viewBox="0 0 36 20"><path d="M2 10h30m-7-7 7 7-7 7"/></svg></span>';
  const serviceMap = key => {
    if (key === 'points') return `<figure class="service-map points-map" aria-label="상조 납부에서 단체 후원까지">
      <figcaption><span class="map-kicker">일반 상조 가입자</span><strong>나의 준비가 나눔이 되는 과정.</strong></figcaption>
      <ol class="point-stages">
        <li class="point-stage"><span class="stage-icon">${mapIcon('calendar')}</span><span class="stage-time">이번 달</span><strong class="stage-value">18,000<span>원</span></strong><span class="stage-caption">상조부금 납부</span></li>
        <li class="point-stage point-stage-accent"><span class="stage-icon">${mapIcon('points')}</span><span class="stage-time">납부 확인 후, 다음 달</span><strong class="stage-value">18,000<span>P</span></strong><span class="stage-caption">납입액과 같은 후원 포인트</span></li>
        <li class="point-stage point-stage-giving"><span class="stage-icon">${mapIcon('people')}</span><span class="stage-time">모두아 앱에서</span><strong class="stage-value">내가 고른 단체</strong><span class="stage-caption">포인트로 후원</span></li>
      </ol>
      <div class="map-rule"><strong>매월 납부 확인 · 익월 지급 · 1년간</strong><span>1구좌 · 월 18,000원 납부 기준</span></div>
    </figure>`;
    if (key === 'normal') return `<figure class="service-map normal-map" aria-label="일반 상조 가입자의 상조 서비스와 후원 포인트">
      <figcaption><span class="map-kicker">일반 상조</span><strong>나의 준비와, 함께하는 나눔.</strong></figcaption>
      <div class="normal-origin"><span class="map-symbol">${mapIcon('calendar')}</span><div><strong>일반 상조 가입</strong><span>매월 상조부금 납부</span></div></div>
      <div class="normal-branches">
        <div class="normal-benefit"><span class="map-symbol">${mapIcon('shield')}</span><span class="map-mini">나와 가족을 위해</span><strong>상조 서비스</strong><span>가입 상품에 따른 서비스</span></div>
        <div class="normal-benefit normal-benefit-points"><span class="map-symbol">${mapIcon('points')}</span><span class="map-mini">누군가를 응원하는</span><strong>후원 포인트</strong><span>납부 다음 달 · 같은 금액<br>1년간 제공</span><div class="benefit-destination">모두아 앱에서<br><b>단체 후원</b></div></div>
      </div>
    </figure>`;
    if (key === 'membership') return `<figure class="service-map membership-map" aria-label="정기후원과 재단이 제공하는 상조 멤버십">
      <figcaption><span class="map-kicker">모두의기부 정기후원</span><strong>후원은 내가, 돌봄은 재단이.</strong></figcaption>
      <div class="donation-route">
        <div class="donation-route-node"><span class="map-symbol">${mapIcon('heart')}</span><span class="map-mini">나의 정기후원</span><strong>월 3만원<span>이상</span></strong></div>
        ${mapArrow}
        <div class="donation-route-node"><span class="map-symbol">${mapIcon('people')}</span><strong>모두의기부</strong><span>매월 이어가는 나눔</span></div>
      </div>
      <div class="membership-connection"><span>월 3만원 이상 후원자에게</span></div>
      <div class="foundation-route">
        <div class="foundation-route-node"><span class="map-symbol">${mapIcon('foundation')}</span><span class="map-mini">재단</span><strong>상조 비용 부담</strong></div>
        ${mapArrow}
        <div class="foundation-route-node"><span class="map-symbol">${mapIcon('shield')}</span><span class="map-mini">후원자</span><strong>상조 멤버십</strong></div>
      </div>
      <div class="membership-contract">재단이 법인 단체계약으로 상조에 가입합니다.</div>
      <div class="map-rule membership-end"><strong>후원 종료 <span aria-hidden="true">=</span> 상조 혜택 종료</strong></div>
    </figure>`;
    return '';
  };

  const priceRows = [
    ['상품', 'SONO 450 · 순수상조·헬스케어 결합 플랜'],
    ['상조 가입', '가입자가 소노아임레디와 계약'],
    ['월 납입금', '18,000원'],
    ['납입 횟수', '250회'],
    ['총 상품가', '4,500,000원']
  ];
  const pointRows = [
    ['대상', '일반 상조 가입자'],
    ['지급 조건', '매월 상조부금 납부 확인'],
    ['지급 시점', '납부한 달의 다음 달'],
    ['지급 금액', '월 상조 납입금액과 동일한 포인트'],
    ['제공 기간', '1년간'],
    ['사용처', '모두아 앱에서 단체 후원'],
    ['월 18,000원 납부 시', '익월 18,000P · 같은 금액으로 12회 정상 납부 시 총 216,000P']
  ];
  const membershipRows = [
    ['참여', '모두의기부 월 30,000원 이상 정기후원'],
    ['기부금 수령', '재단법인 글로벌청년창업가재단'],
    ['상조 혜택', '재단이 후원자 멤버십으로 상조 서비스 제공'],
    ['상조 비용 부담', '재단'],
    ['신청', '정기후원 자격 확인 후 상조 멤버십 신청'],
    ['상조 가입', '재단이 소노아임레디와 법인 단체계약으로 가입'],
    ['유지 조건', '정기후원 유지'],
    ['후원 종료 시', '상조 멤버십 혜택도 종료']
  ];
  const conversions = [
    ['상조(장례)', '전문 의전'],
    ['해외여행', '라이프 여행'],
    ['크루즈', '품격 여행'],
    ['골프', '레저 서비스'],
    ['어학연수', '교육 서비스']
  ];
  const lifestyle = [
    ['소노호텔앤리조트 멤버십', '전국 리조트·오션월드·비발디파크 우대'],
    ['소노아임레디몰', 'PC와 모바일에서 이용']
  ];

  function funeral() {
    const groups = new Map();
    product().funeral.forEach(item => {
      if (!groups.has(item[0])) groups.set(item[0], []);
      groups.get(item[0]).push([item[1], item[2]]);
    });
    return lead('가족 곁에, 필요한 준비.', '전문 장례지도사부터 의전용품, 차량과 인력까지 함께합니다.') +
      scene('funeral-guidance', group('SONO 450', priceRows)) +
      scene('funeral-flowers', Array.from(groups).slice(0, 3).map(entry => group(entry[0], entry[1])).join('')) +
      '<div class="catalog-spec-grid">' + Array.from(groups).slice(3).map(entry => group(entry[0], entry[1])).join('') + '</div>' +
      note('제공 상품 및 서비스는 약관과 제휴사 운영 기준에 따라 일부 변경될 수 있습니다.') +
      note('후원자 멤버십의 제공 범위는 가입 안내에서 확인해 주세요.');
  }

  function health() {
    const majorRows = product().major.map(item => {
      const value = v => v === '표기 없음' ? '상품별 확인' : v;
      let detail = '기본 ' + value(item[1]) + ' · 플러스 ' + value(item[2]) + ' · 프리미엄 ' + value(item[3]);
      if (item[4] && item[4] !== '세부 적용 조건은 약관에 따름') detail += ' / ' + item[4];
      return [item[0], detail];
    });
    return lead('매일의 건강부터, 필요한 순간까지.', 'GC CARE와 함께하는 건강상담·병원 연계·간병 지원.') +
      scene('health-call', group('이용 기준', [
        ['제공 대상', '6회 이상 납부 고객'],
        ['제공 시점', '6회 납부 후 익월부터'],
        ['제공 기간', '24개월'],
        ['함께 이용', '본인 + 직계가족 중 지정 1인']
      ], '정상 납입 시 제공되며, 중도해약 및 미납 시 서비스가 변경 또는 종료될 수 있습니다.') +
      group('평상시 케어 9종', product().everyday)) +
      scene('health-escort', group('중대질환 케어 6종', majorRows,
        '제공 횟수는 플랜별 기준입니다. 적용 플랜과 중대질환 수술·입원 등 세부 조건은 가입 상품의 서비스 약관을 확인해 주세요.')) +
      group('이용 순서', [
        ['안내 수신', '서비스 이용 알림톡 수신'],
        ['접수', '전용 콜센터 연락'],
        ['본인 확인', '회원 인증'],
        ['서비스 신청', '증상 분석 후 신청']
      ]) +
      note('건강검진·백신·해외 중입자치료는 제휴 우대 서비스입니다. 검사비·접종비·치료비 전액 지원을 의미하지 않습니다.') +
      note('후원자 멤버십의 헬스케어 제공 여부와 범위는 가입 안내에서 확인해 주세요.');
  }

  function life() {
    return lead('나의 다음 계절에 맞춰.', '여행, 레저, 배움. 삶의 변화에 맞는 서비스로 전환할 수 있습니다.') +
      scene('cruise', group('하이브리드 전환 서비스', conversions,
        '가입 이후 원하는 시점에 전환할 수 있으며, 상품과 선택 내용에 따라 추가금이 발생할 수 있습니다.')) +
      scene('resort', group('가입 고객 전용 혜택', lifestyle,
        '제휴사 운영 기준에 따라 이용 조건이 달라질 수 있습니다.')) +
      note('후원자 멤버십의 전환 서비스·생활 혜택 제공 범위는 가입 안내에서 확인해 주세요.');
  }

  function cards() {
    return lead('납입에 더하는 제휴 혜택.', '제휴카드 자동이체 등록과 전월 실적 조건을 확인해 주세요.') +
      scene('cards', product().cards.map(item => group(item[0], [
        ['카드명', item[1]], ['혜택', item[2]]
      ])).join('')) +
      group('이용 조건', [
        ['적용 조건', '자동이체 등록 및 전월 실적 충족 시'],
        ['혜택 기준', '카드별 전월 실적·할인 한도·프로모션 조건에 따라 적용']
      ]) +
      note('카드별 조건은 카드사 운영 기준에 따라 달라질 수 있습니다. 가입 시 적용 가능한 카드와 세부 혜택을 확인해 주세요.') +
      note('상조 제휴카드 혜택이며, 모두의기부 정기후원금에 동일하게 적용되는 혜택은 아닙니다.');
  }

  function terms() {
    return lead('가입 전, 함께 확인해 주세요.', '납입과 환급, 서비스 이용 조건을 안내합니다.') +
      group('상품 및 가입 조건', priceRows.concat([
        ['가입 연령', '만 19세 이상'],
        ['본인 확인', '본인 명의 휴대폰 또는 본인 명의 카드 소지자'],
        ['가입 희망 구좌', '1구좌 · 2구좌 · 3구좌'],
        ['계약 진행', '온라인 가입 신청 후 본사 콜센터를 통해 진행']
      ])) +
      group('상조 납입금 환급', [
        ['만기 해약 요청 시', '납입금 100% 전액 환급'],
        ['중도해약', '0~85% 환급'],
        ['환급 기준', '상조서비스 약관 규정에 따라 환급'],
        ['환급 시기', '상품 약관과 청약철회·계약해제 유형별 기준에 따름']
      ], '상조 상품의 납입금에 관한 환급 기준입니다. 모두의기부 정기후원금의 환급을 의미하지 않습니다.') +
      group('일반 가입자 후원 포인트', pointRows) +
      group('정기후원자 상조 멤버십', membershipRows,
        '정기후원과 상조 멤버십 신청은 별도입니다. 멤버십 제공 범위는 가입 안내에서 확인해 주세요.') +
      group('중요정보 고시', [
        ['재무 수치 기준', '2025년 12월 말'],
        ['총 고객 환급 의무액', '1,129,868,124천원'],
        ['상조 관련 자산', '1,230,275,029천원'],
        ['회계감사', '공인회계사 회계감사를 받았습니다. 회계법인성지'],
        ['선불식 할부거래업 등록', '할부거래에 관한 법률 제18조에 의거 등록'],
        ['고객 불입금 관리', '동법 제27조에 따라 고객불입금의 50%에 대해 상조보증공제조합과 소비자피해보상을 위한 공제계약 체결']
      ]) +
      group('고객지원', [
        ['24시간 장례접수', '1588-2227'],
        ['전용 상담센터', '1661-0068'],
        ['가입 상담 운영시간', '평일 09:00~18:00']
      ]) +
      note('구체적인 제공물품 및 서비스 내용은 상품 안내에서 확인할 수 있습니다. 제공 상품 및 서비스는 약관과 제휴사 운영 기준에 따라 일부 변경될 수 있습니다.') +
      '<p class="catalog-download"><a href="/guide/" data-action="brochure">상품 안내서 보기</a></p>';
  }

  const renderers = { funeral, health, life, cards, terms };
  function html(tab) {
    return (renderers[tab] || funeral)();
  }

  function story(key) {
    const entries = {
      normal: {
        title: '나를 위한 준비가, 누군가의 응원으로.',
        kicker: 'SONO 450',
        asset: '/assets/hero-life.webp',
        body: '<p>가족을 위한 상조를 준비하고, 모두아에서 내가 응원하고 싶은 단체와 함께하세요.</p>' +
          scenePhoto('family') +
          serviceMap('normal') +
          group('일반 상조 가입', priceRows) + group('납입 다음 달, 후원 포인트', pointRows) +
          '<p>SNS 회원가입 후 가입을 신청하면 본사 콜센터에서 연락해 계약을 진행합니다.</p>' +
          note('장례·헬스케어·전환 서비스와 납입·환급 조건은 상품 안내에서 확인해 주세요.'),
        actionType: 'normal', actionLabel: '일반 상조 가입'
      },
      membership: {
        title: '매월 이어지는 마음, 함께하는 일상.',
        kicker: '모두의기부 정기후원',
        asset: '/assets/story-earth.webp',
        body: '<p>지속적인 나눔으로 모두의기부와 함께해 주세요. 재단이 월 3만원 이상 정기후원자에게 상조 멤버십을 제공합니다.</p>' +
          scenePhoto('donation') +
          serviceMap('membership') +
          group('후원자 멤버십', membershipRows) +
          '<p>이미 월 3만원 이상 정기후원 중이라면 기존 후원 내역을 확인한 뒤 신청할 수 있습니다. 상조 신청 없이 정기후원만 이어갈 수도 있습니다.</p>' +
          note('후원 종료 시 상조 멤버십 혜택도 종료됩니다. 멤버십 제공 범위는 가입 안내에서 확인해 주세요.'),
        actionType: 'donor', actionLabel: '정기후원 시작하기'
      },
      points: {
        title: '이번 달의 준비, 다음 달의 나눔.',
        kicker: '모두아 후원 포인트',
        asset: '/assets/story-points.webp',
        body: '<p>일반 상조 가입자는 매월 부금을 납부한 다음 달에 같은 금액의 후원 포인트를 받습니다. 모두아 앱에서 마음이 가는 단체를 선택해 후원하세요.</p>' +
          scenePhoto('points') +
          serviceMap('points') +
          group('후원 포인트', pointRows) +
          group('포인트로 후원하기', [
            ['포인트 확인', '모두아 앱에서 사용 가능한 포인트 확인'],
            ['단체 선택', '후원하고 싶은 단체 선택'],
            ['후원', '사용할 포인트와 단체를 확인한 뒤 후원'],
            ['내역 확인', '후원 내역과 남은 포인트 확인']
          ]),
        actionType: 'points', actionLabel: '내 후원 포인트'
      },
      health: {
        title: '건강한 오늘을 챙기는 방법.',
        kicker: 'GC CARE',
        asset: '/assets/care-health.webp',
        body: health(),
        actionType: 'normal', actionLabel: '일반 상조 가입'
      },
      farewell: {
        title: '가족에게 집중할 수 있도록.',
        kicker: '장례 서비스',
        asset: '/assets/care-farewell.webp',
        body: funeral(),
        actionType: 'normal', actionLabel: '일반 상조 가입'
      },
      resort: {
        title: '일상에, 잠깐의 쉼을.',
        kicker: '소노호텔앤리조트',
        asset: '/assets/life-resort.webp',
        body: '<p>전국 리조트부터 오션월드와 비발디파크까지. 가입 고객을 위한 생활 혜택을 만나보세요.</p>' +
          scene('resort', group('소노호텔앤리조트 멤버십', [
            ['리조트', '전국 리조트 우대'],
            ['레저', '오션월드·비발디파크 우대']
          ]) +
          group('함께 누리는 혜택', [['소노아임레디몰', 'PC와 모바일에서 이용']])) +
          note('이용 조건은 제휴사 운영 기준을 따릅니다. 후원자 멤버십의 제공 범위는 가입 안내에서 확인해 주세요.'),
        actionType: 'normal', actionLabel: '일반 상조 가입'
      },
      cruise: {
        title: '다음 여행은, 조금 더 멀리.',
        kicker: '하이브리드 전환 서비스',
        asset: '/assets/life-cruise.webp',
        body: life(),
        actionType: 'normal', actionLabel: '일반 상조 가입'
      },
      benefits: {
        title: '내 일상에 맞는 혜택.',
        kicker: 'LIFE BENEFITS',
        asset: '',
        body: life() + cards(),
        actionType: 'normal', actionLabel: '일반 상조 가입'
      }
    };
    const editorial = (window.HeroStories || []).find(s => s.key === key);
    if (editorial) {
      const donor = editorial.type === 'donor';
      const details = donor ? group('후원자 멤버십', membershipRows) :
        (editorial.map === 'normal' ? group('SONO 450', priceRows) : '') + group('후원 포인트', pointRows);
      return {title: editorial.title, kicker: editorial.label, asset: editorial.asset,
        body: '<p>' + editorial.paragraph + '</p>' + serviceMap(editorial.map) + details +
          '<button class="text-btn underlined" data-action="detail" data-story="' + (donor ? 'membership' : 'normal') + '">' + (donor ? '후원자 멤버십 전체 보기' : 'SONO 450 상품 전체 보기') + '</button>',
        actionType: editorial.type, actionLabel: editorial.actionLabel};
    }
    return entries[key] || entries.normal;
  }

  const faq = [
    { q: '일반 상조 가입과 정기후원 멤버십은 어떻게 다른가요?', a: '일반 가입자는 월 상조부금을 직접 납부하고, 다음 달에 납입액과 같은 후원 포인트를 1년간 제공받습니다. 월 3만원 이상 정기후원자는 모두의기부를 후원하며, 재단이 상조 비용을 부담하는 멤버십을 신청할 수 있습니다.' },
    { q: '일반 상조의 납입금은 얼마인가요?', a: 'SONO 450은 월 18,000원씩 250회 납부하며, 총 상품가는 4,500,000원입니다.' },
    { q: '후원 포인트는 언제, 얼마나 받나요?', a: '매월 상조부금 납부를 확인해 다음 달에 납입금액과 같은 포인트를 1년간 지급합니다. 월 18,000원 납부 시 익월 18,000P이며, 같은 금액으로 12회 정상 납부하면 총 216,000P입니다.' },
    { q: '포인트는 어디에 사용할 수 있나요?', a: '모두아 앱에서 후원하고 싶은 단체를 선택해 사용할 수 있습니다. 포인트 잔액과 지급·사용 내역도 확인할 수 있습니다.' },
    { q: '온라인에서 신청하면 바로 계약이 완료되나요?', a: '일반 상조는 가입 신청 후 본사 콜센터의 안내를 거쳐 가입자가 소노아임레디와 계약합니다. 정기후원은 재단에 기부하는 것이며, 후원자 상조 멤버십은 재단의 법인 단체계약으로 제공됩니다.' },
    { q: '정기후원은 얼마부터 상조 멤버십을 신청할 수 있나요?', a: '모두의기부에 월 30,000원 이상 정기후원하는 분이 대상입니다. 후원이 중심이며, 재단이 후원자 멤버십 혜택으로 상조 서비스를 제공합니다.' },
    { q: '후원자 멤버십의 상조 비용은 누가 부담하나요?', a: '재단에 기부한 후원자를 대상으로 재단이 법인 단체계약으로 상조에 가입하고 비용을 부담합니다. 상조 멤버십의 이용 대상과 제공 범위는 가입 안내에서 확인해 주세요.' },
    { q: '후원을 종료하면 상조 혜택은 어떻게 되나요?', a: '정기후원이 종료되면 상조 멤버십 혜택도 종료됩니다.' },
    { q: '이미 정기후원 중이어도 신청할 수 있나요?', a: '월 3만원 이상 정기후원 자격을 확인한 뒤 멤버십을 신청할 수 있습니다. 조건을 충족한 기존 후원자에게 새로운 정기후원 결제를 요구하지 않습니다. 상조 신청 없이 후원만 이어가는 것도 가능합니다.' },
    { q: '헬스케어는 언제부터 이용하나요?', a: '일반 상품은 6회 납부 후 익월부터 24개월간 제공되며, 본인과 직계가족 중 지정 1인이 대상입니다. 정상 납입 시 제공되고 중도해약·미납 시 변경 또는 종료될 수 있습니다. 후원자 멤버십의 적용 여부는 가입 안내에서 확인해 주세요.' },
    { q: '해약 시 환급은 어떻게 되나요?', a: '일반 상조 상품은 중도해약 시 0~85%, 만기 해약 요청 시 납입금 100%를 환급합니다. 상세 기준은 상조서비스 약관을 확인해 주세요. 환급 기산점은 청약철회·계약해제 유형에 따라 다릅니다. 이는 정기후원금의 환급 조건이 아닙니다.' },
    { q: '장례 외 다른 서비스로 전환할 수 있나요?', a: '해외여행·크루즈·골프·어학연수 등의 서비스로 전환할 수 있습니다. 상품과 선택 내용에 따라 추가금이 발생할 수 있으며, 후원자 멤버십의 전환 서비스 제공 범위는 가입 안내에서 확인해 주세요.' }
  ];

  window.Catalog = Object.freeze({ html, story, faq });
})();
