// 신입생 퀘스트: /quest.html 은 시작 선택·스탬프판·완료, ?stamp=이름 은 할 일, ?stamp=이름&step=ask 는 확인 질문, ?game=이름 은 미니 게임.
// 화면이 바뀔 때마다 주소가 바뀌고, 진행 상황은 lib/quest.ts 에서 다시 읽는다.
import { t } from '../lib/i18n';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, Navigate, useLoaderData, useLocation, useNavigate, useSearchParams } from 'react-router';
import { PageBar } from '../components/PageBar';
import { Icon, LineIcon } from '../components/icons';
import { load } from '../lib/data';
import type { Card, QuestStamp, TipDetail } from '../lib/data';
import { gameUrl, stampUrl, tipUrl } from '../lib/links';
import { usePage } from '../lib/page';
import { clearFreshStamp, finishTutorial, freshStamp, readQuest, stamp as putStamp, startTutorial, updateQuest } from '../lib/quest';
import type { Quest as Progress, Reason } from '../lib/quest';
import { toast } from '../lib/toast';
import { MiniGame } from '../quest/MiniGame';
import { Nuti } from '../quest/NutiImage';
import { Right, Says } from '../quest/Says';

const ENOUGH = 4; // 방학에는 학생식당이 쉬어서, 이만큼 찍으면 마칠 수 있다
const REASONS = { time: '시간', place: '위치', price: '가격', gone: '없어졌어요' } as const satisfies Record<Reason, string>;

export async function loadQuest() {
  const [{ stamps, games }, categories, tips] = await Promise.all([load('quest'), load('categories'), load('tips')]);
  return { stamps, games, categories, tips, cards: categories.flatMap((category) => category.topics).flatMap((topic) => topic.cards) };
}
type Data = Awaited<ReturnType<typeof loadQuest>>;

// 스탬프판에서 왔으면 뒤로, 링크로 바로 들어왔으면 스탬프판을 연다
function useLeave() {
  const navigate = useNavigate();
  const { state } = useLocation();
  return () => { if (state?.board) navigate(-1); else navigate('/quest.html', { replace: true }); };
}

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

