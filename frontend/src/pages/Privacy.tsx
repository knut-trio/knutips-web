// 개인정보 처리방침: /privacy.html. 저장하는 것이나 지우는 때를 바꾸면 이 글과 시행일도 함께 고친다
import { t } from '../lib/i18n';
import { Outside } from '../components/Outside';
import { PageBar } from '../components/PageBar';
import { LineIcon } from '../components/icons';
import { usePage } from '../lib/page';
import { hasServer } from '../lib/profile';

const ISSUES = 'https://github.com/knut-trio/knutips-web/issues';

const sections = () => [
  { title: t('무엇을 저장하나요?'), items: [
    t('구글 계정 번호: 같은 사람인지 알아보는 데 써요. 구글이 정한 번호이고 이메일이 아니에요.'),
    t('학교 정보와 관심사: 직접 넣은 재학 상태, 학년, 학과, 입학한 해, 관심 주제예요. 나에게 맞는 공지와 답을 고르는 데 써요.'),
    t('찜한 꿀팁, 챗봇 대화, 사과마을, 읽은 공지: 다른 기기에서도 이어서 보는 데 써요.'),
    t('친구: 직접 정한 별명, 학과 공개 여부, 친구 관계, 10분 동안 쓰는 QR이에요. 친구에게는 별명과 누티 옷차림을 보여 주고, 학과는 내가 켰을 때만 보여 줘요.'),
    t('가입한 때와 로그인 상태: 30일 동안 로그인을 이어 가는 데 써요.'),
    t('신입생 퀘스트에서 고른 답과 맞힌 문제: 서버에 보내지 않고 이 브라우저에만 둬요. 로그아웃해도 남고, 탈퇴하면 지워요.'),
  ] },
  { title: t('무엇을 저장하지 않나요?'), items: [
    t('이메일, 이름, 프로필 사진은 서버에 저장하지 않아요. 로그인할 때 구글이 보내지만 진짜 계정인지 확인만 해요. 이름과 사진은 화면에 보여 주려고 이 브라우저에만 둬요.'),
    t('학번 전체, 전화번호, 학교 비밀번호는 묻지 않아요. 챗봇에도 적지 마세요.'),
    t('광고에 쓰거나 다른 곳에 팔지 않아요.'),
  ] },
  { title: t('챗봇에 물으면 어떻게 되나요?'), items: [
    t('질문과 바로 앞의 대화, 학교 정보, 관심사를 학교 컴퓨터에 있는 AI에 보내요. 바깥 AI 회사에는 보내지 않아요.'),
    t('한 사람이 너무 많이 묻지 못하게 인터넷 주소와 기기 번호로 횟수를 세요. DB에는 저장하지 않고, 날이 바뀌면 새로 세면서 지워요.'),
  ] },
  { title: t('언제 지우나요?'), items: [
    t('탈퇴하면 서버에 있는 내 정보를 바로 모두 지워요. 탈퇴할 때까지는 보관해요.'),
    t('로그아웃하면 그 기기의 로그인 상태와, 이 브라우저에 있던 내 정보의 사본을 지워요.'),
    t('로그인하지 않으면 모두 이 브라우저에만 저장돼요. 브라우저의 사이트 데이터를 지우면 사라져요.'),
  ] },
  { title: t('내 정보를 고치거나 지우려면?'), items: [
    t('학교 정보와 관심사는 프로필의 ‘내 정보’에서 보고 고쳐요.'),
    t('챗봇 대화는 대화 목록에서 하나씩 지워요.'),
    t('별명과 학과 공개는 우체통의 친구 탭에서 고치고, 친구도 거기서 끊어요.'),
    t('탈퇴는 프로필의 설정(톱니바퀴)에서 해요.'),
  ] },
  { title: t('다른 회사의 서비스도 쓰나요?'), items: [
    t('구글: 로그인할 때 써요. 탈퇴하면 구글과의 연결도 끊어요.'),
    t('jsDelivr: 화면의 글꼴을 받아 와요. 이때 인터넷 주소가 전해져요.'),
    t('Tailscale: 학교 컴퓨터까지 안전하게 이어 줘요. 이때 인터넷 주소가 전해져요.'),
  ] },
  { title: t('어떻게 지키나요?'), items: [
    t('주고받는 내용은 암호화해요. 학교 컴퓨터의 DB는 바깥에서 들어갈 수 없고, 서버를 관리하는 개발팀만 볼 수 있어요.'),
    t('로그인 상태는 알아볼 수 없게 바꿔서 저장해요.'),
  ] },
];

export function Privacy() {
  usePage('privacy', t('개인정보 처리방침 · KNUTIPS'));
  return (
    <>
      <PageBar back="/" />
      <main className="privacy">
        <h1>{t('개인정보 처리방침')}</h1>
        <p>{t('KNUTIPS는 한국교통대 충주캠퍼스 학생들이 만든 비공식 앱이에요. 꼭 필요한 것만 저장해요.')}</p>
        {!hasServer && <p className="caution"><LineIcon name="circle-alert" /><span>{t('지금 보는 주소에는 서버가 없어요. 넣은 내용은 모두 이 브라우저에만 저장돼요.')}</span></p>}
        {sections().map(({ title, items }) => (
          <section key={title}>
            <h2>{title}</h2>
            <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
          </section>
        ))}
        <section>
          <h2>{t('궁금한 것이 있으면?')}</h2>
          <p>{t('KNUTIPS 개발팀이 맡고 있어요. GitHub에 글을 남겨 주세요. 누구나 볼 수 있는 곳이라 이름이나 학번은 적지 마세요.')}</p>
          <Outside className="button" href={ISSUES}><LineIcon name="external-link" />{t('개발팀에 묻기')}</Outside>
        </section>
        <p className="privacy-date">{t('2026년 12월 31일부터 적용해요. 바뀌면 이 화면에 알려요.')}</p>
      </main>
    </>
  );
}
