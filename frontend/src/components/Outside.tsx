import type { ComponentProps } from 'react';

// 새 창으로 여는 바깥 링크
export const Outside = (props: ComponentProps<'a'>) => <a target="_blank" rel="noopener" {...props} />;
