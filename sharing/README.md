# 모두아 상조 공유 v1.1

- 기준 자료: 2026-12-15 22:16:49 KST ai-hsr 자체 수신 수정본 v1.1.
- 원본 메시지: https://mail.google.com/mail/u/?authuser=ai-hsr%40oconia.co.kr#all/1a279d93a57423a4
- 범위: 모두아 상조 공개 홈·상세 15개. 중앙 회원·결제·백엔드 변경 없음.
- 원본 라이브러리 25파일 해시와 매니페스트 및 참고 PNG 검증. 원본 Node 검사 22개 통과.

## 적용 동작

1. 공유창에서 카카오톡을 먼저 표시한다.
2. 모바일은 기본 공유, PC는 링크 복사를 두 번째 동작으로 제공한다.
3. 이미지 0장은 텍스트/링크, 1장은 고정, 2장 이상은 설정 순서대로 순환한다. 장수 제한은 없다.
4. 카카오·기본 공유·복사는 서비스/캠페인/콘텐츠별 같은 순서를 공유한다. 창 열기·닫기는 소비하지 않는다.
5. 최초 외부 전달 시도를 시작할 때 선택을 고정하므로 같은 창의 재시도는 같은 이미지·주소를 사용한다.
6. 일반 공유 주소는 최초 HTML부터 정확한 OG와 원문 전체를 제공한다. 카카오는 해당 썸네일과 원래 콘텐츠 주소를 사용한다.
7. 상세·스크롤·초점·뒤로가기·자동 슬라이드를 보존한다.
8. 현재 등록된 15개 콘텐츠는 기존 승인 대표 이미지 1장씩을 그대로 사용한다.

## 구성과 검증

- 원본 재사용: public/sharing/v11의 core, kakao, rotation, server, share-sheet JS/CSS.
- 조정: 정적 경로 끝 슬래시, 닫기 이벤트 중복 방지와 브라우저 이력 연동.
- 구성: sharing/campaigns/*.json 및 sharing/active.json. 이미 배포한 캠페인·이미지·변형 주소를 덮어쓰지 않는다.
- 생성: npm run build:sharing. 확인: npm run check:sharing 및 npm run check:discovery.
- 계약 검사: node --test tests/sharing-v11.test.mjs.
- 브라우저 검사: tests/sharing-v11.spec.mjs. 모의 SDK 호출 확인은 실제 수신 성공과 구분한다.
- 카카오 공개 JavaScript 키만 public/sharing/kakao-settings.js에 둔다. REST/admin 키를 넣지 않는다.

## 현재 운영 반영 상태 (2026-12-16 KST)

- 로컬 코드·사전 생성 미리보기와 회사 서버의 분리된 확인 릴리스에 적용했다.
- 회사 확인 경로: /home/hosting_oconia/modua-life/releases/sharing-v11-20261215-r2.
- node scripts/company-sharing-preview.mjs는 127.0.0.1:9089에만 바인딩한다.
- 확인 서버는 GET/HEAD만 허용하며 /api/*를 503으로 차단하고 connect-src 'self'로 운영 API 접속을 차단한다.
- 이 스크립트는 운영 서버 전환용 서버가 아니다. 공개 서비스에 이 제한 설정을 그대로 연결하지 않는다.
- life.modua.co.kr의 공개 도메인·TLS·라우팅 전환은 아직 수행하지 않았다. 기존 서비스를 보존한다.
- 상조 전용 앱 1696299를 생성하고 공개 JavaScript 키·SDK 및 제품 링크 도메인 life.modua.co.kr을 연결했다. 임시 루프백 SDK 도메인은 실제 공유 후 제거했다. 로그인·개인정보 권한은 활성화하지 않았다.
- 실제 본인 계정의 카카오 공유창에서 모두아 상조 서비스명·공식 아이콘과 나에게 공유 성공을 확인했다. PC 카카오톡은 로그인 화면으로 수신 카드 렌더는 미확인이다. 새 썸네일과 일반 공유 주소는 공개 도메인 404여서 최종 검증이 남았다. Android/Samsung Internet/iOS 기본 공유는 실기기 미확인이다.
- 현재 Pages 자동 배포 설정이 있으므로 회사 서버 전환 검증 전 이 변경을 main에 병합해 Pages 배포를 시작하지 않는다.

## 확인 결과와 복구

- 원본 Node 22개, 수정 후 Life 관련 Node 83개 통과. 실제 SDK는 init 후 Share API를 생성하므로 초기화 전 API 검사를 수정했고 기존 SDK의 묵시적 재초기화를 거절하는 검사를 추가했다.
- 브라우저 438개 중 환경별 제외 6개. 최초 전체 실행 시간 제한 후 미완료 PC 범위·모바일 로그아웃을 분할 재검사하여 432개 통과를 확보했다. 일괄 실행 한 번의 통과로 표시하지 않는다.
- 수정 후 공유 전용 브라우저 25개 통과/2개 제외. 스크립트 로드 뒤 초기화해야 공유 API가 생기는 브라우저 회귀 사례를 추가했다. 세 뷰포트 캡처는 앞선 화면을 시각 확인한 기록이다.
- 최초 회사 공개 파일 155개의 경로·크기·SHA 집계가 일치했다. 공개 키와 SDK 수정 후의 최종 대조는 기존 체크포인트 및 company-server-verification.json에 별도로 기록한다.
- 실패한 최초 압축 해제 경로는 증거 보존하고 r2에 새로 해제했다. 운영 폴더를 덮어쓰지 않았다.
- 공개 운영 연결 전이므로 현재 원본 운영 서비스와 중앙 시스템에는 롤백할 변경이 없다.
- 확인 서버를 중지할 때는 preview.pid의 명령과 경로를 먼저 대조한 뒤 해당 PID만 종료한다. 다른 프로세스는 종료하지 않는다.

공식 SDK 설치/무결성 기준: https://developers.kakao.com/docs/en/tutorial/js-share

CI 설치 지연 보완: verify는 ubuntu-24.04의 사전 설치 Chrome을 사용하며 PLAYWRIGHT_CHROMIUM_CHANNEL=chrome으로 선택한다. Ubuntu 패키지·브라우저 재설치를 생략하고 설치된 Chrome 버전을 출력한 뒤 전체 격리 검사를 수행한다. 기본 로컬 구성은 기존 Chromium이며 노트북 구성은 기존 Chrome 선택을 유지한다. 공개 서비스·백엔드 배포 조건은 바꾸지 않는다.
근거: https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md
