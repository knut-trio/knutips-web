// 홈의 로그인·로그아웃 단추
import { useNavigate } from 'react-router';
import { t } from '../lib/i18n';
import { signOut } from '../lib/member';
import { currentAccount, setAccount } from '../lib/profile';
import { toast } from '../lib/toast';

export function AccountButton() {
  const account = currentAccount();
  const navigate = useNavigate();

  async function press() {
    try {
      if (account) await signOut();
      else setAccount(null);
    } catch {
      toast(t('로그아웃하지 못했어요. 인터넷을 확인하고 다시 해 주세요'));
      return;
    }
    navigate('/', { replace: true });
  }

  return <button type="button" className="account-button" onClick={press}>{account ? t('로그아웃') : t('로그인')}</button>;
}
