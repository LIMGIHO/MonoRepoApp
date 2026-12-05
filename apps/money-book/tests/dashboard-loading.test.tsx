import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import DashboardLoading from '../src/app/dashboard/loading';

it('대시보드가 데이터를 불러오는 동안 사용자가 알 수 있는 상태를 표시한다', () => {
  const markup = renderToStaticMarkup(<DashboardLoading />);
  expect(markup).toContain('role="status"');
  expect(markup).toContain('대시보드를 불러오는 중');
});
