# KNUTIPS 디자인 시스템

새 화면을 만들거나 고치기 전에 읽어요. 실제 모습은 [디자인 시스템 페이지](https://knut-trio.github.io/knutips-web/design-system/)에서 볼 수 있어요.

## 파일 위치

모두 `frontend/` 안에 있어요.

| 파일 | 내용 |
|---|---|
| `src/styles/tokens.css` | 색·글자·간격·모서리·그림자 값. **값은 여기에만 있어요** |
| `src/styles/components.css` | 여러 화면이 함께 쓰는 부품의 모양 |
| `src/components/` | 부품. 메뉴, 상단 바, 카드, 아이콘, 안내, 어두운 화면 단추 |
| `src/map/map.css` | 손으로 움직이는 캠퍼스 지도(`CampusMap`)의 모양. 지도 화면과 실력 테스트가 함께 써요 |
| `src/quest/nuti.ts` | 신입생 퀘스트에서 누티가 나오는 자리. `public/assets/nuti/자리이름.webp`를 넣거나 바꾸면 그림이 바뀌고, 없으면 기존 그림이 나와요 |
| `src/lib/` | 기능. 내용 읽기, 저장, 안내 띄우기, 보던 자리 되살리기 |
| `design-system/index.html` | 색, 글자, 부품, 아이콘을 눈으로 보는 페이지 |
| `public/assets/icons/category/` | 대분류 3D 아이콘 |
| `public/assets/icons/topic/` | 소분류 3D 아이콘 |
| `public/assets/icons/line/` | 선 아이콘 ([Lucide](https://lucide.dev)) |
| `public/assets/cards/` | 꿀팁 카드 그림 (360×420 webp) |
| `public/assets/logo-*.webp` | 글자 로고. 버건디와 크림 |
| `public/assets/app-*.png` | 앱 아이콘. 192·512는 둥근 모양, 180은 아이폰용, `maskable`은 안드로이드용 |

잘 만든 예시로 `src/pages/Tip.tsx`와 `src/pages/tip.css`를 봐요.

## 꼭 지킬 것

1. 화면 CSS에 색 코드(`#7a2430`)를 직접 쓰지 않아요. `var(--color-brand)`처럼 이름을 써요.
2. 이미 있는 부품을 먼저 써요. 두 화면 이상에서 쓸 때만 `components.css`에 새로 넣어요.
3. 새 부품을 넣으면 `design-system/index.html`에도 보여 줘요.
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
| `--color-text-soft` | 목록 제목처럼 조금 부드러운 글자 |
| `--color-sage-soft`, `--color-sage-text` | 고른 탭의 옅은 바탕과 진한 글자. `gold`, `blue`, `purple`도 있어요 |

`--sage`, `--sky`, `--mustard`, `--coral`은 그림이나 작은 강조에만 써요. `--map-`으로 시작하는 색은 지도 그림에만 써요.

## 글자와 간격

- 글꼴은 Pretendard 하나예요. 크기는 `--text-xs`부터 `--text-xl`까지예요.
- 화면 제목은 굵기 800, 소제목은 700~800, 본문은 400이에요.
- 간격은 4의 배수예요. `--space-1`(4px)부터 `--space-6`(24px)까지 써요.
- 휴대폰 화면의 좌우 여백은 `--space-4`, PC 내용 너비는 1080px까지예요.
- 카드와 단추 모서리는 `--radius-md`, 그림자는 `--shadow-card`예요.

## 부품

| 클래스 | 쓰는 곳 |
|---|---|
| `.page-bar` | 안쪽 화면의 상단 바 (뒤로, 로고, 메뉴, 어두운 화면). `<PageBar back="/" />`, 홈이 아닌 메뉴면 `current="지도"`처럼 적어요 |
| `.logo` | 글자 로고. 버건디 바탕에는 `<Logo color="cream" />`, 크림색이나 흰 바탕에는 `<Logo color="burgundy" />`를 써요. 버건디는 어두운 화면에서 크림으로 바뀌어요 |
| `.nav` | 메뉴. `<Nav current="홈" />` |
| `.language-picker`, `.language-menu` | 로그인과 프로필에는 `<LanguagePicker />`, 홈에는 `<LanguagePicker compact />`를 써요. 언어 이름은 해당 언어로 보여 줘요. |
| `.account-button` | 홈 상단의 로그인·로그아웃 단추. `<AccountButton />` |
| `.card-row`, `.card` | 꿀팁 카드. `<TipCard title="…" image="…" />` |
| `.tile`, `.tile-circle`, `.tile-row` | 아이콘과 이름. 대분류, 바로가기 |
| `.button`, `.button.primary` | 단추. `.primary`는 한 화면에 하나만 써요 |
| `.link-list` | 누르면 이동하는 목록 |
| `.student`, `.student-summary` | 학생 정보 넣는 칸과 요약 단추. `<StudentInfo student={…} onChange={…} />` |
| `.nickname`, `.switch` | 친구에게 보일 별명 칸과 켜고 끄는 줄. `<NicknameForm onSaved={…} onLoggedOut={…} />` |
| `.nuti` | 옷 입은 누티 그림. `<Nuti wear={…} pose="wave" />`, `pose`는 `wave`(손 흔들기), `stand`(서 있기), `face`(얼굴)예요. 크기는 화면 CSS에서 정해요. 3D를 못 그리는 기기에서는 기본 누티가 나와요 |
| `.caution` | 확인이 필요한 내용 안내 |
| `.section`, `.section-head`, `.more-link` | 홈의 구역과 제목 줄 |
| `.tabs` | 글자 탭. 고른 탭의 색은 화면 CSS에서 `--tab-soft`(바탕)와 `--tab-text`(글자)로 바꿔요 |
| `.list`, `.dday` | 제목과 날짜 목록(제목은 두 줄까지), 디데이 |
| `.toast` | 잠깐 뜨는 안내. `toast('문구')`로 띄워요 |
| `.mask-icon`, `.line-icon` | 선 아이콘. 글자색을 따라가요. `<LineIcon name="map-pin" />` |

```tsx
<Link className="button primary" to="/category.html">꿀팁 전체보기</Link>
<button type="button" className="button"><LineIcon name="bookmark" />저장</button>

<ul className="link-list"><li><Outside href="https://…">학교 안내 보기</Outside></li></ul>

<p className="caution"><LineIcon name="circle-alert" /><span>시간이 바뀔 수 있어요.</span></p>
```

앱 안에서 옮겨 갈 때는 `<Link>`, 바깥 사이트는 `<Outside>`를 써요.

## 새 화면 만들기

검색 화면을 예로 들면 이렇게 해요.

1. `src/pages/Search.tsx`를 만들어요.

```tsx
import { useLoaderData } from 'react-router';
import { PageBar } from '../components/PageBar';
import { load } from '../lib/data';
import { usePage } from '../lib/page';

export const loadSearch = () => load('categories');

export function Search() {
  const categories = useLoaderData<typeof loadSearch>();
  usePage('search', '검색 · KNUTIPS');
  return (
    <>
      <PageBar back="/" />
      <main>{categories.length}개 분류에서 찾아요</main>
    </>
  );
}
```

2. `src/pages/search.css`를 만들고 모든 내용을 `.page-search { … }` 안에 써요. 그래야 다른 화면의 모양이 바뀌지 않아요. 첫 줄에 `background: var(--color-canvas);`를 넣어요.
3. `src/main.tsx`에 `search.css`와 `{ path: '/search.html', loader: loadSearch, Component: Search }`를 더해요.
4. `vite.config.ts`의 `pages`에 `'search.html'`을 더해요. 빠뜨리면 링크로 바로 들어왔을 때 열리지 않아요.
5. `tests/search.spec.js`를 만들고 `npm test`를 돌려요.

내용은 `load()`로만 읽어요. 새 JSON 파일을 쓰면 `src/lib/data.ts`에 모양(타입)을 적어요.

## 그림과 아이콘

- 큰 그림은 둥글고 부드러운 무광 클레이 3D예요. 크림·세이지·파랑·버건디·머스터드·코랄 색을 써요.
- 그림 안에 글자, 로고, 실제 사람을 넣지 않아요.
- 작은 아이콘은 Lucide 선 아이콘만 써요. SVG를 `public/assets/icons/line/`에 넣고 `<LineIcon name="이름" />`으로 불러요.

카드 그림을 새로 그릴 때는 이 문장의 `[장면]`만 바꾸고, `public/assets/cards/`의 그림을 참고 그림으로 함께 넣어요.

```text
[장면], matte soft clay 3D render, rounded chunky shapes, warm soft daylight, gentle shadows, shallow depth of field, complete little scene filling the frame, main subject centered, muted palette of cream, sage green, dusty blue, maroon, mustard and coral, no text, no logos, no people
```

## 영어와 중국어

- 한국어가 기본이에요. 버튼, 안내, 접근성 문구는 `src/locales/messages.ts`에 영어와 중국어 간체를 나란히 적고 `t('저장')`처럼 불러요. 숫자나 이름이 들어가면 문장 전체를 번역하고 `t('{}개 선택', count)`처럼 값을 넘겨요.
- `public/data`에서 한국어를 추가하거나 바꾸면 원문 그대로를 키로 `src/locales/en.json`, `zh.json`에 번역을 넣어요. 화면은 계속 `load()`로 읽어요. 분류, 관심사, 찜은 표시 이름 대신 ID로 구분해요.
- 홈의 `notices.json`을 갱신한 뒤 `frontend/`에서 `node scripts/translate-notices.mjs`를 실행하면 새 제목만 로컬 Ollama의 `qwen3:4b`로 초벌 번역해요. 날짜, 금액, 기관명을 검토한 뒤 두 번역 파일을 함께 올려요. 실시간 챗봇 답변과 학교 원문은 이 작업에 포함되지 않아요.
- `npm test -- i18n`으로 번역 누락, 언어 전환, 찜과 관심사 유지를 확인해요.

## 올리기 전 확인

- [ ] 휴대폰(390px)과 PC(1440px)에서 넘치거나 겹치지 않아요
- [ ] 어두운 화면에서 글자가 잘 보여요
- [ ] 화면 CSS에 색 코드를 직접 쓰지 않았어요
- [ ] `npm test`를 통과해요
