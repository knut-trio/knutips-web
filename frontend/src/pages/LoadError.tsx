import { t } from '../lib/i18n';
import { useEffect } from 'react';
import { useRouteError } from 'react-router';
import { PageBar } from '../components/PageBar';
import { usePage } from '../lib/page';

// 내용을 읽지 못했거나 없는 주소일 때
export function LoadError() {
  const error = useRouteError();
  usePage('category', t('꿀팁 · KNUTIPS'));
  useEffect(() => console.error(error), [error]);
  return (
    <>
      <PageBar back="/" />
      <main className="category">
        <div className="category-head">
          <div>
            <h1>{t('화면을 불러오지 못했어요')}</h1>
            <p className="category-count">{t('인터넷 연결을 확인하고 새로고침해 주세요')}</p>
          </div>
        </div>
      </main>
    </>
  );
}
