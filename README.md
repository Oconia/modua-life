# 모두아 상조

소비자 안내 사이트: https://life.modua.co.kr/

`public/`의 정적 파일을 GitHub Pages에 배포합니다. `main`에 반영하면 링크·공유 경로·JavaScript 검사 후 게시됩니다.

로컬 검사: `node scripts/validate-site.mjs`

SNS 로그인, 신청 저장, 결제, 본사 전송 및 포인트 원장은 정식 오픈 시 별도 연결합니다. 현재 화면의 로그인과 신청·포인트 동작은 브라우저 내 상태입니다.

## 소비자 화면 검증

GitHub Actions는 정적 검사와 Playwright 1.65.2의 Chromium 검사를 모두 통과한 경우에만 Pages를 게시합니다. 화면 크기는 모바일 390×844, 폴더블 768×1024, PC 1440×1000입니다.

8개 스토리·가로 넘침·일반 신청·정기후원·기존 후원자의 동의 상세 복귀와 입력 보존·라이프 혜택 공유 직접 진입·링크 복사 fallback을 검사합니다. 테스트는 격리된 Linux runner의 `http://127.0.0.1:4173`만 이용하며 외부 요청을 차단합니다. 신청 입력은 검증용 가상값이고 실제 로그인·결제·전송을 실행하지 않습니다.

실제 PNG 화면과 HTML 보고서는 각 실행의 `consumer-screens-<run_id>-<attempt>` artifact에 7일간 보존합니다. 실패한 검사의 추적 자료도 같은 artifact에 포함됩니다. 이 캡처는 화면 확인용이며 승인된 기준 이미지와의 자동 시각 비교를 대신하지 않습니다.

공식 사용 기준: https://playwright.dev/docs/ci · https://playwright.dev/docs/test-webserver · https://playwright.dev/docs/screenshots
