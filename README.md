# KNUTIPS

한국교통대 충주캠퍼스 학생들이 만드는 비공식 꿀팁 웹앱이에요.

- 앱: https://knut-trio.github.io/knutips-web/
- 디자인 시스템: https://knut-trio.github.io/knutips-web/design-system/ (쓰는 법: [docs/design-system.md](docs/design-system.md))

## 기술

화면(`frontend/`)은 React + TypeScript + Vite로, 백엔드(`backend/`)는 Spring Boot + MySQL로 만들어요. 백엔드는 챗봇 화면만 써서, 다른 화면을 고칠 때는 켜지 않아도 돼요.

## 내 컴퓨터에서 열기

Node.js 22.22 이상이 필요해요.

```bash
cd frontend
npm install
npm start
```

http://localhost:5180 을 열면 돼요. 파일을 고치면 화면이 바로 바뀌어요.

| 명령 | 하는 일 |
|---|---|
| `npm start` | 개발용 서버를 켜요 |
| `npm test` | 빌드한 뒤 휴대폰·PC 크기로 화면을 시험해요 (`npm start`는 끄고 돌려요) |
| `npm run build` | 타입을 검사하고 배포용 파일을 `dist/`에 만들어요 |

## 백엔드 켜기

Docker만 있으면 서버와 DB가 함께 켜져요.

```bash
cd backend
docker compose up -d --build
```

| 주소 | 내용 |
|---|---|
| http://localhost:8081/api/tips | 꿀팁 목록 |
| http://localhost:8081/api/tips/facility-01 | 꿀팁 하나의 상세 내용. 없으면 404예요 |
| http://localhost:8081/api/notices | 모아 둔 학교 공지 중 최근 100개. `?board=ACADEMIC`(학사), `SCHOLARSHIP`(장학), `GENERAL`(일반), `DORMITORY`(충주생활관), `DEPT_352`(컴퓨터공학과) 같은 `NoticeBoard.java`의 이름으로 골라요. `labels`에 마감일과 대상(학생 상태, 학년, 학과)이 있어요 |
| http://localhost:8081/api/notices/departments | 학생이 고를 수 있는 학과 이름. 공지 게시판이 없는 학과도 있어요 |
| http://localhost:8081/api/bus/arrivals | 학교와 터미널 정류장으로 오고 있는 버스. 남은 시간(`seconds`)과 정류장 수(`stops`)를 줘요. 인증키(`TAGO_KEY`)가 없거나 읽지 못하면 503이고, 화면에는 시간표만 나와요 |
| http://localhost:8081/api/search | 질문과 뜻이 가까운 꿀팁과 공지를 5개까지 찾아요. 주소창에서는 안 되고 아래처럼 보내요 |
| http://localhost:8081/api/picks | 묻지 않아도 먼저 보여 줄 공지 3개. 마감이 남고 학생에게 해당하는 것만, 마감이 가까운 순서로 줘요. `interests`(고른 관심사)를 보내면 그 주제의 공지가 앞에 와요. 대상을 읽지 못한 공지는 뒤에 와요. 학생 정보만 보내고(없으면 `{}`) AI는 쓰지 않아요 |
| http://localhost:8081/api/chat | 찾은 자료만 보고 답해요. 보내는 방법은 찾기와 같아요 |
| http://localhost:8081/api/chat/stream | 답을 만드는 과정(`SEARCH` → `WRITE` → `CHECK`)을 한 줄씩 보내고, 마지막 줄에 답을 보내요. 챗봇 화면이 써요 |

끌 때는 `docker compose down`을 실행해요.

