// 미니 게임: 상황에 맞는 답을 고르는 짧은 문제. 스탬프와 완료에는 영향을 주지 않는다. 내용은 quest.json 의 games 에 있다.
import { t } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Link } from 'react-router';
import type { Card, QuestChoice, QuestGame, QuestMatch } from '../lib/data';
import { useKept } from '../lib/kept';
import { finishGame } from '../lib/quest';
import { Nuti } from './NutiImage';
import { Right, Says, Wrong } from './Says';
import { Tips } from './Tips';

// say: 누티가 할 말, onMiss: 틀렸을 때, onSolved: 문제를 풀었을 때
type StepProps<Step> = { step: Step; solved: boolean; say: (text: string) => void; onMiss: () => void; onSolved: () => void };

function Choice({ step: { options }, solved, say, onMiss, onSolved }: StepProps<QuestChoice>) {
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
              if (!right) onMiss();
              else if (!solved) onSolved();
            }}>{text}{open && (right ? <Right /> : <Wrong />)}</button>
          </li>
        );
      })}
    </ul>
  );
}

function Match({ step: { pairs }, say, onMiss, onSolved }: StepProps<QuestMatch>) {
  const [matched, setMatched] = useState<string[]>([]);
  const [current, setCurrent] = useState(pairs[0].when);
  // 상황과 답이 같은 순서로 놓이지 않게 하나씩 민다
  const answers = [...pairs.slice(1), pairs[0]].filter(({ when }) => !matched.includes(when));

  function answer(pair: QuestMatch['pairs'][number]) {
    if (pair.when !== current) {
      say(t('이 상황에는 다른 것을 써요. 다시 골라 볼까요?'));
      onMiss();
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

// right: 한 번에 맞힌 문제 수
function Finished({ game, cards, right, heading, onAgain }: { game: QuestGame; cards: Card[]; right: number; heading: RefObject<HTMLHeadingElement | null>; onAgain: () => void }) {
  const well = right * 2 > game.steps.length;
  return (
    <>
      <div className="center result">
        <p className="count">{game.name}</p>
        <Nuti pose={well ? 'game' : 'freshman'} />
        <h1 ref={heading} tabIndex={-1}>{right ? t('{}문제를 한 번에 맞혔어요', right) : t('끝까지 풀었어요!')}</h1>
        <p>{well ? t('잘 알고 계시는군요!') : t('이제부터 누티와 함께 알아가요!')}</p>
        {/* 다 모은 사람이 /quest.html 로 가면 엔딩이 다시 나온다 */}
        <Link className="button primary" to="/quest.html?view=board" replace>{t('스탬프판으로 돌아가기')}</Link>
        <button type="button" className="button" onClick={onAgain}>{t('다시 하기')}</button>
      </div>
      <section aria-labelledby="game-tips">
        <h2 id="game-tips">{t('꿀팁 자세히 보기')}</h2>
        <Tips ids={game.tips} cards={cards} />
      </section>
    </>
  );
}

export function MiniGame({ game, cards }: { game: QuestGame; cards: Card[] }) {
  // 끝낸 뒤 꿀팁을 읽고 돌아와도 처음 문제로 가지 않는다
  const [index, setIndex] = useKept('step', 0);
  const [right, setRight] = useKept<number[]>('right', []); // 한 번에 맞힌 문제
  const [missed, setMissed] = useState(false);
  const [solved, setSolved] = useState(false);
  const [message, setMessage] = useState(game.hello);
  const heading = useRef<HTMLHeadingElement>(null);
  const again = useRef(false);
  // 누른 단추가 사라지므로, 화면을 읽어 주는 기기가 새 문제부터 읽게 한다
  useEffect(() => { if (index || again.current) heading.current?.focus({ preventScroll: true }); }, [index]);

  const total = game.steps.length;
  const step = game.steps[index];

  function open(at: number, text: string) {
    setIndex(at);
    setMissed(false);
    setSolved(false);
    setMessage(text);
    window.scrollTo(0, 0);
  }

  if (!step) {
    return <Finished game={game} cards={cards} right={right.length} heading={heading} onAgain={() => {
      again.current = true;
      setRight([]);
      open(0, game.hello);
    }} />;
  }

  function solve() {
    setSolved(true);
    if (!missed && !right.includes(index)) setRight([...right, index]);
    if (index === total - 1) finishGame(game.id);
  }

  const props = { solved, say: setMessage, onMiss: () => setMissed(true), onSolved: solve };
  return (
    <>
      <h1>{game.name}</h1>
      <Says pose={solved ? 'correct' : 'think'}>{message}</Says>
      <p className="count">{t('문제 {}', `${index + 1} / ${total}`)}</p>
      <h2 className="ask" ref={heading} tabIndex={-1}>{step.ask}</h2>
      {step.kind === 'match' ? <Match key={index} step={step} {...props} /> : <Choice key={index} step={step} {...props} />}
      {solved && <button type="button" className="button primary" onClick={() => open(index + 1, t('좋아요! 다음 문제예요.'))}>{index < total - 1 ? t('다음 문제') : t('게임 끝내기')}</button>}
    </>
  );
}
