# KNUTIPS

한국교통대 충주캠퍼스 학생들이 만드는 비공식 꿀팁 웹앱이에요.

- 앱: https://knut-trio.github.io/knutips-web/
- 디자인 시스템: https://knut-trio.github.io/knutips-web/design-system/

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
| `public/css/home.css`, `public/js/home.js` | 홈 화면 |
| `public/data/` | 화면에 나오는 내용 (분류, 바로가기, 일정, 공지, 배너) |
| `public/assets/icons/category` | 대분류 아이콘 |
| `public/assets/icons/topic` | 소분류 아이콘 |
| `tests/` | 화면 테스트 |

## 내용 바꾸기

- 일정: `schedule.json`에 날짜 순서대로 넣어요. 지난 일정은 저절로 사라져요.
- 배너: `banners.json`에 넣어요. `until` 날짜가 지나면 사라져요.
- 바로가기: `shortcuts.json`에서 `url`이 `null`이면 "준비 중"으로 나와요.
- 공지: `notices.json`은 `collectedOn` 날짜에 모은 목록이에요. 저절로 바뀌지 않아요.

## 함께 작업하기

1. `main`에서 브랜치를 만들어요. (예: `feat/tip-list`)
2. 고친 뒤 `npm test`를 돌려요.
3. PR을 올리고 팀원이 확인하면 `main`에 합쳐요.
4. `main`에 합치면 테스트를 거쳐 앱 주소에 자동으로 올라가요.
