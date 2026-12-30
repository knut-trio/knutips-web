// 실력 테스트: /quest-test.html. 이미 학교를 아는 학생이 5문제로 시작 단계를 정한다. 한 번만 보고, 새로고침해도 이어진다.
import { t } from '../lib/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLoaderData, useNavigate } from 'react-router';
import { PageBar } from '../components/PageBar';
import { load } from '../lib/data';
import type { Building, Campus } from '../lib/data';
import { usePage } from '../lib/page';
import { readQuest, startTutorial, updateQuest } from '../lib/quest';
import type { Quest, Question } from '../lib/quest';
import { CampusMap } from '../map/CampusMap';
import { useLocation as useMyLocation } from '../map/location';
import { Nuti } from '../quest/NutiImage';
import { Right, Says } from '../quest/Says';
import { canAsk, finishTest, makeTest, placesOf } from '../quest/questions';

export async function loadQuestTest() {
  const [campus, { buildings }] = await Promise.all([load('campus'), load('buildings')]);
  return { campus, buildings };
}

// 처음 열면 문제를 만들어 저장한다. 자료가 바뀌어 물을 수 없게 된 문제는 새로 만든다.
function openTest(buildings: Building[]): Quest {
  const quest = readQuest();
  if (quest.testFinishedAt || (quest.path === 'tutorial' && !quest.test) || (quest.test && canAsk(quest.test, buildings))) return quest;
  return updateQuest({ path: 'test', test: makeTest(buildings) });
}

function FindOnMap({ campus, buildings, question, answered, onAnswer }: { campus: Campus; buildings: Building[]; question: Question; answered: boolean; onAnswer: (id: string) => void }) {
  const [byCode, setByCode] = useState(false);
  const drawn = useMemo(() => buildings.map(({ id, code, name, floors }) => ({ id, code, name, floors: floors.length })), [buildings]);
  const location = useMyLocation(campus);
  return (
    <>
      <section className="quest-map" aria-label={t('지도')}>
        {/* 이름은 답한 뒤에만 보여 준다 */}
        <CampusMap campus={campus} buildings={drawn} selected={answered ? question.building : null} highlighted={null} trip={null} chosen={0} location={location} hint={null}
          onSelect={(id) => { if (!answered) onAnswer(id); }} onRoute={() => {}} onReset={() => {}}>{null}</CampusMap>
      </section>
      {!answered && (byCode ? (
        <div className="pair" role="group" aria-label={t('건물 번호')}>
          {question.options.map((id) => <button key={id} type="button" className="button" data-building={id} onClick={() => onAnswer(id)}>{buildings.find((item) => item.id === id)!.code}</button>)}
        </div>
      ) : <button type="button" className="text-link" onClick={() => setByCode(true)}>{t('번호로 고르기')}</button>)}
    </>
  );
}

function Result({ quest }: { quest: Quest }) {
  const navigate = useNavigate();
  const { correct, level, test } = quest;
  const explorer = level === 'explorer';
  return (
    <div className="center result">
      <Nuti pose={explorer ? 'explorer' : 'freshman'} />
      <h1>{explorer ? t('캠퍼스 탐험가로 시작해요') : correct ? t('{}곳을 이미 알고 있네요!', correct) : t('지금부터 하나씩 알아가요')}</h1>
      {!explorer && <p>{t('새내기로 시작해요.')}</p>}
      <p className="count">{t('맞힌 문제')} {correct} / {test?.questions.length ?? 5}</p>
      {!explorer && <button type="button" className="button" onClick={() => { startTutorial(); navigate('/quest.html'); }}>{t('튜토리얼 해 보기')}</button>}
      <Link className="button primary" to="/category.html">{t('꿀팁 더 보기')}</Link>
    </div>
  );
}

// 한국어는 받침에 따라 조사가 다르다. 다른 언어의 두 문장은 같다.
const hasFinal = (word: string) => (word.charCodeAt(word.length - 1) - 0xac00) % 28 > 0;
function ask(facility: string | undefined, building: string) {
  if (facility) return hasFinal(facility) ? t('{}은 어느 건물에 있을까요?', facility) : t('{}는 어느 건물에 있을까요?', facility);
  return hasFinal(building) ? t('{}을 찾아 눌러 보세요', building) : t('{}를 찾아 눌러 보세요', building);
}

export function QuestTest() {
  const { campus, buildings } = useLoaderData<typeof loadQuestTest>();
  const [quest, setQuest] = useState(() => openTest(buildings));
  const heading = useRef<HTMLHeadingElement>(null);
  const step = quest.test?.step ?? 0;
  usePage('quest', t('실력 테스트 · KNUTIPS'));
  // 누른 단추가 사라지므로, 화면을 읽어 주는 기기가 새 문제부터 읽게 한다
  useEffect(() => { if (step) heading.current?.focus({ preventScroll: true }); }, [step]);

  const { test } = quest;
  if (quest.testFinishedAt) return <><PageBar back="/" /><main className="quest-main"><Result quest={quest} /></main></>;
  if (!test) return <Navigate to="/quest.html" replace />;

  const question = test.questions[step];
  const answer = test.answers[step];
  const answered = answer !== undefined;
  const last = step === test.questions.length - 1;
  const home = buildings.find(({ id }) => id === question.building)!;
  const place = question.kind === 'facility' ? placesOf(home)[question.facility!] : null;
  const where = [place && place.facility.name, home.name, home.code, place && t('{}층', place.level)].filter(Boolean).join(' · ');

  const pick = (id: string) => setQuest(updateQuest({ test: { ...test, answers: [...test.answers, id] } }));
  function next() {
    setQuest(last ? finishTest(test!) : updateQuest({ test: { ...test!, step: step + 1 } }));
    window.scrollTo(0, 0);
  }

  return (
    <>
      <PageBar back="/" />
      <main className={question.kind === 'map' ? 'quest-main wide' : 'quest-main'}>
        <h1>{t('실력 테스트')}</h1>
        <p className="count">{t('문제 {}', `${step + 1} / ${test.questions.length}`)}</p>
        <Says pose={answered ? (answer === question.building ? 'correct' : 'cheer') : 'think'}>
          {answered ? <>{answer === question.building ? t('맞아요!') : t('괜찮아요, 이제 알게 됐어요.')} <b className="where">{where}</b></> : t('천천히 골라도 돼요.')}
        </Says>
        <h2 className="ask" ref={heading} tabIndex={-1}>{ask(place?.facility.name, home.name)}</h2>
        {place ? (
          <ul className="options">
            {question.options.map((id) => {
              const right = answered && id === question.building;
              return (
                <li key={id}>
                  <button type="button" className={`option${right ? ' right' : ''}`} data-building={id} disabled={answered} aria-pressed={answered ? id === answer : undefined} onClick={() => pick(id)}>
                    {buildings.find((item) => item.id === id)!.name}{right && <Right />}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <FindOnMap key={step} campus={campus} buildings={buildings} question={question} answered={answered} onAnswer={pick} />}
        {answered && <button type="button" className="button primary next" onClick={next}>{last ? t('결과 보기') : t('다음')}</button>}
      </main>
    </>
  );
}
