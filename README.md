# KNUTIPS

한국교통대 충주캠퍼스 학생들이 만드는 비공식 꿀팁 웹앱이에요.

- 앱: https://knut-trio.github.io/knutips-web/
- 디자인 시스템: https://knut-trio.github.io/knutips-web/design-system/ (쓰는 법: [docs/design-system.md](docs/design-system.md))

## 내 컴퓨터에서 열기

```bash
npm install
npm start
```

http://localhost:5180 을 열면 돼요. 빌드 과정은 없어요. 파일을 고치고 새로고침하면 바로 보여요.

## 폴더

| 위치 | 내용 |
|---|---|
| `public/css/tokens.css` | 색·글자·간격 기준. 값은 여기서만 바꿔요 |
| `public/css/components.css` | 여러 화면에서 함께 쓰는 부품 |
| `docs/design-system.md` | 디자인 시스템 쓰는 법. 화면을 만들기 전에 읽어요 |
| `public/js/common.js` | 모든 화면이 함께 쓰는 메뉴·안내·어두운 화면 |
| `public/index.html`, `css/home.css`, `js/home.js` | 홈 화면 |
| `public/category.html`, `css/category.css`, `js/category.js` | 분류 화면 (`category.html?id=facility`) |
| `public/tip.html`, `css/tip.css`, `js/tip.js` | 상세 화면 (`tip.html?id=facility-01`) |
| `public/data/` | 화면에 나오는 내용 (분류, 바로가기, 일정, 공지, 배너) |
| `public/assets/icons/category` | 대분류 아이콘 |
| `public/assets/icons/topic` | 소분류 그림 아이콘 |
| `public/assets/icons/line` | 소분류 제목 옆 선 아이콘 ([Lucide](https://lucide.dev), ISC 라이선스) |
| `public/assets/cards` | 꿀팁 카드 그림 (360×420) |
| `tests/` | 화면 테스트 |

## 내용 바꾸기

- 꿀팁: `categories.json`에 대분류 → 소분류(`topics`) → 카드(`cards`) 순서로 들어 있어요. 카드의 `image`는 `assets/cards`의 파일 이름이면서 상세 내용의 이름이에요. 화면의 개수는 저절로 세요.
- 상세 내용: `tips.json`에서 카드 이름(예: `facility-01`)을 찾아 고쳐요. `content`(내용)는 꼭 있어야 하고, 나머지는 있을 때만 화면에 나와요. 고친 날을 `checked`에 적어요. 아직 모르는 건 지어내지 말고 `caution`에 적어요.
- 일정: `schedule.json`에 날짜 순서대로 넣어요. 지난 일정은 저절로 사라져요.
- 배너: `banners.json`에 넣어요. `until` 날짜가 지나면 사라져요.
- 바로가기: `shortcuts.json`에서 `url`이 `null`이면 "준비 중"으로 나와요.
- 공지: `notices.json`은 `collectedOn` 날짜에 모은 목록이에요. 저절로 바뀌지 않아요.

## 함께 작업하기

1. `main`에서 브랜치를 만들어요. (예: `feat/tip-list`)
2. 고친 뒤 `npm test`를 돌려요.
3. PR을 올리고 팀원이 확인하면 `main`에 합쳐요.
4. `main`에 합치면 테스트를 거쳐 앱 주소에 자동으로 올라가요.
