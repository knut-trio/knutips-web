# KNUTIPS 디자인 시스템

새 화면을 만들거나 고치기 전에 읽어요. 실제 모습은 [디자인 시스템 페이지](https://knut-trio.github.io/knutips-web/design-system/)에서 볼 수 있어요.

## 파일 위치

| 파일 | 내용 |
|---|---|
| `public/css/tokens.css` | 색·글자·간격·모서리·그림자 값. **값은 여기에만 있어요** |
| `public/css/components.css` | 여러 화면이 함께 쓰는 부품 |
| `public/js/common.js` | 메뉴, 안내, 카드, 저장, 뒤로 가기, 어두운 화면 |
| `public/design-system/index.html` | 색, 글자, 부품, 아이콘을 눈으로 보는 페이지 |
| `public/assets/icons/category/` | 대분류 3D 아이콘 |
| `public/assets/icons/topic/` | 소분류 3D 아이콘 |
| `public/assets/icons/line/` | 선 아이콘 ([Lucide](https://lucide.dev)) |
| `public/assets/cards/` | 꿀팁 카드 그림 (360×420 webp) |

잘 만든 예시로 `public/tip.html`, `public/css/tip.css`, `public/js/tip.js`를 봐요.

## 꼭 지킬 것

1. 화면 CSS에 색 코드(`#7a2430`)를 직접 쓰지 않아요. `var(--color-brand)`처럼 이름을 써요.
2. 이미 있는 부품을 먼저 써요. 두 화면 이상에서 쓸 때만 `components.css`에 새로 넣어요.
3. 새 부품을 넣으면 `public/design-system/index.html`에도 보여 줘요.
4. 휴대폰은 앱처럼 하단 메뉴, 900px 이상 PC는 웹처럼 상단 메뉴로 보여요.
5. 어두운 화면에서도 글자가 잘 보여야 해요.
6. 누르는 곳은 높이 44px 이상으로 만들어요.
7. 글은 쉬운 말과 "~해요" 말투로 써요. 모르는 정보는 지어내지 않고 `.caution`에 적어요.

## 색

| 이름 | 쓰는 곳 |
|---|---|
| `--color-brand`, `--color-on-brand` | 가장 중요한 단추 바탕과 그 위 글자 |
| `--color-brand-text` | 강조 글자, 링크 |
| `--color-brand-soft` | 강조 상자 바탕 |
| `--color-page` | 홈 바탕 |
| `--color-canvas` | 분류·상세처럼 안쪽 화면 바탕 |
| `--color-surface`, `--color-card` | 구역 바탕, 카드 바탕 |
| `--color-icon-bg` | 아이콘과 그림 뒤 바탕 |
| `--color-line` | 얇은 구분선 |
| `--color-text`, `--color-text-sub` | 글자, 보조 글자 |

`--sage`, `--sky`, `--mustard`, `--coral`은 그림이나 작은 강조에만 써요.

## 글자와 간격

- 글꼴은 Pretendard 하나예요. 크기는 `--text-xs`부터 `--text-xl`까지예요.
- 화면 제목은 굵기 800, 소제목은 700~800, 본문은 400이에요.
- 간격은 4의 배수예요. `--space-1`(4px)부터 `--space-6`(24px)까지 써요.
- 휴대폰 화면의 좌우 여백은 `--space-4`, PC 내용 너비는 1080px까지예요.
- 카드와 단추 모서리는 `--radius-md`, 그림자는 `--shadow-card`예요.

## 부품

| 클래스 | 쓰는 곳 |
|---|---|
| `.page-bar` | 안쪽 화면의 상단 바 (뒤로, 로고, 메뉴, 어두운 화면) |
| `.nav` | 메뉴. `renderNav()`가 채워요 |
| `.card-row`, `.card` | 꿀팁 카드. `card()`로 만들어요 |
| `.tile`, `.tile-circle`, `.tile-row` | 아이콘과 이름. 대분류, 바로가기 |
| `.button`, `.button.primary` | 단추. `.primary`는 한 화면에 하나만 써요 |
| `.link-list` | 누르면 이동하는 목록 |
| `.caution` | 확인이 필요한 내용 안내 |
| `.section`, `.section-head`, `.more-link` | 홈의 구역과 제목 줄 |
| `.tabs`, `.list`, `.dday` | 글자 탭, 한 줄 목록, 디데이 |
| `.toast` | 잠깐 뜨는 안내. `toast()`로 띄워요 |
| `.mask-icon`, `.line-icon` | 선 아이콘. 글자색을 따라가요 |

```html
<a class="button primary" href="#">지도에서 보기</a>
<button type="button" class="button">저장</button>

<ul class="link-list"><li><a href="#">학교 안내 보기</a></li></ul>

<p class="caution"><span>시간이 바뀔 수 있어요.</span></p>
```

## 새 화면 만들기

1. `public/category.html`을 복사해 `public/새화면.html`을 만들어요. `<head>`, 상단 바, `#toast`는 그대로 두고 `<main>` 안만 바꿔요.
2. `category.css`, `category.js` 대신 `css/새화면.css`, `js/새화면.js`를 연결해요. CSS는 `body { background: var(--color-canvas); }`로 시작해요.
3. JS는 이렇게 시작해요.

```js
import { $, el, load, renderNav, setupBack, setupTheme } from './common.js';

renderNav('홈');
setupTheme();
setupBack();
```

4. `tests/새화면.spec.js`를 만들고 `npm test`를 돌려요.

## 그림과 아이콘

- 큰 그림은 둥글고 부드러운 무광 클레이 3D예요. 크림·세이지·파랑·버건디·머스터드·코랄 색을 써요.
- 그림 안에 글자, 로고, 실제 사람을 넣지 않아요.
- 작은 아이콘은 Lucide 선 아이콘만 써요. SVG를 `public/assets/icons/line/`에 넣고 `lineIcon('이름')`으로 불러요.

카드 그림을 새로 그릴 때는 이 문장의 `[장면]`만 바꾸고, `public/assets/cards/`의 그림을 참고 그림으로 함께 넣어요.

```text
[장면], matte soft clay 3D render, rounded chunky shapes, warm soft daylight, gentle shadows, shallow depth of field, complete little scene filling the frame, main subject centered, muted palette of cream, sage green, dusty blue, maroon, mustard and coral, no text, no logos, no people
```

## 올리기 전 확인

- [ ] 휴대폰(390px)과 PC(1440px)에서 넘치거나 겹치지 않아요
- [ ] 어두운 화면에서 글자가 잘 보여요
- [ ] 화면 CSS에 색 코드를 직접 쓰지 않았어요
- [ ] `npm test`를 통과해요
