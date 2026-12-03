# 넘버 클럽 (가칭)

한국 프로야구 등번호를 보고 자신의 응원 구단 선수를 맞히는 웹 게임입니다.

## 실행

Node.js 22.13 이상 및 npm을 설치한 뒤:

```sh
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_spicy_the_initiative.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_remarkable_mephistopheles.sql
npm run dev
```

최초 1회만 로컬 DB migration을 적용합니다. 적용 이력이 있는 DB에 SQL을 재실행하지 않습니다. 개발 주소는 실행 로그의 Local URL을 사용합니다.

## 구성

- `app/page.tsx`, `app/globals.css`: 클라이언트와 디자인
- `app/game-visuals.tsx`: 유니폼, 경기 원탁, 관전 보드
- `lib/game.ts`: 순수 게임 규칙
- `lib/game-server.ts`, `app/api/game`: D1 세션·방·기록 API
- `lib/roster.json`: 검증된 최초 명단
- `lib/kbo-import.ts`, `lib/refresh.ts`, `app/api/refresh`: 일일 수집과 원자적 스냅샷 게시
- `lib/retired.json`: 근거를 별도 검토한 영구결번 목록
- `API.md`: 클라이언트 계약
- `OPERATIONS.md`: 기획 결정, 역할, 운영 범위와 일일 갱신 절차

## 검증

```sh
node --experimental-strip-types --test tests/game-engine.test.mjs tests/roster-policy.test.mjs
node node_modules/typescript/bin/tsc --noEmit
```

로컬 서버 실행 후 테스트 전용 게스트와 경기 기록을 생성하는 API 검증:

```sh
node tests/integration.mjs
node tests/matchmaking-race.test.mjs
node tests/nickname-race.test.mjs
```

온라인 매칭 테스트는 다른 대기자가 없는 테스트 환경에서 실행합니다. 운영 서버에서 부하 테스트를 실행하지 않습니다.

## 공개 운영

호스팅은 `.openai/hosting.json`에 지정된 Sites 프로젝트와 D1을 사용합니다. 소스와 정적 페이지 파일만 업로드하는 호스팅으로는 온라인 게임이 동작하지 않습니다. 배포는 Sites 소스 동기화·빌드·버전 저장·배포 절차를 사용합니다.

기록은 게스트 브라우저 쿠키에 연결됩니다. 커스터마이징 상점은 이번 범위에 포함하지 않습니다. 신규 영구결번 지정은 현역 명단 자동 수집과 별도로 검토합니다.
