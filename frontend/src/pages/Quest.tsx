// 신입생 퀘스트: /quest.html 은 시작 선택·스탬프판·엔딩, ?view=board 는 마친 뒤의 스탬프판, ?view=types 는 누티 다섯 유형, ?stamp=이름 은 이야기, ?game=이름 은 미니 게임.
// 화면이 바뀔 때마다 주소가 바뀌고, 진행 상황은 lib/quest.ts 에서 다시 읽는다.
import { t } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, Navigate, useLoaderData, useLocation, useNavigate, useSearchParams } from 'react-router';
import { PageBar } from '../components/PageBar';
import { Icon, LineIcon } from '../components/icons';
import { load } from '../lib/data';
import type { QuestEnding, QuestStamp } from '../lib/data';
import { asset, gameUrl, stampUrl } from '../lib/links';
import { usePage } from '../lib/page';
import { choose, clearFreshStamp, endingOf, freshStamp, readQuest, restartTutorial, startTutorial, updateQuest } from '../lib/quest';
import type { Quest as Progress } from '../lib/quest';
import { MiniGame } from '../quest/MiniGame';
import { Nuti } from '../quest/NutiImage';
import { Right, Says } from '../quest/Says';
import { Tips } from '../quest/Tips';
import { endingPose } from '../quest/nuti';

export async function loadQuest() {
  const [{ stamps, endings, games }, categories] = await Promise.all([load('quest'), load('categories')]);
  return { stamps, endings, games, cards: categories.flatMap((category) => category.topics).flatMap((topic) => topic.cards) };
}
type Data = Awaited<ReturnType<typeof loadQuest>>;

function Choose() {
  const navigate = useNavigate();
  return (
    <div className="center">
      <Nuti pose="choose" />
      <h1>{t('학교, 얼마나 알아요?')}</h1>
      <p>{t('나에게 맞는 시작을 골라 주세요.')}</p>
      <button type="button" className="button primary" onClick={() => { startTutorial(); navigate('/quest.html', { replace: true }); }}>{t('처음이에요')}</button>
      <button type="button" className="button" onClick={() => { updateQuest({ path: 'test' }); navigate('/quest-test.html', { replace: true }); }}>{t('좀 알아요')}</button>
      <p className="small">{t('처음이면 스탬프를 모으고, 좀 알면 5문제를 풀어요.')}</p>
      <p className="small">{t('진행 상황은 이 브라우저에만 저장돼요.')}</p>
    </div>
  );
}

function Board({ data: { stamps, games }, quest, ending }: { data: Data; quest: Progress; ending: QuestEnding | undefined }) {
  const [fresh] = useState(freshStamp);
  useEffect(clearFreshStamp, []);
  // 완료 도장은 다 모은 뒤 스탬프판을 처음 열 때만 쾅 찍고, 그다음부터는 찍힌 채로 보여 준다
  const [slam] = useState(!!ending && !quest.stamped);
  useEffect(() => { if (slam) updateQuest({ stamped: true }); }, [slam]);
  const next = stamps.find(({ id }) => !(id in quest.choices));
  return (
    <>
      <h1>{t('신입생 튜토리얼')}</h1>
      <p>{t('이야기를 골라 스탬프를 모으면 나를 닮은 누티를 만나요.')}</p>
      <section className={`notebook${ending ? ' complete' : ''}${slam ? ' slam' : ''}`} aria-label={t('스탬프판')}>
        <div className="notebook-head">
          <p><small>{t('모은 스탬프')}</small><b className="stamp-count">{stamps.filter(({ id }) => id in quest.choices).length} / {stamps.length}</b></p>
          <Nuti pose="guide" />
        </div>
        <div className="stamp-area">
          <ul className="stamps">
            {stamps.map(({ id, name, icon }) => {
              const state = id in quest.choices ? 'done' : id === next?.id ? 'next' : 'left';
              return (
                <li key={id}>
                  <Link className={`stamp ${state}${id === fresh ? ' fresh' : ''}`} to={stampUrl(id)} state={{ board: true }}>
                    <span className="stamp-ink"><LineIcon name={icon} />{state === 'done' && <Right />}</span>
                    <b>{name}</b>
                    <small>{state === 'done' ? t('찍었어요') : state === 'next' ? t('지금 추천') : t('남았어요')}</small>
                  </Link>
                </li>
              );
            })}
            <li>
              {ending ? (
                <Link className="stamp mine" to="/quest.html"><Nuti pose={endingPose(ending.id)} /><b>{ending.name}</b><small>{t('내 누티')}</small></Link>
              ) : (
                <div className="stamp left"><span className="stamp-ink" aria-hidden="true">?</span><b>{t('내 누티')}</b><small>{t('다 모으면 만나요')}</small></div>
              )}
            </li>
          </ul>
          {ending && <img className="complete-mark" src={asset('complete.webp')} alt={t('스탬프를 모두 모았어요')} width={900} height={429} />}
        </div>
        {ending && <Link className="button" to="/quest.html?view=types">{t('다른 누티 유형 보기')}</Link>}
      </section>
      <section className="games" aria-labelledby="games-title">
        <h2 id="games-title">{t('미니 게임')}</h2>
        <p>{t('짧은 문제로 미리 연습해요. 안 해도 스탬프는 모을 수 있어요.')}</p>
        <ul className="link-list">
          {games.map(({ id, name, icon }) => (
            <li key={id}><Link to={gameUrl(id)}><Icon name={icon} /><span>{name}</span><small>{quest.games.includes(id) ? t('완료 · 다시 하기') : t('해 보기')}</small></Link></li>
          ))}
        </ul>
      </section>
    </>
  );
}

