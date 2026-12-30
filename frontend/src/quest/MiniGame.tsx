// 미니 게임: 상황에 맞는 답을 고르는 짧은 문제. 스탬프와 완료에는 영향을 주지 않는다. 내용은 quest.json 의 games 에 있다.
import { t } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Link } from 'react-router';
import { LineIcon } from '../components/icons';
import type { Card, QuestChoice, QuestGame, QuestMatch } from '../lib/data';
import { useKept } from '../lib/kept';
import { asset, tipUrl } from '../lib/links';
import { finishGame } from '../lib/quest';
import { savedTips, toggleSaved } from '../lib/saved';
import { toast } from '../lib/toast';
import { Right, Says, Wrong } from './Says';

// say: 누티가 할 말, onSolved: 문제를 풀었을 때
type StepProps<Step> = { step: Step; solved: boolean; say: (text: string) => void; onSolved: () => void };

function Choice({ step: { options }, solved, say, onSolved }: StepProps<QuestChoice>) {
  const [picked, setPicked] = useState<string[]>([]);
  return (
    <ul className="options">
      {options.map(({ text, right, why }) => {
        const open = picked.includes(text);
        return (
          <li key={text}>
            <button type="button" className={`option${open ? (right ? ' right' : ' wrong') : ''}`} onClick={() => {
              setPicked([...picked, text]);
              say(right ? t('맞아요! {}', why) : t('다시 골라 볼까요? {}', why));
              if (right && !solved) onSolved();
            }}>{text}{open && (right ? <Right /> : <Wrong />)}</button>
          </li>
        );
      })}
    </ul>
  );
}

function Match({ step: { pairs }, say, onSolved }: StepProps<QuestMatch>) {
  const [matched, setMatched] = useState<string[]>([]);
  const [current, setCurrent] = useState(pairs[0].when);
  // 상황과 답이 같은 순서로 놓이지 않게 하나씩 민다
  const answers = [...pairs.slice(1), pairs[0]].filter(({ when }) => !matched.includes(when));

  function answer(pair: QuestMatch['pairs'][number]) {
    if (pair.when !== current) {
      say(t('이 상황에는 다른 것을 써요. 다시 골라 볼까요?'));
      return;
    }
    const next = [...matched, pair.when];
    setMatched(next);
    say(t('맞아요! {}', pair.why));
    const rest = pairs.find(({ when }) => !next.includes(when));
    if (rest) setCurrent(rest.when);
    else onSolved();
  }

  return (
    <>
      <ul className="options">
        {pairs.map(({ when, answer: right }) => {
          const done = matched.includes(when);
          return (
            <li key={when}>
              <button type="button" className={`option${done ? ' right' : ''}`} disabled={done} aria-pressed={!done && when === current} onClick={() => setCurrent(when)}>
                <span>{when}{done && <b>{right}</b>}</span>{done && <Right />}
              </button>
            </li>
          );
        })}
      </ul>
      {answers.length > 0 && (
        <div className="answers" role="group" aria-label={t('고를 수 있는 답')}>
          {answers.map((pair) => <button key={pair.when} type="button" className="answer" onClick={() => answer(pair)}>{pair.answer}</button>)}
        </div>
      )}
    </>
  );
}

function SaveTip({ card: { image, title } }: { card: Card }) {
  const [saved, setSaved] = useState(() => savedTips().includes(image));
  return (
    <button type="button" className="icon-button" aria-pressed={saved} aria-label={t('{} 저장', title)} onClick={() => {
      const next = toggleSaved(image);
      setSaved(next);
      toast(next ? t('저장했어요. 프로필과 꿀팁 전체보기에서 볼 수 있어요') : t('저장을 풀었어요'));
    }}><LineIcon name={saved ? 'bookmark-check' : 'bookmark'} /></button>
  );
}

function Finished({ game, cards, heading }: { game: QuestGame; cards: Card[]; heading: RefObject<HTMLHeadingElement | null> }) {
  return (
    <>
      <Says pose="correct">{t('끝까지 풀었어요!')}</Says>
      <div className="learned">
        <h2 ref={heading} tabIndex={-1}>{t('이것만 기억해요')}</h2>
        <p>{game.learned}</p>
      </div>
      <section aria-labelledby="game-tips">
        <h2 id="game-tips">{t('꿀팁 자세히 보기')}</h2>
        <ul className="game-tips">
          {game.tips.flatMap((id) => cards.find((card) => card.image === id) ?? []).map((card) => (
            <li key={card.image}>
              <Link to={tipUrl(card.image)}><img src={asset(`cards/${card.image}.webp`)} alt="" width={48} height={48} />{card.title}</Link>
              <SaveTip card={card} />
            </li>
          ))}
        </ul>
      </section>
      <Link className="button primary" to="/quest.html" replace>{t('스탬프판으로')}</Link>
    </>
  );
}

export function MiniGame({ game, cards }: { game: QuestGame; cards: Card[] }) {
  // 끝낸 뒤 꿀팁을 읽고 돌아와도 처음 문제로 가지 않는다
  const [index, setIndex] = useKept('step', 0);
  const [solved, setSolved] = useState(false);
  const [message, setMessage] = useState(game.hello);
  const heading = useRef<HTMLHeadingElement>(null);
  // 누른 단추가 사라지므로, 화면을 읽어 주는 기기가 새 문제부터 읽게 한다
  useEffect(() => { if (index) heading.current?.focus({ preventScroll: true }); }, [index]);

  const total = game.steps.length;
  const step = game.steps[index];
  if (!step) return <Finished game={game} cards={cards} heading={heading} />;

  function solve() {
    setSolved(true);
    if (index === total - 1) finishGame(game.id);
  }

  function next() {
    setIndex(index + 1);
    setSolved(false);
    setMessage(t('좋아요! 다음 문제예요.'));
    window.scrollTo(0, 0);
  }

  const props = { solved, say: setMessage, onSolved: solve };
  return (
    <>
      <Says pose={solved ? 'correct' : 'think'}>{message}</Says>
      <p className="count">{t('문제 {}', `${index + 1} / ${total}`)}</p>
      <h2 className="ask" ref={heading} tabIndex={-1}>{step.ask}</h2>
      {step.kind === 'match' ? <Match key={index} step={step} {...props} /> : <Choice key={index} step={step} {...props} />}
      {solved && <button type="button" className="button primary" onClick={next}>{index < total - 1 ? t('다음 문제') : t('게임 끝내기')}</button>}
    </>
  );
}
