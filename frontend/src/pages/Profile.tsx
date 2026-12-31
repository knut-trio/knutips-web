// 프로필: /profile.html. 처음 로그인하면 학교 정보와 관심사를 묻고, 그다음부터는 내 마을을 연다
import { t } from '../lib/i18n';
import { Suspense, lazy, useRef } from 'react';
import { useLoaderData, useLocation, useNavigate } from 'react-router';
import { PageBar } from '../components/PageBar';
import { StudentFields, readFields } from '../components/StudentInfo';
import { deleteAccount } from '../lib/account';
import { readStudent } from '../lib/chat';
import { load } from '../lib/data';
import { asset } from '../lib/links';
import { loadImportant } from '../lib/mail';
import { saveStudent, signOut } from '../lib/member';
import { usePage } from '../lib/page';
import { currentAccount, hasServer, readIds, setAccount } from '../lib/profile';
import { toast } from '../lib/toast';
import { Interests } from './Interests';

const Village = lazy(async () => ({ default: (await import('./Village')).Village }));

export async function loadProfile() {
  // 공지를 못 읽어도 프로필은 열린다
  const [categories, topics, important] = await Promise.all([load('categories'), load('interests'), loadImportant().catch((error: unknown) => { console.error(error); return []; })]);
  const cards = categories.flatMap((category) => category.topics).flatMap((topic) => topic.cards);
  return { cards, topics, important };
}

export function Profile() {
  const { topics, cards, important } = useLoaderData<typeof loadProfile>();
  const account = currentAccount();
  const first = account && readIds('interests') === null;
  const navigate = useNavigate();
  const { state } = useLocation(); // { friends: true } 면 우체통의 친구 탭을 연다
  const studentForm = useRef<HTMLFormElement>(null);
  usePage('profile', first ? t('관심사 선택 · KNUTIPS') : t('내 프로필 · KNUTIPS'));

  async function showLogin() {
    try {
      if (account) await signOut();
      else setAccount(null);
    } catch {
      toast(t('로그아웃하지 못했어요. 인터넷을 확인하고 다시 해 주세요'));
      return;
    }
    navigate('/profile.html', { replace: true });
  }

  async function leave() {
    if (!confirm(t('탈퇴할까요? 내 정보, 관심사, 찜, 챗봇 대화, 마을, 친구가 모두 지워지고 되돌릴 수 없어요.'))) return;
    try {
      await deleteAccount();
    } catch {
      toast(t('탈퇴하지 못했어요. 로그아웃하고 다시 로그인한 뒤 해 주세요'));
      return;
    }
    toast(t('탈퇴했어요. 내 정보를 모두 지웠어요'));
    navigate('/profile.html', { replace: true });
  }

  if (first) return (
    <main className="profile first-interests">
      <header className="welcome-name">
        <img src={asset('nuti-map.webp')} alt="" width={104} height={104} />
        <strong>{t('{}님, 반가워요!', account.name)}</strong>
      </header>
      <form ref={studentForm} className="student" onSubmit={(event) => event.preventDefault()}>
        <h2>{t('학교 정보를 알려 주세요')}</h2>
        <p>{t('누티가 나에게 맞는 공지를 골라 줘요. 아는 것만 넣어도 돼요.')} {hasServer && t('계정에 저장돼서 다른 기기에서도 보여요.')}</p>
        <StudentFields student={readStudent()} />
      </form>
      <Interests topics={topics} onDone={(skipped) => {
        if (!skipped) saveStudent(readFields(studentForm.current!));
        navigate(state?.friends ? '/profile.html' : '/', { replace: true, state });
      }} />
    </main>
  );

  // 3D 도구가 커서 마을은 프로필을 열 때만 받는다
  return (
    <Suspense fallback={<><PageBar back="/" current="프로필" /><p className="village-wait">{t('마을로 가고 있어요…')}</p></>}>
      <Village cards={cards} topics={topics} important={important} onLogin={showLogin} onLeave={leave} />
    </Suspense>
  );
}