function Board({ data: { stamps, games }, quest }: { data: Data; quest: Progress }) {
  const navigate = useNavigate();
  const [fresh] = useState(freshStamp);
  useEffect(clearFreshStamp, []);
  const count = stamps.filter(({ id }) => quest.stamps.includes(id)).length;
  const next = stamps.find(({ id }) => !quest.stamps.includes(id));
  return (
    <>
      <h1>{t('신입생 튜토리얼')}</h1>
      <p>{t('하고 싶은 것부터 눌러요. 순서는 상관없어요.')}</p>
      <section className="notebook" aria-label={t('스탬프판')}>
        <div className="notebook-head">
          <p><small>{t('모은 스탬프')}</small><b className="stamp-count">{count} / {stamps.length}</b></p>
          <Nuti pose="guide" />
        </div>
        <ul className="stamps">
          {stamps.map(({ id, name, icon }) => {
            const state = quest.stamps.includes(id) ? 'done' : id === next?.id ? 'next' : 'left';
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
        </ul>
      </section>
      {count >= ENOUGH && !quest.tutorialFinishedAt && (
        <button type="button" className="button primary" onClick={() => { finishTutorial(); navigate('/quest.html', { replace: true }); }}>{t('튜토리얼 마치기')}</button>
      )}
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

function Done({ count, total }: { count: number; total: number }) {
  return (
    <div className="center">
      <Nuti pose="celebrate" />
      <h1>{t('튜토리얼 완료!')}</h1>
      <p>{t('이제 멋진 선배가 되어 볼까요?')}</p>
      <p className="count">{t('모은 스탬프')} {count} / {total}</p>
      <button type="button" className="button primary" onClick={() => toast(t('누티 키우기는 준비 중이에요'))}>{t('누티 키우기')}</button>
      <Link className="button" to="/category.html">{t('꿀팁 더 보기')}</Link>
      <Link className="text-link" to="/quest.html?view=board">{t('스탬프판 보기')}</Link>
    </div>
  );
}

// '교내 편의시설'에서 장소와 확인한 날이 있는 꿀팁 중 확인한 지 오래된 3개. 한 번 고른 3개는 저장해서 바뀌지 않게 한다.
function pickOldTips({ categories, tips }: Data): Card[] {
  const pool = categories.find(({ id }) => id === 'facility')!.topics.flatMap((topic) => topic.cards).filter(({ image }) => tips[image]?.place && tips[image].checked);
  const saved = readQuest().picks.flatMap((id) => pool.find(({ image }) => image === id) ?? []);
  if (saved.length === 3) return saved;
  const picks = pool.map((card) => ({ card, date: tips[card.image].checked!, luck: Math.random() }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.luck - b.luck).slice(0, 3).map(({ card }) => card);
  updateQuest({ picks: picks.map(({ image }) => image) });
  return picks;
}

const Facts = ({ tip, only }: { tip: TipDetail; only?: 'time' | 'place' }) => (
  <dl className="facts">
    {tip.place && only !== 'time' && <div><LineIcon name="map-pin" /><dt>{t('장소')}</dt><dd>{tip.place}</dd></div>}
    {tip.time && only !== 'place' && <div><LineIcon name="clock" /><dt>{t('시간')}</dt><dd>{tip.time}</dd></div>}
  </dl>
);

function TipPicker({ stamp, data }: { stamp: QuestStamp; data: Data }) {
  const [picks] = useState(() => pickOldTips(data));
  const { state } = useLocation();
  const leave = useLeave();
  return (
    <>
      <h1>{stamp.name}</h1>
      <Says pose="step">{stamp.task}</Says>
      <h2>{t('하나를 골라 확인해 주세요')}</h2>
      <ul className="link-list picks">
        {picks.map(({ image, title }) => (
          <li key={image}><Link to={`${stampUrl(stamp.id)}&tip=${image}`} replace state={state}><span>{title}</span><small>{t('{} 확인', data.tips[image].checked!.replaceAll('-', '.'))}</small></Link></li>
        ))}
      </ul>
      <button type="button" className="button" onClick={leave}>{t('나중에 할래요')}</button>
    </>
  );
}

function Task({ stamp, tipId, data, done }: { stamp: QuestStamp; tipId: string; data: Data; done: boolean }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const leave = useLeave();
  const tip = data.tips[tipId];

  function visited() {
    if (stamp.ask) navigate(`${stampUrl(stamp.id)}${stamp.tip ? '' : `&tip=${tipId}`}&step=ask`, { replace: true, state });
    else {
      putStamp(stamp.id, data.stamps.map(({ id }) => id));
      toast(t('스탬프를 찍었어요'));
      leave();
    }
  }

  return (
    <>
      <h1>{stamp.name}</h1>
      <Says pose="step">{stamp.task}</Says>
      {!stamp.tip && <h2>{data.cards.find(({ image }) => image === tipId)?.title}</h2>}
      <Facts tip={tip} />
      {tip.caution && <p className="caution"><LineIcon name="circle-alert" /><span>{tip.caution}</span></p>}
      <Link className="button" to={tipUrl(tipId)}><LineIcon name="lightbulb" />{t('꿀팁 보기')}</Link>
      {done ? <p className="count">{t('이미 찍은 스탬프예요.')}</p> : <button type="button" className="button primary" onClick={visited}>{t('다녀왔어요')}</button>}
      <button type="button" className="text-link" onClick={leave}>{done ? t('스탬프판으로') : t('나중에 할래요')}</button>
    </>
  );
}

function Ask({ stamp, tipId, data }: { stamp: QuestStamp; tipId: string; data: Data }) {
  const [changed, setChanged] = useState(false);
  const leave = useLeave();
  const tip = data.tips[tipId];

  function answer(reason?: Reason) {
    putStamp(stamp.id, data.stamps.map(({ id }) => id), { tip: tipId, answer: reason ? 'changed' : 'right', ...(reason && { reason }) });
    toast(t('알려 줘서 고마워요'));
    leave();
  }

  return (
    <div className="center">
      <Nuti pose="ask" />
      <h1 aria-live="polite">{changed ? t('무엇이 달라졌나요?') : stamp.ask}</h1>
      {!changed && (stamp.show || !stamp.tip) && <Facts tip={tip} only={stamp.show} />}
      {changed ? (
        <div className="pair" role="group" aria-label={t('달라진 점')}>
          {(Object.keys(REASONS) as Reason[]).map((reason) => <button key={reason} type="button" className="button" onClick={() => answer(reason)}>{t(REASONS[reason])}</button>)}
        </div>
      ) : (
        <div className="pair">
          <button type="button" className="button" onClick={() => answer()}>{t('맞아요')}</button>
          <button type="button" className="button" onClick={() => setChanged(true)}>{t('달라졌어요')}</button>
        </div>
      )}
      <p className="small">{t('답은 이 브라우저에만 저장돼요. 어느 쪽이든 스탬프를 찍어요.')}</p>
    </div>
  );
}

export function Quest() {
  const data = useLoaderData<typeof loadQuest>();
  const [params] = useSearchParams();
  const [quest] = useState(readQuest);
  const stamp = data.stamps.find(({ id }) => id === params.get('stamp'));
  const game = data.games.find(({ id }) => id === params.get('game'));
  const inside = stamp ?? game;
  usePage('quest', inside ? `${inside.name} · KNUTIPS` : t('신입생 퀘스트 · KNUTIPS'));
  if (quest.path === 'test') return <Navigate to="/quest-test.html" replace />;

  const picked = params.get('tip');
  const tipId = stamp?.tip ?? (data.categories.find(({ id }) => id === 'facility')!.topics.some(({ cards }) => cards.some(({ image }) => image === picked)) ? picked : null);
  const done = !!stamp && quest.stamps.includes(stamp.id);
  const count = data.stamps.filter(({ id }) => quest.stamps.includes(id)).length;

  let screen: ReactNode;
  if (game) screen = <><h1>{game.name}</h1><MiniGame game={game} cards={data.cards} /></>;
  else if (stamp && !tipId) screen = <TipPicker stamp={stamp} data={data} />;
  else if (stamp && tipId && stamp.ask && !done && params.get('step') === 'ask') screen = <Ask stamp={stamp} tipId={tipId} data={data} />;
  else if (stamp && tipId) screen = <Task stamp={stamp} tipId={tipId} data={data} done={done} />;
  else if (!quest.path) screen = <Choose />;
  else if (quest.tutorialFinishedAt && params.get('view') !== 'board') screen = <Done count={count} total={data.stamps.length} />;
  else screen = <Board data={data} quest={quest} />;

  return (
    <>
      <PageBar back={inside ? '/quest.html' : '/'} />
      <main className="quest-main">{screen}</main>
    </>
  );
}