// 답을 고르면 바로 스탬프를 찍고, 그 뒤의 이야기와 관련 꿀팁을 보여 준다
function Story({ stamp, data: { stamps, cards } }: { stamp: QuestStamp; data: Data }) {
  const [quest, setQuest] = useState(readQuest);
  const navigate = useNavigate();
  const { state } = useLocation();
  const onward = useRef<HTMLAnchorElement>(null);
  const picked = stamp.choices[quest.choices[stamp.id]];
  const next = stamps.find(({ id }) => !(id in quest.choices));

  function pick(index: number) {
    choose(stamp.id, index);
    setQuest(readQuest());
    window.scrollTo(0, 0);
  }
  // 누른 단추가 사라지므로, 키보드 자리를 다음 단추로 옮긴다
  const chosen = useRef(!!picked);
  useEffect(() => {
    if (picked && !chosen.current) onward.current?.focus({ preventScroll: true });
    chosen.current = !!picked;
  }, [picked]);

  return (
    <>
      <h1>{stamp.name}</h1>
      <Says pose={picked ? 'correct' : 'think'}>{picked ? picked.after : stamp.story}</Says>
      {!picked ? (
        <ul className="options story-options">
          {stamp.choices.map(({ text }, index) => (
            <li key={text}><button type="button" className="option" onClick={() => pick(index)}><b aria-hidden="true">{'AB'[index]}</b><span>{text}</span></button></li>
          ))}
        </ul>
      ) : (
        <div className="story-after">
          <p className="count">{t('스탬프를 찍었어요')} · {stamps.filter(({ id }) => id in quest.choices).length} / {stamps.length}</p>
          <section aria-labelledby="story-tips">
            <h2 id="story-tips">{t('관련 꿀팁')}</h2>
            <Tips ids={stamp.tips} cards={cards} />
          </section>
          {next
            ? <Link ref={onward} className="button primary" to={stampUrl(next.id)} state={state} replace>{t('다음 이야기')}</Link>
            : <Link ref={onward} className="button primary" to="/quest.html" replace>{t('내 누티 만나기')}</Link>}
        </div>
      )}
      {/* 스탬프판에서 왔으면 뒤로 간다. 다 모은 뒤에는 뒤에 엔딩이 있어서 스탬프판을 바로 연다 */}
      <button type="button" className="text-link" onClick={() => { if (next && state?.board) navigate(-1); else navigate('/quest.html?view=board', { replace: true }); }}>{t('스탬프판으로')}</button>
    </>
  );
}

function Ending({ ending }: { ending: QuestEnding }) {
  const navigate = useNavigate();
  return (
    <div className="center ending">
      <p className="count">{t('내가 고른 답을 닮은 누티')}</p>
      <Nuti pose={endingPose(ending.id)} />
      <h1>{ending.name}</h1>
      <p>{ending.text}</p>
      <Link className="button primary" to="/quest.html?view=board">{t('스탬프판으로 돌아가기')}</Link>
      <Link className="button" to="/category.html">{t('꿀팁 더 보기')}</Link>
      <button type="button" className="text-link" onClick={() => { restartTutorial(); navigate('/quest.html?view=board', { replace: true }); }}>{t('처음부터 다시 고르기')}</button>
    </div>
  );
}

// 다 모은 뒤에 구경하는 누티 다섯 유형. 내 누티에는 표시를 붙인다
const Types = ({ endings, mine }: { endings: QuestEnding[]; mine: QuestEnding }) => (
  <>
    <h1>{t('누티 유형 5가지')}</h1>
    <p>{t('이야기에서 어떤 답을 고르느냐에 따라 만나는 누티가 달라요.')}</p>
    <ul className="types">
      {endings.map((ending) => (
        <li key={ending.id} className={ending === mine ? 'mine' : undefined}>
          <Nuti pose={endingPose(ending.id)} />
          <div>
            <h2>{ending.name}{ending === mine && <small>{t('내 누티')}</small>}</h2>
            <p>{ending.text}</p>
          </div>
        </li>
      ))}
    </ul>
    <Link className="button primary" to="/quest.html?view=board" replace>{t('스탬프판으로')}</Link>
  </>
);

export function Quest() {
  const data = useLoaderData<typeof loadQuest>();
  const [params] = useSearchParams();
  const [quest] = useState(readQuest);
  const stamp = data.stamps.find(({ id }) => id === params.get('stamp'));
  const game = data.games.find(({ id }) => id === params.get('game'));
  const inside = stamp ?? game;
  usePage('quest', inside ? `${inside.name} · KNUTIPS` : t('신입생 퀘스트 · KNUTIPS'));
  if (quest.path === 'test') return <Navigate to="/quest-test.html" replace />;

  const result = endingOf(data.stamps, quest.choices);
  const ending = data.endings.find(({ id }) => id === result);

  const types = params.get('view') === 'types';

  let screen: ReactNode;
  if (game) screen = <MiniGame game={game} cards={data.cards} />;
  else if (stamp) screen = <Story stamp={stamp} data={data} />;
  else if (!quest.path) screen = <Choose />;
  else if (ending && types) screen = <Types endings={data.endings} mine={ending} />;
  else if (ending && params.get('view') !== 'board') screen = <Ending ending={ending} />;
  else screen = <Board data={data} quest={quest} ending={ending} />;

  return (
    <>
      <PageBar back={types || (inside && ending) ? '/quest.html?view=board' : inside ? '/quest.html' : '/'} />
      <main className="quest-main">{screen}</main>
    </>
  );
}
