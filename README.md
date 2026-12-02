# 모두아 상조

소비자 안내 사이트: https://life.modua.co.kr/

`public/`의 정적 파일을 GitHub Pages에 배포합니다. `main`에 반영하면 링크·공유 경로·JavaScript 검사 후 게시됩니다.

로컬 검사: `node scripts/validate-site.mjs`

SNS 인증과 카드 정기후원은 `https://media.modua.co.kr/api/life/*`의 서버 어댑터를 통해 기존 GEF 시스템에 연결합니다. 청구일은 GEF 기본 청구일을 사용하며 계좌 자동이체는 준비 중입니다. 결제 결과는 서버의 본인 신청 조회로 확인하고, 확인 중인 결제는 자동으로 재요청하지 않습니다. 후원 종료 요청은 재단의 공개 안내 주소 `info@gef.kr`로 연결하며 종료 완료로 처리하지 않습니다.

일반 상조·기존 후원자 멤버십 신청서의 운영 전송과 포인트 원장은 별도 연결 범위입니다. 이 신청서와 포인트 화면 동작은 브라우저 내부 상태이며 새로고침하면 초기화됩니다.

## 소비자 화면 검증

GitHub Actions는 정적 검사와 Playwright 1.65.2의 Chromium 검사를 모두 통과한 경우에만 Pages를 게시합니다. 화면 크기는 모바일 390×844, 폴더블 768×1024, PC 1440×1000입니다.

8개 스토리·가로 넘침·일반 신청·정기후원·기존 후원자의 동의 상세 복귀와 입력 보존·라이프 혜택 공유 직접 진입·링크 복사 fallback을 검사합니다. 테스트는 격리된 Linux runner의 `http://127.0.0.1:4173`만 이용하며 외부 요청을 차단합니다. 신청 입력은 검증용 가상값이고 실제 로그인·결제·전송을 실행하지 않습니다.

실제 PNG 화면과 HTML 보고서는 각 실행의 `consumer-screens-<run_id>-<attempt>` artifact에 7일간 보존합니다. 실패한 검사의 추적 자료도 같은 artifact에 포함됩니다. 이 캡처는 화면 확인용이며 승인된 기준 이미지와의 자동 시각 비교를 대신하지 않습니다.

공식 사용 기준: https://playwright.dev/docs/ci · https://playwright.dev/docs/test-webserver · https://playwright.dev/docs/screenshots

프런트 API 클라이언트는 `public/life-api.js`입니다. 세션·CSRF는 메모리에만 유지하고 브라우저 저장소에는 로그인 후 복귀할 화면 구분과 후원 시도 UUID만 저장합니다. 결제·취소·위조된 복귀 상태·중복 클릭·통신 중단 검사는 외부 호출을 모두 차단한 명시적 모형으로 수행합니다. 실제 GCA·PG 인증이나 청구를 실행한 증거를 대신하지 않습니다.
