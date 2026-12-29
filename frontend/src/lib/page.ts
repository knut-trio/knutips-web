import { useLayoutEffect } from 'react';

// 휴대폰 주소창 색을 머리 색에 맞춘다
export function syncThemeColor() {
  const header = document.querySelector('header');
  if (header) document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = getComputedStyle(header).backgroundColor;
}

// 화면마다 맨 위에서 부른다. body 에 page-이름 을 붙여 그 화면의 CSS 만 켠다.
export function usePage(name: string, title: string) {
  useLayoutEffect(() => {
    document.body.className = `page-${name}`;
    document.title = title;
    syncThemeColor();
  }, [name, title]);
}