챗봇 화면(http://localhost:5180/chat.html)은 `/api`로 보낸 질문을 8081로 넘겨요. 학교 서버에서도 화면이 `/api`를 백엔드로 넘겨요(`frontend/nginx.conf`). 앱 주소(GitHub Pages)에는 백엔드가 없어서 챗봇이 "준비 중"으로 나와요.

내 컴퓨터에서는 학교 공지를 저절로 모으지 않아서 처음에는 목록이 비어 있어요. 켜면서 한 번 모으려면 `NOTICE_COLLECT_ON_START=true docker compose up -d --build`로 켜요. 게시판마다 첫 쪽만 1초 간격으로 읽고, 처음에는 글이 400개 가까이 되어서 10분쯤 걸려요. 이미 저장한 글은 다시 열지 않아서, 학교가 나중에 고친 내용은 반영되지 않아요.

버스 실시간 도착은 [국토교통부 버스도착정보](https://www.data.go.kr/data/15098530/openapi.do)의 인증키가 필요해요. 무료이고 신청하면 바로 승인돼요. 키를 환경변수 `TAGO_KEY`에 넣고 서버를 켜요. 키는 GitHub에 올리지 않아요. 하루에 10,000번까지 물을 수 있어서 서버가 30초에 한 번만 물어요.

이름표는 본문에 적힌 것만 읽어요. `labels`의 값이 `null`이거나 비어 있으면 "조건 없음"이 아니라 "원문 확인 필요"예요. 첨부파일 안의 내용은 읽지 않아요.

찾기와 답하기는 이 컴퓨터에서 도는 AI가 필요해요. [Ollama](https://ollama.com)를 켜고 `ollama pull bge-m3`(찾기, 1.2GB)와 `ollama pull qwen3:4b`(답하기, 2.5GB)로 모델을 받아요. AI가 꺼져 있으면 이 둘만 503이 나오고 나머지는 그대로 돼요.

```bash
curl http://localhost:8081/api/search -H 'Content-Type: application/json' -d '{"question": "복수전공 신청하고 싶어", "status": "ENROLLED", "grade": 3, "department": "컴퓨터학부"}'
```

`question`만 꼭 있으면 돼요. 학생 정보를 넣으면 대상이 아닌 공지를 빼요. `status`는 `ENROLLED`(재학), `ON_LEAVE`(휴학), `RETURNING`(복학), `NEW`(신입·편입), `GRADUATING`(졸업예정) 중 하나예요. `entryYear`(입학한 해, 23학번이면 2023)는 챗봇이 답을 고를 때만 봐요. `interests`(고른 관심사)는 추천과 일상 대화에 써요. `/api/chat`에 `previous`(바로 앞에 한 질문)를 함께 보내면 "그거 언제까지야?"처럼 이어서 물어도 알아들어요. 마감이 지난 공지는 늘 빼요. 질문과 학생 정보는 저장하지 않아요. 줄임말과 학교 말은 온톨로지(`backend/src/main/resources/ontology.json`)로 이어요. 서버를 켠 뒤 첫 질문은 자료를 읽느라 10초쯤 걸려요.

온톨로지는 학생이 쓰는 말, 학교가 쓰는 말, 주제 사이의 관계를 적은 사전이에요. 챗봇이 못 알아듣는 말이 있으면 여기에 더해요.

| 항목 | 뜻 | 예 |
|---|---|---|
| `name` | 학교 공지에 쓰는 말 | `국가장학금` |
| `words` | 학생이 쓰는 말 | `국장` |
| `parent` | 더 넓은 주제 | `장학금` |
| `titles` | 공지 제목에 있으면 같은 주제로 보는 말 | `장학` |
| `boards`, `tips` | 여기에 있는 글은 모두 이 주제 | `DORMITORY`, `dorm` |
| `interests` | 이 관심사를 고른 학생에게 먼저 추천할 주제 | `scholar` |
| `within` | 이 주제를 함께 물을 때만 읽기 | "신청"은 `생활관`과 함께일 때만 `모집` |

답하기(`/api/chat`)의 `status`는 다섯 중 하나예요. 답의 날짜·숫자가 자료에 있는지 서버가 보고, 질문에 맞는 답인지 AI가 한 번 더 읽어요.

| `status` | 뜻 |
|---|---|
| `ANSWERED` | 확인을 통과한 답이에요. `sources`는 답에 쓴 자료예요 |
| `LINKS_ONLY` | 확인을 통과하지 못해서 답은 버렸어요. `sources`는 질문의 주제와 맞는 자료이고, 없으면 찾은 자료 전부예요 |
| `NOT_FOUND` | 자료가 없어요 |
| `NOTICES` | "오늘 올라온 공지 뭐야?"처럼 날짜로 묻는 질문이에요. AI 없이 올라온 날로 골라요 |
| `TALK` | 인사, 날짜 질문 같은 일상 대화예요. 자료 없이 AI가 답해요. 학생 정보와 관심사를 보내면 그것도 보고 답하고, "내가 누구야?"에는 AI 없이 그 정보를 그대로 보여 줘요 |

한 기기에서 1분에 5번, 하루에 50번까지 물을 수 있어요. 같은 인터넷 주소는 1분에 30번까지 받고, 서버는 한 번에 하나씩 답하며 10개까지 기다리게 해요. 넘으면 429와 까닭(`limit`: `MINUTE`, `DAY`, `BUSY`)을 줘요. 횟수는 서버 메모리에만 있어서 다시 켜면 0부터 세요. 숫자는 `ChatLimiter`에서 바꿔요.

확인을 통과해도 틀릴 수 있으니, 화면에는 `sources`의 원문 링크를 꼭 함께 보여 줘요. 답을 쓰는 모델은 `CHAT_MODEL=qwen3.6:27b docker compose up -d`처럼 바꿀 수 있어요. 큰 모델은 답이 더 정확하지만 느려요. 작은 모델(`qwen3:4b`)은 "통금 시간"을 외박 신청 마감 시간으로 잘못 답한 적이 있어서, 학교 컴퓨터에서는 `qwen3.6:27b`를 써요. 작은 모델은 개발할 때만 써요.

구글 계정마다 학교 정보, 관심사, 저장한 꿀팁, 챗봇 대화, 사과마을, 읽은 공지를 DB에 저장해요. 이메일, 이름, 사진은 저장하지 않아요. 화면은 `frontend/src/lib/member.ts`로 이 주소를 써요. 브라우저에는 바로 읽을 사본만 두고, 앱을 열거나 다시 볼 때 서버의 것으로 맞춰요. github.io 주소에는 서버가 없어서 모두 브라우저에만 저장돼요.

| 주소 | 하는 일 |
|---|---|
| `POST /api/login` | 구글 로그인 버튼이 준 `credential`을 확인하고 로그인 쿠키를 줘요. 처음이면 회원이 돼요 |
| `DELETE /api/login` | 이 기기에서 로그아웃해요 |
| `GET /api/me` | 내 정보. `interests`가 `null`이면 아직 고르지 않은 거예요. `savedTips`는 나중에 저장한 것부터예요 |
| `PUT /api/me/student` | 학교 정보를 통째로 바꿔요. 예: `{"status": "ENROLLED", "grade": 3, "department": "컴퓨터공학과", "entryYear": 2023}` |
| `PUT /api/me/interests` | 관심사를 통째로 바꿔요. 예: `["scholar", "dorm"]` |
| `PUT`, `DELETE /api/me/saved-tips/{꿀팁 id}` | 꿀팁을 저장하거나 저장을 풀어요 |
| `PUT`, `DELETE /api/me/data/{이름}` | 화면이 쓰는 JSON을 그대로 맡기거나 지워요. 이름은 `village`(사과마을), `readMail`(읽은 중요 공지), `seenPicks`(이미 본 추천), `chat.번호`(대화 하나)이고 50개까지예요. `GET /api/me`의 `data`로 돌려줘요 |
| `DELETE /api/me` | 탈퇴해요. DB에 있는 내 정보를 모두 지우고 모든 기기에서 로그아웃해요 |

로그인한 회원끼리 QR로 친구가 돼요. 친구에게는 구글 이름 대신 직접 정한 별명을 보여 주고, 학과는 공개한 사람 것만 보여 줘요.

| 주소 | 하는 일 |
|---|---|
| `GET /api/friends` | 내 별명(`nickname`, 정하기 전에는 `null`), 학과 공개 여부(`showDepartment`), 친구 목록(`friends`). 나중에 사귄 친구부터이고, 누티가 입은 옷(`wear`)도 줘요 |
| `PUT /api/friends/me` | 별명과 학과 공개 여부를 바꿔요. 예: `{"nickname": "사과도둑", "showDepartment": false}`. 별명은 글자와 숫자로 2~10자이고, 다른 회원과 같아도 돼요 |
| `POST /api/friends/invite` | QR에 넣을 값(`code`)과 쓸 수 있는 시간(`seconds`, 10분)을 줘요. 10분 안에는 여러 명이 찍을 수 있고, 새로 만들면 앞의 QR은 쓸 수 없어요 |
| `POST /api/friends/invite/look` | 찍은 QR이 누구 것인지 봐요. `{"code": "..."}`를 보내면 별명, 사이(`relation`: `STRANGER`, `FRIEND`, `ME`), 누티가 입은 옷(`wear`)을 줘요 |
| `POST /api/friends` | `{"code": "..."}`를 보내면 그 QR의 주인과 바로 친구가 돼요. 내 QR이면 400이에요 |
| `DELETE /api/friends/{id}` | 친구를 끊어요. `id`는 친구 목록에 있어요. 서로의 목록에서 사라져요 |

별명을 정하지 않고 QR을 만들거나 친구가 되려 하면 409, 없거나 시간이 지난 QR이면 404예요. 탈퇴하면 별명, QR, 친구 관계도 지워져요.

로그인은 30일 동안 이어지고, 로그인하지 않았으면 401이에요. 쿠키는 `Secure`라서 `https` 주소나 `localhost`에서만 돼요. 서버를 직접 실행할 때는 `GOOGLE_CLIENT_ID`에 화면의 `VITE_GOOGLE_CLIENT_ID`와 같은 값을 넣어요. 비어 있으면 아무도 로그인하지 못해요.

코드를 고치면서 볼 때는 Java 21이 필요해요. DB만 Docker로 켜고 서버는 직접 실행해요.

```bash
docker compose up -d db
./gradlew bootRun
```

`./gradlew test`는 시험용 MySQL을 따로 켜서 시험해요. Docker가 켜져 있어야 해요.

| 위치 (`backend/` 안) | 내용 |
|---|---|
| `src/main/java/com/knutips/tip/` | 꿀팁 넣기(`TipImporter`)와 조회 주소(`TipController`) |
| `src/main/java/com/knutips/notice/` | 학교 공지 모으기(`NoticeCollector`), 학교 화면 읽기(`SchoolPage`), 본문에서 이름표 읽기(`NoticeLabels`), 조회 주소(`NoticeController`) |
| `src/main/java/com/knutips/search/` | 대상이 아닌 공지 거르기(`Student`), 뜻이 가까운 자료 찾기(`SearchService`), 먼저 보여 줄 공지 고르기(`PickController`) |
| `src/main/java/com/knutips/chat/` | 자료로 답하기(`ChatService`), 답의 날짜·숫자 확인(`AnswerChecker`) |
| `src/main/java/com/knutips/member/` | 회원. 구글 로그인 확인(`GoogleLogin`), 내 정보·저장·탈퇴(`MemberService`), 주소(`MemberController`) |
| `src/main/java/com/knutips/friend/` | 친구. 별명·QR·친구 목록(`FriendService`), 주소(`FriendController`) |
| `src/main/java/com/knutips/bus/` | 버스 실시간 도착 읽기(`BusClient`)와 잠깐 기억하기(`BusService`) |
| `src/main/java/com/knutips/ai/` | AI 부르기(`OllamaClient`) |
| `src/main/resources/db/migration/` | DB 표를 만드는 파일. 이미 합친 파일은 고치지 말고 `V2__`처럼 새로 만들어요 |

## 폴더

화면 코드의 위치예요. 모두 `frontend/` 안이에요.

| 위치 | 내용 |
|---|---|
| `src/main.tsx` | 주소마다 어떤 화면을 보여 줄지 정해요 |
| `src/pages/` | 화면. `Home`(홈), `Category`(분류), `Tip`(상세), `Map`(지도), `Chat`(챗봇)과 화면마다 CSS가 있어요 |
| `src/components/` | 여러 화면이 함께 쓰는 부품 (메뉴, 상단 바, 카드, 아이콘, 안내) |
| `src/map/` | 지도 그림. 캠퍼스 그리기(`scene.ts`), 손으로 움직이기(`CampusMap`), 층 그림(`FloorStack`), 길 계산(`route.ts`)과 길찾기 칸(`Directions`), 내 위치(`location.ts`) |
| `src/village/` | 프로필에 나오는 집과 사과마을의 3D 모양(`models.ts`)과 움직임(`scene.ts`). 사과, 꾸미기, 옷 규칙은 `src/lib/village.ts`에 있어요 |
| `src/lib/` | 함께 쓰는 기능 (내용 읽기, 챗봇에 묻기, 저장, 안내 띄우기, 보던 자리 되살리기) |
| `src/styles/tokens.css` | 색·글자·간격 기준. 값은 여기서만 바꿔요 |
| `src/styles/components.css` | 여러 화면에서 함께 쓰는 부품의 모양 |
| `design-system/` | 디자인 시스템 페이지 |
| `public/data/` | 화면에 나오는 내용 (분류, 꿀팁, 바로가기, 일정, 공지, 배너, 지도) |
| `public/assets/icons/category` | 대분류 아이콘 |
| `public/assets/icons/topic` | 소분류 그림 아이콘 |
| `public/assets/icons/line` | 선 아이콘 ([Lucide](https://lucide.dev), ISC 라이선스) |
| `public/assets/cards` | 꿀팁 카드 그림 (360×420) |
| `tests/` | 화면 테스트 |

화면을 만들기 전에 [docs/design-system.md](docs/design-system.md)를 읽어요.

## 내용 바꾸기

`frontend/public/data/`에 있어요. 꿀팁은 백엔드도 이 파일을 읽어서, 여기만 고치면 서버를 다시 만들 때 DB에도 들어가요.

- 꿀팁: `categories.json`에 대분류 → 소분류(`topics`) → 카드(`cards`) 순서로 들어 있어요. 카드의 `image`는 `public/assets/cards`의 파일 이름이면서 상세 내용의 이름이에요. 화면의 개수는 저절로 세요.
- 상세 내용: `tips.json`에서 카드 이름(예: `facility-01`)을 찾아 고쳐요. `content`(내용)는 꼭 있어야 하고, 나머지는 있을 때만 화면에 나와요. 고친 날을 `checked`에 적어요. 아직 모르는 건 지어내지 말고 `caution`에 적어요.
- 일정: 학사일정은 학교 서버에서 날마다 저절로 모아요. 국가장학금 마감처럼 학사일정에 없는 것만 `schedule.json`에 날짜 순서대로 넣어요. 그 파일의 학사일정은 서버에 닿지 못할 때만 나와요. 지난 일정은 저절로 사라져요.
- 배너: `banners.json`에 넣어요. `until` 날짜가 지나면 사라져요.
- 바로가기: `shortcuts.json`에서 `url`이 `null`이면 "준비 중"으로 나와요.
- 신입생 퀘스트: `quest.json`의 `stamps`에 이야기와 두 답, 관련 꿀팁이 있어요. 답의 `ending`을 바꾸면 엔딩이 나오는 횟수도 달라져요. 규칙은 `src/lib/quest.ts`에 있어요.
- 공지: `notices.json`은 `collectedOn` 날짜에 모은 목록이에요. 저절로 바뀌지 않아요. 학교 서버에서는 백엔드가 모은 학사·장학·일반·채용 공지를 여기에 합쳐 새것부터 5개를 보여 주고, 행사와 기숙사 탭을 더해요(`src/lib/notices.ts`).
- 버스: `bus.json`에 시간표가 있어요. 방학 날짜가 나오면 `breaks`에, 새해 공휴일은 `holidays`에 넣어요. `stopId`(정류장)와 `routes`(노선)는 실시간 버스를 고를 때 쓰는 충주시 번호예요.
- 건물과 시설: `buildings.json`에 건물 → 층(`floors`) → 시설(`facilities`) 순서로 들어 있어요. 층을 모르는 시설은 `unknownFloor`에 넣어요. `guide`는 학교 층별 안내에 적힌 이름이에요. 고친 날을 `checked`에 적어요.
- 지도 모양: `campus.json`은 [OpenStreetMap](https://www.openstreetmap.org/copyright) 자료(ODbL 1.0)로 만든 건물 윤곽, 층수, 길이에요. 손으로 고치지 않아요. 지도에 있는 출처 표시를 지우면 안 돼요.

## 학교 서버에 배포하기

`main`에 합치면 GitHub가 테스트하고 Docker 이미지를 만들어요. 화면이나 서버 중 바뀐 쪽만 테스트하고, PR에서 통과한 코드와 똑같으면 합친 뒤에는 다시 테스트하지 않아요. 그래서 합치기 전에 최신 `main`을 PR에 넣으면 더 빨리 올라가요. 학교 컴퓨터는 1분마다 새 이미지를 확인하고 받아서 다시 켜요.

화면, 백엔드, DB, AI가 함께 켜져요. 바깥에는 화면(8080)만 열려요. DB와 AI 버전은 저절로 바뀌지 않아요.

학교 컴퓨터에서 처음 한 번만 실행해요. Docker와 [NVIDIA Container Toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/latest/install-guide.html)(Docker가 그래픽카드를 쓰게 해 주는 도구)이 있어야 해요. AI 모델을 18GB쯤 받아서 처음에는 오래 걸려요.

```bash
git clone https://github.com/knut-trio/knutips-web.git
cd knutips-web
sudo ./deploy/install.sh
```

http://localhost:8080 을 열면 돼요. `deploy/`를 고쳤을 때는 `git pull` 뒤에 `install.sh`를 다시 실행해요.

- DB 비밀번호는 `install.sh`가 만들어서 `/opt/knutips/.env`에 넣어요. 이 파일을 지우면 서버가 DB에 들어가지 못해요. GitHub에 올리지 않아요.
- 버스 실시간 도착을 켜려면 `/opt/knutips/.env`에 `TAGO_KEY=인증키`를 한 줄 더하고 `install.sh`를 다시 실행해요. 없으면 시간표만 나와요.
- 학교 공지는 매일 8시와 18시에 저절로 모아요. 학교 전체 게시판 7개(충주생활관 포함)와 학과 게시판 58개의 둘째 쪽까지 보고 1년이 안 된 글만 모아요. 로그인해야 글이 보이는 학과 게시판(철도데이터사이언스전공, 철도인공지능전공)은 모으지 않아요. 시각은 `deploy/compose.yaml`의 `NOTICE_CRON`, 게시판은 `backend/`의 `NoticeBoard.java`에 있어요. 끄려면 `NOTICE_CRON`을 `"-"`로 바꿔요.
- 학사일정도 공지와 같은 시각에 이번 달부터 1년 뒤까지 모아서 통째로 바꿔요. 한 달이라도 읽지 못하면 있던 일정을 그대로 둬요. `GET /api/schedule`이 아직 끝나지 않은 일정을 줘요.
- 화면을 연 기록(접속 기록)은 남기지 않아요. 회원 정보나 지우는 때를 바꾸면 `frontend/src/pages/Privacy.tsx`의 개인정보 처리방침도 함께 고쳐요.
- 학과 공지는 그 학과 학생이나, 학과 이름을 쓰고 물은 사람에게만 보여 줘요.
- 문제가 생기면 `cd /opt/knutips` 뒤에 `sudo docker compose ps`와 `sudo docker compose logs server`를 봐요.

## 함께 작업하기

1. `main`에서 브랜치를 만들어요. (예: `feature/search`)
2. 고친 뒤 `frontend/`에서 `npm test`를 돌려요. 백엔드를 고쳤으면 `backend/`에서 `./gradlew test`를 돌려요.
3. PR을 올리고 팀원이 확인하면 `main`에 합쳐요.
4. `main`에 합치면 테스트를 거쳐 앱 주소에 자동으로 올라가요.
